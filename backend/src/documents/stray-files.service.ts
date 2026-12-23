import { Injectable } from '@nestjs/common';
import type { DeleteStrayResponse } from '@shared/contracts';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { StorageService } from '../storage/storage.service';
import { DocumentsRepository } from './documents.repository';

class Refused extends Error {}

/**
 * Deletes what a rescan found but did not add: a copy of a stored PDF, or a folder inside a type folder.
 * Every path is checked again here, so a stored document's file and any other file are never deleted.
 */
@Injectable()
export class StrayFilesService {
  constructor(
    private readonly repo: DocumentsRepository,
    private readonly storage: StorageService,
  ) {}

  async delete(paths: string[]): Promise<DeleteStrayResponse> {
    const out: DeleteStrayResponse = { deleted: [], failed: [] };
    for (const path of paths) {
      try {
        await this.deleteOne(path);
        out.deleted.push(path);
      } catch (e) {
        const message =
          e instanceof Refused
            ? e.message
            : `Could not delete it: ${(e as NodeJS.ErrnoException).code ?? 'unknown error'}. Close any program that uses it and try again.`;
        out.failed.push({ path, message });
      }
    }
    return out;
  }

  private async deleteOne(rel: string): Promise<void> {
    const parts = rel.split('/');
    if (
      parts.length !== 2 ||
      parts.some((p) => p === '' || p === '.' || p === '..' || /[\\\0]/.test(p))
    ) {
      throw new Refused('Only a copy in a type folder or a folder inside one can be deleted here.');
    }
    if (!this.repo.types().some((t) => t.folder === parts[0])) {
      throw new Refused('The folder does not match a document type.');
    }
    const kind = await this.storage.kind(rel);
    if (kind === 'missing') throw new Refused('It is no longer there. Rescan again.');
    if (kind === 'folder') return this.deleteFolder(rel);
    if (kind === 'file') return this.deleteCopy(rel);
    throw new Refused('Only files and folders can be deleted here.');
  }

  private async deleteCopy(rel: string): Promise<void> {
    if (!/\.pdf$/i.test(rel)) throw new Refused('Only PDF copies can be deleted here.');
    const sha = createHash('sha256')
      .update(await readFile(this.storage.resolve(rel)))
      .digest('hex');
    const stored = this.repo.findBySha(sha);
    if (!stored) throw new Refused('This PDF is not a copy of a stored document, so it was kept.');
    if (stored.file_path === rel)
      throw new Refused('This is the stored file of a document, so it was kept.');
    await this.storage.remove(rel);
  }

  private async deleteFolder(rel: string): Promise<void> {
    if (this.repo.allDocuments().some((d) => d.file_path.startsWith(`${rel}/`))) {
      throw new Refused('A stored document uses a file in this folder, so it was kept.');
    }
    await this.storage.removeFolder(rel);
  }
}
