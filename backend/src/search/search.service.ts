import { Injectable } from '@nestjs/common';
import type {
  DocumentTypeDto,
  FacetsResponse,
  MatchSource,
  SearchResponse,
  SearchResultItem,
  SearchScope,
  UnitHit,
} from '@shared/contracts';
import { AppError } from '../common/app-error';
import { computeEffectiveStatus, toDocumentDto } from '../documents/document.mapper';
import { DocumentRow, DocumentsRepository } from '../documents/documents.repository';
import type { SearchParamsDto } from './dto/search-params.dto';
import { normalizeForSearch } from '../text/normalize';
import { textHasPhrase } from './phrase';
import { ParsedQuery, QueryTerm, parseQuery } from './query';
import { IndexField, RawHit, SearchIndexService } from './search-index.service';
import { makeSnippet } from './snippet';

const DEFAULT_PAGE_SIZE = 20;
const RELAX_BELOW = 3;
const META_FIELDS: IndexField[] = ['summary', 'issuingBody', 'signer'];

interface Row {
  doc: DocumentRow;
  score: number;
  sectionId?: number;
  matchedIn: MatchSource[];
  matched: number;
  /** 0: document number hit, 1: exact "Điều N", 2: everything else. */
  tier: number;
}

interface Found {
  rows: Row[];
  relaxed: boolean;
  highlightTerms: string[];
  total: number;
}

function matchesFilters(d: DocumentRow, p: SearchParamsDto): boolean {
  if (p.typeId !== undefined && d.type_id !== p.typeId) return false;
  if (p.issuingBody !== undefined) {
    if (normalizeForSearch(d.issuing_body) !== normalizeForSearch(p.issuingBody)) return false;
  }
  if (p.issuedFrom !== undefined && d.issued_date < p.issuedFrom) return false;
  if (p.issuedTo !== undefined && d.issued_date > p.issuedTo) return false;
  if (p.status !== undefined && computeEffectiveStatus(d.effective_date) !== p.status) return false;
  return true;
}

