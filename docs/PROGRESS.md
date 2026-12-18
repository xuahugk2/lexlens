# Progress

## Current state

Last completed phase: **4 Search tuning and filters**.

- Run: `npm run build`, then `npm start -w backend` and open http://127.0.0.1:3000
- Install: `npm install`, then copy `.env.example` to `.env`
- Develop: `npm run dev` (backend 3000, frontend 5173)
- Verify: `npm run lint && npm run build && npm test`
- Migrate: `npm run migrate`
- Environment variables: `PORT`, `DATA_DIR`, `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `FRONTEND_DEV_PORT` (see README)

## What exists now

- Endpoints: `GET /api/health`, Swagger UI at `GET /api/docs`, `POST /api/documents`, `GET|PATCH|DELETE /api/documents/:id`, `GET /api/documents/:id/file` (Range supported), `POST /api/documents/:id/reveal` (204; Windows only, 501 `REVEAL_UNSUPPORTED` elsewhere), `GET /api/index/status`, `GET /api/search`, `GET /api/facets`
- PDF text extraction, split by Điều (page fallback when fewer than 3 Articles), background indexing queue, in-memory MiniSearch index rebuilt at startup
- Search: AND of query words, accent-insensitive, `typeId` filter, snippets with `<mark>`
- Migrations `001_create_core_tables` and `002_seed_document_types`
- Local-only protection (127.0.0.1 bind, foreign Host/Origin rejected with 403 `FOREIGN_ORIGIN`, no CORS headers)
- Uniform `ApiError` responses and validation
- Frontend page showing the server status through the dev proxy

- Frontend: one page at `/` with all state in the URL (`q`, `typeId`, `issuingBody`, `issuedFrom`, `issuedTo`, `status`, `sort`, `doc`, `p`); light and dark theme saved as `lexlens-theme`; search with Article rows, browse mode, filter chips (type with counts, issuing body, issued date, status) and a sort menu; upload, edit and delete from the UI; index status badges; works down to phone width. The backend serves `frontend/dist` when it exists.
- The document panel shows the PDF (pdf.js, only pages near the screen are drawn), highlights the search words (accent-insensitive, a phrase wrapped over lines is marked on each line), shows "Match N of M" with Previous and Next, Open folder, Edit and Delete; `Esc` closes it. On a phone the facts and actions sit behind "Document details". A page opened without a match on it (such as a metadata-only hit) stays on that page and shows the total ("N matches").

- Search (Phase 4): query parser (plain words, quoted phrases, `Điều N`, document numbers), fuzzy and prefix expansion from the index vocabulary, strict run then a relaxed "most words" rerun when fewer than 3 rows, filters and sort applied before ranking, snippets that skip the Article heading and mark phrases.

## Contract changes

none (the Phase 1a contract already had `termMatch`, `relaxed`, `maxMatched`, filters and `sort`; Phase 4 only fills them in)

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

- Not built yet, by design: Rescan storage and Rebuild buttons (Phase 5), suggestion calls (Phase 5), keyboard shortcuts such as `n` and `Shift+n` (Phase 5).
- A scanned page has no text, so it shows no highlight until OCR (Phase 6, optional). The build prints a harmless pdf.js warning about `eval` (a Node-only code path).
- Browser check ran in Chromium only; the two expected console lines are the 409 and 404 answers the check provokes on purpose (duplicate upload, deleted document in the URL).
- The real-data tests ran against stand-in PDFs built from text exports of the two codes, not the original PDFs. Re-run `npm test` with the real PDFs in `test-data/` and check Article counts, page headers/footers, and the last two pages of the Penal Code (possibly scanned).
- Phase 4 notes: 4-letter words get one-edit neighbours (for `giet`: `biet`, `viet`, `tiet`) as the spec says, and they are highlighted too; the highlight cap is 100 terms (10 words x 10 expansions). Open folder was confirmed on Windows after the Phase 3 fix. Suggestions, rescan and rebuild are Phase 5.
- pdfjs prints harmless "Cannot polyfill DOMMatrix/Path2D" warnings in tests.
- Minor items deferred from the 1a review (Windows `copy .env.example .env` in README, `concurrently -k`, migration runner race, malformed JSON 400 has no `code`, `X-Powered-By`).

## Inputs for the next phase

- Phase 5: `highlightTerms` now contains fuzzy or expanded words and quoted phrases (one entry with spaces); `lib/highlight.ts` (`buildHighlightRegex`) already handles both, and the match counter in the viewer uses the same function.
- Real PDFs in `test-data/` (never committed) to confirm the splitting on the originals.

## Phase history

- 1a Foundation: done (merged)
- 1b Documents backend: done (merged)
- 2 Frontend foundation: done (merged)
- 3 Viewer, highlight, open folder: done (merged, plus fix for Open folder)
- 4 Search tuning and filters: done, awaiting approval
