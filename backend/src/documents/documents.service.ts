import { Injectable } from '@nestjs/common';
import type { DocumentDto } from '@shared/contracts';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { AppError } from '../common/app-error';
import { IndexingService } from '../indexing/indexing.service';
import { SearchIndexService } from '../search/search-index.service';
import { StorageService } from '../storage/storage.service';
import { toDocumentDto } from './document.mapper';
import { DocumentsRepository } from './documents.repository';
import type { DocumentInputDto } from './dto/document-input.dto';
import type { UpdateDocumentDto } from './dto/update-document.dto';

export interface UploadedPdf {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

const PDF_MAGIC = Buffer.from('%PDF-');

@Injectable()
export class DocumentsService {
  constructor(
    private readonly repo: DocumentsRepository,
    private readonly storage: StorageService,
    private readonly indexing: IndexingService,
    private readonly searchIndex: SearchIndexService,
  ) {}

  get(id: number): DocumentDto {
    const row = this.repo.findById(id);
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    return toDocumentDto(row);
  }

  async create(input: DocumentInputDto, file: UploadedPdf | undefined): Promise<DocumentDto> {
    if (!file) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
        { field: 'file', message: 'A PDF file is required.' },
      ]);
    }
    const looksLikePdf =
      /\.pdf$/i.test(file.originalname) &&
      file.mimetype === 'application/pdf' &&
      file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
    if (!looksLikePdf) throw new AppError(415, 'NOT_A_PDF', 'The file is not a PDF.');

    const type = this.repo.typeById(input.typeId);
    if (!type) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
        { field: 'typeId', message: 'typeId must be an existing document type' },
      ]);
    }

    const sha256 = createHash('sha256').update(file.buffer).digest('hex');
    const sameFile = this.repo.findBySha(sha256);
    if (sameFile) {
      throw new AppError(409, 'DUPLICATE_FILE', 'This PDF is already stored.', {
        existingDocumentId: sameFile.id,
      });
    }
    const sameNumber = this.repo.findByTypeNumber(type.id, input.docNumber);
    if (sameNumber) {
      throw new AppError(409, 'DUPLICATE_NUMBER', 'A document with this number already exists.', {
        existingDocumentId: sameNumber.id,
      });
    }

    const id = this.repo.insert({
      typeId: type.id,
      docNumber: input.docNumber,
      issuedDate: input.issuedDate,
      effectiveDate: input.effectiveDate ?? null,
      issuingBody: input.issuingBody,
      signer: input.signer ?? null,
      summary: input.summary,
      fileName: '',
      filePath: '',
      sha256,
      needsMetadata: false,
    });
    const rel = this.storage.relativePath(type.folder, id, input.docNumber);
    try {
      await this.storage.save(rel, file.buffer);
      this.repo.update(id, { filePath: rel, fileName: basename(rel) });
    } catch (e) {
      this.repo.delete(id);
      await this.storage.remove(rel).catch(() => undefined);
      throw e;
    }

    this.searchIndex.addDocument(id);
    this.indexing.enqueue(id);
    return this.get(id);
  }

  async update(id: number, dto: UpdateDocumentDto): Promise<DocumentDto> {
    const row = this.repo.findById(id);
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Document not found.');

    const type = this.repo.typeById(dto.typeId ?? row.type_id);
    if (!type) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
        { field: 'typeId', message: 'typeId must be an existing document type' },
      ]);
    }
    const docNumber = dto.docNumber ?? row.doc_number;
    const clash = this.repo.findByTypeNumber(type.id, docNumber);
    if (clash && clash.id !== id) {
      throw new AppError(409, 'DUPLICATE_NUMBER', 'A document with this number already exists.', {
        existingDocumentId: clash.id,
      });
    }

    const identityChanged = type.id !== row.type_id || docNumber !== row.doc_number;
    const newRel = identityChanged
      ? this.storage.relativePath(type.folder, id, docNumber)
      : row.file_path;
    const moved =
      newRel !== row.file_path &&
      row.file_path !== '' &&
      (await this.storage.exists(row.file_path));
    if (moved) await this.storage.move(row.file_path, newRel);
    try {
      this.repo.update(id, {
        typeId: dto.typeId,
        docNumber: dto.docNumber,
        issuedDate: dto.issuedDate,
        effectiveDate: dto.effectiveDate,
        issuingBody: dto.issuingBody,
        signer: dto.signer,
        summary: dto.summary,
        needsMetadata: false,
        ...(newRel !== row.file_path ? { filePath: newRel, fileName: basename(newRel) } : {}),
      });
    } catch (e) {
      if (moved) await this.storage.move(newRel, row.file_path).catch(() => undefined);
      throw e;
    }
    this.searchIndex.addDocument(id);
    return this.get(id);
  }

  async remove(id: number): Promise<void> {
    const row = this.repo.findById(id);
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    this.indexing.cancel(id);
    this.repo.delete(id);
    this.searchIndex.removeDocument(id);
    if (row.file_path !== '') await this.storage.remove(row.file_path);
  }

  /** Where the PDF of a document lives on disk, for streaming. */
  async fileInfo(id: number): Promise<{ path: string; size: number; fileName: string }> {
    const row = this.repo.findById(id);
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    if (row.file_path === '' || !(await this.storage.exists(row.file_path))) {
      throw new AppError(
        404,
        'FILE_MISSING',
        'The PDF file is missing from storage. Run Rescan storage.',
      );
    }
    return {
      path: this.storage.resolve(row.file_path),
      size: await this.storage.size(row.file_path),
      fileName: row.file_name,
    };
  }
}
