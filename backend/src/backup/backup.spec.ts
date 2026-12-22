import type { INestApplication } from '@nestjs/common';
import BetterSqlite3 from 'better-sqlite3';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppConfig } from '../config/app-config';
import { seedDocument } from '../test-support/seed';
import { createTestApp } from '../test-support/test-app';
import { BackupError, runBackup } from './backup';

describe('runBackup', () => {
  let app: INestApplication;
  let config: AppConfig;
  let target: string;
  const NOW = new Date(2026, 11, 22, 5, 30, 7);

  beforeEach(async () => {
    ({ app, config } = await createTestApp());
    await seedDocument(app, ['Điều 1. Một\nNội dung một.']);
    await seedDocument(app, ['Điều 1. Hai\nNội dung hai.']);
    target = mkdtempSync(join(tmpdir(), 'lexlens-backup-target-'));
  });
  afterEach(() => app.close());

  it('copies the database and every PDF into a new dated folder while the app is running', async () => {
    const result = await runBackup(config, target, NOW);
    expect(result.folder).toBe(join(target, 'lexlens-backup-2026-12-22-053007'));
    expect(result.documents).toBe(2);
    expect(result.files).toBe(2);
    expect(result.bytes).toBeGreaterThan(0);
    const copy = new BetterSqlite3(join(result.folder, 'lexlens.db'), { readonly: true });
    expect(copy.prepare('SELECT COUNT(*) AS n FROM documents').get()).toEqual({ n: 2 });
    expect(copy.pragma('integrity_check', { simple: true })).toBe('ok');
    copy.close();
    const pdfs = readdirSync(join(result.folder, 'documents'), { recursive: true }).filter((f) =>
      String(f).endsWith('.pdf'),
    );
    expect(pdfs).toHaveLength(2);
    expect(existsSync(join(result.folder, 'lexlens.db-wal'))).toBe(false);
  });

  it('makes a separate folder on every run and never overwrites one', async () => {
    await runBackup(config, target, NOW);
    await expect(runBackup(config, target, NOW)).rejects.toThrow(BackupError);
    await runBackup(config, target, new Date(2026, 11, 22, 5, 30, 8));
    expect(readdirSync(target)).toHaveLength(2);
  });

  it('refuses a target that does not exist', async () => {
    await expect(runBackup(config, join(target, 'missing'), NOW)).rejects.toThrow(/does not exist/);
  });

  it('refuses a target inside the data, storage or project folders', async () => {
    for (const bad of [config.dataDir, config.storageDir, join(config.repoRoot, 'docs')]) {
      await expect(runBackup(config, bad, NOW)).rejects.toThrow(/inside/);
    }
  });
});
