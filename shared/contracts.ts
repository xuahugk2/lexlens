export type IndexStatus = 'pending' | 'done' | 'failed' | 'need_ocr';
export type EffectiveStatus = 'upcoming' | 'in_force';
export type SortOrder = 'relevance' | 'issued_desc';

export type ApiErrorCode =
  | 'VALIDATION_FAILED'
  | 'NOT_A_PDF'
  | 'FILE_TOO_LARGE'
  | 'DUPLICATE_FILE'
  | 'DUPLICATE_NUMBER'
  | 'NOT_FOUND'
  | 'FILE_MISSING'
  | 'INDEX_LOADING'
  | 'REVEAL_UNSUPPORTED'
  | 'BACKUP_FAILED'
  | 'FOREIGN_ORIGIN'
  | 'INDEX_BUSY';

export interface ApiError {
  statusCode: number;
  error: string; // short label, e.g. "Not Found"
  code?: ApiErrorCode; // what the frontend branches on
  message: string; // human-readable English message
  details?: FieldError[] | DuplicateDetails; // FieldError[] for VALIDATION_FAILED, DuplicateDetails for the two DUPLICATE_ codes
}

export interface FieldError {
  field: string; // a DocumentInput property name
  message: string;
}

export interface DuplicateDetails {
  existingDocumentId: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number; // 1-based
  pageSize: number; // default 20, maximum 100
}

export interface HealthResponse {
  status: 'ok';
  indexReady: boolean; // false while the search index is being built at startup
  maxUploadBytes: number;
  version: string; // MAJOR.MINOR.PATCH of the running app
}

// The full text of one unit (an Article, a page or the preamble), for copying.
export interface UnitTextResponse {
  unitId: number;
  text: string; // starts with the heading line; lines are as laid out in the PDF
}

export interface DocumentTypeDto {
  id: number;
  code: string; // 'law' | 'decree' | 'circular' | 'decision' | 'resolution' | 'other'
  nameVi: string;
  nameEn: string;
  color: string; // '#RRGGBB'
  documentCount: number;
}

export interface DocumentDto {
  id: number;
  type: Pick<DocumentTypeDto, 'id' | 'code' | 'nameVi' | 'nameEn' | 'color'>;
  docNumber: string;
  issuedDate: string;
  effectiveDate: string | null;
  issuingBody: string;
  signer: string | null;
  summary: string;
  pageCount: number | null;
  indexStatus: IndexStatus;
  indexError: string | null;
  needsMetadata: boolean;
  effectiveStatus: EffectiveStatus; // computed by the backend
  createdAt: string;
}

// Fields of the upload form (sent as multipart fields next to `file`) and of the edit form.
// In multipart, an absent or empty `effectiveDate` or `signer` means null; the server normalizes it.
export interface DocumentInput {
  typeId: number;
  docNumber: string;
  issuedDate: string;
  effectiveDate?: string | null;
  issuingBody: string;
  signer?: string | null;
  summary: string;
}
export type UpdateDocumentRequest = Partial<DocumentInput>;

export interface MetadataSuggestion {
  typeCode?: string; // guessed from the code in the number, e.g. 'circular'
  docNumber?: string;
  issuedDate?: string;
  effectiveDate?: string;
  issuingBody?: string;
  signer?: string;
  summary?: string;
}
export interface SuggestionResponse extends MetadataSuggestion {
  duplicateOf?: DocumentDto; // set when the same PDF is already stored
}

export type SearchScope = 'all' | 'titles';

export interface SearchParams {
  q?: string; // empty or absent: browse mode
  typeId?: number;
  issuingBody?: string;
  issuedFrom?: string;
  issuedTo?: string;
  status?: EffectiveStatus;
  sort?: SortOrder; // default: relevance with a query, issued_desc without
  scope?: SearchScope; // 'titles': only Article labels and titles are searched; default 'all'
  page?: number;
  pageSize?: number;
}

export interface UnitHit {
  unitId: number; // sections.id
  kind: 'article' | 'page' | 'preamble'; // a preamble has no label; the page shows "Preamble"
  pageNo: number; // 1-based; the unit's first page
  label?: string; // e.g. 'Điều 123' (absent for page units)
  heading?: string; // the Article title, e.g. 'Tội giết người'
  snippet: string; // may contain <mark>...</mark>
}

