import type { INestApplication } from '@nestjs/common';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';

const HEADER = [
  'BỘ CÔNG THƯƠNG',
  'Số: 71/2026/TT-BCT',
  'Hà Nội, ngày 19 tháng 11 năm 2026',
  'THÔNG TƯ',
  'Quy định về hoạt động logistics',
  'Điều 1. Phạm vi điều chỉnh',
  'Thông tư này quy định chi tiết về hoạt động logistics trên toàn quốc.',
].join('\n');

const post = (
  app: INestApplication,
  file: Buffer | null,
  filename = 'x.pdf',
  type = 'application/pdf',
) => {
  const req = client(app).post('/api/documents/suggestion');
  return file ? req.attach('file', file, { filename, contentType: type }) : req;
};

describe('document suggestions', () => {
  let t: TestApp;
  let circular: Buffer;
  beforeAll(async () => {
    circular = await buildPdf([HEADER, 'Trang hai.']);
  });
  beforeEach(async () => {
    t = await createTestApp();
  });
  afterEach(() => t.app.close());

  it('suggests from the first page and reports no duplicate', async () => {
    const res = await post(t.app, circular).expect(200);
    expect(res.body).toMatchObject({
      docNumber: '71/2026/TT-BCT',
      typeCode: 'circular',
      issuedDate: '2026-11-19',
      issuingBody: 'Bộ Công Thương',
    });
    expect(res.body.duplicateOf).toBeUndefined();
  });

  it('stores nothing', async () => {
    await post(t.app, circular).expect(200);
    const dir = join(t.config.storageDir, 'documents');
    const files = existsSync(dir) ? readdirSync(dir, { recursive: true }) : [];
    expect(files.filter((f) => String(f).endsWith('.pdf'))).toEqual([]);
  });

  it('reports the stored document when the same PDF is already there', async () => {
    const up = await client(t.app)
      .post('/api/documents')
      .field('typeId', '3')
      .field('docNumber', '71/2026/TT-BCT')
      .field('issuedDate', '2026-11-19')
      .field('issuingBody', 'Bộ Công Thương')
      .field('summary', 'x')
      .attach('file', circular, { filename: 'a.pdf', contentType: 'application/pdf' })
      .expect(201);
    const res = await post(t.app, circular, 'other-name.pdf').expect(200);
    expect(res.body.duplicateOf).toMatchObject({ id: up.body.id, docNumber: '71/2026/TT-BCT' });
  });

  it('answers 200 with nothing for text-less, corrupt and unrecognisable PDFs', async () => {
    const blank = await buildPdf(['', '']);
    const unrelated = await buildPdf(['lorem ipsum dolor sit amet']);
    const corrupt = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from('garbage '.repeat(50))]);
    const locked = await buildPdf(['Số: 1/2020/TT-BYT'], { password: 'secret' });
    for (const f of [blank, unrelated, corrupt, locked]) {
      const res = await post(t.app, f).expect(200);
      expect(res.body).toEqual({});
    }
  });

  it('rejects a non-PDF and a missing file', async () => {
    const res = await post(t.app, Buffer.from('hello'), 'a.pdf').expect(415);
    expect(res.body.code).toBe('NOT_A_PDF');
    await post(t.app, null).expect(400);
  });

  it('suggests for a stored document', async () => {
    const up = await client(t.app)
      .post('/api/documents')
      .field('typeId', '3')
      .field('docNumber', 'placeholder')
      .field('issuedDate', '2020-01-01')
      .field('issuingBody', 'Chưa rõ')
      .field('summary', 'x')
      .attach('file', circular, { filename: 'a.pdf', contentType: 'application/pdf' })
      .expect(201);
    const res = await client(t.app)
      .get(`/api/documents/${up.body.id}/metadata-suggestion`)
      .expect(200);
    expect(res.body).toMatchObject({ docNumber: '71/2026/TT-BCT', typeCode: 'circular' });
    expect(res.body.duplicateOf).toBeUndefined();
  });

  it('404s for an unknown id and FILE_MISSING when the PDF is gone', async () => {
    await client(t.app).get('/api/documents/9999/metadata-suggestion').expect(404);
    const up = await client(t.app)
      .post('/api/documents')
      .field('typeId', '3')
      .field('docNumber', 'gone')
      .field('issuedDate', '2020-01-01')
      .field('issuingBody', 'x')
      .field('summary', 'x')
      .attach('file', circular, { filename: 'a.pdf', contentType: 'application/pdf' })
      .expect(201);
    const abs = join(t.config.storageDir, 'documents');
    const file = (readdirSync(abs, { recursive: true }) as string[]).find((f) =>
      f.endsWith('.pdf'),
    );
    rmSync(join(abs, file as string));
    const res = await client(t.app)
      .get(`/api/documents/${up.body.id}/metadata-suggestion`)
      .expect(404);
    expect(res.body.code).toBe('FILE_MISSING');
  });
});
