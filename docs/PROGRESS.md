# Progress

## Current state

Last completed phase: **3 Viewer, highlight, open folder**.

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

- Frontend: one page at `/` with all state in the URL (`q`, `typeId`, `doc`, `p`); light and dark theme saved as `lexlens-theme`; search with Article rows, browse mode, type filter with counts; upload, edit and delete from the UI; index status badges; works down to phone width. The backend serves `frontend/dist` when it exists.
- The document panel shows the PDF (pdf.js, only pages near the screen are drawn), highlights the search words (accent-insensitive, a phrase wrapped over lines is marked on each line), shows "Match N of M" with Previous and Next, Open folder, Edit and Delete; `Esc` closes it. On a phone the facts and actions sit behind "Document details". A page opened without a match on it (such as a metadata-only hit) stays on that page and shows the total ("N matches").

## Contract changes

none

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
- 1b: the indexing queue drains on shutdown and the database closes in `beforeApplicationShutdown`.

## Known issues and TODOs

- Result snippets start with the Article's own heading, so it appears twice (heading line and snippet start). Fix in the snippet builder in Phase 4.
- Not built yet, by design: Rescan storage and Rebuild buttons (Phase 5), suggestion calls (Phase 5), issuing body / date / status filters and the sort menu (Phase 4), keyboard shortcuts such as `n` and `Shift+n` (Phase 5).
- **Open folder was never run on real Windows** (the build machine is Linux); the spawn is covered by tests with a stand-in process. Please try it once and report what Explorer does.
- A scanned page has no text, so it shows no highlight until OCR (Phase 6, optional). The build prints a harmless pdf.js warning about `eval` (a Node-only code path).
- Highlight handles multi-word terms already; quoted-phrase search arrives in Phase 4.
- Browser check ran in Chromium only; the two expected console lines are the 409 and 404 answers the check provokes on purpose (duplicate upload, deleted document in the URL).
- The real-data tests ran against stand-in PDFs built from text exports of the two codes, not the original PDFs. Re-run `npm test` with the real PDFs in `test-data/` and check Article counts, page headers/footers, and the last two pages of the Penal Code (possibly scanned).
- Not implemented yet (Phase 4): fuzzy matching, relaxed "most words" rerun, quoted phrases, "Điều N" and document-number ranking, filters other than `typeId` (accepted but ignored). Suggestions, rescan and rebuild are Phase 5.
- pdfjs prints harmless "Cannot polyfill DOMMatrix/Path2D" warnings in tests.
- Minor items deferred from the 1a review (Windows `copy .env.example .env` in README, `concurrently -k`, migration runner race, malformed JSON 400 has no `code`, `X-Powered-By`).

## Inputs for the next phase

- Phase 4: `highlightTerms` may now contain fuzzy or expanded words and quoted phrases (one entry with spaces); `lib/highlight.ts` (`buildHighlightRegex`) already handles both, and the match counter in the viewer uses the same function.
- Real PDFs in `test-data/` (never committed) to confirm the splitting on the originals.

## Phase history

- 1a Foundation: done (merged)
- 1b Documents backend: done (merged)
- 2 Frontend foundation: done, awaiting approval
