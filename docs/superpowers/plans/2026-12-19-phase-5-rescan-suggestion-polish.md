# Phase 5 Rescan, Suggestion and Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A PDF copied by hand into a type folder becomes a searchable document after "Rescan storage"; picking a PDF in the upload form (or opening a "Needs metadata" document) prefills the fields from the first page; "Rebuild search index" re-extracts everything without changing results; keyboard shortcuts, an accessibility and reduced-motion pass, a performance check on a few hundred documents and a README that reproduces the setup on a new machine.

**Architecture:** Three small backend services behind endpoints already declared in `shared/contracts.ts`: `suggestMetadata` (pure regex function over first-page text, wrapped by two endpoints), `RescanService` (walks `storage/documents/*`, matches by SHA-256, inserts placeholder rows flagged `needs_metadata`, queues indexing) and `IndexingService.rebuild()` (re-queues every document, reports `rebuilding` until the queue drains). The frontend adds the two buttons, a rescan report dialog, form prefill driven by the suggestion calls, and one keyboard hook.

**Tech Stack:** Existing only (NestJS, better-sqlite3, pdfjs-dist 3.11.174, React, TanStack Query, Jest, Vitest). One dev-only script uses pdfkit (already a dependency) to generate the performance corpus.

**Spec:** `docs/lexlens-design.md` sections 6 (Behaviour: edit, Rescan), 7 (steps 5-7, units), 9 (Layout, Forms, Keyboard, Motion and accessibility), 13 (Phase 5), 14 (`MetadataSuggestion`, `SuggestionResponse`, `RescanResponse`, `IndexStatusResponse`, errors `INDEX_BUSY`, `DUPLICATE_FILE`, `FILE_MISSING`), 16 (placeholder values left to the builder). Phase 4 state: `docs/PROGRESS.md`.

## Global Constraints

- Endpoints exactly as in section 14: `POST /api/documents/suggestion` (multipart `file`, 200 `SuggestionResponse`), `GET /api/documents/:id/metadata-suggestion` (200 `MetadataSuggestion`), `POST /api/documents/rescan` (200 `RescanResponse`), `POST /api/index/rebuild` (202 `IndexStatusResponse`). No contract change is planned; if one is needed it is additive and recorded in `docs/PROGRESS.md`.
- A suggestion only prefills; nothing is stored before the user saves. If the suggestion call fails the fields stay empty and the form works as before.
- Rescan never deletes a row or a file. Unknown sub-folders are reported in `skippedFolders` and skipped. A file already known by SHA-256 counts in `alreadyIndexed` even if it sits in another folder.
- Rescanned rows get `needs_metadata = 1`, shown with the existing "Needs metadata" badge until the user saves an edit (an edit clears it; already implemented in Phase 1b).
- `INDEX_BUSY` (409) when a rescan or a rebuild is requested while a rebuild is running. While `rebuilding` or `pending > 0` the page polls `/api/index/status` every 1.5 s (already in `useIndexStatus`).
- Only server-built paths touch the disk; rescan paths come from `readdir` of `storage/documents`, never from the client. Symlinks are not followed.
- UI text English, document data Vietnamese. Button labels: "Rescan storage", "Rebuild search index", "Upload document", "Save changes".
- Every UI task applies the frontend-design skill (design-note section "Storage and shortcuts (Phase 5)", real screenshots at 1280 and 390 px, light and dark).
- Out of scope: OCR (Phase 6), changes to units or ranking.

## Review Focus

- Rescan: a file in an unknown sub-folder, a non-PDF file, a file with a corrupt PDF (indexes as `failed`, still listed), two files with the same name stem (placeholder numbers stay unique), a file name with spaces or Vietnamese letters, a file that is a duplicate of a stored one under another name, a stored row whose file was deleted by hand (reported, never deleted), a symlink, an empty folder, running rescan twice (second run adds nothing).
- Suggestion: a PDF with no text, a scanned PDF, a corrupt or password-protected PDF, a non-PDF upload, a PDF over the size limit, text with several numbers and dates (the first "Số:" line wins), a date with an impossible day, an amending document quoting other numbers.
- Rebuild: results identical before and after on the stand-in PDFs; a rebuild while uploads are pending; a second rebuild request while running (409); a document whose file is missing (ends `failed`, rebuild continues); the server restarted mid-rebuild.
- Shortcuts never fire while typing in an input, textarea, select or contenteditable, with a modifier key (Ctrl, Alt, Meta), while a dialog is open or when the viewer is closed (`n`).
- Form prefill never overwrites text the user already typed, ignores a late suggestion that arrives after the user picked another file, and shows the duplicate notice with a working link.

