# LexLens Phase 1b (Documents backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upload, store, index and search PDFs: storage with path safety, upload validation, Article splitting into `sections`, an in-memory MiniSearch index, and the endpoints `GET /api/documents/:id`, `POST`, `PATCH`, `DELETE`, `GET /api/documents/:id/file` (Range), `GET /api/facets`, `GET /api/index/status`, `GET /api/search`, plus the index state in `GET /api/health`.

**Architecture:** New Nest modules `documents`, `storage`, `indexing`, `search` under `backend/src`, plus a framework-free `text/` folder (normalization, Article splitting, PDF extraction) that the modules call. Splitting is a pure function over `string[]` pages so it is tested without PDFs. One serial in-process queue indexes documents; a finished document is added to the MiniSearch index. All API shapes come from `shared/contracts.ts` (unchanged in this phase unless a mismatch is found, then fixed there first).

**Tech Stack:** NestJS 11 (CommonJS), `better-sqlite3`, `multer` (memory storage), `pdfjs-dist@3.11.174` legacy build (the last CommonJS release; v4+ is ESM-only and breaks the Jest/CommonJS setup), `minisearch`, `pdfkit` (dev, builds test PDFs), `class-validator`.

**Spec:** `docs/lexlens-design.md`: §5 (documents, storage), §7 (pipeline, units), §8 (search; 1b implements only what §13 lists for 1b), §10 (API, errors), §11, §12, §14. Phase 1a is merged; follow its conventions (`AppError`, `ApiExceptionFilter`, `createValidationPipe`, `DatabaseService`, `APP_CONFIG`, `import type` from `@shared/contracts`).

## What the two real texts showed (design input)

The user's PDFs arrive here only as text exports (no page numbers, no headers or footers). Facts measured on them, which this plan relies on:
- Bộ luật Hình sự: 415 headings `Điều 1.` to `Điều 415.`, each once, in order. Bộ luật Tố tụng hình sự: 527 headings, one of them written `Điều 127.Thông báo ...` with **no space after the full stop**.
- 9 and 16 lines respectively start with `Điều <n>` but are cross-references (`Điều 145 của Bộ luật này.`, `Điều 34 và các khoản ...`): they have no full stop right after the number and must not split.
- Amending text quotes Articles at the start of lines with an opening quote (`“Điều 5. ...`): must not split.
- Both start with a preamble (`QUỐC HỘI ... Quốc hội ban hành Bộ luật ...`) of 14 lines before `Điều 1.`; there is no table of contents. Body lines repeat heavily (`a) Có tổ chức;` 121 times), so header and footer removal must be positional, never "any repeated line".
- The Penal Code export notes that its last two pages could not be read (probably scanned images).
Stand-in PDFs built from these texts (Task 12) are local-only test data, not the originals.

## Global Constraints

- Everything in English (identifiers, comments, messages); Vietnamese only as data (§3). TypeScript `strict`; no `any` without a comment.
- Folders always come from `document_types.folder`, never hard-coded; stored file name is `{id}_{slug}.pdf`; documents are exposed by id; a resolved path that leaves `storage/documents/` is rejected (§5).
- Upload: extension, MIME type and `%PDF-` magic bytes; size limit `maxUploadBytes`; duplicates by SHA-256 (§5, §10).
- Normalization maps one UTF-16 code unit to one code unit after NFC, so offsets line up (§7, §8).
- A unit is one Article; a document with fewer than 3 detected Articles is indexed one unit per page; text before the first Article is one `preamble` unit (§7).
- Average text under 50 characters per page gives `need_ocr`; corrupt or password-protected PDFs give `failed` with a readable `index_error` (§7).
- All SQL is parameterized; snippets are HTML-escaped on the server and only `<mark>` survives (§8, §11).
- Dates cross the API as ISO `YYYY-MM-DD`; errors always use `ApiError` with the codes of §10 (§14).
- No git history commands in the workspace; nothing is written to GitHub until the user approves the phase. Real PDFs are never committed (`test-data/` content is git-ignored).
- Out of scope for 1b (later phases): fuzzy, relaxed rerun, quoted phrases, "Điều N" and document-number ranking, the filters `issuingBody`, `issuedFrom`, `issuedTo`, `status` (accepted by the DTO, applied in Phase 4), reveal, both suggestion endpoints, rescan, rebuild, frontend work, serving the built frontend.

## Review Focus

- `Điều 127.Thông báo` (no space after the full stop) must split; `Điều 145 của Bộ luật này.` and `“Điều 5. ...` at a line start must not (Task 2).
- Header and footer removal must only touch the first and last two lines of a page: a 121-times repeated body line such as `a) Có tổ chức;` must survive (Task 2).
- A search with only stop words, with more than 10 words, with `<script>` in it, or with `%`/`'` characters must return a normal response with no 500 and no unescaped HTML (Task 8).
- A client file name like `../../x.pdf` or `Bộ luật.pdf` never influences the stored path; deleting a document while its indexing is queued or running leaves no file, rows or index entries behind (Tasks 9 and 10).
- After a restart (a fresh app on the same data folder), documents left `pending` are indexed and searchable without a new upload, and `GET /api/health` reports `indexReady: false` until the index is built (Tasks 6 and 7).

## File Structure

```
backend/src/
├── text/{normalize.ts, slugify.ts, split-units.ts, pdf-extractor.ts, *.spec.ts}
├── storage/{storage.service.ts, storage.module.ts, storage.service.spec.ts}
├── documents/{documents.repository.ts, document.mapper.ts, documents.service.ts, documents.controller.ts,
│              documents.module.ts, dto/{document-input.dto.ts, update-document.dto.ts}, *.spec.ts}
├── indexing/{indexing.service.ts, indexing.controller.ts, indexing.module.ts, indexing.service.spec.ts}
├── search/{search-index.service.ts, search.service.ts, query.ts, snippet.ts, search.controller.ts,
│           facets.controller.ts, search.module.ts, *.spec.ts}
├── test-support/{pdf-builder.ts, real-data.ts}
├── routes.spec.ts, real-data.spec.ts, upload.e2e.spec.ts
test-data/            # git-ignored PDFs: bo-luat-hinh-su.pdf, bo-luat-to-tung-hinh-su.pdf
```

