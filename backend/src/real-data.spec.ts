import { readFileSync } from 'node:fs';
import { IndexingService } from './indexing/indexing.service';
import { DocumentsRepository } from './documents/documents.repository';
import { SearchIndexService } from './search/search-index.service';
import { realPdfPaths } from './test-support/real-data';
import { TestApp, client, createTestApp } from './test-support/test-app';

const { penal, procedure } = realPdfPaths();
const maybe = (file: string | undefined) => (file ? describe : describe.skip);
if (!penal || !procedure) {
  console.warn('Skipped: real PDFs not found in test-data/ (see README)');
}

async function uploadReal(t: TestApp, file: string, docNumber: string): Promise<number> {
  const res = await client(t.app)
    .post('/api/documents')
    .field('typeId', '1')
    .field('docNumber', docNumber)
    .field('issuedDate', '2026-01-01')
    .field('issuingBody', 'Quốc hội')
    .field('summary', 'Bộ luật dùng để kiểm thử')
    .attach('file', readFileSync(file), { filename: 'real.pdf', contentType: 'application/pdf' })
    .expect(201);
  await t.app.get(IndexingService).idle();
  await t.app.get(SearchIndexService).whenReady();
  return res.body.id as number;
}

function checkArticles(t: TestApp, id: number, total: number) {
  const sections = t.app.get(DocumentsRepository).sectionsOf(id);
  const articles = sections.filter((s) => s.kind === 'article');
  expect(articles.map((s) => s.label)).toEqual(
    Array.from({ length: total }, (_, i) => `Điều ${i + 1}`),
  );
  expect(sections.filter((s) => s.kind === 'page')).toHaveLength(0);
  for (const s of sections) {
    expect(s.text.trim().length).toBeGreaterThan(0);
    // a bare 2 or 3 on its own line is the superscript of m² / m³, which the PDF stores apart
    const stray = s.text
      .split('\n')
      .filter((l) => /^\s*(-\s*)?\d{1,4}(\s*-)?\s*$/.test(l) && !/^\s*[23]\s*$/.test(l));
    expect(stray).toEqual([]);
  }
  return sections;
}

maybe(penal)('real Penal Code', () => {
  let t: TestApp;
  let id: number;
  beforeAll(async () => {
    t = await createTestApp();
    id = await uploadReal(t, penal as string, '100/2015/QH13');
  }, 120_000);
  afterAll(() => t.app.close());

  it('splits into 415 Articles and a preamble', () => {
    const sections = checkArticles(t, id, 415);
    const preamble = sections.find((s) => s.kind === 'preamble');
    expect(preamble?.text).toContain('Quốc hội ban hành Bộ luật Hình sự');
    expect(sections.find((s) => s.label === 'Điều 1')?.heading).toBe(
      'Nhiệm vụ của Bộ luật Hình sự',
    );
  });

  it('finds Articles by words and marks them', async () => {
    const res = await client(t.app).get('/api/search').query({ q: 'giet nguoi' }).expect(200);
    const units = res.body.items.filter((r: { unit?: unknown }) => r.unit);
    expect(units.length).toBeGreaterThan(0);
    expect(units[0].unit.label).toMatch(/^Điều/);
    expect(units[0].unit.snippet).toContain('<mark>');
    const dieu = await client(t.app).get('/api/search').query({ q: 'dieu' }).expect(200);
    expect(dieu.body.total).toBeGreaterThan(0);
  });

  it('rejects the same file twice', async () => {
    await client(t.app)
      .post('/api/documents')
      .field('typeId', '1')
      .field('docNumber', 'khac')
      .field('issuedDate', '2026-01-01')
      .field('issuingBody', 'Quốc hội')
      .field('summary', 'x')
      .attach('file', readFileSync(penal as string), {
        filename: 'real.pdf',
        contentType: 'application/pdf',
      })
      .expect(409);
  });
});

maybe(procedure)('real Criminal Procedure Code', () => {
  let t: TestApp;
  let id: number;
  beforeAll(async () => {
    t = await createTestApp();
    id = await uploadReal(t, procedure as string, '101/2015/QH13');
  }, 120_000);
  afterAll(() => t.app.close());

  it('splits into 527 Articles, including the heading with no space after the full stop', () => {
    const sections = checkArticles(t, id, 527);
    expect(sections.find((s) => s.label === 'Điều 127')?.heading).toMatch(
      /^Thông báo về việc giữ người/,
    );
  });
});