---

### Task 1: Metadata suggestion from the first page

**Files:**
- Create: `backend/src/text/suggest-metadata.ts`, `backend/src/text/suggest-metadata.spec.ts`
- Create: `backend/src/documents/suggestion.service.ts`, `backend/src/documents/suggestion.e2e.spec.ts`
- Modify: `backend/src/text/pdf-extractor.ts` (export `extractFirstPage`), `backend/src/documents/documents.controller.ts`, `backend/src/documents/documents.module.ts`, `backend/src/routes.spec.ts` (mark both routes implemented)

**Interfaces:**
- Consumes: `MetadataSuggestion`, `SuggestionResponse` from `@shared/contracts`; `extractPages`-style pdf.js reading; `DocumentsRepository.findBySha`, `typeById`/`types()`; `toDocumentDto`.
- Produces: `suggestMetadata(firstPageText: string): MetadataSuggestion`; `extractFirstPage(data: Buffer): Promise<string>` (NFC text of page 1, throws `PdfReadError`); `SuggestionService.forUpload(file: UploadedPdf): Promise<SuggestionResponse>` and `SuggestionService.forDocument(id: number): Promise<MetadataSuggestion>`.

- [ ] **Step 1: Write the failing unit tests** in `suggest-metadata.spec.ts` with a Vietnamese circular header as the fixture (`CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM`, `BỘ CÔNG THƯƠNG`, `Số: 71/2026/TT-BCT`, `Hà Nội, ngày 19 tháng 11 năm 2026`, `THÔNG TƯ`, `Quy định về …`, `Điều 1.`). Assertions: `docNumber === '71/2026/TT-BCT'`, `typeCode === 'circular'`, `issuedDate === '2026-11-19'`, `issuingBody === 'Bộ Công Thương'` (title-cased from the upper-case line above the number, never the "CỘNG HÒA" line), `summary` is the title line plus the "Quy định về …" line joined by a space, `signer` taken from the "KT./TM." or last upper-case name line when present, `effectiveDate` from "có hiệu lực kể từ ngày D tháng M năm Y" or "có hiệu lực từ ngày DD/MM/YYYY" when it appears on page 1. Type table: `QH` → law (also `Luật` title), `NĐ-CP` → decree, `TT` → circular, `QĐ` → decision, `NQ` → resolution, anything else or no number → `typeCode` undefined. More cases: an impossible date (`ngày 31 tháng 2 năm 2026`) leaves `issuedDate` undefined; empty text returns `{}`; two `Số:` lines, the first wins; a numberless Bộ luật page returns only what it finds (no throw).
- [ ] **Step 2: Run** `npx jest suggest-metadata` in `backend`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement `suggestMetadata`** with anchored, case-insensitive regexes over NFC text; every field independent, absent when not found; never throws. Dates validated as real calendar dates.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Write the failing e2e tests** in `suggestion.e2e.spec.ts` (pdfkit-built PDFs from `test-support`): `POST /api/documents/suggestion` with the circular PDF returns the suggestion and no `duplicateOf`; after uploading that same file, the same call returns `duplicateOf` with the stored document; a text-less PDF, a corrupt PDF and a PDF with no recognisable fields each return 200 with `{}`; a `.txt` renamed to `.pdf` returns 415 `NOT_A_PDF`; no file returns 400; `GET /api/documents/:id/metadata-suggestion` for a stored document returns its suggestion, unknown id 404 `NOT_FOUND`, missing file 404 `FILE_MISSING`. A skipped-if-absent real-data case runs `suggestMetadata` over page 1 of each `test-data/*.pdf` and only asserts it does not throw (record the output in the ledger).
- [ ] **Step 6: Run.** Expected: FAIL (404 routes).
- [ ] **Step 7: Implement** `extractFirstPage`, `SuggestionService` and the two controller routes (same PDF checks and size limit as upload; failures after validation degrade to `{}`, never 500). Reuse the upload validation helper rather than copying it.
- [ ] **Step 8: Run** `npm test -w backend`, `npm run lint`. Expected: PASS.

### Task 2: Rescan storage (backend)

**Files:**
- Create: `backend/src/documents/rescan.service.ts`, `backend/src/documents/rescan.e2e.spec.ts`
- Modify: `backend/src/documents/documents.controller.ts`, `documents.module.ts`, `documents.repository.ts` (`listAll` for missing-file check if `allDocuments()` is not enough), `backend/src/storage/storage.service.ts` (`listTypeFolders()`), `backend/src/routes.spec.ts`

