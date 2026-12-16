import { Inject, Injectable } from '@nestjs/common';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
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
}
