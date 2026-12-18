import { unlinkSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { DocumentsRepository } from './documents.repository';
import { RevealService } from './reveal.service';
import { StorageService } from '../storage/storage.service';
import { buildPdf } from '../test-support/pdf-builder';
import { seedDocument } from '../test-support/seed';
import { TestApp, client, createTestApp } from '../test-support/test-app';

describe('POST /api/documents/:id/reveal', () => {
  let t: TestApp;
  let id: number;
  const spawned: string[][] = [];
  beforeAll(async () => {
    t = await createTestApp();
    id = await seedDocument(t.app, await buildPdf(['Điều 1. A\nnội dung']));
    const svc = t.app.get(RevealService);
    svc.runtime.platform = 'win32';
    svc.runtime.spawn = ((_c: string, args: string[]) => {
      spawned.push(args);
      const ch = new EventEmitter();
      setImmediate(() => ch.emit('exit', 1));
      return ch;
    }) as never;
  });
  afterAll(() => t.app.close());
  beforeEach(() => {
    spawned.length = 0;
  });

  it('answers 204 and selects the stored file', async () => {
    await client(t.app).post(`/api/documents/${id}/reveal`).expect(204);
    const rel = t.app.get(DocumentsRepository).findById(id)!.file_path;
    expect(spawned).toEqual([['/select,', t.app.get(StorageService).resolve(rel)]]);
  });

  it('ignores a path in the body', async () => {
    await client(t.app)
      .post(`/api/documents/${id}/reveal`)
      .send({ path: '../../etc/passwd' })
      .expect(204);
    expect(spawned[0][1]).not.toContain('passwd');
  });

  it('rejects a non-numeric id and an unknown id', async () => {
    const bad = await client(t.app).post('/api/documents/abc/reveal').expect(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    const none = await client(t.app).post('/api/documents/987654/reveal').expect(404);
    expect(none.body.code).toBe('NOT_FOUND');
    expect(spawned).toHaveLength(0);
  });

  it('answers FILE_MISSING when the file is gone', async () => {
    const gone = await seedDocument(t.app, await buildPdf(['Điều 2. B\nkhác']));
    const rel = t.app.get(DocumentsRepository).findById(gone)!.file_path;
    unlinkSync(t.app.get(StorageService).resolve(rel));
    const res = await client(t.app).post(`/api/documents/${gone}/reveal`).expect(404);
    expect(res.body.code).toBe('FILE_MISSING');
    expect(spawned).toHaveLength(0);
  });

  it('answers 501 off Windows', async () => {
    const svc = t.app.get(RevealService);
    svc.runtime.platform = 'linux';
    const res = await client(t.app).post(`/api/documents/${id}/reveal`).expect(501);
    expect(res.body.code).toBe('REVEAL_UNSUPPORTED');
    svc.runtime.platform = 'win32';
  });

  it('refuses a foreign Host', async () => {
    const res = await client(t.app).post(`/api/documents/${id}/reveal`).set('Host', 'evil.example').expect(403);
    expect(res.body.code).toBe('FOREIGN_ORIGIN');
  });
});
