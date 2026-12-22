import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seedDocument } from '../test-support/seed';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { BackupService } from './backup.service';

describe('POST /api/backup', () => {
  let t: TestApp;
  let target: string;
  const spawned: string[][] = [];

  beforeEach(async () => {
    t = await createTestApp();
    await seedDocument(t.app, ['Điều 1. Một\nNội dung một.']);
    target = mkdtempSync(join(tmpdir(), 'lexlens-backup-api-'));
    spawned.length = 0;
    const svc = t.app.get(BackupService);
    svc.runtime.platform = 'win32';
    svc.runtime.spawn = ((_c: string, args: string[]) => {
      spawned.push(args);
      const ch = new EventEmitter();
      setImmediate(() => ch.emit('exit', 1));
      return ch;
    }) as never;
  });
  afterEach(() => t.app.close());

  it('copies the data into a new folder and says what it copied', async () => {
    const res = await client(t.app).post('/api/backup').send({ folder: target }).expect(201);
    expect(res.body.documents).toBe(1);
    expect(res.body.files).toBe(1);
    expect(res.body.bytes).toBeGreaterThan(0);
    expect(res.body.folder.startsWith(target)).toBe(true);
    expect(existsSync(join(res.body.folder, 'lexlens.db'))).toBe(true);
  });

  it('accepts a path pasted with quotes and spaces around it', async () => {
    const res = await client(t.app)
      .post('/api/backup')
      .send({ folder: `  "${target}" ` })
      .expect(201);
    expect(res.body.folder.startsWith(target)).toBe(true);
  });

  it('answers BACKUP_FAILED with a message for a missing folder', async () => {
    const res = await client(t.app)
      .post('/api/backup')
      .send({ folder: join(target, 'nope') })
      .expect(400);
    expect(res.body.code).toBe('BACKUP_FAILED');
    expect(res.body.message).toContain('does not exist');
  });

  it('answers BACKUP_FAILED for a folder inside the data folder', async () => {
    const res = await client(t.app)
      .post('/api/backup')
      .send({ folder: t.config.dataDir })
      .expect(400);
    expect(res.body.code).toBe('BACKUP_FAILED');
  });

  it('rejects a missing or empty folder', async () => {
    for (const body of [{}, { folder: '   ' }, { folder: 5 }]) {
      const res = await client(t.app).post('/api/backup').send(body).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
  });

  describe('POST /api/backup/reveal', () => {
    it('opens the folder of the last backup in Explorer', async () => {
      const done = await client(t.app).post('/api/backup').send({ folder: target }).expect(201);
      await client(t.app).post('/api/backup/reveal').expect(204);
      expect(spawned).toEqual([[done.body.folder]]);
    });

    it('answers 404 before any backup was made, and ignores a path in the body', async () => {
      await client(t.app).post('/api/backup/reveal').send({ folder: 'C:\\' }).expect(404);
      expect(spawned).toHaveLength(0);
    });

    it('answers 501 off Windows', async () => {
      await client(t.app).post('/api/backup').send({ folder: target }).expect(201);
      t.app.get(BackupService).runtime.platform = 'linux';
      const res = await client(t.app).post('/api/backup/reveal').expect(501);
      expect(res.body.code).toBe('REVEAL_UNSUPPORTED');
    });
  });
});