Commands run from the repo root `/home/claude/lexlens`. `npm test -w backend -- <name>` runs one spec file; the final run of each task is the whole `npm test`.

---

### Task 1: Normalization, slugify and query tokenizing

**Files:** Create `backend/src/text/normalize.ts`, `backend/src/text/slugify.ts`, `backend/src/text/normalize.spec.ts`. Modify `backend/package.json` (no new runtime dependency).

**Interfaces:**
- Produces:
  - `toNfc(s: string): string`
  - `normalizeForSearch(s: string): string`: NFC, then per code unit: NFD, drop combining marks, lowercase, `đ`/`Đ` to `d`; the result has **exactly the same length** as `toNfc(s)` (a code unit that would map to nothing or to several becomes a space or its first letter).
  - `tokenize(normalized: string): string[]`: split on anything that is not `[a-z0-9]`, drop empties.
  - `STOP_WORDS: ReadonlySet<string>`: normalized `cua, va, cac, la, nhung, mot, the, duoc, trong, cho, voi, khi, thi, nay, do, tai, ve`.
  - `slugify(s: string): string`: normalize, strip diacritics including `đ`, lowercase, runs of non-alphanumerics to one `-`, trim `-`; empty input gives `'untitled'`.

- [ ] **Step 1: Write the failing tests** (`normalize.spec.ts`), with these assertions:
  - `normalizeForSearch('Điều 123. Tội giết người')` equals `'dieu 123. toi giet nguoi'`.
  - Length is preserved and character `i` of the output corresponds to character `i` of the NFC input for `'Đường lối, ĐẶC BIỆT, ổ'`.
  - A decomposed input (`'e'` + U+0302 + U+0301, i.e. `ế` in NFD) normalizes to `'e'` with length 1 (NFC first).
  - `tokenize('dieu 5, khoan 2 (a)')` equals `['dieu','5','khoan','2','a']`; `tokenize('71/2026/tt-bct')` equals `['71','2026','tt','bct']`.
  - `STOP_WORDS.has('cua')` is true and `STOP_WORDS.has('toi')` is false.
  - `slugify('71/2026/TT-BCT')` equals `'71-2026-tt-bct'`; `slugify('Nghị định về đường')` equals `'nghi-dinh-ve-duong'`; `slugify('  ')` equals `'untitled'`; `slugify('Quyết định số 5')` contains no uppercase and no accent.
- [ ] **Step 2: Run** `npm test -w backend -- normalize.spec`. Expected: FAIL (modules not found).
- [ ] **Step 3: Implement** the four exports above. Iterate per UTF-16 code unit; use `String.prototype.normalize('NFD')` on the single unit and a `/\p{M}/u` test.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 2: Article splitting

**Files:** Create `backend/src/text/split-units.ts`, `backend/src/text/split-units.spec.ts`.

**Interfaces:**
- Consumes: `toNfc` from Task 1.
- Produces:
  - `export interface UnitDraft { kind: 'article' | 'page' | 'preamble'; label: string; heading: string; pageStart: number; pageEnd: number; ordinal: number; text: string }` (`label` and `heading` are `''` when not applicable; `ordinal` starts at 1; pages are 1-based).
  - `export function stripPageNoise(pages: string[]): string[][]`: returns the lines of every page with page noise removed. Noise is looked for **only in the first two and last two non-empty lines of a page**: a line that is only a page number (`^\d{1,4}$`, `^[-–—]\s*\d{1,4}\s*[-–—]$`, `^(trang|page)\s+\d+( ?/ ?\d+)?$`, case-insensitive), and a line (at most 80 characters) whose form with digits replaced by `#` occurs at the same edge position on at least 60 % of the pages, when the document has at least 4 pages.
  - `export function splitIntoUnits(pages: string[]): UnitDraft[]`.
- Heading rule: a line matches `^Điều (\d{1,4})([a-zđ]?)\.(?:\s*(\S.*))?$` after `toNfc` and trimming trailing spaces; the label is `Điều <n><suffix>`, the heading is the rest of that line trimmed (`''` if none). A full stop directly followed by a letter (`Điều 127.Thông báo`) is a heading. Lines starting with a quote character (`“ " ‘ '`) are never headings.
- Unit text: the unit's lines (including its heading line) joined with `\n`, trimmed; page range from the first and last line of the unit.
- Empty or table-of-contents units: an Article whose body has no text beyond its heading line **and** is immediately followed by another heading is dropped (table-of-contents lines), and so is any unit with empty text. The last Article of a document is kept even if short.
- Fewer than 3 Article units after that: return one `page` unit per non-empty page (`label ''`, `heading ''`, text of the page without noise), instead of Articles and preamble.

