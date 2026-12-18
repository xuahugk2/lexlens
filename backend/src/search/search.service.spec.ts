import type { INestApplication } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { SearchIndexService } from './search-index.service';

const PENAL = [
  'QUỐC HỘI\nCăn cứ Hiến pháp nước Cộng hòa xã hội chủ nghĩa Việt Nam\nQuốc hội ban hành Bộ luật thử nghiệm.',
  'Điều 123. Tội giết người\nNgười nào giết người thì bị phạt tù theo quy định của Bộ luật này.',
  'Điều 124. Tội vô ý làm chết người\nNgười nào vô ý làm chết người thì bị phạt cải tạo.\nĐiều 125. Tội đe dọa\nNgười nào đe dọa thì bị phạt.',
];
const OTHER = [
  'Điều 1. Phạm vi\nVăn bản này quy định về phạm vi điều chỉnh của hoạt động thương mại.',
  'Điều 2. Đối tượng\nĐối tượng áp dụng là thương nhân và tổ chức có liên quan.\nĐiều 3. Hiệu lực\nCó hiệu lực kể từ ngày ký ban hành văn bản.',
];

const RESPONSE_KEYS = [
  'highlightTerms',
  'items',
  'maxMatched',
  'page',
  'pageSize',
  'termTotal',
  'total',
  'totalDocuments',
];
const ITEM_KEYS = ['document', 'matchedIn', 'score', 'unit'];

