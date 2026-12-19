import { Injectable } from '@nestjs/common';
import type { MetadataSuggestion, SuggestionResponse } from '@shared/contracts';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PdfReadError, extractFirstPage } from '../text/pdf-extractor';
import { suggestMetadata } from '../text/suggest-metadata';
import { toDocumentDto } from './document.mapper';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';
import { assertPdfUpload, type UploadedPdf } from './pdf-upload';

async function suggestFrom(data: Buffer): Promise<MetadataSuggestion> {
  try {
    return suggestMetadata(await extractFirstPage(data));
  } catch (e) {
    // an unreadable PDF simply gives no suggestion; the upload itself reports real problems
    if (e instanceof PdfReadError) return {};
    return {};
  }
}

@Injectable()
export class SuggestionService {
  constructor(
    private readonly repo: DocumentsRepository,
    private readonly documents: DocumentsService,
  ) {}

  async forUpload(file: UploadedPdf | undefined): Promise<SuggestionResponse> {
    assertPdfUpload(file);
    const sha = createHash('sha256').update(file.buffer).digest('hex');
    const stored = this.repo.findBySha(sha);
    const suggestion = await suggestFrom(file.buffer);
    return stored ? { ...suggestion, duplicateOf: toDocumentDto(stored) } : suggestion;
  }

  async forDocument(id: number): Promise<MetadataSuggestion> {
    const info = await this.documents.fileInfo(id);
    return suggestFrom(await readFile(info.path));
  }
}
