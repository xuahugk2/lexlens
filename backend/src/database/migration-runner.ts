import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database } from 'better-sqlite3';

export class MigrationError extends Error {}

export interface MigrationResult {
  applied: string[];
  alreadyApplied: string[];
}

const NAME_RULE = /^\d{3}_[a-z0-9_]+\.sql$/;

export function runMigrations(db: Database, migrationsDir: string): MigrationResult {
  const files = readdirSync(migrationsDir)
    .filter((f) => !f.startsWith('.'))
    .sort();
  files.forEach((f, i) => {
    if (!NAME_RULE.test(f)) {
      throw new MigrationError(`Migration file "${f}" must be named NNN_description.sql.`);
    }
    const expected = String(i + 1).padStart(3, '0');
    if (!f.startsWith(`${expected}_`)) {
      throw new MigrationError(
        `Migration numbering must be contiguous: expected ${expected}, found "${f}".`,
      );
    }
  });

  db.exec(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL)`,
  );
  const stored = new Map(
    (
      db.prepare('SELECT name, sha256 FROM schema_migrations').all() as {
        name: string;
        sha256: string;
      }[]
    ).map((r) => [r.name, r.sha256]),
  );
  for (const name of stored.keys()) {
    if (!files.includes(name)) {
      throw new MigrationError(`Migration "${name}" was applied earlier but its file is missing.`);
    }
  }

  const result: MigrationResult = { applied: [], alreadyApplied: [] };
  for (const name of files) {
    const sql = readFileSync(join(migrationsDir, name), 'utf8').replace(/\r\n/g, '\n');
    const sha = createHash('sha256').update(sql).digest('hex');
    const known = stored.get(name);
    if (known !== undefined) {
      if (known !== sha) {
        throw new MigrationError(
          `Migration "${name}" was edited after it was applied. Fix forward with a new migration instead.`,
        );
      }
      result.alreadyApplied.push(name);
      continue;
    }
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (name, sha256, applied_at) VALUES (?, ?, ?)').run(
        name,
        sha,
        new Date().toISOString(),
      );
    })();
    result.applied.push(name);
  }
  return result;
}
