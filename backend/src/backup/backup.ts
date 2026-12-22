import BetterSqlite3 from 'better-sqlite3';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import type { AppConfig } from '../config/app-config';
import { DB_FILE_NAME } from '../database/open-database';

export class BackupError extends Error {}

export interface BackupResult {
  /** The new folder holding this backup. */
  folder: string;
  /** Rows in the copied database. */
  documents: number;
  /** PDF files copied. */
  files: number;
  /** Total size of the backup in bytes. */
  bytes: number;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** "2026-12-22-053007": local time, sortable, safe in a Windows file name. */
function stamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function isInside(child: string, parent: string): boolean {
  const rel = relative(resolve(parent), resolve(child));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function sizeOf(folder: string): number {
  let total = 0;
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) total += statSync(join(entry.parentPath, entry.name)).size;
  }
  return total;
}

/**
 * Copies the database (consistently, with SQLite's own backup, so the app may keep running) and
 * every stored PDF into a new `lexlens-backup-<date>` folder under `targetParent`.
 */
export async function runBackup(
  config: AppConfig,
  targetParent: string,
  now: Date = new Date(),
): Promise<BackupResult> {
  const parent = resolve(targetParent);
  if (!existsSync(parent) || !statSync(parent).isDirectory()) {
    throw new BackupError(`The folder "${parent}" does not exist.`);
  }
  for (const own of [config.repoRoot, config.dataDir, config.storageDir]) {
    if (isInside(parent, own)) {
      throw new BackupError(
        `Choose a folder outside the project, "${own}" and its sub-folders: "${parent}" is inside it.`,
      );
    }
  }
  const source = join(config.dataDir, DB_FILE_NAME);
  if (!existsSync(source)) throw new BackupError(`There is no database at "${source}".`);

  const folder = join(parent, `lexlens-backup-${stamp(now)}`);
  if (existsSync(folder))
    throw new BackupError(`"${folder}" already exists; try again in a second.`);

  mkdirSync(folder);
  try {
    const db = new BetterSqlite3(source, { fileMustExist: true });
    try {
      await db.backup(join(folder, DB_FILE_NAME));
    } finally {
      db.close();
    }
    const copy = new BetterSqlite3(join(folder, DB_FILE_NAME));
    let documents: number;
    try {
      copy.pragma('journal_mode = DELETE'); // the backup is one self-contained file
      if (copy.pragma('integrity_check', { simple: true }) !== 'ok') {
        throw new BackupError('The copied database failed its integrity check.');
      }
      documents = (copy.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n;
    } finally {
      copy.close();
    }

    let files = 0;
    const documentsDir = join(config.storageDir, 'documents');
    if (existsSync(documentsDir)) {
      cpSync(documentsDir, join(folder, 'documents'), { recursive: true });
      files = readdirSync(join(folder, 'documents'), { recursive: true }).filter((f) =>
        String(f).toLowerCase().endsWith('.pdf'),
      ).length;
    }
    return { folder, documents, files, bytes: sizeOf(folder) };
  } catch (e) {
    rmSync(folder, { recursive: true, force: true }); // never leave half a backup behind
    throw e;
  }
}
