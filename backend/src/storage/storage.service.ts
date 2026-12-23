import { Inject, Injectable } from '@nestjs/common';
import {
  lstat,
  mkdir,
  readdir,
  rename,
  rm,
  rmdir,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { slugify } from '../text/slugify';

const FOLDER_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

@Injectable()
export class StorageService {
  readonly documentsRoot: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.documentsRoot = resolve(config.storageDir, 'documents');
  }

  relativePath(folder: string, id: number, slugSource: string): string {
    if (!FOLDER_RULE.test(folder)) throw new Error(`Invalid storage folder "${folder}".`);
    return `${folder}/${id}_${slugify(slugSource)}.pdf`;
  }

  /** Absolute path of a path relative to storage/documents; throws if it would leave that folder. */
  resolve(rel: string): string {
    const abs = resolve(this.documentsRoot, rel);
    if (!abs.startsWith(this.documentsRoot + sep)) {
      throw new Error('Path escapes the storage folder.');
    }
    return abs;
  }

  async save(rel: string, data: Buffer): Promise<void> {
    const abs = this.resolve(rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, data);
  }

  async move(fromRel: string, toRel: string): Promise<void> {
    const from = this.resolve(fromRel);
    const to = this.resolve(toRel);
    await mkdir(dirname(to), { recursive: true });
    await rename(from, to);
  }

  async remove(rel: string): Promise<void> {
    await rm(this.resolve(rel), { force: true });
  }

  async exists(rel: string): Promise<boolean> {
    try {
      return (await stat(this.resolve(rel))).isFile();
    } catch {
      return false;
    }
  }

  async size(rel: string): Promise<number> {
    return (await stat(this.resolve(rel))).size;
  }

  /**
   * Sub-folders of storage/documents with the plain `.pdf` files directly inside them.
   * Symbolic links are skipped, and nothing deeper than one level is read.
   */
  async listTypeFolders(): Promise<{ folder: string; files: string[] }[]> {
    let entries;
    try {
      entries = await readdir(this.documentsRoot, { withFileTypes: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    const out: { folder: string; files: string[] }[] = [];
    for (const dir of entries
      .filter((e) => e.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const inside = await readdir(resolve(this.documentsRoot, dir.name), { withFileTypes: true });
      const files = inside
        .filter((f) => f.isFile() && /\.pdf$/i.test(f.name))
        .map((f) => f.name)
        .sort();
      out.push({ folder: dir.name, files });
    }
    return out;
  }

  /** What `rel` is on disk, without following a symbolic link. */
  async kind(rel: string): Promise<'file' | 'folder' | 'other' | 'missing'> {
    try {
      const st = await lstat(this.resolve(rel));
      if (st.isFile()) return 'file';
      if (st.isDirectory()) return 'folder';
      return 'other';
    } catch {
      return 'missing';
    }
  }

  /** The folders directly inside a type folder, with how many files each holds at any depth. */
  async nestedFolders(folder: string): Promise<{ path: string; files: number }[]> {
    const entries = await readdir(this.resolve(folder), { withFileTypes: true });
    const out: { path: string; files: number }[] = [];
    for (const e of entries
      .filter((x) => x.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name))) {
      out.push({
        path: `${folder}/${e.name}`,
        files: await this.countFiles(resolve(this.documentsRoot, folder, e.name)),
      });
    }
    return out;
  }

  private async countFiles(abs: string): Promise<number> {
    let n = 0;
    for (const e of await readdir(abs, { withFileTypes: true })) {
      n += e.isDirectory() ? await this.countFiles(resolve(abs, e.name)) : 1;
    }
    return n;
  }

  /** Deletes every file inside a folder, then the folders themselves, deepest first. A link is removed, never followed. */
  async removeFolder(rel: string): Promise<void> {
    const walk = async (abs: string): Promise<void> => {
      for (const e of await readdir(abs, { withFileTypes: true })) {
        const child = resolve(abs, e.name);
        if (e.isDirectory()) await walk(child);
        else await unlink(child);
      }
      await rmdir(abs);
    };
    await walk(this.resolve(rel));
  }
}