- [ ] **Step 1: Write the failing tests** (`split-units.spec.ts`), each with inline page arrays:
  - `splits at Article headings and keeps the preamble`: pages `['QUỐC HỘI\nCăn cứ Hiến pháp\nĐiều 1. Phạm vi\nNội dung một\nĐiều 2. Nhiệm vụ\nNội dung hai\nĐiều 3. Hiệu lực\nNội dung ba']` give 4 units: `preamble` (ordinal 1, label `''`), then `Điều 1` (heading `Phạm vi`), `Điều 2`, `Điều 3`; ordinals 1 to 4; unit 2 text starts with `Điều 1. Phạm vi`.
  - `heading with no space after the full stop splits`: `Điều 127.Thông báo về việc giữ người` yields label `Điều 127` and heading `Thông báo về việc giữ người`.
  - `cross-references and quoted Articles do not split`: lines `Điều 145 của Bộ luật này.`, `Điều 34 và các khoản từ khoản 1`, and `“Điều 5. Quy định mới` inside an Article body stay inside that Article (still 3 Articles in total for the document).
  - `suffix labels`: `Điều 12a. Bổ sung` gives label `Điều 12a`.
  - `an Article spanning pages has pageStart and pageEnd`: Article starting on page 1 and ending on page 2 has `pageStart` 1 and `pageEnd` 2; the next Article starts on page 2.
  - `table of contents lines produce no empty or duplicate units`: pages where page 1 lists `Điều 1. A`, `Điều 2. B`, `Điều 3. C` one per line with no bodies, then pages 2 to 3 hold the real Articles 1 to 3 with bodies: the result has exactly 3 Article units, each with a body.
  - `fewer than 3 Articles falls back to pages`: two pages with one heading each give 2 `page` units with `pageStart` equal to `pageEnd` 1 and 2, `label ''`.
  - `page numbers and repeated headers are removed from the edges only`: 5 pages each starting with the line `LUẬT SỐ 36/2026/QH16`, ending with a page-number line (`- 3 -` style), and containing in the body the line `a) Có tổ chức;` on every page at a middle position: after splitting, no unit text contains `LUẬT SỐ 36`, none contains the page number lines, and `a) Có tổ chức;` is still present.
  - `decomposed Vietnamese in the input is NFC in the output`: a heading typed with combining marks yields label text equal to the NFC `Điều 1`.
  - `empty input gives no units` and `a document with 3 or more Articles never emits page units`.
- [ ] **Step 2: Run** `npm test -w backend -- split-units`. Expected: FAIL.
- [ ] **Step 3: Implement** `stripPageNoise` and `splitIntoUnits` per the rules above: build a flat list of `{line, page}`, split at headings, then apply the drop rules, then number ordinals.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 3: PDF text extraction

**Files:** Create `backend/src/text/pdf-extractor.ts`, `backend/src/test-support/pdf-builder.ts`, `backend/src/text/pdf-extractor.spec.ts`. Modify `backend/package.json` (add `pdfjs-dist@3.11.174`; dev `pdfkit`, `@types/pdfkit`, and a Vietnamese-capable font package or a committed small open-licence TTF under `backend/src/test-support/fonts/`; record the choice as a ledger ruling).

**Interfaces:**
- Consumes: `toNfc`.
- Produces:
  - `export class PdfReadError extends Error { readonly reason: 'corrupt' | 'password' }`
  - `export async function extractPages(data: Buffer): Promise<string[]>`: one NFC string per page, lines joined with `\n` in reading order (group text items by their vertical position), loaded from `pdfjs-dist/legacy/build/pdf.js` with fonts and workers disabled for Node. Yields to the event loop between pages (`await new Promise(setImmediate)`). Throws `PdfReadError`.
  - `export function isTextless(pages: string[]): boolean`: true when the average characters per page is under 50 (also true for zero pages).
  - Test helper `export async function buildPdf(pages: string[], opts?: { password?: string }): Promise<Buffer>`: draws each page's lines with a Vietnamese-capable embedded font.

- [ ] **Step 1: Write the failing tests** (`pdf-extractor.spec.ts`):
  - `extracts one string per page in order`: `buildPdf(['Điều 1. Phạm vi\nNội dung', 'Điều 2. Nhiệm vụ'])` gives 2 pages; page 1 contains the lines `Điều 1. Phạm vi` and `Nội dung` in that order; the text is NFC.
  - `a blank-page PDF is textless`: `isTextless(await extractPages(await buildPdf(['', ''])))` is true; a page of 200 characters is not.
  - `corrupt data throws PdfReadError with reason corrupt`: `Buffer.from('%PDF-1.4 garbage')` and a random buffer both reject with `reason: 'corrupt'`.
  - `a password-protected PDF throws reason password`: `buildPdf(['x'], { password: 'secret' })`.
  - `the event loop is not blocked`: extracting a 30-page PDF lets a `setImmediate` callback scheduled before the call run before the promise resolves.
- [ ] **Step 2: Run** `npm test -w backend -- pdf-extractor`. Expected: FAIL.
- [ ] **Step 3: Implement** `extractPages`, `isTextless`, `PdfReadError` and `buildPdf`. Map pdf.js `PasswordException` to `password` and any other load failure to `corrupt`.
- [ ] **Step 4: Run** the spec. Expected: PASS. If the extracted text of a built PDF shows decomposed or wrongly spaced Vietnamese, fix the helper or the line grouping, not the assertion.

---

### Task 4: Storage service

**Files:** Create `backend/src/storage/storage.service.ts`, `backend/src/storage/storage.module.ts`, `backend/src/storage/storage.service.spec.ts`. Modify `backend/src/app.module.ts` (import `StorageModule`, global).

**Interfaces:**
- Consumes: `APP_CONFIG`, `slugify`.
- Produces `@Injectable() class StorageService`:
  - `documentsRoot: string` (`<storageDir>/documents`).
  - `relativePath(folder: string, id: number, slugSource: string): string` returns `<folder>/<id>_<slug>.pdf`; throws if `folder` does not match `^[a-z0-9]+(-[a-z0-9]+)*$`.
  - `resolve(rel: string): string`: absolute path; throws `Error('Path escapes the storage folder.')` when the result is not inside `documentsRoot` (also for absolute inputs and `..`).
  - `save(rel: string, data: Buffer): Promise<void>` (creates the folder on demand), `move(fromRel, toRel): Promise<void>`, `remove(rel): Promise<void>` (a missing file is not an error), `exists(rel): Promise<boolean>`, `size(rel): Promise<number>`.