describe('GET /api/search', () => {
  let app: INestApplication;
  let ids: { penal: number; other: number; scan: number };
  beforeAll(async () => {
    app = (await createTestApp()).app;
    ids = {
      penal: await seedDocument(app, PENAL, {
        docNumber: '36/2026/QH16',
        issuedDate: '2026-03-01',
        summary: 'Bộ luật hình sự thử nghiệm',
      }),
      other: await seedDocument(app, OTHER, {
        typeId: 2,
        docNumber: '71/2026/NĐ-CP',
        issuedDate: '2026-01-01',
        summary: 'Quy định tiêu chí logistics',
      }),
      scan: await seedDocument(app, ['', ''], {
        docNumber: '5/2026/QĐ',
        issuedDate: '2026-02-01',
        summary: 'Văn bản quét ảnh',
      }),
    };
    const indexing = app.get(IndexingService);
    Object.values(ids).forEach((id) => indexing.enqueue(id));
    await indexing.idle();
    await app.get(SearchIndexService).whenReady();
  });
  afterAll(() => app.close());

  const search = (q: Record<string, string | number>) => client(app).get('/api/search').query(q);

  it('returns one unit row per matching Article with a marked snippet', async () => {
    const res = await search({ q: 'giet nguoi' }).expect(200);
    // fewer than 3 rows match every word, so the relaxed rerun ran and `relaxed` is present
    expect(
      Object.keys(res.body)
        .filter((k) => k !== 'relaxed')
        .sort(),
    ).toEqual([...RESPONSE_KEYS].sort());
    const rows = res.body.items.filter((r: { unit?: unknown }) => r.unit);
    const labels = rows.map((r: { unit: { label: string } }) => r.unit.label);
    expect(labels).toContain('Điều 123');
    const row = rows.find((r: { unit: { label: string } }) => r.unit.label === 'Điều 123');
    expect(row.unit).toMatchObject({ kind: 'article', pageNo: 2, heading: 'Tội giết người' });
    expect(row.unit.snippet).toContain('<mark>giết</mark>');
    expect(
      Object.keys(row)
        .filter((k) => k !== 'termMatch')
        .sort(),
    ).toEqual(ITEM_KEYS);
    expect(row.matchedIn).toContain('content');
    expect(row.document.id).toBe(ids.penal);
    expect(res.body).toMatchObject({
      termTotal: 2,
      maxMatched: 2,
    });
    // each word with the close spellings found in the index ("viet" is one edit from "giet")
    expect(res.body.highlightTerms).toEqual(expect.arrayContaining(['giet', 'nguoi']));
    expect(res.body.relaxed).toBe(true);
  });

  it('matches "dieu" against Điều', async () => {
    const res = await search({ q: 'dieu' }).expect(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    for (const r of res.body.items) expect(r.unit.label).toMatch(/^Điều/);
  });

  it('returns a single document row for a summary-only match', async () => {
    const res = await search({ q: 'logistics' }).expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].unit).toBeUndefined();
    expect(res.body.items[0].matchedIn).toEqual(['metadata']);
    expect(res.body.items[0].document.id).toBe(ids.other);
  });

  it('finds a document by its number words', async () => {
    const res = await search({ q: '71 2026' }).expect(200);
    const row = res.body.items.find(
      (r: { document: { id: number } }) => r.document.id === ids.other,
    );
    expect(row.unit).toBeUndefined();
    expect(row.matchedIn).toContain('number');
  });

  it('finds a text-less document by metadata', async () => {
    const res = await search({ q: 'quet anh' }).expect(200);
    expect(res.body.items.map((r: { document: { id: number } }) => r.document.id)).toEqual([
      ids.scan,
    ]);
  });

  it('lists all documents newest first for an empty query', async () => {
    const res = await search({}).expect(200);
    expect(res.body.items.map((r: { document: { id: number } }) => r.document.id)).toEqual([
      ids.penal,
      ids.scan,
      ids.other,
    ]);
    for (const r of res.body.items) {
      expect(r.unit).toBeUndefined();
      expect(r.matchedIn).toEqual([]);
    }
    expect(res.body).toMatchObject({ termTotal: 0, maxMatched: 0, highlightTerms: [], total: 3 });
    const blank = await search({ q: 'của và' }).expect(200);
    // words were typed but all are stop words: nothing to search, not a listing
    expect(blank.body.total).toBe(0);
  });

  it('filters by typeId', async () => {
    const res = await search({ typeId: 2 }).expect(200);
    expect(res.body.items.map((r: { document: { id: number } }) => r.document.id)).toEqual([
      ids.other,
    ]);
    const none = await search({ q: 'giet', typeId: 2 }).expect(200);
    expect(none.body.total).toBe(0);
  });

  it('paginates by rows', async () => {
    const all = await search({ q: 'dieu', pageSize: 100 }).expect(200);
    const p2 = await search({ q: 'dieu', pageSize: 1, page: 2 }).expect(200);
    expect(p2.body.items).toHaveLength(1);
    expect(p2.body.total).toBe(all.body.total);
    expect(p2.body.page).toBe(2);
    expect(p2.body.pageSize).toBe(1);
    expect(p2.body.items[0].unit.unitId).toBe(all.body.items[1].unit.unitId);
  });

  it('sorts by issued date when asked', async () => {
    const res = await search({ q: 'dieu', sort: 'issued_desc', pageSize: 100 }).expect(200);
    const dates = res.body.items.map(
      (r: { document: { issuedDate: string } }) => r.document.issuedDate,
    );
    expect([...dates].sort().reverse()).toEqual(dates);
    expect(res.body.totalDocuments).toBe(2);
  });

  it('reports words past the 10-word limit', async () => {
    const res = await search({ q: 'a1 b2 c3 d4 e5 f6 g7 h8 i9 j10 k11 l12' }).expect(200);
    expect(res.body.ignoredTerms).toEqual(['k11', 'l12']);
    expect(res.body.termTotal).toBe(10);
  });

  it.each(['<script>alert(1)</script>', '100%', "'; DROP TABLE documents; --", '"""', '()[]{}\\'])(
    'survives the hostile query %j',
    async (q) => {
      const res = await search({ q }).expect(200);
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain('<script');
    },
  );

  it('rejects an invalid page size with VALIDATION_FAILED', async () => {
    const res = await search({ pageSize: 1000 }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});

describe('GET /api/facets', () => {
  it('returns all types with counts and the issuing bodies', async () => {
    const { app } = await createTestApp();
    try {
      await seedDocument(app, OTHER, { typeId: 2, issuingBody: 'Chính phủ' });
      await seedDocument(app, OTHER, { typeId: 2, issuingBody: 'Chính phủ' });
      await seedDocument(app, OTHER, { typeId: 1, issuingBody: 'Quốc hội' });
      const res = await client(app).get('/api/facets').expect(200);
      expect(Object.keys(res.body).sort()).toEqual(['issuingBodies', 'types']);
      expect(res.body.types).toHaveLength(6);
      const counts = Object.fromEntries(
        res.body.types.map((t: { code: string; documentCount: number }) => [
          t.code,
          t.documentCount,
        ]),
      );
      expect(counts).toMatchObject({ law: 1, decree: 2, circular: 0, other: 0 });
      expect(Object.keys(res.body.types[0]).sort()).toEqual([
        'code',
        'color',
        'documentCount',
        'id',
        'nameEn',
        'nameVi',
      ]);
      expect(res.body.issuingBodies).toEqual([
        { name: 'Chính phủ', count: 2 },
        { name: 'Quốc hội', count: 1 },
      ]);
    } finally {
      await app.close();
    }
  });
});
