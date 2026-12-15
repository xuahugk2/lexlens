import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Database } from 'better-sqlite3';
import { openDatabase } from './open-database';
import { MigrationError, runMigrations } from './migration-runner';

const REAL = join(__dirname, '..', '..', 'migrations');
const tmp = () => mkdtempSync(join(tmpdir(), 'lexlens-db-'));
const fresh = (): Database => openDatabase(join(tmp(), 'data'));
const insertDoc = (db: Database, typeId = 1, status = 'pending') =>
  db
    .prepare(
      `INSERT INTO documents (type_id, doc_number, issued_date, issuing_body, summary, file_name, file_path, sha256, index_status)
       VALUES (?, 'x', '2020-01-01', 'b', 's', 'f.pdf', 'luat/f.pdf', hex(randomblob(8)), ?)`,
    )
    .run(typeId, status);

describe('runMigrations', () => {
  it('applies 001 and 002 to an empty database', () => {
    const db = fresh();
    const r = runMigrations(db, REAL);
    expect(r.applied).toEqual(['001_create_core_tables.sql', '002_seed_document_types.sql']);
    const names = db
      .prepare(`SELECT name FROM sqlite_master WHERE type='table'`)
      .all()
      .map((x) => (x as { name: string }).name);
    for (const t of ['document_types', 'documents', 'sections', 'schema_migrations'])
      expect(names).toContain(t);
  });

  it('seeds the six document types', () => {
    const db = fresh();
    runMigrations(db, REAL);
    const rows = db
      .prepare('SELECT folder, name_vi, name_en, color FROM document_types ORDER BY id')
      .all()
      .map((r) => Object.values(r as object).join('/'));
    expect(rows).toEqual([
      'luat/Luật/Law/#8C2F39',
      'nghi-dinh/Nghị định/Decree/#1F6F6B',
      'thong-tu/Thông tư/Circular/#5B4B9A',
      'quyet-dinh/Quyết định/Decision/#B26A1E',
      'nghi-quyet/Nghị quyết/Resolution/#3F6FA3',
      'khac/Khác/Other/#5F6B7A',
    ]);
  });

  it.each(['Thong Tu', 'thong--tu', '-thong', 'thong-', '', 'thông-tu'])(
    'rejects folder name %j',
    (folder) => {
      const db = fresh();
      runMigrations(db, REAL);
      expect(() =>
        db
          .prepare(
            `INSERT INTO document_types (code, name_vi, name_en, folder, color) VALUES ('zz','a','b',?,'#000000')`,
          )
          .run(folder),
      ).toThrow(/CHECK/);
    },
  );

  it('rejects an unknown index_status', () => {
    const db = fresh();
    runMigrations(db, REAL);
    expect(() => insertDoc(db, 1, 'queued')).toThrow(/CHECK/);
  });

  it('enforces foreign keys and cascades section deletes', () => {
    const db = fresh();
    runMigrations(db, REAL);
    expect(() => insertDoc(db, 999)).toThrow(/FOREIGN KEY/);
    const id = Number(insertDoc(db).lastInsertRowid);
    db.prepare(
      `INSERT INTO sections (document_id, kind, page_start, page_end, ordinal, text) VALUES (?, 'page', 1, 1, 1, 't')`,
    ).run(id);
    db.prepare('DELETE FROM documents WHERE id = ?').run(id);
    expect(db.prepare('SELECT count(*) c FROM sections').get()).toEqual({ c: 0 });
  });

  it('a second run applies nothing', () => {
    const db = fresh();
    runMigrations(db, REAL);
    const r = runMigrations(db, REAL);
    expect(r.applied).toEqual([]);
    expect(r.alreadyApplied).toHaveLength(2);
  });

  it('refuses a migration edited after it was applied', () => {
    const dir = tmp();
    cpSync(REAL, dir, { recursive: true });
    const db = fresh();
    runMigrations(db, dir);
    appendFileSync(join(dir, '001_create_core_tables.sql'), ' ');
    expect(() => runMigrations(db, dir)).toThrow(MigrationError);
    expect(() => runMigrations(db, dir)).toThrow(/edited after it was applied/);
  });

  it('refuses an applied migration whose file is gone', () => {
    const dir = tmp();
    cpSync(REAL, dir, { recursive: true });
    const db = fresh();
    runMigrations(db, dir);
    writeFileSync(join(dir, '002_seed_document_types.sql'), '');
    const only = tmp();
    cpSync(join(dir, '001_create_core_tables.sql'), join(only, '001_create_core_tables.sql'));
    expect(() => runMigrations(db, only)).toThrow(MigrationError);
  });

  it('refuses a badly named file and a numbering gap', () => {
    const bad = tmp();
    writeFileSync(join(bad, '1_x.sql'), 'SELECT 1;');
    expect(() => runMigrations(fresh(), bad)).toThrow(/1_x\.sql/);
    const gap = tmp();
    writeFileSync(join(gap, '001_a.sql'), 'SELECT 1;');
    writeFileSync(join(gap, '003_b.sql'), 'SELECT 1;');
    expect(() => runMigrations(fresh(), gap)).toThrow(MigrationError);
  });
});

describe('line endings', () => {
  it('does not treat a CRLF/LF difference as an edit', () => {
    const dir = tmp();
    writeFileSync(join(dir, '001_a.sql'), 'CREATE TABLE a (x INTEGER);\r\n');
    const db = fresh();
    runMigrations(db, dir);
    writeFileSync(join(dir, '001_a.sql'), 'CREATE TABLE a (x INTEGER);\n');
    expect(runMigrations(db, dir).alreadyApplied).toEqual(['001_a.sql']);
  });
});

describe('openDatabase', () => {
  it('creates a missing nested data folder and lexlens.db', () => {
    const dir = join(tmp(), 'a', 'b', 'data');
    const db = openDatabase(dir);
    db.close();
    expect(existsSync(join(dir, 'lexlens.db'))).toBe(true);
    expect(readdirSync(dir)).toContain('lexlens.db');
  });
});