- [ ] **Step 1: Write the failing tests** with a temp `storageDir`: `relativePath('thong-tu', 7, '71/2026/TT-BCT')` equals `thong-tu/7_71-2026-tt-bct.pdf`; invalid folders (`'Thong Tu'`, `'../x'`, `''`) throw; `resolve('../outside.pdf')`, `resolve('/etc/passwd')` and `resolve('luat/../../x')` throw; `save` creates a missing folder and the file reads back byte-for-byte; `move` moves the file and creates the target folder; `remove` twice does not throw; `exists` reflects reality.
- [ ] **Step 2: Run** `npm test -w backend -- storage.service`. Expected: FAIL.
- [ ] **Step 3: Implement** the service; resolve with `path.resolve` and compare against the root plus `path.sep`.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 5: Documents repository, mapper and `GET /api/documents/:id`

**Files:** Create `backend/src/documents/documents.repository.ts`, `document.mapper.ts`, `documents.service.ts`, `documents.controller.ts`, `documents.module.ts`, `documents.service.spec.ts`. Modify `app.module.ts`.

**Interfaces:**
- Consumes: `DatabaseService`, `AppError`, `DocumentDto`, `DocumentTypeDto`, `EffectiveStatus`.
- Produces:
  - `interface DocumentRow` (snake_case columns of `documents` plus `type_code, type_name_vi, type_name_en, type_color, type_folder` joined from `document_types`).
  - `@Injectable() class DocumentsRepository` with `insert(data: NewDocument): number` (returns id), `findById(id): DocumentRow | undefined`, `findBySha(sha: string)`, `findByTypeNumber(typeId, docNumber)`, `update(id, fields)`, `delete(id)`, `setIndexResult(id, { status, error, pageCount })`, `listByStatus('pending'): number[]`, `countByStatus('pending'): number`, `allForIndex(): DocumentRow[]`, `types(): DocumentTypeRow[]`, `typeById(id)`.
  - `export function computeEffectiveStatus(effectiveDate: string | null, today?: Date): EffectiveStatus`: `upcoming` when the date is later than today (local date, ISO compare), else `in_force`.
  - `export function toDocumentDto(row: DocumentRow, today?: Date): DocumentDto` (camelCase, `needsMetadata` boolean, `createdAt` as stored).
  - `DocumentsService.get(id: number): DocumentDto` throws `AppError(404, 'NOT_FOUND', 'Document not found.')`.
  - Route `GET /api/documents/:id` with a numeric id pipe; a non-numeric id gives `VALIDATION_FAILED`.

- [ ] **Step 1: Write the failing tests** (build the app via `createApp` with a temp data dir as in `app.spec.ts`, insert rows through `DocumentsRepository`): `GET /api/documents/<id>` returns exactly the `DocumentDto` keys of the contract (`Object.keys` equals the expected list) with `type.code` `'law'` for type 1; `effectiveStatus` is `upcoming` for an effective date tomorrow, `in_force` for today and for null (test `computeEffectiveStatus` directly with a fixed `today`); unknown id gives 404 `NOT_FOUND`; `/api/documents/abc` gives 400 `VALIDATION_FAILED`; `needsMetadata` is `true` when the column is 1.
- [ ] **Step 2: Run** `npm test -w backend -- documents.service`. Expected: FAIL.
- [ ] **Step 3: Implement** repository, mapper, service, controller and module.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 6: Indexing queue and `GET /api/index/status`

**Files:** Create `backend/src/indexing/indexing.service.ts`, `indexing.controller.ts`, `indexing.module.ts`, `indexing.service.spec.ts`. Modify `documents.repository.ts` (add `replaceSections`, `deleteSections`), `app.module.ts`.

**Interfaces:**
- Consumes: `DocumentsRepository`, `StorageService`, `extractPages`, `isTextless`, `PdfReadError`, `splitIntoUnits`, `IndexStatusResponse`.
- Produces `@Injectable() class IndexingService implements OnApplicationBootstrap`:
  - `enqueue(id: number): void`; `cancel(id: number): void` (removes it from the queue; a job already running checks a cancel flag before writing and discards its result); `status(): IndexStatusResponse` (`pending` = documents with status `pending`, `rebuilding: false`, no `lastRebuildError`); `idle(): Promise<void>` resolves when the queue is empty and nothing is running (used by tests); `onIndexed` hook: `setIndexedListener(fn: (documentId: number) => void): void`, called after a document reaches `done` (Task 7 sets it).
  - Job for a document: read the file through `StorageService`; `extractPages`; on `PdfReadError` set `failed` with `index_error` `'The PDF is corrupt and cannot be read.'` or `'The PDF is password-protected.'`; if `isTextless` set `need_ocr` (no sections, `page_count` set); otherwise `splitIntoUnits`, replace the document's `sections` rows in one transaction, set `page_count` and `done`. A missing file sets `failed` with `'The PDF file is missing from storage.'`. Any other error sets `failed` with `'Indexing failed.'` and is logged with its stack.
  - `onApplicationBootstrap` re-enqueues every document still `pending` (startup recovery).
  - `GET /api/index/status` returns `IndexStatusResponse`.

