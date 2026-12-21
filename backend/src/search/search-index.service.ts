import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import MiniSearch from 'minisearch';
import type { SearchScope } from '@shared/contracts';
import { DocumentsRepository } from '../documents/documents.repository';
import { IndexingService } from '../indexing/indexing.service';
import { normalizeForSearch, tokenize } from '../text/normalize';
import { maxDistance, withinDistance } from './vocabulary';

export type IndexField = 'text' | 'docNumber' | 'summary' | 'issuingBody' | 'signer' | 'title';

export interface RawHit {
  id: string;
  documentId: number;
  score: number;
  fields: Set<IndexField>;
  sectionId?: number;
  /** Indexes of the query groups this unit matched (searchGroups only). */
  matchedGroups: number[];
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
  /** An Article's label and title ("Điều 123 Tội giết người"); empty for other units. */
  title: string;
}

const CONTENT_FIELDS: IndexField[] = ['text', 'docNumber', 'summary', 'issuingBody', 'signer'];
const FIELDS: IndexField[] = [...CONTENT_FIELDS, 'title'];
const BOOST: Record<IndexField, number> = {
  text: 1,
  docNumber: 0.5,
  summary: 0.4,
  issuingBody: 0.3,
  signer: 0.3,
  title: 1,
};
const EXACT_BOOST = 4;
const BUILD_CHUNK = 25;
export const MAX_EXPANSIONS = 10;
const MIN_PREFIX = 3;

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
  /** Word -> number of units that contain it; used to expand query words. */
  private readonly vocab = new Map<string, number>();
  private readonly docWords = new Map<number, Map<string, number>>();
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
      { id: `d${id}`, documentId: id, sectionId: null, text: '', title: '', ...meta },
      ...this.repo.sectionsOf(id).map((s): IndexRecord => ({
        id: `u${s.id}`,
        documentId: id,
        sectionId: s.id,
        text: normalizeForSearch(s.text),
        title: s.kind === 'article' ? normalizeForSearch(`${s.label} ${s.heading}`) : '',
        ...meta,
      })),
    ];
    this.index.addAll(records);
    this.addWords(id, records);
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
    this.dropWords(id);
  }

  private addWords(id: number, records: IndexRecord[]): void {
    const counts = new Map<string, number>();
    for (const r of records) {
      const unique = new Set(
        tokenize(`${r.text} ${r.docNumber} ${r.summary} ${r.issuingBody} ${r.signer}`),
      );
      for (const w of unique) counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    for (const [w, n] of counts) this.vocab.set(w, (this.vocab.get(w) ?? 0) + n);
    this.docWords.set(id, counts);
  }

  private dropWords(id: number): void {
    for (const [w, n] of this.docWords.get(id) ?? []) {
      const left = (this.vocab.get(w) ?? 0) - n;
      if (left > 0) this.vocab.set(w, left);
      else this.vocab.delete(w);
    }
    this.docWords.delete(id);
  }

  /**
   * The index words a query word stands for: itself, close spellings (nearest first), then longer
   * words that start with it (most common first); at most 10. Words with digits stay exact.
   * Close spellings are for typos only: a word that occurs in the index is not widened to its
   * neighbours ("giết" does not pull in "giật" or "biết").
   */
  expand(word: string): string[] {
    const out: string[] = [];
    if (this.vocab.has(word)) out.push(word);
    if (!/\d/.test(word)) {
      const max = this.vocab.has(word) ? 0 : maxDistance(word);
      const fuzzy: Array<{ w: string; d: number; n: number }> = [];
      const prefixed: Array<{ w: string; n: number }> = [];
      for (const [w, n] of this.vocab) {
        if (w === word) continue;
        if (max > 0) {
          const d = withinDistance(word, w, max);
          if (d !== null) {
            fuzzy.push({ w, d, n });
            continue;
          }
        }
        if (word.length >= MIN_PREFIX && w.startsWith(word)) prefixed.push({ w, n });
      }
      fuzzy.sort((a, b) => a.d - b.d || b.n - a.n || (a.w < b.w ? -1 : 1));
      prefixed.sort((a, b) => b.n - a.n || (a.w < b.w ? -1 : 1));
      for (const f of fuzzy) out.push(f.w);
      for (const p of prefixed) out.push(p.w);
    }
    if (out.length === 0) return [word];
    return out.slice(0, MAX_EXPANSIONS);
  }

  /** All terms are required. Terms must already be normalized. */
  searchTerms(terms: string[]): RawHit[] {
    return this.searchGroups(
      terms.map((t) => [t]),
      'all',
    );
  }

  /**
   * Each group is the index words of one query term. `all`: every group must match; `any`: at
   * least one. Index words are matched exactly; the expansion was decided by `expand`.
   */
  searchGroups(
    groups: string[][],
    mode: 'all' | 'any',
    scope: SearchScope = 'all',
    exact: ReadonlySet<string> = new Set(),
  ): RawHit[] {
    const usable = groups.filter((g) => g.length > 0);
    if (usable.length === 0 || usable.length !== groups.length) return [];
    const groupOf = new Map<string, number[]>();
    groups.forEach((g, i) => {
      for (const w of g) groupOf.set(w, [...(groupOf.get(w) ?? []), i]);
    });
    const results = this.index.search(
      {
        combineWith: mode === 'all' ? 'AND' : 'OR',
        queries: groups.map((g) => ({ combineWith: 'OR', queries: g })),
      },
      {
        prefix: false,
        fuzzy: false,
        boost: BOOST,
        fields: scope === 'titles' ? ['title'] : CONTENT_FIELDS,
        // titles are short, so a rare near-spelling would outweigh the word actually typed
        boostTerm:
          scope === 'titles' ? (term: string) => (exact.has(term) ? EXACT_BOOST : 1) : undefined,
      },
    );
    return results.map((r) => {
      const fields = new Set<IndexField>();
      for (const f of Object.values(r.match)) f.forEach((x) => fields.add(x as IndexField));
      const matched = new Set<number>();
      for (const t of Object.keys(r.match)) for (const g of groupOf.get(t) ?? []) matched.add(g);
      const hit: RawHit = {
        id: String(r.id),
        documentId: r.documentId as number,
        score: r.score,
        fields,
        matchedGroups: [...matched].sort((a, b) => a - b),
      };
      if (r.sectionId !== null && r.sectionId !== undefined) hit.sectionId = r.sectionId as number;
      return hit;
    });
  }
}
