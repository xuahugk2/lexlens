import type { INestApplication } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { SearchIndexService } from './search-index.service';
import { textHasPhrase } from './phrase';

const PENAL = [
  'QUỐC HỘI\nBan hành Bộ luật thử nghiệm.',
  'Điều 123. Tội giết người\nNgười nào giết người thì bị phạt tù theo quy định.',
  'Điều 124. Tội vô ý làm chết người\nNgười nào vô ý làm chết người thì bị phạt cải tạo.\nĐiều 125. Tội đe dọa\nNgười nào đe dọa giết một người thì bị phạt.',
  'Điều 126. Tội cố ý\nHành vi giết con người một cách tàn ác;\nngười nào giết\nngười khác thì bị phạt nặng.',
];
const DECREE = [
  'Điều 4. Vi phạm\nNgười vi phạm bị xử phạt hành chính theo nghị định này.',
  'Điều 5. Mức phạt\nMức xử phạt tối đa là hai mươi triệu đồng.\nĐiều 51. Điều khoản khác\nQuy định khác về xử phạt vi phạm.\nĐiều 500. Điều khoản cuối\nCó hiệu lực từ ngày ký.',
];

describe('search flow', () => {
  let app: INestApplication;
  let ids: { penal: number; decree: number };
  beforeAll(async () => {
    app = (await createTestApp()).app;
    ids = {
      penal: await seedDocument(app, PENAL, {
        docNumber: '100/2015/QH13',
        summary: 'Bộ luật hình sự',
      }),
      decree: await seedDocument(app, DECREE, {
        typeId: 2,
        docNumber: '71/2026/NĐ-CP',
        summary: 'Nghị định về xử phạt',
      }),
    };
    const indexing = app.get(IndexingService);
    Object.values(ids).forEach((id) => indexing.enqueue(id));
    await indexing.idle();
    await app.get(SearchIndexService).whenReady();
  });
  afterAll(() => app.close());

  const search = (q: string, extra: Record<string, string | number> = {}) =>
    client(app)
      .get('/api/search')
      .query({ q, ...extra });
  type Row = {
    document: { id: number };
    unit?: { label: string; snippet: string };
    termMatch?: { matched: number; total: number };
    matchedIn: string[];
  };
  const labels = (rows: Row[]) => rows.map((r) => r.unit?.label ?? `doc${r.document.id}`);

  it('finds Điều 4 and 5 for "xư phat" (accent and typo free)', async () => {
    const res = await search('xư phat').expect(200);
    expect(labels(res.body.items)).toEqual(expect.arrayContaining(['Điều 4', 'Điều 5']));
    expect(res.body.highlightTerms).toEqual(expect.arrayContaining(['xu', 'phat']));
  });

  it('puts Điều 5 first for "dieu 5" and "Điều 5", ahead of 51 and 500', async () => {
    for (const q of ['dieu 5', 'Điều 5']) {
      const res = await search(q).expect(200);
      expect(res.body.items[0].unit.label).toBe('Điều 5');
      const seen = labels(res.body.items);
      expect(new Set(seen).size).toBe(seen.length);
    }
    const none = await search('dieu 99999').expect(200);
    expect(none.status).toBe(200);
  });

  it('puts the document first for "71/2026"', async () => {
    const res = await search('71/2026').expect(200);
    expect(res.body.items[0].document.id).toBe(ids.decree);
    expect(res.body.items[0].unit).toBeUndefined();
    expect(res.body.items[0].matchedIn).toContain('number');
    const docRows = res.body.items.filter((r: Row) => !r.unit && r.document.id === ids.decree);
    expect(docRows).toHaveLength(1);
  });

  it('tolerates a typo and reports the expansions', async () => {
    const res = await search('giiet nguoi').expect(200);
    expect(labels(res.body.items)).toContain('Điều 123');
    expect(res.body.highlightTerms).toEqual(expect.arrayContaining(['giet', 'nguoi']));
  });

  it('requires a quoted phrase to be consecutive, also across a line break', async () => {
    const res = await search('"giết người"').expect(200);
    const l = labels(res.body.items);
    expect(l).toContain('Điều 123');
    expect(l).toContain('Điều 126'); // "giết\nngười"
    expect(l).not.toContain('Điều 125'); // "giết một người"
    expect(res.body.highlightTerms).toEqual(['giet nguoi']);
    expect(res.body.termTotal).toBe(1);
    const plain = await search('giet nguoi').expect(200);
    expect(labels(plain.body.items)).toContain('Điều 125');
  });

  it('keeps a quoted word exact (no typo neighbours, no prefixes)', async () => {
    const exact = await search('"giiet"').expect(200);
    expect(exact.body.total).toBe(0);
    expect(exact.body.highlightTerms).toEqual(['giiet']);
  });

  it('relaxes to the best matches when one word is wrong', async () => {
    const res = await search('giet nguoi zzzz').expect(200);
    expect(res.body).toMatchObject({ relaxed: true, termTotal: 3, maxMatched: 2 });
    const top = res.body.items[0] as Row;
    expect(top.termMatch).toEqual({ matched: 2, total: 3 });
    for (const r of res.body.items as Row[]) expect(r.termMatch).toBeDefined();
    const counts = (res.body.items as Row[]).map((r) => r.termMatch!.matched);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
  });

  it('does not relax when 3 or more rows match every word', async () => {
    const res = await search('nguoi').expect(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    expect(res.body.relaxed).toBeUndefined();
  });

  it('keeps a phrase required while relaxing the plain words around it', async () => {
    const res = await search('"giết người" zzzz').expect(200);
    expect(res.body.relaxed).toBe(true);
    const l = labels(res.body.items);
    expect(l).toContain('Điều 123');
    expect(l).not.toContain('Điều 125');
    const only = await search('"khong co cum nay"').expect(200);
    expect(only.body.total).toBe(0);
    expect(only.body.relaxed).toBeUndefined();
  });

  it('gives the same highlight terms on every page', async () => {
    const a = await search('nguoi', { pageSize: 2, page: 1 }).expect(200);
    const b = await search('nguoi', { pageSize: 2, page: 2 }).expect(200);
    expect(a.body.highlightTerms).toEqual(b.body.highlightTerms);
    expect(a.body.items).toHaveLength(2);
  });

  it('answers hostile queries with a well-formed body', async () => {
    const queries = [
      '""',
      '"',
      'Điều',
      'Điều 99999',
      'x'.repeat(500),
      '"(?<=a)+[" "\\"',
      'a '.repeat(40),
      'của và',
      '71/',
      '/',
      '"a" "b" "c" "d" "e" "f" "g" "h" "i" "j" "k"',
      '%_',
      "'; DROP TABLE documents; --",
    ];
    for (const q of queries) {
      const res = await search(q).expect(200);
      expect(Array.isArray(res.body.items)).toBe(true);
      expect(typeof res.body.total).toBe('number');
    }
  });

  it('returns nothing for a query with no searchable word, not the whole library', async () => {
    for (const q of ['và của', '""', '😀']) {
      const res = await search(q).expect(200);
      expect(res.body.total).toBe(0);
      expect(res.body.items).toEqual([]);
      expect(res.body.termTotal).toBe(0);
    }
    const browse = await client(app).get('/api/search').expect(200);
    expect(browse.body.total).toBe(2);
  });

  it('does not call a document-number hit "relaxed"', async () => {
    const res = await search('71/2026').expect(200);
    expect(res.body.items[0].matchedIn).toEqual(['number']);
    expect(res.body.relaxed).toBeUndefined();
  });

  it('requires a quoted phrase in the unit text of a unit row', async () => {
    // "bo luat hinh su" is only in the document summary, never in an Article text
    const res = await search('"luat hinh su"').expect(200);
    for (const r of res.body.items) expect(r.unit).toBeUndefined();
  });
});

describe('textHasPhrase', () => {
  it('matches whole words in order across any run of spaces', () => {
    expect(textHasPhrase('toi giet   nguoi', ['giet', 'nguoi'])).toBe(true);
    expect(textHasPhrase('toi giet nguoidung', ['giet', 'nguoi'])).toBe(false);
    expect(textHasPhrase('nguoi giet', ['giet', 'nguoi'])).toBe(false);
  });
  it('treats regex characters literally and rejects an empty phrase', () => {
    expect(textHasPhrase('a.b', ['a.b'])).toBe(true);
    expect(textHasPhrase('axb', ['a.b'])).toBe(false);
    expect(textHasPhrase('abc', [])).toBe(false);
  });
});
