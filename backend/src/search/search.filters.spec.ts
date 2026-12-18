import type { INestApplication } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { SearchIndexService } from './search-index.service';
import { makeSnippet } from './snippet';

const PAD =
  ' Văn bản này được ban hành để quy định các nội dung cần thiết theo thẩm quyền của cơ quan ban hành.';
const A = [
  'Điều 1. Phạm vi\nTội giết người bị xử lý nghiêm.' + PAD,
  'Điều 2. Khác\nNội dung khác hẳn.',
];
const B = ['Điều 1. Phạm vi\nTội giết người theo nghị định.' + PAD];
const C = ['Điều 1. Phạm vi\nGiết người trong văn bản cũ.' + PAD];

type Item = { document: { id: number }; unit?: { snippet: string } };

describe('GET /api/search filters and sort', () => {
  let app: INestApplication;
  let ids: { a: number; b: number; c: number };
  beforeAll(async () => {
    app = (await createTestApp()).app;
    ids = {
      // upcoming (effective far in the future)
      a: await seedDocument(app, A, {
        docNumber: '1/2090/QH',
        issuedDate: '2090-01-01',
        effectiveDate: '2090-07-01',
        issuingBody: 'Quốc hội',
        summary: 'Một',
      }),
      b: await seedDocument(app, B, {
        typeId: 2,
        docNumber: '2/2020/NĐ-CP',
        issuedDate: '2020-05-10',
        effectiveDate: '2020-06-01',
        issuingBody: 'Chính phủ',
        summary: 'Hai',
      }),
      c: await seedDocument(app, C, {
        docNumber: '3/2010/QH',
        issuedDate: '2010-01-01',
        issuingBody: 'Quốc Hội',
        summary: 'Ba',
      }),
    };
    const indexing = app.get(IndexingService);
    Object.values(ids).forEach((id) => indexing.enqueue(id));
    await indexing.idle();
    await app.get(SearchIndexService).whenReady();
  });
  afterAll(() => app.close());

  const search = (q: Record<string, string | number>) => client(app).get('/api/search').query(q);
  const docIds = (body: { items: Item[] }) => [...new Set(body.items.map((i) => i.document.id))];

  it('filters by issuing body ignoring case and accents', async () => {
    const res = await search({ q: 'giet nguoi', issuingBody: 'quoc hoi' }).expect(200);
    expect(docIds(res.body).sort()).toEqual([ids.a, ids.c].sort());
    expect(res.body.totalDocuments).toBe(2);
  });

  it('filters by issued date range, both ends inclusive', async () => {
    const r1 = await search({ q: 'giet nguoi', issuedFrom: '2020-05-10', issuedTo: '2020-05-10' });
    expect(docIds(r1.body)).toEqual([ids.b]);
    const r2 = await search({ q: 'giet nguoi', issuedFrom: '2015-01-01' });
    expect(docIds(r2.body).sort()).toEqual([ids.a, ids.b].sort());
    const r3 = await search({ q: 'giet nguoi', issuedTo: '2015-01-01' });
    expect(docIds(r3.body)).toEqual([ids.c]);
  });

  it('returns nothing when issuedFrom is after issuedTo', async () => {
    const res = await search({ q: 'giet nguoi', issuedFrom: '2021-01-01', issuedTo: '2020-01-01' });
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
    expect(res.body.items).toEqual([]);
  });

  it('filters by effective status', async () => {
    const up = await search({ q: 'giet nguoi', status: 'upcoming' }).expect(200);
    expect(docIds(up.body)).toEqual([ids.a]);
    const inForce = await search({ q: 'giet nguoi', status: 'in_force' }).expect(200);
    expect(docIds(inForce.body).sort()).toEqual([ids.b, ids.c].sort());
  });

  it('applies filters in browse mode too', async () => {
    const res = await search({ status: 'upcoming' }).expect(200);
    expect(docIds(res.body)).toEqual([ids.a]);
    expect(res.body.total).toBe(1);
    const both = await search({ typeId: 1, issuedTo: '2015-01-01' }).expect(200);
    expect(docIds(both.body)).toEqual([ids.c]);
  });

  it('combines filters', async () => {
    const res = await search({
      q: 'giet nguoi',
      typeId: 1,
      status: 'in_force',
      issuingBody: 'Quốc hội',
    }).expect(200);
    expect(docIds(res.body)).toEqual([ids.c]);
  });

  it('keeps the relaxed rerun inside the filters', async () => {
    const res = await search({ q: 'giet sai', issuingBody: 'Chính phủ' }).expect(200);
    expect(docIds(res.body)).toEqual([ids.b]);
    expect(res.body.relaxed).toBe(true);
  });

  it('sorts newest issued first', async () => {
    const res = await search({ q: 'giet nguoi', sort: 'issued_desc' }).expect(200);
    expect(docIds(res.body)).toEqual([ids.a, ids.b, ids.c]);
  });

  it('browse mode is newest first whatever the sort', async () => {
    const res = await search({ sort: 'relevance' }).expect(200);
    expect(docIds(res.body)).toEqual([ids.a, ids.b, ids.c]);
  });
});

describe('makeSnippet options', () => {
  it('skips the Article heading line when the body also matches', () => {
    const text = 'Điều 5. Tội giết người\nNgười nào giết người thì bị phạt.';
    const s = makeSnippet(text, ['giet'], { skipHeading: true });
    expect(s.startsWith('Người nào <mark>giết</mark>')).toBe(true);
    expect(s).not.toContain('Điều 5');
  });

  it('keeps the heading when it is the only match', () => {
    const text = 'Điều 5. Tội giết người\nNội dung khác.';
    const s = makeSnippet(text, ['giet'], { skipHeading: true });
    expect(s).toContain('Điều 5. Tội <mark>giết</mark>');
  });

  it('marks a phrase across runs of spaces and line breaks', () => {
    const s = makeSnippet('Người nào  giết\nngười khác.', ['giet nguoi'], {});
    expect(s).toContain('<mark>giết\u0020người</mark>'.replace('\u0020', ' '));
  });

  it('does not mark a phrase partly', () => {
    const s = makeSnippet('giết hại người', ['giet nguoi'], {});
    expect(s).not.toContain('<mark>');
  });
});
