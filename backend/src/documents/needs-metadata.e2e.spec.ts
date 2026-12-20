import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';

describe('GET /api/documents/needs-metadata', () => {
  let t: TestApp;
  afterEach(() => t.app.close());

  const upload = async (docNumber: string) =>
    client(t.app)
      .post('/api/documents')
      .field('typeId', '1')
      .field('docNumber', docNumber)
      .field('issuedDate', '2015-11-27')
      .field('issuingBody', 'Quốc hội')
      .field('summary', 'Bộ luật Hình sự')
      .attach('file', await buildPdf([`Điều 1. ${docNumber}\nNội dung của ${docNumber}.`]), {
        filename: `${docNumber.replace('/', '-')}.pdf`,
        contentType: 'application/pdf',
      })
      .expect(201);

  const dropFiles = async (names: string[]) => {
    const dir = join(t.config.storageDir, 'documents', 'thong-tu');
    mkdirSync(dir, { recursive: true });
    for (const n of names) writeFileSync(join(dir, `${n}.pdf`), await buildPdf([`Điều 1. ${n}`]));
    await client(t.app).post('/api/documents/rescan').expect(200);
    await t.app.get(IndexingService).idle();
    await t.app.get(SearchIndexService).whenReady();
  };

  it('is empty when every document has its details', async () => {
    t = await createTestApp();
    await upload('100/2015/QH13');
    const res = await client(t.app).get('/api/documents/needs-metadata').expect(200);
    expect(res.body).toEqual([]);
  });

  it('lists flagged documents by id and drops one once its details are saved', async () => {
    t = await createTestApp();
    await upload('100/2015/QH13');
    await dropFiles(['b-file', 'a-file']);
    const list = await client(t.app).get('/api/documents/needs-metadata').expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.every((d: { needsMetadata: boolean }) => d.needsMetadata)).toBe(true);
    const ids = list.body.map((d: { id: number }) => d.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));

    await client(t.app)
      .patch(`/api/documents/${ids[0]}`)
      .send({ docNumber: '01/2020/TT-BCA' })
      .expect(200);
    const after = await client(t.app).get('/api/documents/needs-metadata').expect(200);
    expect(after.body.map((d: { id: number }) => d.id)).toEqual([ids[1]]);
  });
});
