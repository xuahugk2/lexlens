import type { INestApplication } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { SearchIndexService } from './search-index.service';

const PENAL = [
  'QUỐC HỘI\nBan hành Bộ luật thử nghiệm.',
  'Điều 123. Tội giết người\nNgười nào giết người thì bị phạt tù theo quy định.',
  'Điều 124. Tội vô ý làm chết người\nNgười nào vô ý làm chết người thì bị phạt cải tạo.\nĐiều 125. Tội đe dọa\nNgười nào đe dọa giết một người thì bị phạt.',
  'Điều 126. Tội cố ý\nHành vi giết con người một cách tàn ác;\nngười nào giết\nngười khác thì bị phạt nặng.',
  'Điều 127. Tội cướp giật tài sản\nNgười nào cướp giật tài sản của người khác thì bị phạt.\nĐiều 128. Tội giết con\nNgười nào giết con thì bị phạt.',
];

type Row = { document: { id: number }; unit?: { label: string; snippet: string } };

describe('GET /api/search with scope=titles', () => {
  let app: INestApplication;
  let penal: number;
  beforeAll(async () => {
    app = (await createTestApp()).app;
    penal = await seedDocument(app, PENAL, {
      docNumber: '100/2015/QH13',
      summary: 'Bộ luật quokka',
    });
    const indexing = app.get(IndexingService);
    indexing.enqueue(penal);
    await indexing.idle();
    await app.get(SearchIndexService).whenReady();
  });
  afterAll(() => app.close());

  const search = (q: string, scope?: string) =>
    client(app)
      .get('/api/search')
      .query({ q, ...(scope ? { scope } : {}) });
  const labels = (rows: Row[]) => rows.map((r) => r.unit?.label);

  it('finds only Articles whose title has the word', async () => {
    const all = await search('giết').expect(200);
    expect(labels(all.body.items)).toEqual(expect.arrayContaining(['Điều 125', 'Điều 126']));
    const titles = await search('giết', 'titles').expect(200);
    expect(labels(titles.body.items)).toContain('Điều 123');
    expect(labels(titles.body.items)).not.toContain('Điều 125');
    expect(labels(titles.body.items)).not.toContain('Điều 126');
  });

  it('does not widen a word that exists to a close spelling, but still corrects a typo', async () => {
    // "giật" is one letter from "giết" and occurs in a title: typing "giết" must not find it
    const exact = await search('giết', 'titles').expect(200);
    expect(labels(exact.body.items).sort()).toEqual(['Điều 123', 'Điều 128']);
    // a word that occurs nowhere is still corrected
    const typo = await search('giiết', 'titles').expect(200);
    expect(labels(typo.body.items)).toEqual(expect.arrayContaining(['Điều 123', 'Điều 128']));
  });

  it('treats scope=all like no scope', async () => {
    const a = await search('giết').expect(200);
    const b = await search('giết', 'all').expect(200);
    expect(b.body).toEqual(a.body);
  });

  it('never returns a document row: metadata is not searched', async () => {
    const all = await search('quokka').expect(200);
    expect(all.body.items.some((r: Row) => !r.unit)).toBe(true);
    const titles = await search('quokka', 'titles').expect(200);
    expect(titles.body.items).toEqual([]);
  });

  it('checks a quoted phrase against the title only', async () => {
    const inTitle = await search('"tội giết người"', 'titles').expect(200);
    expect(labels(inTitle.body.items)).toEqual(['Điều 123']);
    const inBody = await search('"giết một"', 'titles').expect(200);
    expect(inBody.body.items).toEqual([]);
  });

  it('still puts an exact "Điều N" first', async () => {
    const res = await search('Điều 124', 'titles').expect(200);
    expect(labels(res.body.items)[0]).toBe('Điều 124');
  });

  it('marks the match in the title line of the snippet', async () => {
    const res = await search('giết', 'titles').expect(200);
    expect(res.body.items[0].unit.snippet).toContain('Tội <mark>giết</mark>');
  });

  it('rejects an unknown scope', async () => {
    const res = await search('giết', 'bodies').expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});