- [ ] **Step 1: Write the failing tests** (app on a temp dir; helper that writes a built PDF into storage and inserts a `pending` row through the repository):
  - `indexes a PDF into sections`: a 4-page built PDF with `Điều 1.` to `Điều 3.` and a preamble ends `done`, `page_count` 4, `sections` has 4 rows (1 preamble, 3 article) with the right `page_start`/`page_end`, `ordinal` 1 to 4 and the label `Điều 2` on the third.
  - `a PDF without text ends need_ocr` (no sections); `a corrupt file ends failed` with the corrupt message; `a password-protected file ends failed` with the password message; `a missing file ends failed`.
  - `status counts pending` before `idle()` resolves and is 0 after.
  - `cancel` of a queued job leaves the document `pending` and writes no sections; cancelling the running job discards its result (no sections after `idle()`).
  - `a fresh app on the same data folder re-queues pending documents` (create app 1, insert a pending row and file, close app 1 without letting the job run, create app 2, `idle()`, status `done`).
  - `GET /api/index/status` returns `{ pending: <n>, rebuilding: false }` and no other keys.
- [ ] **Step 2: Run** `npm test -w backend -- indexing.service`. Expected: FAIL.
- [ ] **Step 3: Implement** the service as a single-consumer async queue (a `while` loop over an array, started on `enqueue`), and the controller.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 7: In-memory search index and the health state

**Files:** Create `backend/src/search/search-index.service.ts`, `search.module.ts`, `search-index.service.spec.ts`. Modify `health.controller.ts`, `indexing.service.ts` (hook), `package.json` (add `minisearch`), `app.module.ts`.

