import type { DocumentDto, EffectiveStatus } from '@shared/contracts';
import type { DocumentRow } from './documents.repository';

function localIsoDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Computed, never stored: upcoming when the effective date is later than today. */
export function computeEffectiveStatus(
  effectiveDate: string | null,
  today: Date = new Date(),
): EffectiveStatus {
  return effectiveDate !== null && effectiveDate > localIsoDate(today) ? 'upcoming' : 'in_force';
}

export function toDocumentDto(row: DocumentRow, today: Date = new Date()): DocumentDto {
  return {
    id: row.id,
    type: {
      id: row.type_id,
      code: row.type_code,
      nameVi: row.type_name_vi,
      nameEn: row.type_name_en,
      color: row.type_color,
    },
    docNumber: row.doc_number,
    issuedDate: row.issued_date,
    effectiveDate: row.effective_date,
    issuingBody: row.issuing_body,
    signer: row.signer,
    summary: row.summary,
    pageCount: row.page_count,
    indexStatus: row.index_status,
    indexError: row.index_error,
    needsMetadata: row.needs_metadata === 1,
    effectiveStatus: computeEffectiveStatus(row.effective_date, today),
    createdAt: row.created_at,
  };
}
