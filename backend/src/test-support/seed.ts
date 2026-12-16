import type { INestApplication } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DocumentsRepository, NewDocument } from '../documents/documents.repository';
import { StorageService } from '../storage/storage.service';
import { buildPdf } from './pdf-builder';

let counter = 0;

/** Inserts a `pending` document and writes its PDF into storage. Does not enqueue indexing. */
export async function seedDocument(
  app: INestApplication,
  source: string[] | Buffer,
  over: Partial<NewDocument> = {},
): Promise<number> {
  const repo = app.get(DocumentsRepository);
  const storage = app.get(StorageService);
  const data = Buffer.isBuffer(source) ? source : await buildPdf(source);
  const n = ++counter;
  const typeId = over.typeId ?? 1;
  const folder = repo.typeById(typeId)?.folder ?? 'luat';
  const id = repo.insert({
    typeId,
    docNumber: over.docNumber ?? `SEED-${n}`,
    issuedDate: over.issuedDate ?? '2026-01-01',
    effectiveDate: over.effectiveDate ?? null,
    issuingBody: over.issuingBody ?? 'Quốc hội',
    signer: over.signer ?? null,
    summary: over.summary ?? `Tóm tắt ${n}`,
    fileName: 'seed.pdf',
    filePath: over.filePath ?? `${folder}/seed-${n}.pdf`,
    sha256: over.sha256 ?? createHash('sha256').update(data).update(String(n)).digest('hex'),
    needsMetadata: over.needsMetadata ?? false,
  });
  if (over.filePath === undefined) await storage.save(`${folder}/seed-${n}.pdf`, data);
  return id;
}
