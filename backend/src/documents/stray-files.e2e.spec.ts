import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';

const LONG =
  'Văn bản này quy định chi tiết về hoạt động kiểm tra và giám sát trên phạm vi toàn quốc cho mọi tổ chức.';

describe('POST /api/documents/rescan/delete', () => {
  let t: TestApp;
  let root: string;
  const put = (folder: string, name: string, data: Buffer | string) => {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, name), data);
  };
  const has = (rel: string) => existsSync(join(root, rel));
  const rescan = async () => {
    const res = await client(t.app).post('/api/documents/rescan').expect(200);
    await t.app.get(IndexingService).idle();
    await t.app.get(SearchIndexService).whenReady();
    return res.body;
  };
  const del = (paths: unknown) =>
    client(t.app).post('/api/documents/rescan/delete').send({ paths });

  beforeEach(async () => {
    t = await createTestApp();
    root = join(t.config.storageDir, 'documents');
  });
  afterEach(() => t.app.close());

  it('deletes a same-content copy and keeps the stored document and its file', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    const before = await rescan();
    put('luat', 'a - Copy.pdf', pdf);
    await rescan();
    const res = await del(['luat/a - Copy.pdf']).expect(200);
    expect(res.body).toEqual({ deleted: ['luat/a - Copy.pdf'], failed: [] });
    expect(has('luat/a - Copy.pdf')).toBe(false);
    expect(has('luat/a.pdf')).toBe(true);
    await client(t.app).get(`/api/documents/${before.added[0].id}/file`).expect(200);
    expect((await rescan()).duplicates).toEqual([]);
  });

  it('deletes a folder inside a type folder: its files first, then the folder, at any depth', async () => {
    put('luat/2015', 'one.pdf', await buildPdf([LONG]));
    put('luat/2015', 'notes.txt', 'x');
    put('luat/2015/old/older', 'two.pdf', await buildPdf([LONG + ' hai']));
    put('luat', 'top.pdf', await buildPdf([LONG + ' top']));
    await rescan();
    const res = await del(['luat/2015']).expect(200);
    expect(res.body).toEqual({ deleted: ['luat/2015'], failed: [] });
    expect(has('luat/2015')).toBe(false);
    expect(has('luat')).toBe(true);
    expect(has('luat/top.pdf')).toBe(true);
    expect((await rescan()).nestedFolders).toEqual([]);
  });

  it('removes only the link when a folder holds a symbolic link, never what it points to', async () => {
    put('random', 'keep.pdf', await buildPdf([LONG]));
    put('luat/sub', 'x.pdf', await buildPdf([LONG + ' x']));
    symlinkSync(join(root, 'random'), join(root, 'luat', 'sub', 'link'), 'dir');
    await del(['luat/sub']).expect(200);
    expect(has('luat/sub')).toBe(false);
    expect(has('random/keep.pdf')).toBe(true);
  });

  it('refuses anything that is not a copy or a nested folder, and deletes nothing for it', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    put('luat', 'unique.pdf', await buildPdf([LONG + ' riêng']));
    put('random', 'x.pdf', pdf);
    put('luat/sub', 'y.pdf', pdf);
    await rescan();
    const bad = [
      'luat/a.pdf', // the stored file itself
      'luat/unique.pdf', // not a copy of anything
      'luat', // a type folder
      'random/x.pdf', // folder without a type
      'luat/sub/y.pdf', // a file deeper than one folder is only deleted with its folder
      '../x', // leaves storage
      '/etc/passwd',
      'luat/../luat/a.pdf',
      'luat/missing.pdf',
      '',
    ];
    const res = await del(bad).expect(200);
    expect(res.body.deleted).toEqual([]);
    expect(res.body.failed.map((f: { path: string }) => f.path)).toEqual(bad);
    for (const f of res.body.failed) expect(f.message.length).toBeGreaterThan(10);
    for (const rel of ['luat/a.pdf', 'luat/unique.pdf', 'random/x.pdf', 'luat/sub/y.pdf']) {
      expect(has(rel)).toBe(true);
    }
  });

  it('refuses a folder that holds the file of a stored document', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat/sub', 'x.pdf', pdf);
    await rescan();
    t.app.get(IndexingService); // a stored row pointing inside the folder
    const repo = t.app.get((await import('./documents.repository')).DocumentsRepository);
    repo.insert({
      typeId: repo.types().find((x) => x.folder === 'luat')!.id,
      docNumber: 'inside',
      issuedDate: '2020-01-01',
      effectiveDate: null,
      issuingBody: 'X',
      signer: null,
      summary: 's',
      fileName: 'x.pdf',
      filePath: 'luat/sub/x.pdf',
      sha256: 'f'.repeat(64),
      needsMetadata: false,
    });
    const res = await del(['luat/sub']).expect(200);
    expect(res.body.failed).toHaveLength(1);
    expect(has('luat/sub/x.pdf')).toBe(true);
  });

  it('deletes what it can and reports the rest', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    put('luat', 'b.pdf', pdf);
    put('luat/sub', 'c.pdf', await buildPdf([LONG + ' c']));
    await rescan();
    const res = await del(['luat/b.pdf', 'luat/nope.pdf', 'luat/sub']).expect(200);
    expect(res.body.deleted).toEqual(['luat/b.pdf', 'luat/sub']);
    expect(res.body.failed).toEqual([{ path: 'luat/nope.pdf', message: expect.any(String) }]);
  });

  it('rejects a body without a list of paths', async () => {
    for (const body of [undefined, 'x', [], Array(501).fill('luat/a.pdf'), [5]]) {
      const res = await del(body).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });
});