**Interfaces:**
- Consumes: `StorageService` (`resolve`, `exists`), `DocumentsRepository` (`types()`, `findBySha`, `findByTypeNumber`, `insert`, `update`), `SearchIndexService.addDocument`, `IndexingService.enqueue`/`status`, `slugify`, `toDocumentDto`.
- Produces: `RescanService.run(): Promise<RescanResponse>`; `StorageService.listTypeFolders(): Promise<{ folder: string; files: string[] }[]>` (plain `.pdf` files only, no symlinks, no sub-sub-folders). Throws `AppError(409, 'INDEX_BUSY', …)` while `IndexingService.status().rebuilding`.

- [ ] **Step 1: Write the failing e2e tests** in `rescan.e2e.spec.ts` using a temp `DATA_DIR`: (a) a PDF copied into `storage/documents/thong-tu/` is returned in `added` with `needsMetadata: true`, `indexStatus` becomes `done` after `idle()`, and a search for a word inside it finds it; (b) placeholder values: `docNumber` is the file name without extension, made unique inside the type by a `-2`, `-3` suffix, `issuedDate` is the file's modified date, `effectiveDate` null, `issuingBody` `Chưa rõ`, `summary` the file name without extension, signer null, `filePath` is the file's own relative path (not renamed); (c) running twice adds nothing and `alreadyIndexed` counts it; (d) a copy of a stored PDF under another name or folder counts as `alreadyIndexed`, not added; (e) a sub-folder `random` is in `skippedFolders` and its files are ignored; a `.txt`, a file with `.pdf` in the middle of its name and a symlink are ignored; (f) a stored row whose file was removed by hand is listed in `missingFiles` and stays in the database; (g) a corrupt `.pdf` is added and ends `failed`; (h) two files whose names differ only by case or accents get distinct numbers; (i) after saving an edit through `PATCH`, `needsMetadata` is false; (j) rescan during a rebuild → 409 `INDEX_BUSY`.
- [ ] **Step 2: Run.** Expected: FAIL (route missing).
- [ ] **Step 3: Implement** `StorageService.listTypeFolders`, `RescanService.run` (hash with a streaming `createHash`, not a whole-file read for files over 50 MB; skip a file larger than the configured limit and report it in `skippedFolders`-style note is NOT added — it is simply logged) and `POST /api/documents/rescan`.
- [ ] **Step 4: Run** the new spec, then `npm test -w backend`. Expected: PASS.

### Task 3: Rebuild search index (backend)

**Files:**
- Modify: `backend/src/indexing/indexing.service.ts`, `indexing.controller.ts`, `backend/src/search/search-index.service.ts` (a `rebuildAll()` that drops and re-adds from SQLite), `backend/src/routes.spec.ts`
- Create: `backend/src/indexing/rebuild.e2e.spec.ts`

**Interfaces:**
- Consumes: `DocumentsRepository.allDocuments`, `IndexingService.enqueue`, `SearchIndexService`.
- Produces: `IndexingService.rebuild(): IndexStatusResponse` (marks every document `pending`, queues them, `status().rebuilding === true` until the queue is drained, then false); `lastRebuildError` set if any document ended `failed` because of an unexpected exception (a missing or corrupt file is a normal `failed` result, not a rebuild error). `POST /api/index/rebuild` returns 202.

- [ ] **Step 1: Write the failing tests**: search results (ids, order, snippets, `highlightTerms`) for five queries are identical before and after a rebuild on a three-document fixture; during the rebuild `GET /api/index/status` reports `rebuilding: true` and `pending > 0`, afterwards `{ pending: 0, rebuilding: false }`; a second `POST` while running → 409 `INDEX_BUSY`; a document whose file was removed ends `failed` and the rebuild still finishes; units from an earlier parser version are replaced (insert a stale `sections` row first and see it gone); rebuild with zero documents completes at once; search keeps answering during a rebuild (index not emptied before documents are re-added: swap the new index in when done, or keep per-document replace).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with per-document replace (the existing `process` already calls `replaceSections` then notifies the search index), so search never sees an empty index.
- [ ] **Step 4: Run** `npm test -w backend`. Expected: PASS.

### Task 4: Frontend, Rescan storage and Rebuild search index

