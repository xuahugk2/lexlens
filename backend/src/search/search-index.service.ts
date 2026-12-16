import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import MiniSearch from 'minisearch';
import { DocumentsRepository } from '../documents/documents.repository';
import { IndexingService } from '../indexing/indexing.service';
import { normalizeForSearch, tokenize } from '../text/normalize';

export type IndexField = 'text' | 'docNumber' | 'summary' | 'issuingBody' | 'signer';

export interface RawHit {
  id: string;
  documentId: number;
  score: number;
  fields: Set<IndexField>;
  sectionId?: number;
}

interface IndexRecord {
  id: string;
  documentId: number;
  sectionId: number | null;
  text: string;
  docNumber: string;
  summary: string;
  issuingBody: string;
  signer: string;
}

const FIELDS: IndexField[] = ['text', 'docNumber', 'summary', 'issuingBody', 'signer'];
const BOOST: Record<IndexField, number> = {
  text: 1,
  docNumber: 0.5,
  summary: 0.4,
  issuingBody: 0.3,
  signer: 0.3,
};
const BUILD_CHUNK = 25;

@Injectable()
export class SearchIndexService implements OnApplicationBootstrap {
  private readonly logger = new Logger('SearchIndexService');
  private readonly index = new MiniSearch<IndexRecord>({
    fields: FIELDS,
    storeFields: ['documentId', 'sectionId'],
    tokenize: (s) => tokenize(normalizeForSearch(s)),
    processTerm: (t) => t,
  });
  private readonly recordIds = new Map<number, string[]>();
  private resolveReady!: () => void;
  private readonly readyPromise = new Promise<void>((resolve) => (this.resolveReady = resolve));
  ready = false;

  constructor(
    private readonly repo: DocumentsRepository,
    indexing: IndexingService,
  ) {
    indexing.setIndexedListener((id) => this.addDocument(id));
  }

  onApplicationBootstrap(): void {
    void this.build().catch((e: unknown) => {
      this.logger.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
    });
  }

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  /** Adds every document from SQLite; yields to the event loop so listen() is never blocked. */
  async build(): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
    const docs = this.repo.allDocuments();
    for (let i = 0; i < docs.length; i++) {
      this.addDocument(docs[i].id);
      if ((i + 1) % BUILD_CHUNK === 0) await new Promise<void>((resolve) => setImmediate(resolve));
    }
    this.ready = true;
    this.resolveReady();
  }

  addDocument(id: number): void {
    this.removeDocument(id);
    const doc = this.repo.findById(id);
    if (!doc) return;
    const meta = {
      docNumber: normalizeForSearch(doc.doc_number),
      summary: normalizeForSearch(doc.summary),
      issuingBody: normalizeForSearch(doc.issuing_body),
      signer: normalizeForSearch(doc.signer ?? ''),
    };
    const records: IndexRecord[] = [
      { id: `d${id}`, documentId: id, sectionId: null, text: '', ...meta },
      ...this.repo.sectionsOf(id).map((s): IndexRecord => ({
        id: `u${s.id}`,
        documentId: id,
        sectionId: s.id,
        text: normalizeForSearch(s.text),
        ...meta,
      })),
    ];
    this.index.addAll(records);
    this.recordIds.set(
      id,
      records.map((r) => r.id),
    );
  }

  removeDocument(id: number): void {
    for (const rid of this.recordIds.get(id) ?? []) {
      if (this.index.has(rid)) this.index.discard(rid);
    }
    this.recordIds.delete(id);
  }

  /** All terms are required. Terms must already be normalized. */
  searchTerms(terms: string[]): RawHit[] {
    if (terms.length === 0) return [];
    const results = this.index.search(terms.join(' '), {
      combineWith: 'AND',
      prefix: false,
      fuzzy: false,
      boost: BOOST,
    });
    return results.map((r) => {
      const fields = new Set<IndexField>();
      for (const f of Object.values(r.match)) f.forEach((x) => fields.add(x as IndexField));
      const hit: RawHit = {
        id: String(r.id),
        documentId: r.documentId as number,
        score: r.score,
        fields,
      };
      if (r.sectionId !== null && r.sectionId !== undefined) hit.sectionId = r.sectionId as number;
      return hit;
    });
  }
}
