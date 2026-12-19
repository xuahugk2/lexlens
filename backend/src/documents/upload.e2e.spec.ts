import type { INestApplication } from '@nestjs/common';
import { existsSync, readdirSync } from 'node:fs';
import { join, sep } from 'node:path';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { DocumentsRepository } from './documents.repository';

const FIELDS = {
  typeId: '2',
  docNumber: '71/2026/NĐ-CP',
  issuedDate: '2026-11-19',
  issuingBody: 'Chính phủ',
  summary: 'Quy định thử nghiệm',
};
const PAGES = [
  'Điều 1. Phạm vi\nVăn bản này quy định về phạm vi điều chỉnh của hoạt động thử nghiệm tải lên.',
  'Điều 2. Đối tượng\nĐối tượng áp dụng là mọi tổ chức.\nĐiều 3. Hiệu lực\nCó hiệu lực kể từ ngày ký ban hành.',
];

function upload(
  app: INestApplication,
  file: Buffer | null,
  fields: Record<string, string> = FIELDS,
  opts: { filename?: string; contentType?: string } = {},
) {
  let req = client(app).post('/api/documents');
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  if (file) {
    req = req.attach('file', file, {
      filename: opts.filename ?? 'x.pdf',
      contentType: opts.contentType ?? 'application/pdf',
    });
  }
  return req;
}

const filesUnder = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name))
    : [];

