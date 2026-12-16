import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { StorageService } from '../storage/storage.service';
import { seedDocument } from '../test-support/seed';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { DocumentsRepository } from './documents.repository';

const PAGES = [
  'Điều 1. Phạm vi\nVăn bản này quy định về phạm vi điều chỉnh của hoạt động thử nghiệm sửa xóa.',
  'Điều 2. Đối tượng\nĐối tượng áp dụng là mọi tổ chức.\nĐiều 3. Hiệu lực\nCó hiệu lực kể từ ngày ký ban hành.',
];

describe('PATCH and DELETE /api/documents/:id', () => {
  let t: TestApp;
  let repo: DocumentsRepository;
  let storage: StorageService;
  let search: SearchIndexService;
  let indexing: IndexingService;
  beforeEach(async () => {
    t = await createTestApp();
    repo = t.app.get(DocumentsRepository);
    storage = t.app.get(StorageService);
    search = t.app.get(SearchIndexService);
    indexing = t.app.get(IndexingService);
    await search.whenReady();
  });
  afterEach(() => t.app.close());

  async function indexed(over = {}): Promise<number> {
    const id = await seedDocument(t.app, PAGES, { docNumber: '11/2026/QH16', ...over });
    indexing.enqueue(id);
    await indexing.idle();
    return id;
  }
  const patch = (id: number, body: object) =>
    client(t.app).patch(`/api/documents/${id}`).send(body);

  it('edits metadata without touching the file', async () => {
    const id = await indexed();
    const before = repo.findById(id)!.file_path;
    const res = await patch(id, { summary: 'Tóm tắt mới về xylophone' }).expect(200);
    expect(res.body.summary).toBe('Tóm tắt mới về xylophone');
    expect(repo.findById(id)!.file_path).toBe(before);
    expect(search.searchTerms(['xylophone']).length).toBeGreaterThan(0);
  });

  it('moves and renames the file when type and number change', async () => {
    const id = await indexed();
    const oldPath = repo.findById(id)!.file_path;
    const res = await patch(id, { typeId: 3, docNumber: '99/2027/TT-BCT' }).expect(200);
    expect(res.body.type.code).toBe('circular');
    const row = repo.findById(id)!;
    expect(row.file_path).toBe(`thong-tu/${id}_99-2027-tt-bct.pdf`);
    expect(await storage.exists(oldPath)).toBe(false);
    expect(await storage.exists(row.file_path)).toBe(true);
    expect(search.searchTerms(['11', '2026'])).toEqual([]);
    expect(search.searchTerms(['99', '2027']).length).toBeGreaterThan(0);
  });

  it('moves the file back when the database update fails', async () => {
    const id = await indexed();
    const oldPath = repo.findById(id)!.file_path;
    jest.spyOn(repo, 'update').mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const res = await patch(id, { typeId: 3 }).expect(500);
    expect(res.body.message).toBe('Unexpected server error.');
    expect(await storage.exists(oldPath)).toBe(true);
    expect(repo.findById(id)!.file_path).toBe(oldPath);
    jest.restoreAllMocks();
  });

  it('rejects a duplicate number but accepts the document own number', async () => {
    const a = await indexed({ docNumber: 'A/1' });
    await indexed({ docNumber: 'B/1' });
    const res = await patch(a, { docNumber: 'B/1' }).expect(409);
    expect(res.body).toMatchObject({ code: 'DUPLICATE_NUMBER' });
    await patch(a, { docNumber: 'A/1', summary: 'cùng số' }).expect(200);
  });

  it('validates provided fields and clears needsMetadata', async () => {
    const id = await indexed({ needsMetadata: true });
    const bad = await patch(id, { issuedDate: '2026-13-40', typeId: 999 }).expect(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    expect(bad.body.details.map((d: { field: string }) => d.field)).toContain('issuedDate');
    const typeBad = await patch(id, { typeId: 999 }).expect(400);
    expect(typeBad.body.details[0].field).toBe('typeId');
    expect(repo.findById(id)!.needs_metadata).toBe(1);
    const ok = await patch(id, {}).expect(200);
    expect(ok.body.needsMetadata).toBe(false);
    await patch(id, { effectiveDate: null, signer: '' }).expect(200);
    await patch(id, { docNumber: '' }).expect(400);
    await patch(404404, { summary: 'x' }).expect(404);
  });

  it('delete removes the file, rows, sections and index entries', async () => {
    const id = await indexed();
    const rel = repo.findById(id)!.file_path;
    await client(t.app).delete(`/api/documents/${id}`).expect(204);
    await client(t.app).get(`/api/documents/${id}`).expect(404);
    expect(await storage.exists(rel)).toBe(false);
    expect(repo.sectionsOf(id)).toHaveLength(0);
    expect(search.searchTerms(['pham', 'vi'])).toEqual([]);
    await client(t.app).delete(`/api/documents/${id}`).expect(404);
  });

  it('delete while indexing is queued leaves nothing behind', async () => {
    const id = await seedDocument(t.app, PAGES);
    const rel = repo.findById(id)!.file_path;
    indexing.enqueue(id);
    await client(t.app).delete(`/api/documents/${id}`).expect(204);
    await indexing.idle();
    expect(repo.findById(id)).toBeUndefined();
    expect(repo.sectionsOf(id)).toHaveLength(0);
    expect(await storage.exists(rel)).toBe(false);
    expect(search.searchTerms(['pham', 'vi'])).toEqual([]);
  });
});
