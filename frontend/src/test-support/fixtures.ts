import type {
  DocumentDto,
  DocumentTypeDto,
  FacetsResponse,
  IndexStatusResponse,
  SearchResponse,
  SearchResultItem,
} from '@shared/contracts';

export const TYPE_LAW = { id: 1, code: 'law', nameVi: 'Luật', nameEn: 'Law', color: '#8C2F39' };
export const TYPE_DECREE = {
  id: 2,
  code: 'decree',
  nameVi: 'Nghị định',
  nameEn: 'Decree',
  color: '#2F5F8C',
};

export function doc(overrides: Partial<DocumentDto> = {}): DocumentDto {
  return {
    id: 1,
    type: TYPE_LAW,
    docNumber: '100/2015/QH13',
    issuedDate: '2015-11-27',
    effectiveDate: '2016-07-01',
    issuingBody: 'Quốc hội',
    signer: 'Nguyễn Sinh Hùng',
    summary: 'Bộ luật Hình sự',
    pageCount: 225,
    indexStatus: 'done',
    indexError: null,
    needsMetadata: false,
    effectiveStatus: 'in_force',
    createdAt: '2026-12-16 03:08:51',
    ...overrides,
  };
}

export function unitItem(n: number, overrides: Partial<SearchResultItem> = {}): SearchResultItem {
  return {
    document: doc(),
    score: 10 - n / 100,
    matchedIn: ['content'],
    unit: {
      unitId: n,
      kind: 'article',
      pageNo: 30 + n,
      label: `Điều ${n}`,
      heading: 'Tội giết người',
      snippet: `Người nào <mark>giết</mark> <mark>người</mark> ${n}`,
    },
    ...overrides,
  };
}

export function searchResponse(overrides: Partial<SearchResponse> = {}): SearchResponse {
  const items = overrides.items ?? [unitItem(105)];
  return {
    items,
    total: items.length,
    page: 1,
    pageSize: 20,
    highlightTerms: ['giet', 'nguoi'],
    totalDocuments: 1,
    termTotal: 2,
    maxMatched: 2,
    ...overrides,
  };
}

export function facets(overrides: Partial<FacetsResponse> = {}): FacetsResponse {
  const types: DocumentTypeDto[] = [
    { ...TYPE_LAW, documentCount: 2 },
    { ...TYPE_DECREE, documentCount: 1 },
  ];
  return { types, issuingBodies: [{ name: 'Quốc hội', count: 2 }], ...overrides };
}

export const IDLE: IndexStatusResponse = { pending: 0, rebuilding: false };

export function docItem(overrides: Partial<SearchResultItem> = {}): SearchResultItem {
  return { document: doc(), score: 0, matchedIn: [], ...overrides };
}