**Files:**
- Create: `frontend/src/components/RescanDialog.tsx`, `RescanDialog.spec.tsx`, `frontend/src/hooks/useRescan.ts`, `useRebuild.ts`, `frontend/src/components/StorageMenu.tsx` (+ spec)
- Modify: `frontend/src/components/TopBar.tsx`, `frontend/src/App.tsx`, `frontend/src/lib/api.ts` (if the endpoints are not yet typed), `frontend/src/styles/index.css`, `docs/superpowers/design-notes/phase-2-ui.md`

**Interfaces:**
- Consumes: `POST /api/documents/rescan`, `POST /api/index/rebuild`, `useIndexStatus` (polling while pending or rebuilding), query keys for search, facets and documents (invalidated when indexing finishes).
- Produces: top bar "Rescan storage" button; a quiet menu beside the theme toggle holding "Rebuild search index" (with a confirmation sentence: it re-reads every PDF and can take a while); `RescanDialog` showing what was found.

- [ ] **Step 1: Write the failing component tests**: clicking "Rescan storage" calls the endpoint, disables the button while running and opens a dialog titled "Rescan finished" with "3 documents added", "12 already indexed", a list of skipped folders ("No document type for: random"), and a list of missing files with "Open" links; nothing found reads "No new files. 12 documents already indexed."; an `INDEX_BUSY` error shows "A rebuild is running. Try again when it finishes." in the dialog; a network error shows the message and a "Try again" button; added documents appear with "Needs metadata" in the list after the status poll finishes (query invalidation asserted through the fake API); "Rebuild search index" asks for confirmation, then calls the endpoint and the page shows the existing indexing badge text "Rebuilding search index…" while polling; Esc closes the dialog and returns focus to the button that opened it.
- [ ] **Step 2: Run** `npx vitest run src/components/RescanDialog src/components/StorageMenu`. Expected: FAIL.
- [ ] **Step 3: Apply the frontend-design skill**: write the design-note section first (the dialog is a plain list with thin rules, no icons, no illustrations; the rebuild item is deliberately quiet and sits in a menu so it is not hit by accident), review against generic defaults, then implement.
- [ ] **Step 4: Run** `npm test -w frontend`, `npm run lint`. Expected: PASS. Check 1280 and 390 px, light and dark, with Playwright screenshots and read them.

### Task 5: Frontend, form prefill and duplicate notice

**Files:**
- Create: `frontend/src/hooks/useSuggestion.ts`, `frontend/src/components/SuggestionNote.tsx` (+ specs)
- Modify: `frontend/src/components/DocumentForm.tsx`, `DocumentForm.spec.tsx`, `frontend/src/lib/api.ts`, `frontend/src/styles/index.css`, `docs/superpowers/design-notes/phase-2-ui.md`

**Interfaces:**
- Consumes: `POST /api/documents/suggestion` (multipart), `GET /api/documents/:id/metadata-suggestion`, `DocumentDto` for `duplicateOf`.
- Produces: `useSuggestion(file | undefined)` returning `{ status: 'idle'|'loading'|'ready'|'failed', suggestion, duplicateOf }`; the form applies a suggestion only to fields the user has not touched.

- [ ] **Step 1: Write the failing tests**: picking a PDF fills number, type (by `typeCode` → the type with that code), issuing body, issued and effective dates (shown DD-MM-YYYY), signer and summary, and shows "Filled from the first page. Check each field before saving."; a field the user already edited is not overwritten; picking a second file discards the first file's late response; a failed call leaves the fields empty and shows nothing alarming (no error banner); `duplicateOf` shows "This PDF is already stored as 71/2026/TT-BCT" with a link that opens that document and disables "Upload document"; editing a document with "Needs metadata" shows an "Apply suggestions from the PDF" button that fills only empty or placeholder fields (placeholder = still equal to the rescan placeholder); `typeCode` unknown to the type list selects nothing.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Apply the frontend-design skill** (the note is one quiet line under the file field, no toast, no animation), implement.
- [ ] **Step 4: Run** `npm test -w frontend`, lint, screenshots as in Task 4. Expected: PASS.

### Task 6: Keyboard shortcuts

**Files:**
- Create: `frontend/src/hooks/useShortcuts.ts`, `useShortcuts.spec.tsx`
- Modify: `frontend/src/App.tsx`, `frontend/src/components/SearchBox.tsx` (ref for focus), `frontend/src/components/ResultList.tsx` (roving selection), `frontend/src/components/ViewerPanel.tsx` (n / Shift+n use the existing match navigation), `README.md` (shortcut list), `docs/superpowers/design-notes/phase-2-ui.md`