describe('POST /api/documents', () => {
  let t: TestApp;
  let pdf: Buffer;
  beforeAll(async () => {
    pdf = await buildPdf(PAGES);
  });
  beforeEach(async () => {
    t = await createTestApp();
  });
  afterEach(() => t.app.close());

  it('stores a PDF in the folder of its type and indexes it', async () => {
    const res = await upload(t.app, pdf).expect(201);
    expect(res.body).toMatchObject({
      docNumber: '71/2026/NĐ-CP',
      indexStatus: 'pending',
      needsMetadata: false,
      effectiveDate: null,
      signer: null,
      type: { code: 'decree' },
    });
    const id = res.body.id as number;
    const stored = filesUnder(join(t.config.storageDir, 'documents'));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toContain(join('documents', 'nghi-dinh'));
    expect(stored[0]).toMatch(/nghi-dinh[\\/]\d+_71-2026-nd-cp\.pdf$/);

    const got = await client(t.app).get(`/api/documents/${id}`).expect(200);
    expect(got.body.id).toBe(id);

    await t.app.get(IndexingService).idle();
    const done = await client(t.app).get(`/api/documents/${id}`).expect(200);
    expect(done.body).toMatchObject({ indexStatus: 'done', pageCount: 2 });
    expect(t.app.get(DocumentsRepository).sectionsOf(id).length).toBeGreaterThan(0);

    const found = await client(t.app).get('/api/search').query({ q: 'pham vi' }).expect(200);
    expect(found.body.items.length).toBeGreaterThan(0);
  });

  it('makes the document findable by metadata right after the upload', async () => {
    await upload(t.app, pdf).expect(201);
    const found = await client(t.app).get('/api/search').query({ q: 'thu nghiem' }).expect(200);
    expect(found.body.items.length).toBeGreaterThan(0);
    await t.app.get(SearchIndexService).whenReady();
  });

  it.each([
    ['a .txt file', Buffer.from('hello'), 'a.txt', 'text/plain'],
    ['text named .pdf', Buffer.from('not a pdf at all'), 'a.pdf', 'application/pdf'],
    ['a PDF with the wrong MIME type', Buffer.from('%PDF-1.4\nx'), 'a.pdf', 'text/plain'],
  ])('rejects %s with NOT_A_PDF', async (_name, data, filename, contentType) => {
    const res = await upload(t.app, data, FIELDS, { filename, contentType }).expect(415);
    expect(res.body.code).toBe('NOT_A_PDF');
    expect(filesUnder(join(t.config.storageDir, 'documents'))).toHaveLength(0);
    expect(t.app.get(DocumentsRepository).allDocuments()).toHaveLength(0);
  });

  it('rejects a missing file', async () => {
    const res = await upload(t.app, null).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.details[0].field).toBe('file');
  });

  it('rejects a file over the size limit with FILE_TOO_LARGE', async () => {
    const small = await createTestApp({ maxUploadBytes: 1000 });
    try {
      const res = await upload(small.app, pdf).expect(413);
      expect(res.body.code).toBe('FILE_TOO_LARGE');
    } finally {
      await small.app.close();
    }
  });

  it('rejects the same PDF twice with DUPLICATE_FILE', async () => {
    const first = await upload(t.app, pdf).expect(201);
    const res = await upload(t.app, pdf, { ...FIELDS, docNumber: 'khac/2026' }).expect(409);
    expect(res.body.code).toBe('DUPLICATE_FILE');
    expect(res.body.details).toEqual({ existingDocumentId: first.body.id });
  });

  it('rejects the same type and number with DUPLICATE_NUMBER, accepts another type', async () => {
    const first = await upload(t.app, pdf).expect(201);
    const other = await buildPdf([...PAGES, 'Trang ba có thêm nội dung khác biệt']);
    const dup = await upload(t.app, other).expect(409);
    expect(dup.body.code).toBe('DUPLICATE_NUMBER');
    expect(dup.body.details).toEqual({ existingDocumentId: first.body.id });
    await upload(t.app, other, { ...FIELDS, typeId: '1' }).expect(201);
  });

  it('lists every invalid field', async () => {
    const res = await upload(t.app, pdf, {
      typeId: '999',
      issuedDate: '31-12-2026',
      issuingBody: 'x',
      summary: 'x',
    }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const fields = res.body.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['docNumber', 'issuedDate']));
    const typeRes = await upload(t.app, pdf, { ...FIELDS, typeId: '999' }).expect(400);
    expect(typeRes.body.details.map((d: { field: string }) => d.field)).toContain('typeId');
  });

  it('rejects an impossible calendar date and normalizes empty optional fields', async () => {
    await upload(t.app, pdf, { ...FIELDS, issuedDate: '2026-02-30' }).expect(400);
    const res = await upload(t.app, pdf, { ...FIELDS, effectiveDate: '', signer: '' }).expect(201);
    expect(res.body.effectiveDate).toBeNull();
    expect(res.body.signer).toBeNull();
  });

  it.each(['../../evil.pdf', 'Bộ luật.pdf', '..\\..\\evil.pdf'])(
    'never lets the client file name %j reach the disk',
    async (filename) => {
      const res = await upload(t.app, pdf, { ...FIELDS, typeId: '1' }, { filename }).expect(201);
      const stored = filesUnder(t.config.storageDir);
      expect(stored).toHaveLength(1);
      expect(stored[0].startsWith(join(t.config.storageDir, 'documents') + sep)).toBe(true);
      expect(stored[0]).toMatch(/luat[\\/]\d+_[a-z0-9-]+\.pdf$/);
      expect(res.body.id).toBeGreaterThan(0);
    },
  );

  it('ends a text-less PDF as need_ocr and a corrupt one as failed', async () => {
    const blank = await buildPdf(['', '']);
    const a = await upload(t.app, blank, { ...FIELDS, docNumber: 'A/1' }).expect(201);
    const b = await upload(t.app, Buffer.from('%PDF-1.4\ngarbage garbage'), {
      ...FIELDS,
      docNumber: 'B/1',
    }).expect(201);
    await t.app.get(IndexingService).idle();
    const ra = await client(t.app).get(`/api/documents/${a.body.id}`).expect(200);
    const rb = await client(t.app).get(`/api/documents/${b.body.id}`).expect(200);
    expect(ra.body.indexStatus).toBe('need_ocr');
    expect(rb.body).toMatchObject({
      indexStatus: 'failed',
      indexError: 'The PDF is corrupt and cannot be read.',
    });
  });
});