**Interfaces:**
- Consumes: `DocumentsRepository` (`allForIndex`, sections by document), `normalizeForSearch`, `tokenize`.
- Produces `@Injectable() class SearchIndexService implements OnApplicationBootstrap`:
  - `ready: boolean` (false until the first build finishes) and `whenReady(): Promise<void>` (resolves when the build is done; used by tests).
  - Index records: one per unit `{ id: 'u<sectionId>', documentId, text, docNumber, summary, issuingBody, signer }` and one per document `{ id: 'd<documentId>', documentId, docNumber, summary, issuingBody, signer }`, all fields normalized with `normalizeForSearch`; `text` boost 1, `docNumber` 0.5, `summary` 0.4, `issuingBody` 0.3, `signer` 0.3; custom `tokenize`; **no fuzzy, no prefix** in 1b.
  - `addDocument(id: number): void` (removes the document's old records, then adds its current ones; a document without sections only gets its document record); `removeDocument(id: number): void`.
  - `searchTerms(terms: string[]): RawHit[]` where `RawHit = { id: string; documentId: number; score: number; fields: Set<'text' | 'docNumber' | 'summary' | 'issuingBody' | 'signer'> ; sectionId?: number }`; all terms required (`combineWith: 'AND'`), `fields` taken from MiniSearch's `match` info.
  - Built at `onApplicationBootstrap` **without blocking `listen`** (start an async build chunked over documents, set `ready` at the end); `IndexingService` calls `addDocument` after a document is `done`.
  - `GET /api/health` returns `indexReady: searchIndex.ready`.

- [ ] **Step 1: Write the failing tests**: after `whenReady()` a document with units `Điều 1. ... giết người` is found by `['giet','nguoi']` (the unit record with `text` in `fields`); `['dieu']` matches units whose text starts `Điều`; a term only in the summary gives a hit whose `fields` is only `summary` (the document record and the unit records); `removeDocument` makes the document unfindable; `addDocument` after a metadata change (PATCH-like update in the repository) finds the new number and not the old one; health reports `indexReady: false` for a build deliberately held back by a stub that delays `allForIndex` (assert before releasing it) and `true` after; documents indexed before a restart are found after the second app finishes building.
- [ ] **Step 2: Run** `npm test -w backend -- search-index`. Expected: FAIL.
- [ ] **Step 3: Implement** the service, wire the indexing hook and the health flag.
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 8: Search service, snippets, `GET /api/search` and `GET /api/facets`

**Files:** Create `backend/src/search/query.ts`, `snippet.ts`, `search.service.ts`, `search.controller.ts`, `facets.controller.ts`, `dto/search-params.dto.ts`, `query.spec.ts`, `snippet.spec.ts`, `search.service.spec.ts`. Modify `search.module.ts`.

**Interfaces:**
- Consumes: `SearchIndexService`, `DocumentsRepository`, `toDocumentDto`, `normalizeForSearch`, `tokenize`, `STOP_WORDS`, contract types.
- Produces:
  - `parseQuery(q: string | undefined): { terms: string[]; ignoredTerms: string[]; highlightTerms: string[] }`: normalize, tokenize, drop stop words, dedupe keeping order, first 10 are used and the rest go to `ignoredTerms`; `highlightTerms` equals `terms`. Quote characters are treated as separators in 1b.
  - `makeSnippet(text: string, terms: string[], maxLength?: number): string`: crops (default 220 characters) around the first position where a normalized term occurs as a whole word in `normalizeForSearch(text)` (the same offsets apply to `text`), adds `…` at cropped ends, escapes `& < > " '` and wraps each term occurrence in `<mark>`; with no occurrence returns the escaped start of the text.
  - `SearchService.search(params: SearchParamsDto): SearchResponse` and routes `GET /api/search`, `GET /api/facets`.
  - DTO `SearchParamsDto`: all `SearchParams` fields, `q` at most 500 characters, `typeId` int, `sort` in `relevance|issued_desc`, `page` int at least 1 (default 1), `pageSize` int 1 to 100 (default 20); `issuingBody`, `issuedFrom`, `issuedTo`, `status` are accepted and ignored until Phase 4.
- Behaviour: search not ready gives `AppError(503, 'INDEX_LOADING', 'The search index is still loading.')`. Empty `q`, or a `q` whose terms are all stop words, is browse mode: one document row per document (optionally filtered by `typeId`), `sort` default `issued_desc` (ties by id descending), `matchedIn: []`, `highlightTerms: []`, `termTotal: 0`, `maxMatched: 0`. With terms: take `searchTerms(terms)`; a unit hit whose `fields` contain `text` becomes a unit row (`unit` with `unitId`, `kind`, `pageNo` = `page_start`, `label` and `heading` only when non-empty, `snippet` from SQLite text of that unit only; `matchedIn` contains `'content'`, plus `'number'` or `'metadata'` when those fields also matched); documents with hits but no content unit become one document row (`matchedIn` `['number']` if `docNumber` matched, else `['metadata']`). Rows ordered by score descending (relevance) or by document `issued_date` descending then score (`issued_desc`); `typeId` filters documents; pagination counts rows; `totalDocuments` = distinct documents over all rows; `termTotal` = `terms.length`; `maxMatched` = `termTotal` when there is at least one row, else 0 (every row matched all words in 1b); `relaxed` absent; `ignoredTerms` present only when non-empty. `termMatch` absent.
- Facets: `types` = all `document_types` with `documentCount` per type (zero included, independent of any query); `issuingBodies` = distinct bodies with counts, ordered by name.

- [ ] **Step 1: Write the failing tests.**
  - `query.spec.ts`: `parseQuery('Giết người')` gives terms `['giet','nguoi']`; `parseQuery('của và')` gives empty terms; 12 distinct words give 10 terms and 2 `ignoredTerms`; `parseQuery('"tội" tội')` dedupes to one term; `parseQuery(undefined)` gives empty arrays.
  - `snippet.spec.ts`: `makeSnippet('Điều 5. Tội giết người là...', ['giet','nguoi'])` wraps `giết` and `người` as `<mark>giết</mark>` and `<mark>người</mark>` keeping the original accents; `'<script>alert(1)</script> giết'` with term `giet` contains `&lt;script&gt;` and no raw `<script`; a 2000-character text is cropped to about `maxLength` with `…`; a term absent from the text returns an escaped prefix; `'AT&T "x"'` is escaped.
  - `search.service.spec.ts` (app with two indexed built PDFs, one containing `giết người` in Điều 123 on page 2 and one unrelated; summaries set so one document's summary contains `logistics`): query `giet nguoi` returns one unit row with `unit.label` `Điều 123`, `unit.pageNo` 2, `snippet` containing `<mark>`, `matchedIn` containing `'content'`, `termTotal` 2, `maxMatched` 2, `highlightTerms` `['giet','nguoi']`; `dieu` finds units starting `Điều`; `logistics` returns exactly one row with no `unit`, `matchedIn` `['metadata']`; the document number as a word matches with `['number']`; empty `q` lists all documents newest first (check with three issued dates) with no `unit`; `typeId` of another type returns no rows; `page` 2 with `pageSize` 1 returns the second row and the same `total`; `sort=issued_desc` with a query orders by issued date; `q` with 12 words reports `ignoredTerms`; `q=<script>` and `q=100%25` and `q='; DROP TABLE documents; --` return 200 with `items` an array and the `documents` table still existing; the response key set of `SearchResponse` and of each `SearchResultItem` equals the contract's; search before the index is ready gives 503 `INDEX_LOADING`.
  - Facets test: `GET /api/facets` returns all 6 types with counts that match the inserted documents and `issuingBodies` with counts.
- [ ] **Step 2: Run** `npm test -w backend -- query.spec snippet.spec search.service`. Expected: FAIL.
- [ ] **Step 3: Implement** the four modules and the two controllers. Read unit text and metadata from SQLite only for the rows of the requested page.
- [ ] **Step 4: Run** the specs. Expected: PASS.

---

### Task 9: Upload, `POST /api/documents`

**Files:** Create `backend/src/documents/dto/document-input.dto.ts`, `backend/src/documents/upload.e2e.spec.ts`. Modify `documents.service.ts`, `documents.controller.ts`, `documents.repository.ts`, `package.json` (add `multer`, `@types/multer`).

**Interfaces:**
- Consumes: `StorageService`, `IndexingService.enqueue`, `AppError`, `DocumentInput`.
- Produces: `POST /api/documents` (multipart: `file` plus `DocumentInput` fields) returning `201 DocumentDto` with `indexStatus: 'pending'`, and `DocumentsService.create(input: DocumentInputDto, file: Express.Multer.File): Promise<DocumentDto>`.
- `DocumentInputDto`: `typeId` int (must exist, else `VALIDATION_FAILED` on `typeId`), `docNumber` non-empty at most 100, `issuedDate` a real calendar date `YYYY-MM-DD`, `effectiveDate` optional (an empty string becomes null; a real date otherwise), `issuingBody` non-empty, `signer` optional (empty to null), `summary` non-empty at most 2000. Multipart strings are converted (`typeId` to number).
- Order of checks: file present (else `VALIDATION_FAILED` field `file`), size over `maxUploadBytes` gives `FILE_TOO_LARGE` 413 (use the multer `limits.fileSize` and map `LIMIT_FILE_SIZE`), extension `.pdf` (case-insensitive) and MIME `application/pdf` and the first five bytes `%PDF-` else `NOT_A_PDF` 415, field validation, SHA-256 duplicate gives `DUPLICATE_FILE` 409 with `details.existingDocumentId`, `(typeId, docNumber)` duplicate gives `DUPLICATE_NUMBER` 409 with `details.existingDocumentId`.
- Storing: insert the row inside a transaction with an empty `file_path`, compute `storage.relativePath(type.folder, id, docNumber)`, write the file, update `file_path` and `file_name` (generated name, never the client's), enqueue indexing; if writing the file fails, delete the row and rethrow; if the DB step fails after the file was written, remove the file.

- [ ] **Step 1: Write the failing tests** (`upload.e2e.spec.ts`, supertest `.attach`, using `buildPdf`):
  - `uploads a PDF into the folder of its type`: type `nghi-dinh` (id 2) creates `storage/documents/nghi-dinh/<id>_<slug>.pdf` on disk, returns 201 with `indexStatus: 'pending'`, the `DocumentDto` key set, and `GET /api/documents/:id` returns the same; after `idle()` the status is `done` and sections exist.
  - `rejects a non-PDF`: a `.txt` file, a `.pdf` named file with text content and a file with MIME `text/plain` each give 415 `NOT_A_PDF` and leave no file or row.
  - `rejects a file over the limit` with 413 `FILE_TOO_LARGE` (app config `maxUploadBytes` 1000).
  - `rejects the same PDF twice` with 409 `DUPLICATE_FILE` and `details.existingDocumentId` of the first; `rejects the same type and number with a different PDF` with 409 `DUPLICATE_NUMBER`; the same number in another type is accepted.
  - `field errors list every field`: missing `docNumber`, `issuedDate` `31-12-2026`, `typeId` 999 give 400 `VALIDATION_FAILED` with `details` naming `docNumber`, `issuedDate`, `typeId`; `2026-02-30` is rejected; empty `effectiveDate` and absent `signer` are stored as null.
  - `a hostile client file name never reaches the disk`: file names `../../evil.pdf` and `Bộ luật.pdf` produce stored paths matching `^luat/\d+_[a-z0-9-]+\.pdf$` and nothing outside `storage/documents`.
  - `a text-less PDF ends as need_ocr and a corrupt one (valid %PDF- header, garbage body) as failed with a reason` via the upload route and `idle()`.
- [ ] **Step 2: Run** `npm test -w backend -- upload.e2e`. Expected: FAIL.
- [ ] **Step 3: Implement** the DTO, the multer wiring (`FileInterceptor('file', { storage: memoryStorage(), limits })` with the size from `APP_CONFIG`), and the service as specified.
- [ ] **Step 4: Run** the spec, then `npm test`. Expected: PASS.

---

### Task 10: `PATCH` and `DELETE`

**Files:** Modify `documents.service.ts`, `documents.controller.ts`, `documents.repository.ts`, `dto/update-document.dto.ts` (create). Test: `backend/src/documents/documents.patch-delete.spec.ts`.

**Interfaces:**
- Consumes: `StorageService.move/remove`, `IndexingService.cancel`, `SearchIndexService.addDocument/removeDocument`, `DocumentInputDto` rules (all optional).
- Produces: `PATCH /api/documents/:id` (`UpdateDocumentRequest`, any subset, `200 DocumentDto`), `DELETE /api/documents/:id` (`204`).
- PATCH rules: same validation as upload per provided field; an empty body is accepted and changes nothing except clearing `needs_metadata`; a changed `typeId` or `docNumber` moves the file to the new folder and name **before** the database update and moves it back if the update fails; `(typeId, docNumber)` clash with another document gives `DUPLICATE_NUMBER` (the document itself is not a clash); every successful PATCH sets `needs_metadata = 0`; `file_path` is updated when the file moved; then `SearchIndexService.addDocument(id)`.
- DELETE rules: `IndexingService.cancel(id)`, delete the rows (sections cascade) in a transaction, then remove the file (a missing file is fine), then `SearchIndexService.removeDocument(id)`; unknown id gives 404 `NOT_FOUND`.

- [ ] **Step 1: Write the failing tests:**
  - `patch edits metadata without touching the file`: new `summary` is returned and found by search; file path unchanged.
  - `patch of type and number moves and renames the file`: from `luat` to `thong-tu` with a new number, the old path is gone, the new path `thong-tu/<id>_<new-slug>.pdf` exists, the DTO shows the new type, and searching the old number finds nothing while the new number finds the document.
  - `patch undoes the move when the database update fails`: force the update to fail (stub `DocumentsRepository.update` to throw once) and assert the file is back at the old path and the response is a 500 `ApiError` (no stack).
  - `patch rejects a duplicate number` 409 `DUPLICATE_NUMBER`; patching to the same values as now is accepted; an invalid date gives `VALIDATION_FAILED` naming `issuedDate`; `PATCH` of a `needsMetadata` document sets it false.
  - `delete removes file, rows, sections and index entries`: afterwards `GET` gives 404, the file is gone, `sections` has no rows for it and search finds nothing; deleting twice gives 404 the second time.
  - `delete while indexing is queued leaves nothing behind`: enqueue, delete before `idle()`, then `idle()`; no sections, no file, no rows, no index entries.
- [ ] **Step 2: Run** `npm test -w backend -- patch-delete`. Expected: FAIL.
- [ ] **Step 3: Implement** the two operations and the update DTO.
- [ ] **Step 4: Run** the spec, then `npm test`. Expected: PASS.

---

### Task 11: File streaming with Range

**Files:** Modify `documents.controller.ts`, `documents.service.ts`. Test: `backend/src/documents/file-stream.spec.ts`.

**Interfaces:**
- Consumes: `StorageService.resolve/size/exists`.
- Produces: `GET /api/documents/:id/file`: `200` with `Content-Type: application/pdf`, `Content-Disposition: inline; filename="<generated file_name>"`, `Accept-Ranges: bytes`, `Content-Length`; a valid single `Range: bytes=a-b`, `bytes=a-` or `bytes=-n` gives `206` with `Content-Range: bytes a-b/size`; an unsatisfiable range gives `416` with `Content-Range: bytes */size`; a missing document gives 404 `NOT_FOUND`; a row whose file is gone gives 404 `FILE_MISSING` with the message `The PDF file is missing from storage. Run Rescan storage.`.

- [ ] **Step 1: Write the failing tests:** full download equals the uploaded bytes; `Range: bytes=0-9` returns 10 bytes equal to the file start with 206 and the right `Content-Range`; `bytes=-5` returns the last 5 bytes; `bytes=5-` returns from byte 5; `bytes=999999-` gives 416; a malformed `Range` is ignored and gives 200; `FILE_MISSING` after deleting the file from disk; `NOT_FOUND` for an unknown id; headers `content-type` and `content-disposition: inline`.
- [ ] **Step 2: Run** `npm test -w backend -- file-stream`. Expected: FAIL.
- [ ] **Step 3: Implement** with `fs.createReadStream(path, { start, end })` piped to the response (`@Res()` with the exception filter still used for errors raised before streaming starts).
- [ ] **Step 4: Run** the spec. Expected: PASS.

---

### Task 12: Contract check, real-data tests, documentation and delivery report

**Files:** Create `backend/src/routes.spec.ts`, `backend/src/test-support/real-data.ts`, `backend/src/real-data.spec.ts`, `test-data/.gitkeep`. Modify `.gitignore` (add `test-data/*` and `!test-data/.gitkeep`), `README.md`, `docs/PROGRESS.md`, `.env.example` only if a variable was added.

**Interfaces:**
- Consumes: everything above; `ApiEndpoints` from `@shared/contracts`.
- Produces: `routes.spec.ts` with `const PHASE: Record<keyof ApiEndpoints, '1a' | '1b' | '3' | '5'>` (a `Record` over the contract's keys, so a key added to the contract without a line here fails the compile) and a test that the routes registered in the running app (read from Express's router) equal exactly the keys marked `1a` or `1b`, written as `METHOD /api/path` with `:id` params; the later-phase keys (`reveal` 3; both suggestions and rescan and rebuild 5) must be absent.
- `real-data.ts`: `realPdfPaths(): { penal?: string; procedure?: string }` for `test-data/bo-luat-hinh-su.pdf` and `test-data/bo-luat-to-tung-hinh-su.pdf`; `real-data.spec.ts` skips each real test with a printed message `Skipped: real PDFs not found in test-data/` when a file is absent.

- [ ] **Step 1: Write the failing tests.**
  - `routes.spec.ts` as described.
  - `real-data.spec.ts` (each skipped when its file is absent): Penal Code: uploading it ends `done`, sections contain exactly 415 articles labelled `Điều 1` to `Điều 415` in order, each once, plus one `preamble` unit whose text contains `Quốc hội ban hành Bộ luật Hình sự`; `Điều 1` has `heading` `Nhiệm vụ của Bộ luật Hình sự`; a search for `giet nguoi` returns at least one unit row whose `unit.label` starts `Điều` and whose snippet contains `<mark>`; `dieu` returns rows. Criminal Procedure Code: 527 articles `Điều 1` to `Điều 527` each once, `Điều 127` has heading starting `Thông báo về việc giữ người`; no unit text contains a line that is only a page number; no two units share the same label and no unit is empty. For both: re-uploading the same file gives 409 `DUPLICATE_FILE`.
- [ ] **Step 2: Run** `npm test -w backend -- routes.spec real-data`. Expected: `routes.spec` FAIL until the table is right; real-data tests skip with the message when the PDFs are absent.
- [ ] **Step 3: Create the stand-in PDFs for this workspace** (local only, never committed): from the two attached text exports build `test-data/bo-luat-hinh-su.pdf` and `test-data/bo-luat-to-tung-hinh-su.pdf` with a script kept in the scratchpad (Python `reportlab` with DejaVu Sans, one line of text per original line, about 45 lines per page, a repeated header line and a `- N -` page footer on every page so noise removal is exercised). Fix any splitting defect the real-data tests then show by adding a failing unit test in `split-units.spec.ts` first.
- [ ] **Step 4: Run the whole suite and the checks.** `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test`. Expected: all exit 0, no skipped real-data test in this workspace. Check that `git status` is not used; list `test-data/` and confirm `.gitignore` excludes its PDFs.
- [ ] **Step 5: Manual end-to-end check.** Start the built server, upload a stand-in PDF with `curl -F file=@... -F typeId=1 ...`, poll `GET /api/index/status` until `pending` is 0, run `GET /api/search?q=giet%20nguoi`, fetch `GET /api/documents/1/file` with a `Range` header, then `DELETE`; record the real outputs.
- [ ] **Step 6: Update the docs.** README: new sections "Adding documents" (upload through the API for now), the `test-data/` convention and how to place the real PDFs, running real-data tests. `docs/PROGRESS.md`: last completed phase `1b Documents backend`; the endpoints now present; contract changes (`none` or the exact fix); deviations (including the `pdfjs-dist@3.11.174` pin and the test font choice); known issues (the stand-in PDFs are not the originals and **must be re-checked with the real PDFs on the user's machine**: Article counts, headers and footers, the two possibly scanned last pages of the Penal Code; filters other than `typeId` and the Phase 4 matching are not implemented; built frontend still not served); inputs for the next phase (Phase 2 needs nothing new); phase history.
- [ ] **Step 7: Prepare the delivery report** (no archive, no git commands): summary, how to run and test, the real command results, a note on the stand-in PDFs and what the user should run with the real ones (`npm test` with the files in `test-data/`), proposed commit messages in the §15 format, each ending `Phase: 1b Documents backend`, grouped as (1) `feat(text)`: normalization, splitting, PDF extraction; (2) `feat(documents)`: storage, repository, upload, patch, delete, file streaming; (3) `feat(indexing)`: queue and sections; (4) `feat(search)`: index, search, facets, health state; (5) `test(backend)`: route/contract test and real-data tests; (6) `docs`: README and PROGRESS; the branch name `feat/p1b-documents-backend` (created from the updated `main` only after the user approves); the files that must not be committed (`.env`, `data/`, `test-data/*.pdf`, `node_modules`, `dist`, logs). Then wait for the user's approval before any push.
