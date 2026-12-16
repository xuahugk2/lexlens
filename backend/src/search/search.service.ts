import { Injectable } from '@nestjs/common';
import type {
  DocumentTypeDto,
  FacetsResponse,
  MatchSource,
  SearchResponse,
  SearchResultItem,
  UnitHit,
} from '@shared/contracts';
import { AppError } from '../common/app-error';
import { toDocumentDto } from '../documents/document.mapper';
import { DocumentRow, DocumentsRepository } from '../documents/documents.repository';
import type { SearchParamsDto } from './dto/search-params.dto';
import { parseQuery } from './query';
import { IndexField, SearchIndexService } from './search-index.service';
import { makeSnippet } from './snippet';

const DEFAULT_PAGE_SIZE = 20;
const META_FIELDS: IndexField[] = ['summary', 'issuingBody', 'signer'];

interface Row {
  doc: DocumentRow;
  score: number;
  sectionId?: number;
  matchedIn: MatchSource[];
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
    const { terms, ignoredTerms, highlightTerms } = parseQuery(p.q);

    const docs = new Map(
      this.repo
        .allDocuments()
        .filter((d) => p.typeId === undefined || d.type_id === p.typeId)
        .map((d) => [d.id, d]),
    );

    const rows = terms.length === 0 ? this.browseRows(docs) : this.searchRows(docs, terms);
    if (terms.length > 0) this.sortRows(rows, p.sort ?? 'relevance');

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
      const s = r.sectionId !== undefined ? sections.get(r.sectionId) : undefined;
      if (s) {
        const unit: UnitHit = {
          unitId: s.id,
          kind: s.kind,
          pageNo: s.page_start,
          snippet: makeSnippet(s.text, terms),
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
      termTotal: terms.length,
      maxMatched: terms.length > 0 && rows.length > 0 ? terms.length : 0,
    };
    if (ignoredTerms.length > 0) response.ignoredTerms = ignoredTerms;
    return response;
  }

  private browseRows(docs: Map<number, DocumentRow>): Row[] {
    return [...docs.values()].sort(byIssuedDesc).map((doc) => ({ doc, score: 0, matchedIn: [] }));
  }

  private searchRows(docs: Map<number, DocumentRow>, terms: string[]): Row[] {
    const contentRows: Row[] = [];
    const docFields = new Map<number, { fields: Set<IndexField>; score: number }>();
    const withContent = new Set<number>();

    for (const hit of this.index.searchTerms(terms)) {
      const doc = docs.get(hit.documentId);
      if (!doc) continue;
      const agg = docFields.get(doc.id) ?? { fields: new Set<IndexField>(), score: 0 };
      hit.fields.forEach((f) => agg.fields.add(f));
      agg.score = Math.max(agg.score, hit.score);
      docFields.set(doc.id, agg);
      if (hit.sectionId !== undefined && hit.fields.has('text')) {
        withContent.add(doc.id);
        contentRows.push({
          doc,
          score: hit.score,
          sectionId: hit.sectionId,
          matchedIn: matchedIn(hit.fields, true),
        });
      }
    }

    const docRows: Row[] = [];
    for (const [id, agg] of docFields) {
      if (withContent.has(id)) continue;
      docRows.push({
        doc: docs.get(id) as DocumentRow,
        score: agg.score,
        matchedIn: matchedIn(agg.fields, false),
      });
    }
    return [...contentRows, ...docRows];
  }

  private sortRows(rows: Row[], sort: 'relevance' | 'issued_desc'): void {
    rows.sort((a, b) => {
      if (sort === 'issued_desc') {
        const d = byIssuedDesc(a.doc, b.doc);
        if (d !== 0) return d;
      }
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