function byIssuedDesc(a: DocumentRow, b: DocumentRow): number {
  if (a.issued_date !== b.issued_date) return a.issued_date < b.issued_date ? 1 : -1;
  return b.id - a.id;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly repo: DocumentsRepository,
    private readonly index: SearchIndexService,
  ) {}

  search(p: SearchParamsDto): SearchResponse {
    if (!this.index.ready) {
      throw new AppError(503, 'INDEX_LOADING', 'The search index is still loading.');
    }
    const page = p.page ?? 1;
    const pageSize = p.pageSize ?? DEFAULT_PAGE_SIZE;
    const parsed = parseQuery(p.q);

    const docs = new Map(
      this.repo
        .allDocuments()
        .filter((d) => matchesFilters(d, p))
        .map((d) => [d.id, d]),
    );

    let found: Found;
    if (parsed.terms.length === 0 && (p.q ?? '').trim() !== '') {
      // words were typed but none can be searched (only stop words, quotes, symbols)
      found = { rows: [], relaxed: false, highlightTerms: [], total: 0 };
    } else if (parsed.terms.length === 0) {
      found = { rows: this.browseRows(docs), relaxed: false, highlightTerms: [], total: 0 };
    } else {
      found = this.searchRows(docs, parsed, p.scope ?? 'all');
      this.sortRows(found.rows, p.sort ?? 'relevance', found.relaxed);
    }
    const { rows, relaxed, highlightTerms } = found;

    const slice = rows.slice((page - 1) * pageSize, page * pageSize);
    const sections = new Map(
      this.repo
        .sectionsByIds(slice.flatMap((r) => (r.sectionId !== undefined ? [r.sectionId] : [])))
        .map((s) => [s.id, s]),
    );

    const items = slice.map((r): SearchResultItem => {
      const item: SearchResultItem = {
        document: toDocumentDto(r.doc),
        score: r.score,
        matchedIn: r.matchedIn,
      };
      if (relaxed) item.termMatch = { matched: r.matched, total: found.total };
      const s = r.sectionId !== undefined ? sections.get(r.sectionId) : undefined;
      if (s) {
        const unit: UnitHit = {
          unitId: s.id,
          kind: s.kind,
          pageNo: s.page_start,
          snippet: makeSnippet(s.text, highlightTerms, {
            skipHeading: s.kind === 'article' && p.scope !== 'titles',
            headingText: `${s.label}. ${s.heading}`,
          }),
        };
        if (s.label) unit.label = s.label;
        if (s.heading) unit.heading = s.heading;
        item.unit = unit;
      }
      return item;
    });

    const response: SearchResponse = {
      items,
      total: rows.length,
      page,
      pageSize,
      highlightTerms,
      totalDocuments: new Set(rows.map((r) => r.doc.id)).size,
      termTotal: found.total,
      maxMatched: rows.reduce((m, r) => Math.max(m, r.matched), 0),
    };
    if (relaxed) response.relaxed = true;
    if (parsed.ignoredTerms.length > 0) response.ignoredTerms = parsed.ignoredTerms;
    return response;
  }

  private browseRows(docs: Map<number, DocumentRow>): Row[] {
    return [...docs.values()]
      .sort(byIssuedDesc)
      .map((doc) => ({ doc, score: 0, matchedIn: [], matched: 0, tier: 2 }));
  }

  private searchRows(
    docs: Map<number, DocumentRow>,
    parsed: ParsedQuery,
    scope: SearchScope,
  ): Found {
    const terms = parsed.terms;
    const plain = terms.filter((t): t is Extract<QueryTerm, { kind: 'word' }> => t.kind === 'word');
    const phrases = terms.filter(
      (t): t is Extract<QueryTerm, { kind: 'phrase' }> => t.kind === 'phrase',
    );
    const plainGroups = plain.map((t) => this.index.expand(t.text));
    const phraseGroups = phrases.flatMap((ph) => ph.words.map((w) => [w]));
    const total = terms.length;
    const exact = new Set([...plain.map((t) => t.text), ...phraseGroups.flat()]);

    const strictHits = this.index.searchGroups(
      [...plainGroups, ...phraseGroups],
      'all',
      scope,
      exact,
    );
    let rows = this.buildRows(docs, strictHits, phrases, plainGroups.length, null, total, scope);
    let relaxed = false;
    if (rows.length < RELAX_BELOW && plain.length > 0 && total > 1) {
      const hits = this.relaxedHits(plainGroups, phraseGroups, scope, exact);
      const loose = this.buildRows(
        docs,
        hits,
        phrases,
        plainGroups.length,
        plainGroups.length,
        total,
        scope,
      );
      if (loose.length > rows.length) {
        rows = loose;
        relaxed = true;
      }
    }

    this.addSpecialRows(docs, parsed, rows, scope);

    // each query word with its expansions, each phrase as one entry
    const seen = new Set<string>();
    const highlightTerms: string[] = [];
    let g = 0;
    for (const t of terms) {
      const list = t.kind === 'word' ? plainGroups[g++] : [t.words.join(' ')];
      for (const w of list)
        if (!seen.has(w)) {
          seen.add(w);
          highlightTerms.push(w);
        }
    }
    return { rows, relaxed, highlightTerms, total };
  }

  /** Any plain word may match; every phrase word is still required. */
  private relaxedHits(
    plainGroups: string[][],
    phraseGroups: string[][],
    scope: SearchScope,
    exact: ReadonlySet<string>,
  ): RawHit[] {
    const any = this.index.searchGroups(plainGroups, 'any', scope, exact);
    if (phraseGroups.length === 0) return any;
    const byId = new Map(any.map((h) => [h.id, h]));
    return this.index.searchGroups(phraseGroups, 'all', scope, exact).map((h) => {
      const extra = byId.get(h.id);
      return {
        ...h,
        score: h.score + (extra?.score ?? 0),
        matchedGroups: extra ? extra.matchedGroups.filter((i) => i < plainGroups.length) : [],
      };
    });
  }

  /**
   * Turns index hits into rows: one per unit whose own text matched, one per document that
   * matched only through its metadata. A quoted phrase must occur in the unit (or, for a
   * document row, in a metadata field). `loosePlain` is null for the strict run.
   */
  private buildRows(
    docs: Map<number, DocumentRow>,
    hits: RawHit[],
    phrases: Array<{ words: string[] }>,
    plainCount: number,
    loosePlain: number | null,
    total: number,
    scope: SearchScope,
  ): Row[] {
    const titles = scope === 'titles';
    const texts = new Map<number, string>();
    if (phrases.length > 0) {
      const ids = hits.flatMap((h) =>
        h.sectionId !== undefined && h.fields.has(titles ? 'title' : 'text') ? [h.sectionId] : [],
      );
      for (const s of this.repo.sectionsByIds(ids)) {
        texts.set(s.id, normalizeForSearch(titles ? `${s.label} ${s.heading}` : s.text));
      }
    }
    const metaCache = new Map<number, string[]>();
    const metaOf = (doc: DocumentRow): string[] => {
      let m = metaCache.get(doc.id);
      if (!m) {
        m = [doc.doc_number, doc.summary, doc.issuing_body, doc.signer ?? ''].map(
          normalizeForSearch,
        );
        metaCache.set(doc.id, m);
      }
      return m;
    };
    // a unit row needs the phrase in its own text; a document row may have it in its metadata
    const phrasesOk = (doc: DocumentRow, text: string | undefined): boolean =>
      phrases.every((ph) =>
        text !== undefined
          ? textHasPhrase(text, ph.words)
          : metaOf(doc).some((f) => textHasPhrase(f, ph.words)),
      );
    const plainMatched = (h: { matchedGroups: number[] }) =>
      h.matchedGroups.filter((i) => i < plainCount).length;
    const countOf = (n: number) => (loosePlain === null ? total : n + phrases.length);

    const contentRows: Row[] = [];
    const docAgg = new Map<
      number,
      { fields: Set<IndexField>; score: number; groups: Set<number> }
    >();
    const withContent = new Set<number>();

    for (const hit of hits) {
      const doc = docs.get(hit.documentId);
      if (!doc) continue;
      const isContent = hit.sectionId !== undefined && hit.fields.has(titles ? 'title' : 'text');
      if (
        phrases.length > 0 &&
        !phrasesOk(doc, isContent ? texts.get(hit.sectionId as number) : undefined)
      ) {
        continue;
      }
      const agg = docAgg.get(doc.id) ?? {
        fields: new Set<IndexField>(),
        score: 0,
        groups: new Set<number>(),
      };
      hit.fields.forEach((f) => agg.fields.add(f));
      hit.matchedGroups.filter((i) => i < plainCount).forEach((i) => agg.groups.add(i));
      agg.score = Math.max(agg.score, hit.score);
      docAgg.set(doc.id, agg);
      if (isContent) {
        withContent.add(doc.id);
        contentRows.push({
          doc,
          score: hit.score,
          sectionId: hit.sectionId,
          matchedIn: matchedIn(hit.fields, true),
          matched: countOf(plainMatched(hit)),
          tier: 2,
        });
      }
    }

    const docRows: Row[] = [];
    for (const [id, agg] of docAgg) {
      if (withContent.has(id)) continue;
      docRows.push({
        doc: docs.get(id) as DocumentRow,
        score: agg.score,
        matchedIn: matchedIn(agg.fields, false),
        matched: countOf(agg.groups.size),
        tier: 2,
      });
    }
    return [...contentRows, ...docRows];
  }

  /** Document-number hits and exact "Điều N" units go to the front, once each. */
  private addSpecialRows(
    docs: Map<number, DocumentRow>,
    parsed: ParsedQuery,
    rows: Row[],
    scope: SearchScope,
  ): void {
    const total = parsed.terms.length;
    if (parsed.numberQuery && scope !== 'titles') {
      const wanted = parsed.numberQuery;
      const hit = [...docs.values()].filter((d) =>
        normalizeForSearch(d.doc_number).includes(wanted),
      );
      const ids = new Set(hit.map((d) => d.id));
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].sectionId === undefined && ids.has(rows[i].doc.id)) rows.splice(i, 1);
      }
      for (const doc of hit) {
        rows.push({ doc, score: 1e9, matchedIn: ['number'], matched: total, tier: 0 });
      }
    }
    if (parsed.dieuNumber) {
      const label = `${'Điều'.normalize('NFC')} ${parsed.dieuNumber}`;
      const exact = this.repo.sectionsByLabel(label).filter((s) => docs.has(s.document_id));
      const have = new Map(
        rows.filter((r) => r.sectionId !== undefined).map((r) => [r.sectionId, r]),
      );
      for (const s of exact) {
        const row = have.get(s.id);
        if (row) {
          row.tier = 1;
        } else {
          rows.push({
            doc: docs.get(s.document_id) as DocumentRow,
            score: 1e8,
            sectionId: s.id,
            matchedIn: ['content'],
            matched: total,
            tier: 1,
          });
        }
      }
    }
  }

  private sortRows(rows: Row[], sort: 'relevance' | 'issued_desc', relaxed: boolean): void {
    rows.sort((a, b) => {
      if (sort === 'issued_desc') {
        const d = byIssuedDesc(a.doc, b.doc);
        if (d !== 0) return d;
      } else if (a.tier !== b.tier) {
        return a.tier - b.tier;
      }
      if (relaxed && b.matched !== a.matched) return b.matched - a.matched;
      if (b.score !== a.score) return b.score - a.score;
      const d = byIssuedDesc(a.doc, b.doc);
      return d !== 0 ? d : (a.sectionId ?? 0) - (b.sectionId ?? 0);
    });
  }

  facets(): FacetsResponse {
    const docs = this.repo.allDocuments();
    const types: DocumentTypeDto[] = this.repo.types().map((t) => ({
      id: t.id,
      code: t.code,
      nameVi: t.name_vi,
      nameEn: t.name_en,
      color: t.color,
      documentCount: docs.filter((d) => d.type_id === t.id).length,
    }));
    const bodies = new Map<string, number>();
    for (const d of docs) bodies.set(d.issuing_body, (bodies.get(d.issuing_body) ?? 0) + 1);
    const issuingBodies = [...bodies]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return { types, issuingBodies };
  }
}

function matchedIn(fields: Set<IndexField>, content: boolean): MatchSource[] {
  const out: MatchSource[] = [];
  if (content) out.push('content');
  if (fields.has('docNumber')) out.push('number');
  if (META_FIELDS.some((f) => fields.has(f))) out.push('metadata');
  return out;
}
