import { Injectable } from '@nestjs/common';
import type { IndexStatus } from '@shared/contracts';
import { DatabaseService } from '../database/database.service';
import type { UnitDraft } from '../text/split-units';

export interface DocumentTypeRow {
  id: number;
  code: string;
  name_vi: string;
  name_en: string;
  folder: string;
  color: string;
}

export interface DocumentRow {
  id: number;
  type_id: number;
  doc_number: string;
  issued_date: string;
  effective_date: string | null;
  issuing_body: string;
  signer: string | null;
  summary: string;
  file_name: string;
  file_path: string;
  sha256: string;
  page_count: number | null;
  index_status: IndexStatus;
  index_error: string | null;
  needs_metadata: number;
  created_at: string;
  type_code: string;
  type_name_vi: string;
  type_name_en: string;
  type_color: string;
  type_folder: string;
}

export interface NewDocument {
  typeId: number;
  docNumber: string;
  issuedDate: string;
  effectiveDate: string | null;
  issuingBody: string;
  signer: string | null;
  summary: string;
  fileName: string;
  filePath: string;
  sha256: string;
  needsMetadata: boolean;
}

export type DocumentUpdate = Partial<
  Omit<NewDocument, 'sha256' | 'needsMetadata'> & { needsMetadata: boolean }
>;

export interface SectionRow {
  id: number;
  document_id: number;
  kind: 'article' | 'page' | 'preamble';
  label: string;
  heading: string;
  page_start: number;
  page_end: number;
  ordinal: number;
  text: string;
}

const SELECT_DOCUMENT = `
  SELECT d.*, t.code AS type_code, t.name_vi AS type_name_vi, t.name_en AS type_name_en,
         t.color AS type_color, t.folder AS type_folder
  FROM documents d JOIN document_types t ON t.id = d.type_id`;

const COLUMN: Record<keyof DocumentUpdate, string> = {
  typeId: 'type_id',
  docNumber: 'doc_number',
  issuedDate: 'issued_date',
  effectiveDate: 'effective_date',
  issuingBody: 'issuing_body',
  signer: 'signer',
  summary: 'summary',
  fileName: 'file_name',
  filePath: 'file_path',
  needsMetadata: 'needs_metadata',
};

@Injectable()
export class DocumentsRepository {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  insert(d: NewDocument): number {
    const info = this.db
      .prepare(
        `INSERT INTO documents (type_id, doc_number, issued_date, effective_date, issuing_body,
           signer, summary, file_name, file_path, sha256, needs_metadata)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        d.typeId,
        d.docNumber,
        d.issuedDate,
        d.effectiveDate,
        d.issuingBody,
        d.signer,
        d.summary,
        d.fileName,
        d.filePath,
        d.sha256,
        d.needsMetadata ? 1 : 0,
      );
    return Number(info.lastInsertRowid);
  }

  findById(id: number): DocumentRow | undefined {
    return this.db.prepare(`${SELECT_DOCUMENT} WHERE d.id = ?`).get(id) as DocumentRow | undefined;
  }

  findBySha(sha256: string): DocumentRow | undefined {
    return this.db.prepare(`${SELECT_DOCUMENT} WHERE d.sha256 = ?`).get(sha256) as
      DocumentRow | undefined;
  }

  findByTypeNumber(typeId: number, docNumber: string): DocumentRow | undefined {
    return this.db
      .prepare(`${SELECT_DOCUMENT} WHERE d.type_id = ? AND d.doc_number = ?`)
      .get(typeId, docNumber) as DocumentRow | undefined;
  }

  update(id: number, fields: DocumentUpdate): void {
    const keys = (Object.keys(fields) as (keyof DocumentUpdate)[]).filter(
      (k) => fields[k] !== undefined,
    );
    if (keys.length === 0) return;
    const sets = keys.map((k) => `${COLUMN[k]} = ?`).join(', ');
    const values = keys.map((k) => {
      const v = fields[k];
      return typeof v === 'boolean' ? (v ? 1 : 0) : v;
    });
    this.db.prepare(`UPDATE documents SET ${sets} WHERE id = ?`).run(...values, id);
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  }

  setIndexResult(
    id: number,
    r: { status: IndexStatus; error: string | null; pageCount: number | null },
  ): void {
    this.db
      .prepare(
        'UPDATE documents SET index_status = ?, index_error = ?, page_count = ? WHERE id = ?',
      )
      .run(r.status, r.error, r.pageCount, id);
  }

  /** Marks every document pending (re-extraction wanted) and returns their ids. */
  markAllPending(): number[] {
    this.db.prepare(`UPDATE documents SET index_status = 'pending'`).run();
    return this.listPendingIds();
  }

  listPendingIds(): number[] {
    return (
      this.db
        .prepare(`SELECT id FROM documents WHERE index_status = 'pending' ORDER BY id`)
        .all() as { id: number }[]
    ).map((r) => r.id);
  }

  countPending(): number {
    return (
      this.db
        .prepare(`SELECT count(*) AS c FROM documents WHERE index_status = 'pending'`)
        .get() as { c: number }
    ).c;
  }

  allDocuments(): DocumentRow[] {
    return this.db.prepare(`${SELECT_DOCUMENT} ORDER BY d.id`).all() as DocumentRow[];
  }

  needingMetadata(): DocumentRow[] {
    return this.db
      .prepare(`${SELECT_DOCUMENT} WHERE d.needs_metadata = 1 ORDER BY d.id`)
      .all() as DocumentRow[];
  }

  types(): DocumentTypeRow[] {
    return this.db.prepare('SELECT * FROM document_types ORDER BY id').all() as DocumentTypeRow[];
  }

  typeById(id: number): DocumentTypeRow | undefined {
    return this.db.prepare('SELECT * FROM document_types WHERE id = ?').get(id) as
      DocumentTypeRow | undefined;
  }

  replaceSections(documentId: number, units: UnitDraft[]): void {
    const insert = this.db.prepare(
      `INSERT INTO sections (document_id, kind, label, heading, page_start, page_end, ordinal, text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM sections WHERE document_id = ?').run(documentId);
      for (const u of units) {
        insert.run(
          documentId,
          u.kind,
          u.label,
          u.heading,
          u.pageStart,
          u.pageEnd,
          u.ordinal,
          u.text,
        );
      }
    })();
  }

  sectionsOf(documentId: number): SectionRow[] {
    return this.db
      .prepare('SELECT * FROM sections WHERE document_id = ? ORDER BY ordinal')
      .all(documentId) as SectionRow[];
  }

  sectionById(id: number): SectionRow | undefined {
    return this.db.prepare('SELECT * FROM sections WHERE id = ?').get(id) as SectionRow | undefined;
  }

  sectionsByIds(ids: number[]): SectionRow[] {
    const out: SectionRow[] = [];
    // SQLite limits the number of parameters in one statement, so ask in chunks
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const marks = chunk.map(() => '?').join(',');
      out.push(
        ...(this.db
          .prepare(`SELECT * FROM sections WHERE id IN (${marks})`)
          .all(...chunk) as SectionRow[]),
      );
    }
    return out;
  }

  /** Units with exactly this label, e.g. 'Điều 5', in every document. */
  sectionsByLabel(label: string): SectionRow[] {
    return this.db
      .prepare('SELECT * FROM sections WHERE label = ? ORDER BY document_id, ordinal')
      .all(label) as SectionRow[];
  }
}
