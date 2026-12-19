import { get } from 'node:http';
import { readdirSync } from 'node:fs';
import { unlinkSync } from 'node:fs';
import { DocumentsRepository } from './documents.repository';
import { StorageService } from '../storage/storage.service';
import { buildPdf } from '../test-support/pdf-builder';
import { seedDocument } from '../test-support/seed';
import { TestApp, client, createTestApp } from '../test-support/test-app';

function binary(t: TestApp, id: number, range?: string) {
  let req = client(t.app)
    .get(`/api/documents/${id}/file`)
    .buffer(true)
    .parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
  if (range) req = req.set('Range', range);
  return req;
}

describe('GET /api/documents/:id/file', () => {
  let t: TestApp;
  let id: number;
  let bytes: Buffer;
  beforeAll(async () => {
    t = await createTestApp();
    bytes = await buildPdf(['Điều 1. A\nnội dung thử nghiệm phát tệp']);
    id = await seedDocument(t.app, bytes);
  });
  afterAll(() => t.app.close());

  it('sends the whole file inline as application/pdf', async () => {
    const res = await binary(t, id).expect(200);
    expect(res.headers['content-type']).toMatch(/^application\/pdf/);
    expect(res.headers['content-disposition']).toMatch(
      /^inline; filename="[^"]+"; filename\*=UTF-8''[^ ]+$/,
    );
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-length']).toBe(String(bytes.length));
    expect(res.body).toEqual(bytes);
  });

  it('serves a start-end range with 206', async () => {
    const res = await binary(t, id, 'bytes=0-9').expect(206);
    expect(res.body).toEqual(bytes.subarray(0, 10));
    expect(res.headers['content-range']).toBe(`bytes 0-9/${bytes.length}`);
  });

  it('serves a suffix range and an open-ended range', async () => {
    const last = await binary(t, id, 'bytes=-5').expect(206);
    expect(last.body).toEqual(bytes.subarray(bytes.length - 5));
    const from = await binary(t, id, 'bytes=5-').expect(206);
    expect(from.body).toEqual(bytes.subarray(5));
    expect(from.headers['content-range']).toBe(`bytes 5-${bytes.length - 1}/${bytes.length}`);
  });

  it('clamps an end past the file size', async () => {
    const res = await binary(t, id, `bytes=0-${bytes.length + 500}`).expect(206);
    expect(res.body).toEqual(bytes);
  });

  it('answers 416 for an unsatisfiable range', async () => {
    const res = await client(t.app)
      .get(`/api/documents/${id}/file`)
      .set('Range', 'bytes=99999999-')
      .expect(416);
    expect(res.headers['content-range']).toBe(`bytes */${bytes.length}`);
  });

  it('ignores a malformed or multi-part Range and sends 200', async () => {
    await binary(t, id, 'bytes=abc').expect(200);
    await binary(t, id, 'bytes=0-1,4-5').expect(200);
    await binary(t, id, 'items=0-1').expect(200);
  });

  it('returns NOT_FOUND for an unknown document', async () => {
    const res = await client(t.app).get('/api/documents/987654/file').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('returns FILE_MISSING when the file is gone from disk', async () => {
    const gone = await seedDocument(t.app, bytes);
    const rel = t.app.get(DocumentsRepository).findById(gone)!.file_path;
    unlinkSync(t.app.get(StorageService).resolve(rel));
    const res = await client(t.app).get(`/api/documents/${gone}/file`).expect(404);
    expect(res.body.code).toBe('FILE_MISSING');
    expect(res.body.message).toBe('The PDF file is missing from storage. Run Rescan storage.');
  });

  (process.platform === 'linux' ? it : it.skip)(
    'closes the file when the client aborts',
    async () => {
      const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(16 * 1024 * 1024, 65)]);
      const bigId = await seedDocument(t.app, big);
      await t.app.listen(0, '127.0.0.1');
      const port = (t.app.getHttpServer().address() as { port: number }).port;
      const fds = () => readdirSync('/proc/self/fd').length as number;
      const before = fds();

      await Promise.all(
        Array.from(
          { length: 20 },
          () =>
            new Promise<void>((resolve) => {
              const req = get(
                {
                  host: '127.0.0.1',
                  port,
                  path: `/api/documents/${bigId}/file`,
                  headers: { Host: 'localhost:3000', Range: 'bytes=0-' },
                },
                (res: import('node:http').IncomingMessage) => {
                  res.pause();
                  setTimeout(() => {
                    req.destroy();
                    resolve();
                  }, 150);
                },
              );
              req.on('error', () => resolve());
            }),
        ),
      );
      await new Promise((r) => setTimeout(r, 500));
      expect(fds() - before).toBeLessThan(5);
    },
  );
});