export type MatchSource = 'number' | 'metadata' | 'content';

// One row of the result list: one matching unit, or one document (browse mode, or a metadata-only match).
export interface SearchResultItem {
  document: DocumentDto;
  unit?: UnitHit; // absent for document rows (opens at page 1)
  score: number;
  matchedIn: MatchSource[]; // empty in browse mode
  termMatch?: { matched: number; total: number }; // always present when the search was relaxed
}

export interface SearchResponse extends Paginated<SearchResultItem> {
  highlightTerms: string[]; // query words with their expansions; a quoted phrase is one entry
  relaxed?: boolean; // true when not every word was required
  totalDocuments: number; // distinct documents among all matching rows
  ignoredTerms?: string[]; // query words past the 10-word limit
  termTotal: number; // query terms used (a quoted phrase counts as one)
  maxMatched: number; // best matched count over all results, not only this page
}

export interface FacetsResponse {
  types: DocumentTypeDto[];
  issuingBodies: { name: string; count: number }[];
}

/** A PDF in a type folder whose content is already stored as another document. */
export interface DuplicateFile {
  path: string; // folder/name
  duplicateOf: { id: number; docNumber: string };
}

/** A folder inside a type folder. Rescan only reads the PDFs directly in a type folder, so these are not added. */
export interface NestedFolder {
  path: string; // folder/sub-folder
  files: number; // files of any kind inside it, at any depth
}

export interface DeleteStrayRequest {
  paths: string[]; // duplicate files and nested folders from a rescan result
}

export interface DeleteStrayResponse {
  deleted: string[];
  failed: { path: string; message: string }[];
}

export interface RescanResponse {
  added: DocumentDto[]; // new files found, flagged needsMetadata
  alreadyIndexed: number;
  skippedFolders: string[]; // sub-folders that match no document type
  skippedFiles?: string[]; // files that could not be read this time (folder/name); the next rescan retries
  duplicates?: DuplicateFile[]; // copies of a stored PDF; kept on disk until the person deletes them
  nestedFolders?: NestedFolder[];
  missingFiles: DocumentDto[]; // rows whose PDF is no longer on disk (never deleted automatically)
}

export interface BackupRequest {
  folder: string; // an existing folder on this computer; the backup goes into a new sub-folder
}

export interface BackupResponse {
  folder: string; // the new sub-folder holding this backup
  documents: number;
  files: number; // PDFs copied
  bytes: number;
}

export interface IndexStatusResponse {
  pending: number; // documents still waiting for or in indexing
  rebuilding: boolean;
  lastRebuildError?: string; // set when the last rebuild failed
}

// Every JSON endpoint, keyed by "METHOD path". The frontend client and the route test use this.
export interface ApiEndpoints {
  'GET /api/health': { response: HealthResponse };
  'GET /api/facets': { response: FacetsResponse };
  'GET /api/search': { query: SearchParams; response: SearchResponse };
  'GET /api/units/:id': { params: { id: number }; response: UnitTextResponse };
  'GET /api/documents/needs-metadata': { response: DocumentDto[] };
  'GET /api/documents/:id': { params: { id: number }; response: DocumentDto };
  'POST /api/documents': { body: DocumentInput & { file: Blob }; response: DocumentDto };
  'PATCH /api/documents/:id': {
    params: { id: number };
    body: UpdateDocumentRequest;
    response: DocumentDto;
  };
  'DELETE /api/documents/:id': { params: { id: number }; response: void };
  'GET /api/documents/:id/file': { params: { id: number }; response: Blob };
  'POST /api/documents/:id/reveal': { params: { id: number }; response: void };
  'POST /api/documents/suggestion': { body: { file: Blob }; response: SuggestionResponse };
  'GET /api/documents/:id/metadata-suggestion': {
    params: { id: number };
    response: MetadataSuggestion;
  };
  'POST /api/documents/rescan': { response: RescanResponse };
  'POST /api/documents/rescan/delete': { body: DeleteStrayRequest; response: DeleteStrayResponse };
  'POST /api/backup': { body: BackupRequest; response: BackupResponse };
  'POST /api/backup/reveal': { response: void };
  'POST /api/index/rebuild': { response: IndexStatusResponse };
  'GET /api/index/status': { response: IndexStatusResponse };
}
