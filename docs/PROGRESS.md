# Progress

## Current state

Last completed phase: **1a Foundation**.

- Install: `npm install`, then copy `.env.example` to `.env`
- Develop: `npm run dev` (backend 3000, frontend 5173)
- Verify: `npm run lint && npm run build && npm test`
- Migrate: `npm run migrate`
- Environment variables: `PORT`, `DATA_DIR`, `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `FRONTEND_DEV_PORT` (see README)

## What exists now

- Endpoints: `GET /api/health`, Swagger UI at `GET /api/docs`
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

## Known issues and TODOs

- The built frontend is not served by the backend yet. The design does not assign this to a phase; proposed for Phase 2.

## Inputs for the next phase

- Phase 1b needs the two PDFs (Penal Code, Criminal Procedure Code) with a text layer. They must not be committed.
- `indexReady` in `/api/health` is a constant `true` until the index exists.

## Phase history

- 1a Foundation: done
