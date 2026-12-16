# Progress

## Current state

Last completed phase: **1b Documents backend**.

- Install: `npm install`, then copy `.env.example` to `.env`
- Develop: `npm run dev` (backend 3000, frontend 5173)
- Verify: `npm run lint && npm run build && npm test`
- Migrate: `npm run migrate`
- Environment variables: `PORT`, `DATA_DIR`, `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `FRONTEND_DEV_PORT` (see README)

## What exists now

- Endpoints: `GET /api/health`, Swagger UI at `GET /api/docs`, `POST /api/documents`, `GET|PATCH|DELETE /api/documents/:id`, `GET /api/documents/:id/file` (Range supported), `GET /api/index/status`, `GET /api/search`, `GET /api/facets`
- PDF text extraction, split by Điều (page fallback when fewer than 3 Articles), background indexing queue, in-memory MiniSearch index rebuilt at startup
- Search: AND of query words, accent-insensitive, `typeId` filter, snippets with `<mark>`
- Migrations `001_create_core_tables` and `002_seed_document_types`
- Local-only protection (127.0.0.1 bind, foreign Host/Origin rejected with 403 `FOREIGN_ORIGIN`, no CORS headers)
- Uniform `ApiError` responses and validation
- Frontend page showing the server status through the dev proxy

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
- 1b: the indexing queue drains on shutdown and the database closes in `beforeApplicationShutdown`.

## Known issues and TODOs

- The real-data tests ran against stand-in PDFs built from text exports of the two codes, not the original PDFs. Re-run `npm test` with the real PDFs in `test-data/` and check Article counts, page headers/footers, and the last two pages of the Penal Code (possibly scanned).
- Not implemented yet (Phase 4): fuzzy matching, relaxed "most words" rerun, quoted phrases, "Điều N" and document-number ranking, filters other than `typeId` (accepted but ignored). Reveal is Phase 3; suggestions, rescan and rebuild are Phase 5.
- pdfjs prints harmless "Cannot polyfill DOMMatrix/Path2D" warnings in tests.
- Minor items deferred from the 1a review (Windows `copy .env.example .env` in README, `concurrently -k`, migration runner race, malformed JSON 400 has no `code`, `X-Powered-By`).
- The built frontend is not served by the backend yet. The design does not assign this to a phase; proposed for Phase 2.

## Inputs for the next phase

- Phase 2 (frontend) needs the 1b API; propose serving the built frontend from the backend.
- Real PDFs in `test-data/` (never committed) to confirm the splitting on the originals.

## Phase history

- 1a Foundation: done (merged)
- 1b Documents backend: done, awaiting approval