**Interfaces:**
- Consumes: result list items, viewer match navigation (`MatchControls` next and previous), `useEscapeToClose` (Esc already closes the viewer, Phase 3).
- Produces: `/` focuses and selects the search box; `j` and `k` move the selection to the next and previous result and open it (scroll into view); `n` and `Shift+n` go to the next and previous match in the PDF; `Esc` closes the viewer. A one-line hint "Shortcuts: / search, j k results, n N matches, Esc close" is available from the title attribute of the search box and in the README.

- [ ] **Step 1: Write the failing tests**: each key does its job; `/` is ignored while typing in any input, textarea, select or contenteditable; no shortcut fires with Ctrl, Alt or Meta, while a dialog or menu is open, or inside the PDF viewer's own focused controls except as specified; `j` on the last result stays put, `k` on the first stays put; `n` with the viewer closed does nothing; holding a key does not queue more than one navigation per frame; `/` is typed normally inside the search box.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** one `keydown` listener in `useShortcuts` (document level, bubble phase, so the Esc capture handler of Phase 3 keeps priority).
- [ ] **Step 4: Run** `npm test -w frontend`. Expected: PASS.

### Task 7: Accessibility, reduced motion and performance

**Files:**
- Create: `scripts/make-perf-corpus.mjs` (dev only, writes 300 small generated PDFs into a temp `DATA_DIR`, never into the repo), `docs/PERFORMANCE.md` is NOT created (results go to `docs/PROGRESS.md`)
- Modify: whatever the audit finds (styles, aria attributes), `frontend/src/styles/index.css`

- [ ] **Step 1: Audit with a real browser** (Playwright + axe-core loaded from a CDN-free local copy if available, otherwise manual checks): keyboard-only run of search, filters, open result, viewer, upload form, rescan dialog, delete dialog; every control reachable with a visible focus ring; dialogs trap focus and restore it; chip menus use `aria-expanded`; status and error messages use `role="status"` or `role="alert"`; colour contrast of muted text, badges and `<mark>` in light and dark (record measured ratios; body text 4.5:1 or more); `prefers-reduced-motion: reduce` removes the viewer slide-in and any transition; forced-colors does not hide `<mark>` or the active chip border (Phase 3 deferred minor). Write each finding as a test where it can be tested (jest-axe is not added; use explicit DOM assertions), then fix.
- [ ] **Step 2: Performance check**: generate 300 documents (about 40 Articles each) with the script, start the server on them and record: startup to ready, index memory (RSS), time for the five Phase 4 queries and a quoted common phrase, rescan time with 300 new files, rebuild time, upload-to-searchable time for one more file. Record numbers in `docs/PROGRESS.md`. If the startup exceeds 5 s or a query exceeds 300 ms, decide (and ledger) between saving the index to a file and optimising the vocabulary scan deferred in Phase 4; do not optimise without a measured failure.
- [ ] **Step 3: Run** `npm run lint && npm run build && npm test`. Expected: exit 0.

### Task 8: README, docs and final checks

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`, `docs/lexlens-design.md` only if the implementation made a spec statement untrue (the design file must describe the system as it is)

- [ ] **Step 1: README** (English): prerequisites (Node version, Windows note for Open folder), clone and install, environment variables (every `AppConfig` key with default), migrations, running in development and as a single server, running tests, folder layout including `storage/documents/<type folder>`, how to rescan (copy PDFs into a type folder, press "Rescan storage", edit the metadata of each "Needs metadata" document), how to rebuild the index, search tips, shortcuts, what to back up (data file and `storage/documents`), troubleshooting (port in use, PDF is `Not searchable yet`, `FILE_MISSING`).
- [ ] **Step 2: Fresh-machine check**: clone the pushed branch's tree into an empty temp directory (copy of the workspace without `node_modules`, `dist`, `data`), follow the README literally (`npm ci`, build, start), upload one PDF through the UI with Playwright and search it. Every command in the README must work as written; fix the README, not the check.
- [ ] **Step 3: `docs/PROGRESS.md`**: last completed phase `5 Rescan, suggestion, polish`, performance numbers, accessibility findings and fixes, deviations, known issues, inputs for Phase 6 (OCR).
- [ ] **Step 4: Run** `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test`. Expected: exit 0; then one real-browser run of the Phase 5 "Done when" list (copy a PDF into a type folder, rescan, find it by a word inside it; suggestions on the stand-in PDFs; rebuild leaves results unchanged; shortcuts).
