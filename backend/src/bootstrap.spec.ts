import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { bootstrap } from './bootstrap';
import { loadConfig } from './config/app-config';
import { findRepoRoot } from './config/find-repo-root';
import { runMigrations } from './database/migration-runner';
import { openDatabase } from './database/open-database';

const dataDir = () => join(mkdtempSync(join(tmpdir(), 'lexlens-boot-')), 'data');

describe('bootstrap', () => {
  it('listens on 127.0.0.1 only', async () => {
    const app = await bootstrap({ PORT: '38121', DATA_DIR: dataDir() });
    try {
      const addr = app.getHttpServer().address() as AddressInfo;
      expect(addr.address).toBe('127.0.0.1');
      expect(addr.port).toBe(38121);
    } finally {
      await app.close();
    }
  });

  it('rejects with a readable message when an applied migration was edited', async () => {
    const dir = dataDir();
    const config = loadConfig({ DATA_DIR: dir }, findRepoRoot(__dirname));
    const db = openDatabase(dir);
    runMigrations(db, config.migrationsDir);
    db.prepare(`UPDATE schema_migrations SET sha256 = 'changed'`).run();
    db.close();
    await expect(bootstrap({ PORT: '38122', DATA_DIR: dir })).rejects.toThrow(
      /edited after it was applied/,
    );
  });

  it('rejects with a message naming DATA_DIR when it cannot be opened', async () => {
    await expect(bootstrap({ PORT: '38123', DATA_DIR: __filename })).rejects.toThrow(/DATA_DIR/);
  });

  it('rejects an invalid variable before opening anything', async () => {
    await expect(bootstrap({ PORT: 'abc' })).rejects.toThrow(/PORT/);
  });
});
