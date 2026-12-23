# Progress

## Current state

Last completed phase: **5 Rescan, suggestion, polish**.

- Run: `npm run build`, then `npm start -w backend` and open http://127.0.0.1:3000
- Install: `npm install`, then copy `.env.example` to `.env`
- Develop: `npm run dev` (backend 3000, frontend 5173)
- Verify: `npm run lint && npm run build && npm test`
- Migrate: `npm run migrate`
- Environment variables: `PORT`, `DATA_DIR`, `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `FRONTEND_DEV_PORT` (see README)

## What exists now

- Endpoints: `GET /api/health`, Swagger UI at `GET /api/docs`, `POST /api/documents`, `GET|PATCH|DELETE /api/documents/:id`, `GET /api/documents/:id/file` (Range supported), `POST /api/documents/:id/reveal` (204; Windows only, 501 `REVEAL_UNSUPPORTED` elsewhere), `GET /api/index/status`, `GET /api/search`, `GET /api/facets`, `POST /api/documents/suggestion`, `GET /api/documents/:id/metadata-suggestion`, `POST /api/documents/rescan`, `POST /api/index/rebuild`
- PDF text extraction, split by Điều (page fallback when fewer than 3 Articles), background indexing queue, in-memory MiniSearch index rebuilt at startup
- Search: AND of query words, accent-insensitive, `typeId` filter, snippets with `<mark>`
- Migrations `001_create_core_tables` and `002_seed_document_types`
- Local-only protection (127.0.0.1 bind, foreign Host/Origin rejected with 403 `FOREIGN_ORIGIN`, no CORS headers)
- Uniform `ApiError` responses and validation
- Frontend page showing the server status through the dev proxy

- Frontend: one page at `/` with all state in the URL (`q`, `typeId`, `issuingBody`, `issuedFrom`, `issuedTo`, `status`, `sort`, `doc`, `p`); light and dark theme saved as `lexlens-theme`; search with Article rows, browse mode, filter chips (type with counts, issuing body, issued date, status) and a sort menu; upload, edit and delete from the UI; index status badges; works down to phone width. The backend serves `frontend/dist` when it exists.
- The document panel shows the PDF (pdf.js, only pages near the screen are drawn), highlights the search words (accent-insensitive, a phrase wrapped over lines is marked on each line), shows "Match N of M" with Previous and Next, Open folder, Edit and Delete; `Esc` closes it. On a phone the facts and actions sit behind "Document details". A page opened without a match on it (such as a metadata-only hit) stays on that page and shows the total ("N matches").

- Search (Phase 4): query parser (plain words, quoted phrases, `Điều N`, document numbers), fuzzy and prefix expansion from the index vocabulary, strict run then a relaxed "most words" rerun when fewer than 3 rows, filters and sort applied before ranking, snippets that skip the Article heading and mark phrases.

- Rescan, suggestion, polish (Phase 5): **Rescan storage** adds PDFs found in the type folders (placeholder details, badge Needs metadata, never deletes); the upload form is filled from the first page (number, type from the suffix such as QH/NĐ/TT/QĐ/NQ, issuing body, issued and effective date, signer, summary) without overwriting what was typed, with a duplicate notice; **Apply suggestions from the PDF** in the edit form of a Needs metadata document; **Rebuild search index** (More menu) with a "Rebuilding search index…" banner and `INDEX_BUSY` (409) for overlapping rebuild/rescan; keyboard shortcuts `/`, `j`/`k`, `n`/`Shift+n`, `Esc`; result count and empty states announced (`role="status"`); forced-colors rules for highlights and the active chip.

## Performance (Phase 5, `scripts/make-perf-corpus.mjs`: 300 PDFs, 40 Articles each, 12,000 Articles, 8.3 MB)

- Startup to ready: 0.6 s empty, 1.75 s with the 300 documents. Memory: 186 MB idle, about 500 MB right after a full rebuild (pdf.js garbage, not returned yet).
- Rescan of 300 new files: 5.6 s, then 3.1 s until all are indexed. Rebuild of all 300: 7.0 s. Upload of one more PDF to searchable by its details: 0.06 s.
- Queries, median of 5: words 97 ms, fuzzy 65 ms, `Điều N` 34 ms, document number 6 ms, type filter plus sort 19 ms, relaxed rerun 118 ms, quoted phrase present in all 12,000 Articles 286 ms (1421 ms before the fix below).
- Fix on a measured failure: the quoted-phrase check normalized every candidate text character by character and compiled a RegExp per unit. `normalizeForSearch` now maps only non-ASCII units (cached) and `textHasPhrase` reuses one compiled RegExp per phrase. The worst case is artificial (the phrase is in every Article); a real code has a few hundred Articles. Saving the index to a file was not needed.

## Accessibility (Phase 5, real browser)

- Every control in the tab order shows a 2 px focus ring; dialogs are native modal dialogs (focus stays inside, returns to the button that opened them); chip menus expose `aria-haspopup` and `aria-expanded`; animations are off under `prefers-reduced-motion: reduce`.
- Contrast (WCAG ratio): light theme muted text 5.35 on the page, 5.73 on cards, 5.06 on washes; body text 12.78; highlight 9.91; focus ring 5.34. Dark theme muted 7.36, 6.60, 5.93; body 14.42; focus ring 8.13. Warning and danger badges 5.9 and 6.5 or higher.
- Finding fixed: the result count and the empty/no-result messages were not announced; they are `role="status"` now. Phase 3 deferred minor fixed: under forced colors `<mark>`, the PDF highlight outline and the active filter chip border stay visible.

## Contract changes

Phase 5 added the optional `skippedFiles` list (`folder/name`) to `RescanResponse`: files that could not be read in this scan (vanished, locked, half copied). Earlier phases: none (the 1a contract already had `termMatch`, `relaxed`, `maxMatched`, filters and `sort`).

## Deviations from the design

- NestJS is pinned to 11: the npm default (12) is ESM-only and does not work with the CommonJS and Jest setup.
- `main.ts` and the migrate CLI load `.env` from the repo root with `process.loadEnvFile`.
- Startup errors (invalid variable, unreadable `DATA_DIR`, edited migration) print one message and exit 1; the repo root is found from the code location, not the working directory.
- Migration hashes ignore CRLF/LF differences; `.gitattributes` forces LF.
- Node requirement is 20.12 or newer (`process.loadEnvFile`).
- `shared/contracts.ts` was formatted by Prettier; its content is unchanged.
- 1b: `pdfjs-dist@3.11.174` (legacy CJS build) and `pdfkit@0.15.2` (newer versions are ESM-only) are pinned; the test font is DejaVu (`dejavu-fonts-ttf`).
- 1b: field validation runs before file checks on upload.
- 1b: the search index is notified after every final index status (done, need_ocr, failed), so text-less documents are still findable by metadata.
- 2: `express@5.2.1` added to the backend as a direct dependency; the frontend is served when `frontend/dist/index.html` exists (no NODE_ENV check, since `npm start` sets none); frontend tests use Vitest, Testing Library and jsdom.
- 2: dates are typed as DD-MM-YYYY in a text field, not a native date input.
- 3: the viewer uses `pdfjs-dist@3.11.174` directly (not `@react-pdf-viewer`: it needs a per-line, document-wide highlight and match count, and that library is unmaintained and has no React 19 support). Edit and Delete moved to the end of header row 2. Open folder spawns `explorer.exe` with `['/select,', path]`.
- 4: the highlight cap is 100 terms, not 80, so ten words with ten expansions each are all marked; `makeSnippet` takes an options object as its third argument.
- 1b: the indexing queue drains on shutdown and the database closes in `beforeApplicationShutdown`.

## Known issues and TODOs

- Metadata suggestions are regex based and tuned on the two stand-in codes and a few generated circulars/decrees: a first page with an unusual layout can give an empty or partly wrong field. The form always asks you to check each field.
- Rescan gives a placeholder document number from the file name (with `-2`, `-3` if it repeats); rename it in Edit.
- Forced-colors styling was added from the CSS rules and a Chromium forced-colors run; it was not tried on real Windows high contrast.
- A scanned page has no text, so it shows no highlight until OCR (Phase 6, optional). The build prints a harmless pdf.js warning about `eval` (a Node-only code path).
- Browser check ran in Chromium only; the two expected console lines are the 409 and 404 answers the check provokes on purpose (duplicate upload, deleted document in the URL).
- The real-data tests ran against stand-in PDFs built from text exports of the two codes, not the original PDFs. Re-run `npm test` with the real PDFs in `test-data/` and check Article counts, page headers/footers, and the last two pages of the Penal Code (possibly scanned).
- Phase 5 review minors (deferred): a huge run of dashes in a first-page line slows the suggestion; rescan placeholder numbers are not capped at 100 characters; nested folders and same-content copies in two folders are ignored without a note; holding `j` opens a document per key repeat.
- Phase 5: a copied file with the same content as a stored one is reported as "already indexed", not added twice.
- Phase 4 notes: 4-letter words get one-edit neighbours (for `giet`: `biet`, `viet`, `tiet`) as the spec says, and they are highlighted too; the highlight cap is 100 terms (10 words x 10 expansions). Open folder was confirmed on Windows after the Phase 3 fix. Suggestions, rescan and rebuild are Phase 5.
- pdfjs prints harmless "Cannot polyfill DOMMatrix/Path2D" warnings in tests.
- Minor items deferred from the 1a review (Windows `copy .env.example .env` in README, `concurrently -k`, migration runner race, malformed JSON 400 has no `code`, `X-Powered-By`).

## Inputs for the next phase

- Phase 6 (OCR, optional): `need_ocr` documents are the input; rescan, rebuild and the status badges already treat them as stored and findable by details. A scanned page has no text layer, so highlights need OCR text positions (or a hidden text layer built from OCR output). Suggestions read the first page text only, so OCR would also feed `suggestMetadata`.
- Earlier note: `highlightTerms` now contains fuzzy or expanded words and quoted phrases (one entry with spaces); `lib/highlight.ts` (`buildHighlightRegex`) already handles both, and the match counter in the viewer uses the same function.
- Real PDFs in `test-data/` (never committed) to confirm the splitting on the originals.

## Version history

| Version | PR  | Change                                                                 |
| ------- | --- | ---------------------------------------------------------------------- |
| 0.1.0   | #1  | Phase 1a, foundation                                                   |
| 0.2.0   | #2  | Phase 1b, documents backend                                            |
| 0.3.0   | #3  | Phase 2, frontend foundation                                           |
| 0.4.0   | #4  | Phase 3, viewer, highlight, open folder                                |
| 0.4.1   | #5  | Fix: Open folder                                                       |
| 0.5.0   | #6  | Phase 4, search tuning and filters                                     |
| 0.6.0   | #7  | Phase 5, rescan, suggestion, polish                                    |
| 0.6.1   | #8  | Fix: tests on Windows and with the real PDFs                           |
| 0.7.0   | #10 | The running version is shown in the More menu and in `GET /api/health` |
| 0.8.0   | #11 | Copy button copies an Article with its source line                     |
| 0.9.0   | #12 | Saving a "Needs metadata" document opens the next one                  |
| 0.10.0  | #14 | The edit form sits beside the PDF on wide screens                      |
| 0.11.0  | #15 | "Search in" chip: search only Article titles                           |
| 0.11.1  | #16 | Search no longer widens a word that exists to close spellings of it    |
| 0.12.0  | #17 | `npm run backup` makes a safe backup while the app is running          |
| 0.12.1  | #18 | Wrapped Article titles are joined into one title                       |
| 0.13.0  | #19 | "Back up…" in the More menu: back up from the app                      |
| 0.14.0  | #20 | Rescan reports same-content copies and nested folders, with Delete     |

The rules are in the README ("Versioning"). The first four rows were numbered afterwards; their branch types were assumed to be `feat`.

## Phase history

- 1a Foundation: done (merged)
- 1b Documents backend: done (merged)
- 2 Frontend foundation: done (merged)
- 3 Viewer, highlight, open folder: done (merged, plus fix for Open folder)
- 4 Search tuning and filters: done (merged)
- 5 Rescan, suggestion, polish: done (merged, plus fix for tests on Windows)
