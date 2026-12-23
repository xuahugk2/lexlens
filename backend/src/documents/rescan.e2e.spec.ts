import { mkdirSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { StorageService } from '../storage/storage.service';

const LONG =
  'Văn bản này quy định chi tiết về hoạt động kiểm tra và giám sát trên phạm vi toàn quốc cho mọi tổ chức.';

describe('POST /api/documents/rescan', () => {
  let t: TestApp;
  let root: string;
  const put = (folder: string, name: string, data: Buffer | string) => {
    mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, folder, name), data);
  };
  const rescan = () => client(t.app).post('/api/documents/rescan');
  const settle = async () => {
    await t.app.get(IndexingService).idle();
    await t.app.get(SearchIndexService).whenReady();
  };

  beforeEach(async () => {
    t = await createTestApp();
    root = join(t.config.storageDir, 'documents');
  });
  afterEach(() => t.app.close());

  it('adds a PDF copied into a type folder, flagged for metadata, and makes it searchable', async () => {
    put(
      'thong-tu',
      'Thong tu moi.pdf',
      await buildPdf([
        `Điều 1. Giám sát\n${LONG} 
Từ khóa xyloph.`,
      ]),
    );
    const res = await rescan().expect(200);
    expect(res.body.added).toHaveLength(1);
    expect(res.body.added[0]).toMatchObject({
      docNumber: 'Thong tu moi',
      needsMetadata: true,
      issuingBody: 'Chưa rõ',
      summary: 'Thong tu moi',
      effectiveDate: null,
      signer: null,
      type: { code: 'circular' },
    });
    expect(res.body.added[0].issuedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(res.body).toMatchObject({ alreadyIndexed: 0, skippedFolders: [], missingFiles: [] });
    await settle();
    const id = res.body.added[0].id as number;
    const got = await client(t.app).get(`/api/documents/${id}`).expect(200);
    expect(got.body.indexStatus).toBe('done');
    const found = await client(t.app).get('/api/search').query({ q: 'xyloph' }).expect(200);
    expect(found.body.items.map((i: { document: { id: number } }) => i.document.id)).toContain(id);
  });

  it('uses the file modification date as the placeholder issued date', async () => {
    put('luat', 'a.pdf', await buildPdf([LONG]));
    utimesSync(
      join(root, 'luat', 'a.pdf'),
      new Date('2019-03-04T10:00:00Z'),
      new Date('2019-03-04T10:00:00Z'),
    );
    const res = await rescan().expect(200);
    expect(res.body.added[0].issuedDate).toBe('2019-03-04');
  });

  it('adds nothing the second time and counts known files', async () => {
    put('luat', 'a.pdf', await buildPdf([LONG]));
    await rescan().expect(200);
    const again = await rescan().expect(200);
    expect(again.body).toMatchObject({ added: [], alreadyIndexed: 1 });
  });

  it('does not add a copy of a stored PDF under another name or folder', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    await rescan().expect(200);
    put('quyet-dinh', 'copy.pdf', pdf);
    const res = await rescan().expect(200);
    expect(res.body.added).toEqual([]);
    expect(res.body.alreadyIndexed).toBe(1);
    expect(res.body.duplicates).toEqual([
      { path: 'quyet-dinh/copy.pdf', duplicateOf: { id: expect.any(Number), docNumber: 'a' } },
    ]);
  });

  it('keeps reporting a same-content copy until it is deleted, and never reports the stored file', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    const first = await rescan().expect(200);
    expect(first.body.added).toHaveLength(1);
    expect(first.body.duplicates).toEqual([]);
    put('luat', 'a - Copy.pdf', pdf);
    const second = await rescan().expect(200);
    const third = await rescan().expect(200);
    expect(third.body.duplicates).toEqual(second.body.duplicates);
    expect(second.body.duplicates.map((d: { path: string }) => d.path)).toEqual([
      'luat/a - Copy.pdf',
    ]);
    expect(second.body.alreadyIndexed).toBe(1);
  });

  it('treats the first of two identical new files as the document and the other as its copy', async () => {
    const pdf = await buildPdf([LONG]);
    put('luat', 'a.pdf', pdf);
    put('luat', 'b.pdf', pdf);
    const res = await rescan().expect(200);
    expect(res.body.added).toHaveLength(1);
    expect(res.body.duplicates.map((d: { path: string }) => d.path)).toEqual(['luat/b.pdf']);
  });

  it('reports PDFs in a folder inside a type folder, counts what is in it, and adds none of them', async () => {
    put('luat', 'top.pdf', await buildPdf([LONG]));
    put('luat/2015', 'one.pdf', await buildPdf([LONG + ' một']));
    put('luat/2015', 'notes.txt', 'x');
    put('luat/2015/old', 'two.pdf', await buildPdf([LONG + ' hai']));
    put('quyet-dinh/empty', '.keep', '');
    const res = await rescan().expect(200);
    expect(res.body.added).toHaveLength(1);
    expect(res.body.nestedFolders).toEqual([
      { path: 'luat/2015', files: 3 },
      { path: 'quyet-dinh/empty', files: 1 },
    ]);
  });

  it('does not report a linked folder, nor folders inside a folder that matches no type', async () => {
    put('random/inner', 'x.pdf', await buildPdf([LONG]));
    mkdirSync(join(root, 'luat'), { recursive: true });
    symlinkSync(join(root, 'random'), join(root, 'luat', 'linked'), 'dir');
    const res = await rescan().expect(200);
    expect(res.body.nestedFolders).toEqual([]);
    expect(res.body.skippedFolders).toEqual(['random']);
  });

  it('skips unknown folders and ignores non-PDF files and symlinks', async () => {
    put('random', 'x.pdf', await buildPdf([LONG]));
    put('luat', 'notes.txt', 'hello');
    put('luat', 'x.pdf.bak', 'hello');
    const real = join(root, 'random', 'x.pdf');
    symlinkSync(real, join(root, 'luat', 'link.pdf'));
    const res = await rescan().expect(200);
    expect(res.body.skippedFolders).toEqual(['random']);
    expect(res.body.added).toEqual([]);
  });

  it('gives files whose names differ only by case or accents distinct numbers', async () => {
    put('luat', 'Báo cáo.pdf', await buildPdf([`${LONG} một`]));
    put('luat', 'bao cao.pdf', await buildPdf([`${LONG} hai`]));
    put('luat', 'BAO CAO.pdf', await buildPdf([`${LONG} ba`]));
    const res = await rescan().expect(200);
    const nums = res.body.added.map((d: { docNumber: string }) => d.docNumber);
    // Windows and macOS treat "bao cao.pdf" and "BAO CAO.pdf" as one file
    expect(new Set(nums).size).toBe(readdirSync(join(root, 'luat')).length);
    expect(new Set(nums).size).toBeGreaterThanOrEqual(2);
  });

  it('adds a corrupt PDF which then ends failed', async () => {
    put('luat', 'bad.pdf', Buffer.from('%PDF-1.4 not really'));
    const res = await rescan().expect(200);
    expect(res.body.added).toHaveLength(1);
    await settle();
    const got = await client(t.app).get(`/api/documents/${res.body.added[0].id}`).expect(200);
    expect(got.body.indexStatus).toBe('failed');
  });

  it('reports a stored row whose file was removed, and never deletes it', async () => {
    put('luat', 'a.pdf', await buildPdf([LONG]));
    const first = await rescan().expect(200);
    await settle();
    rmSync(join(root, 'luat', 'a.pdf'));
    const res = await rescan().expect(200);
    expect(res.body.missingFiles.map((d: { id: number }) => d.id)).toEqual([
      first.body.added[0].id,
    ]);
    await client(t.app).get(`/api/documents/${first.body.added[0].id}`).expect(200);
  });

  it('clears the flag once the user saves an edit', async () => {
    put('luat', 'a.pdf', await buildPdf([LONG]));
    const res = await rescan().expect(200);
    await settle();
    const id = res.body.added[0].id as number;
    const patched = await client(t.app)
      .patch(`/api/documents/${id}`)
      .send({ docNumber: '5/2020/QH14', issuingBody: 'Quốc hội', summary: 'Luật thử' })
      .expect(200);
    expect(patched.body.needsMetadata).toBe(false);
  });

  it('serves a rescanned PDF whose file name has Vietnamese letters', async () => {
    put('luat', 'Luật hình sự.pdf', await buildPdf([LONG]));
    const res = await rescan().expect(200);
    const id = res.body.added[0].id as number;
    const file = await client(t.app).get(`/api/documents/${id}/file`).expect(200);
    expect(file.headers['content-disposition']).toContain("filename*=UTF-8''Lu%E1%BA%ADt");
  });

  it('skips a file it cannot read, reports it, and still adds the others', async () => {
    put('luat', 'bad.pdf', await buildPdf([LONG]));
    put('luat', 'good.pdf', await buildPdf([`${LONG} khác`]));
    const storage = t.app.get(StorageService);
    const real = storage.resolve.bind(storage);
    jest
      .spyOn(storage, 'resolve')
      .mockImplementation((rel: string) =>
        rel.endsWith('bad.pdf') ? real('luat/gone.pdf') : real(rel),
      );
    const res = await rescan().expect(200);
    expect(res.body.added.map((d: { docNumber: string }) => d.docNumber)).toEqual(['good']);
    expect(res.body.skippedFiles).toEqual(['luat/bad.pdf']);
  });
});
