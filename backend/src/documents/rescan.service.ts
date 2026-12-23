import { Injectable } from '@nestjs/common';
import type { DocumentDto, DuplicateFile, NestedFolder, RescanResponse } from '@shared/contracts';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { AppError } from '../common/app-error';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { StorageService } from '../storage/storage.service';
import { toDocumentDto } from './document.mapper';
import { DocumentsRepository } from './documents.repository';

const UNKNOWN_BODY = 'Chưa rõ';

function sha256Of(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

@Injectable()
export class RescanService {
  private current: Promise<RescanResponse> | null = null;

  constructor(
    private readonly repo: DocumentsRepository,
    private readonly storage: StorageService,
    private readonly indexing: IndexingService,
    private readonly searchIndex: SearchIndexService,
  ) {}

  /** Two overlapping requests share one run. */
  run(): Promise<RescanResponse> {
    if (this.indexing.status().rebuilding) {
      throw new AppError(409, 'INDEX_BUSY', 'A rebuild is running. Try again when it finishes.');
    }
    this.current ??= this.scan().finally(() => {
      this.current = null;
    });
    return this.current;
  }

  private async scan(): Promise<RescanResponse> {
    const types = new Map(this.repo.types().map((t) => [t.folder, t]));
    const added: DocumentDto[] = [];
    const skippedFolders: string[] = [];
    const skippedFiles: string[] = [];
    const duplicates: DuplicateFile[] = [];
    const nestedFolders: NestedFolder[] = [];
    let alreadyIndexed = 0;

    for (const { folder, files } of await this.storage.listTypeFolders()) {
      const type = types.get(folder);
      if (!type) {
        skippedFolders.push(folder);
        continue;
      }
      nestedFolders.push(...(await this.storage.nestedFolders(folder)));
      for (const name of files) {
        const rel = `${folder}/${name}`;
        let abs: string;
        let sha256: string;
        let mtime: Date;
        try {
          abs = this.storage.resolve(rel);
          sha256 = await sha256Of(abs);
          ({ mtime } = await stat(abs));
        } catch {
          // vanished, locked or half copied: leave it for the next rescan
          skippedFiles.push(rel);
          continue;
        }
        const stored = this.repo.findBySha(sha256);
        if (stored) {
          if (stored.file_path === rel) {
            alreadyIndexed++;
          } else {
            // the same content is already stored as another document; the copy stays until deleted
            duplicates.push({
              path: rel,
              duplicateOf: { id: stored.id, docNumber: stored.doc_number },
            });
          }
          continue;
        }
        const stem = name.replace(/\.pdf$/i, '');
        let docNumber = stem;
        for (let n = 2; this.repo.findByTypeNumber(type.id, docNumber); n++)
          docNumber = `${stem}-${n}`;
        const id = this.repo.insert({
          typeId: type.id,
          docNumber,
          issuedDate: mtime.toISOString().slice(0, 10),
          effectiveDate: null,
          issuingBody: UNKNOWN_BODY,
          signer: null,
          summary: stem,
          fileName: name,
          filePath: rel,
          sha256,
          needsMetadata: true,
        });
        this.searchIndex.addDocument(id);
        this.indexing.enqueue(id);
        added.push(toDocumentDto(this.repo.findById(id)!));
      }
    }

    const missingFiles: DocumentDto[] = [];
    for (const row of this.repo.allDocuments()) {
      if (!(await this.storage.exists(row.file_path))) missingFiles.push(toDocumentDto(row));
    }
    return {
      added,
      alreadyIndexed,
      skippedFolders,
      skippedFiles,
      duplicates,
      nestedFolders,
      missingFiles,
    };
  }
}
