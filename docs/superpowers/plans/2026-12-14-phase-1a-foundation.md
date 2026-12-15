# LexLens Phase 1a (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the repository skeleton, the shared contracts, a NestJS backend that opens a migrated SQLite file and answers `GET /api/health` behind the local-only access protection, and a minimal React page that proves the dev proxy works.

**Architecture:** One npm-workspaces repo (`backend`, `frontend`, `shared`). The backend is a Nest app built by `createApp(config)` so tests and `main.ts` share one wiring. SQLite is opened with `better-sqlite3`; plain SQL migrations run at startup and from a CLI. Types come only from `shared/contracts.ts`, imported with `import type` through the `@shared/*` alias, so nothing from `shared/` exists at runtime.

**Tech Stack:** Node 20+, TypeScript strict, NestJS, `better-sqlite3`, `class-validator`, `@nestjs/swagger`, Jest + supertest, React + Vite, ESLint + Prettier.

**Spec:** `docs/lexlens-design.md` in the repo (Task 1 copies it from `/home/claude/lexlens-design.md`). This plan implements Phase 1a of its section 13. Section references below (§) point into it.

## Global Constraints

- Windows 10, 8 GB RAM; free tools only; no Docker requirement; the code must also run on Linux for tests here.
- The backend binds to `127.0.0.1` only, with no CORS headers (§11). Port default 3000.
- TypeScript `strict` everywhere; ESLint and Prettier; no `any` unless justified in a comment (§3).
- Everything in English: identifiers, comments, messages, README, table and column names (§3).
- Product name `LexLens`; packages `lexlens-backend` and `lexlens-frontend`; repo folder `lexlens`; browser tab title `LexLens` (§3).
- Data file under `DATA_DIR` (default `./data`, git-ignored); storage under `storage/documents/<folder>/` (§5, §6).
- Migrations are SQL files named `NNN_description.sql`, never edited after being run (§6).
- A `folder` value matches `^[a-z0-9]+(-[a-z0-9]+)*$` and the database enforces it with a `GLOB` check (§5, §6).
- Dates cross the API as ISO `YYYY-MM-DD`; errors always use `ApiError` (§14).
- `.gitignore` excludes `node_modules`, `dist`, `.env`, `data/`, `storage/documents/**/*.pdf` and logs, and still tracks the `.gitkeep` files (§15).
- No git command that changes history is run in the workspace, and nothing is written to GitHub until the user approves the phase (§15). There is no "commit" step in this plan; Task 7 prepares the commit messages.
- Out of scope for 1a: documents, upload, indexing, search, auth of any kind, serving the built frontend, anything in later phases.

## Review Focus

- `PORT=abc` or another invalid variable must stop startup with a message that names the variable (pinned in Task 2).
- The first run with no `data/` folder at all must create it and the database file (pinned in Task 3).
- A migration edited after it was applied must refuse to start with a clear message, not silently diverge (pinned in Task 3).
- `Origin: null` (sent by sandboxed pages), a right host name on the wrong port, and a mixed-case `Host` must be handled: the first two rejected, the third accepted (pinned in Task 5).
- An unknown URL must return a JSON `ApiError` 404, not an HTML page, and an unexpected crash must return a 500 without leaking the stack or the internal message (pinned in Tasks 4 and 5).

## File Structure

```
lexlens/
├── package.json, tsconfig.base.json, eslint.config.mjs, .prettierrc.json, .gitignore, .env.example, README.md
├── docs/{lexlens-design.md, PROGRESS.md, superpowers/plans/…}
├── shared/{contracts.ts, tsconfig.json}
├── storage/documents/{luat,nghi-dinh,thong-tu,quyet-dinh,nghi-quyet,khac}/.gitkeep
├── backend/
│   ├── package.json, tsconfig.json, tsconfig.build.json, nest-cli.json, jest.config.js
│   ├── migrations/{001_create_core_tables.sql, 002_seed_document_types.sql}
│   └── src/
│       ├── main.ts, app.ts, app.module.ts
│       ├── config/{find-repo-root.ts, app-config.ts, config.module.ts, config.spec.ts}
│       ├── database/{database.service.ts, database.module.ts, migration-runner.ts, migrate-cli.ts, migrations.spec.ts}
│       ├── common/{build-api-error.ts, app-error.ts, api-exception.filter.ts, validation.pipe.ts, origin-protection.ts, errors.spec.ts}
│       ├── health/{health.controller.ts, health.module.ts}
│       └── app.spec.ts
└── frontend/{package.json, index.html, vite.config.ts, tsconfig.json, src/{main.tsx, App.tsx, vite-env.d.ts}}
```

The working directory for all commands is the repo root `/home/claude/lexlens` unless stated.

---

### Task 1: Repository skeleton, tooling and shared contracts

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.gitignore`, `.env.example`, `README.md` (title and one line only), `backend/package.json` and `frontend/package.json` (stubs), `shared/contracts.ts`, `shared/tsconfig.json`, `storage/documents/<six folders>/.gitkeep`, `docs/lexlens-design.md`

**Interfaces:**
- Produces: root npm scripts `lint`, `build`, `test`, `dev`, `migrate` (the last four delegate to the workspaces and are filled in by Tasks 2 to 6); the `@shared/contracts` type module; Prettier settings `singleQuote`, `trailingComma: "all"`, `printWidth: 100`.

- [ ] **Step 1: Create the files.**
  - Root `package.json`: `name: "lexlens"`, `private: true`, `workspaces: ["backend", "frontend"]`, `engines.node: ">=20"`. Scripts: `lint` = `eslint .`; `build` = `npm run build -w backend && npm run build -w frontend`; `test` = `npm test -w backend`; `dev` runs backend and frontend dev servers together with `concurrently`; `migrate` = `npm run migrate -w backend`. Dev dependencies: `eslint`, `typescript-eslint`, `prettier`, `eslint-config-prettier`, `concurrently`, `typescript`.
  - `backend/package.json` and `frontend/package.json`: only `name` (`lexlens-backend`, `lexlens-frontend`), `version`, `private: true`.
  - `.env.example` lists exactly: `PORT=3000`, `DATA_DIR=./data`, `STORAGE_DIR=./storage`, `MAX_UPLOAD_BYTES=52428800`, `FRONTEND_DEV_PORT=5173`, each with a one-line comment.
  - `.gitignore` as in Global Constraints.
  - `shared/contracts.ts`: copy the TypeScript block of §14 verbatim, nothing added. `shared/tsconfig.json` extends `tsconfig.base.json` with `noEmit: true`.
  - `docs/lexlens-design.md`: copy of `/home/claude/lexlens-design.md`.
  - `eslint.config.mjs`: flat config using `typescript-eslint` recommended rules and `eslint-config-prettier`, ignoring `node_modules`, `dist`, `data`, `coverage`.
- [ ] **Step 2: Install.** Run `npm install`. Expected: exits 0 and creates `package-lock.json`.
- [ ] **Step 3: Verify the contracts compile and the tooling passes.**
  - Run `npx tsc -p shared/tsconfig.json`. Expected: exits 0, no output.
  - Run `npm run lint`. Expected: exits 0.
  - Run `npx prettier --check .`. Expected: "All matched files use Prettier code style!"

---

### Task 2: Backend shell and configuration

**Files:**
- Create: `backend/tsconfig.json`, `backend/tsconfig.build.json`, `backend/nest-cli.json`, `backend/jest.config.js`, `backend/src/config/find-repo-root.ts`, `backend/src/config/app-config.ts`, `backend/src/config/config.module.ts`, `backend/src/app.module.ts`, `backend/src/app.ts`, `backend/src/main.ts`
- Modify: `backend/package.json`
- Test: `backend/src/config/config.spec.ts`

**Interfaces:**
- Consumes: root `tsconfig.base.json`.
- Produces:
  - `export const BIND_HOST = '127.0.0.1'`
  - `export interface AppConfig { port: number; dataDir: string; storageDir: string; migrationsDir: string; maxUploadBytes: number; frontendDevPort: number; repoRoot: string }`
  - `export const APP_CONFIG: unique symbol` (injection token); `ConfigModule` is global and provides `APP_CONFIG`.
  - `export function findRepoRoot(startDir: string): string` (walks up to the first `package.json` whose `name` is `lexlens`; throws `Error` if none).
  - `export class ConfigError extends Error`
  - `export function loadConfig(env: NodeJS.ProcessEnv, repoRoot?: string): AppConfig`
  - `export async function createApp(config: AppConfig): Promise<INestApplication>` (in `app.ts`; this task returns a bare Nest app, Tasks 4 and 5 add to it).

- [ ] **Step 1: Write the failing tests in `config.spec.ts`.** Use a temporary directory containing a `package.json` with `{"name":"lexlens"}` as the repo root fixture.
  - `loadConfig with an empty env returns the defaults`: `port` 3000, `dataDir` `<root>/data`, `storageDir` `<root>/storage`, `migrationsDir` `<root>/backend/migrations`, `maxUploadBytes` 52428800, `frontendDevPort` 5173.
  - `relative DATA_DIR is resolved against the repo root, an absolute one is kept`.
  - `PORT=abc throws ConfigError whose message contains "PORT"`; `PORT=70000` and `PORT=0` throw; `MAX_UPLOAD_BYTES=0` throws; `FRONTEND_DEV_PORT=abc` throws.
  - `two invalid variables are both named in one ConfigError message` (`PORT=abc`, `MAX_UPLOAD_BYTES=-1`).
  - `findRepoRoot finds the lexlens package from a nested directory` and `throws when no lexlens package exists above` (a temp dir tree with no such file).
- [ ] **Step 2: Run to verify failure.** Run `npm test -w backend -- config.spec`. Expected: FAIL (modules not found).
- [ ] **Step 3: Implement the interfaces above.** Plain code, no framework for the env check; collect every invalid variable and throw one `ConfigError` listing them. `loadConfig` resolves the default repo root with `findRepoRoot(process.cwd())`. Set up the Nest build so the compiled entry is `dist/backend/src/main.js` (the TypeScript `rootDir` is the repo root because `shared/` is part of the program through `@shared/*`; set `entryFile` in `nest-cli.json` to match). Scripts in `backend/package.json`: `build` = `nest build`, `start` = `node dist/backend/src/main`, `dev` = `nest start --watch`, `test` = `jest`, `migrate` as described in Task 3. Jest maps `^@shared/(.*)$` to `<repo>/shared/$1`. `main.ts` loads the config, calls `createApp`, and listens on `config.port` at `BIND_HOST`, printing one line with the address.
- [ ] **Step 4: Run to verify they pass.** Run `npm test -w backend`. Expected: PASS, all config tests.
- [ ] **Step 5: Verify the build and lint.** Run `npm run build -w backend` (expected: exits 0, `dist/backend/src/main.js` exists) and `npm run lint` (expected: exits 0).

---

### Task 3: SQLite database and migrations

**Files:**
- Create: `backend/migrations/001_create_core_tables.sql`, `backend/migrations/002_seed_document_types.sql`, `backend/src/database/migration-runner.ts`, `backend/src/database/database.service.ts`, `backend/src/database/database.module.ts`, `backend/src/database/migrate-cli.ts`
- Modify: `backend/package.json` (add `better-sqlite3`, `@types/better-sqlite3`, script `migrate` that builds, then runs `node dist/backend/src/database/migrate-cli.js`), `backend/src/app.module.ts` (import `DatabaseModule`)
- Test: `backend/src/database/migrations.spec.ts`

**Interfaces:**
- Consumes: `AppConfig`, `APP_CONFIG`, `loadConfig` from Task 2.
- Produces:
  - `export function openDatabase(dataDir: string): Database` (creates `dataDir` recursively; file `lexlens.db`; `journal_mode = WAL`, `foreign_keys = ON`)
  - `export interface MigrationResult { applied: string[]; alreadyApplied: string[] }`
  - `export class MigrationError extends Error`
  - `export function runMigrations(db: Database, migrationsDir: string): MigrationResult`
  - `@Injectable() class DatabaseService { readonly db: Database }`, opened and migrated in `onModuleInit`, closed in `onModuleDestroy`; `DatabaseModule` is global and exports it.

- [ ] **Step 1: Write `001` and `002`.** `001` is the SQL of §6 verbatim for `document_types`, `documents`, `sections` and their three indexes. `002` inserts the six rows of the §6 seed table (`code`, `name_vi`, `name_en`, `folder`, `color`).
- [ ] **Step 2: Write the failing tests in `migrations.spec.ts`.** Each test opens a fresh database in a temp directory.
  - `applies 001 and 002 to an empty database`: `applied` equals the two file names; tables `document_types`, `documents`, `sections`, `schema_migrations` exist.
  - `seeds the six document types`: rows (ordered by `id`) equal `luat/Luật/Law/#8C2F39`, `nghi-dinh/Nghị định/Decree/#1F6F6B`, `thong-tu/Thông tư/Circular/#5B4B9A`, `quyet-dinh/Quyết định/Decision/#B26A1E`, `nghi-quyet/Nghị quyết/Resolution/#3F6FA3`, `khac/Khác/Other/#5F6B7A` as `folder/name_vi/name_en/color`.
  - `rejects folder names that break the naming rule`: inserting `'Thong Tu'`, `'thong--tu'`, `'-thong'`, `'thong-'`, `''`, `'thông-tu'` each throws an error matching `/CHECK/`.
  - `rejects an unknown index_status` (insert a document with `'queued'` throws).
  - `enforces foreign keys` (document with `type_id` 999 throws) and `deleting a document deletes its sections`.
  - `a second run applies nothing`: `applied` is `[]` and `alreadyApplied` has length 2.
  - `a migration edited after it was applied is refused`: copy the migrations to a temp directory, run, append a space to `001` there, run again; expect `MigrationError` matching `/edited/`.
  - `a badly named file is refused`: a temp directory with `1_x.sql` throws `MigrationError` naming the file; a gap (`001`, `003`) also throws.
  - `openDatabase creates a missing nested data folder`: `openDatabase(<tmp>/a/b/data)` creates the directory and `lexlens.db`.
- [ ] **Step 3: Run to verify failure.** Run `npm test -w backend -- migrations.spec`. Expected: FAIL.
- [ ] **Step 4: Implement the runner and service.** Rules for `runMigrations`: files must match `^\d{3}_[a-z0-9_]+\.sql$`, numbers contiguous from `001`; bookkeeping table `schema_migrations(name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL)`; each pending file runs in its own transaction; an applied name whose file is missing, or whose SHA-256 differs from the stored one, throws `MigrationError` (the message for a changed file contains "edited after it was applied"). `migrate-cli.ts` loads the config, opens the database, runs the migrations, prints each applied name (or "Database is up to date."), exits 0, and on `MigrationError` prints its message and exits 1.
- [ ] **Step 5: Run to verify they pass.** Run `npm test -w backend`. Expected: PASS.
- [ ] **Step 6: Verify the CLI on an empty data folder.** Run `rm -rf data && npm run migrate`. Expected: prints `001_create_core_tables.sql` and `002_seed_document_types.sql`, exits 0, `data/lexlens.db` exists. Run it again. Expected: "Database is up to date."

---

### Task 4: Error format and validation

**Files:**
- Create: `backend/src/common/build-api-error.ts`, `backend/src/common/app-error.ts`, `backend/src/common/api-exception.filter.ts`, `backend/src/common/validation.pipe.ts`
- Modify: `backend/src/app.ts` (register the filter and the pipe globally), `backend/package.json` (add `class-validator`, `class-transformer`)
- Test: `backend/src/common/errors.spec.ts`

**Interfaces:**
- Consumes: `ApiError`, `ApiErrorCode`, `FieldError`, `DuplicateDetails` from `@shared/contracts`.
- Produces:
  - `export function buildApiError(statusCode: number, message: string, code?: ApiErrorCode, details?: ApiError['details']): ApiError` (`error` is the HTTP reason phrase, for example "Conflict")
  - `export class AppError extends HttpException { constructor(status: number, code: ApiErrorCode, message: string, details?: FieldError[] | DuplicateDetails); readonly code: ApiErrorCode }`
  - `@Catch() export class ApiExceptionFilter implements ExceptionFilter`: answers every error with an `ApiError` body; `AppError` keeps its code and details; a Nest 404 becomes code `NOT_FOUND`; any other thrown value becomes 500 with message `Unexpected server error.`, is logged with its stack, and sends neither stack nor original message.
  - `export function createValidationPipe(): ValidationPipe` (whitelist, forbid non-whitelisted, transform; failures become `AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', FieldError[])` with `field` the property name).

- [ ] **Step 1: Write the failing tests in `errors.spec.ts`.** Build a Nest testing app that registers the filter and pipe and a test-only controller (defined in the spec) with a `POST /t/validate` taking a DTO (`typeId` `@IsInt()`, `docNumber` `@IsString() @IsNotEmpty()`), `GET /t/conflict` throwing `AppError(409, 'DUPLICATE_FILE', 'Already stored.', { existingDocumentId: 7 })`, and `GET /t/boom` throwing `new Error('secret internal detail')`. Tests:
  - `AppError produces the ApiError body`: status 409, body equals `{ statusCode: 409, error: 'Conflict', code: 'DUPLICATE_FILE', message: 'Already stored.', details: { existingDocumentId: 7 } }`.
  - `validation failure lists each field`: `POST /t/validate` with `{}` gives 400, `code` `VALIDATION_FAILED`, `details` containing objects with `field` `typeId` and `field` `docNumber`, each with a string `message`.
  - `unknown properties are rejected` (extra field gives 400 naming it).
  - `unknown route returns JSON 404 with code NOT_FOUND`: `content-type` matches `/json/`.
  - `unexpected error returns a safe 500`: status 500, `message` is `Unexpected server error.`, body has no `stack` key, and `JSON.stringify(body)` does not contain `secret internal detail`.
- [ ] **Step 2: Run to verify failure.** Run `npm test -w backend -- errors.spec`. Expected: FAIL.
- [ ] **Step 3: Implement the four files and register the filter and pipe in `createApp`.**
- [ ] **Step 4: Run to verify they pass.** Run `npm test -w backend`. Expected: PASS.

---

### Task 5: Access protection, health endpoint and Swagger

**Files:**
- Create: `backend/src/common/origin-protection.ts`, `backend/src/health/health.controller.ts`, `backend/src/health/health.module.ts`
- Modify: `backend/src/app.ts`, `backend/src/app.module.ts`, `backend/package.json` (add `@nestjs/swagger`; dev `supertest`, `@types/supertest`)
- Test: `backend/src/app.spec.ts`

**Interfaces:**
- Consumes: `AppConfig`, `buildApiError`, `HealthResponse`, `DatabaseService`.
- Produces:
  - `export function allowedHosts(config: Pick<AppConfig, 'port' | 'frontendDevPort'>): string[]` (lowercase `host:port` for `localhost` and `127.0.0.1` on both the server port and the frontend dev port)
  - `export function originProtection(hosts: string[]): RequestHandler`: responds `403` with `buildApiError(403, 'Requests from other origins are not allowed.', 'FOREIGN_ORIGIN')` when the `Host` header (compared lowercase) is not in `hosts`, or when an `Origin` header is present and its host:port is not in `hosts` (the value `null` is rejected); absent `Origin` passes.
  - `createApp(config)` now: registers `originProtection` before everything else; sets the global prefix `api`; registers the filter and pipe; mounts Swagger at `/api/docs`; adds no CORS headers; does not call `listen`.
  - `GET /api/health` returns `HealthResponse` `{ status: 'ok', indexReady: true, maxUploadBytes: config.maxUploadBytes }` (`indexReady` is a constant `true` until Phase 1b adds the index).

- [ ] **Step 1: Write the failing tests in `app.spec.ts`.** Build the app with `createApp` on a config whose `dataDir` is a temp directory (`port` 3000, `frontendDevPort` 5173), then use supertest against its HTTP server, setting the `Host` header explicitly.
  - `health answers with the contract shape`: Host `localhost:3000` gives 200 and body `{ status: 'ok', indexReady: true, maxUploadBytes: 52428800 }`.
  - `accepts 127.0.0.1 and a mixed-case host`: Host `127.0.0.1:3000` and `LOCALHOST:3000` give 200.
  - `rejects a foreign host`: Host `evil.example` gives 403, `code` `FOREIGN_ORIGIN`.
  - `rejects the right name on the wrong port`: Host `localhost:9999` gives 403.
  - `accepts the dev proxy case`: Host `localhost:5173` with Origin `http://localhost:5173` gives 200.
  - `rejects a foreign origin and Origin null`: Origin `http://evil.example` gives 403; Origin `null` gives 403; no Origin gives 200.
  - `swagger is reachable locally and protected remotely`: `GET /api/docs` with Host `localhost:3000` gives 200 and an HTML body; with Host `evil.example` gives 403.
  - `unknown api route returns the JSON 404`: `GET /api/nope` gives 404, `code` `NOT_FOUND`, JSON content type.
  - `sends no CORS headers`: the health response has no `access-control-allow-origin` header.
  - `migrations ran at startup`: `app.get(DatabaseService).db` has two rows in `schema_migrations`.
- [ ] **Step 2: Run to verify failure.** Run `npm test -w backend -- app.spec`. Expected: FAIL.
- [ ] **Step 3: Implement the middleware, the health module and the wiring in `createApp`.** Add `HealthModule` and `DatabaseModule` to `AppModule`.
- [ ] **Step 4: Run to verify they pass.** Run `npm test -w backend`. Expected: PASS, all backend tests.
- [ ] **Step 5: Verify the build and lint.** Run `npm run build -w backend` and `npm run lint`. Expected: both exit 0.

---

### Task 6: Frontend page and dev proxy

**Files:**
- Create: `frontend/index.html`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/vite-env.d.ts`
- Modify: `frontend/package.json` (dependencies `react`, `react-dom`; dev `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`; scripts `dev` = `vite`, `build` = `tsc -b && vite build`)

**Interfaces:**
- Consumes: `HealthResponse` from `@shared/contracts` (via `import type` and the `@shared` alias in both `tsconfig.json` and `vite.config.ts`).
- Produces: a page titled `LexLens` that fetches `/api/health` once and shows the heading "LexLens" and the line `Server: ok` (or `Server unreachable.` when the request fails). Vite serves on host `127.0.0.1`, port `FRONTEND_DEV_PORT` (default 5173) with `strictPort`, and proxies `/api` to `http://127.0.0.1:${PORT ?? 3000}` with `changeOrigin: false`.

- [ ] **Step 1: Create the files as described above.**
- [ ] **Step 2: Verify the build and lint.** Run `npm run build -w frontend` (expected: exits 0, `frontend/dist/index.html` exists) and `npm run lint` (expected: exits 0).
- [ ] **Step 3: Verify the proxy end to end.** Start `npm run dev -w backend` in the background, then `npm run dev -w frontend` in the background. Run `curl -s http://127.0.0.1:5173/api/health`. Expected: `{"status":"ok","indexReady":true,"maxUploadBytes":52428800}`. Run `curl -s -o /dev/null -w "%{http_code}" -H "Host: evil.example" http://127.0.0.1:3000/api/health`. Expected: `403`. Stop both processes.

---

### Task 7: Documentation, final verification and delivery report

**Files:**
- Modify: `README.md`
- Create: `docs/PROGRESS.md`

- [ ] **Step 1: Write `README.md`** (English, title `LexLens`): what the app is in two lines; prerequisites (Node 20 or newer, no database server); setup (`npm install`, copy `.env.example` to `.env`); the environment variable table with defaults; migrations (`npm run migrate`, runs automatically at startup); running in development (`npm run dev`, the two ports); running tests (`npm test`); folder layout (the tree of the design §4); what to back up (`data/` and `storage/documents/`). Leave the sections for rescan, rebuilding the index and the PIN-free security note out; later phases add them.
- [ ] **Step 2: Write `docs/PROGRESS.md`** with the headings Current state (last completed phase `1a Foundation`, exact run commands, environment variables), What exists now (endpoints `GET /api/health` and `GET /api/docs`, migrations `001` and `002`, frontend page), Contract changes (`none`), Deviations from the design (anything done differently, or `none`), Known issues and TODOs (include: the built frontend is not served by the backend yet; the design does not assign that to a phase, proposed for Phase 2), Inputs for the next phase (Phase 1b needs the two PDFs; `indexReady` is a constant until then), Phase history.
- [ ] **Step 3: Run the full verification from a clean state.** Run `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test`. Expected: all three exit 0. Run `npm run migrate`. Expected: both migrations applied. Start the built server with `npm run start -w backend` in the background and run `ss -ltn | grep 3000`. Expected: the listening address is `127.0.0.1:3000`, not `0.0.0.0:3000` or `*:3000`. Stop the server.
- [ ] **Step 4: Prepare the delivery report for the user** (no archive, no git commands): a summary of what changed and how to run and test it; the real results of the commands above; the proposed commit messages in the §15 format, each ending with `Phase: 1a Foundation`, grouped as (1) `chore(repo)`: root tooling, `shared/`, `docs/`, `storage/` `.gitkeep` files, README; (2) `feat(backend)`: config, database, migrations, error format, access protection, health, Swagger; (3) `feat(frontend)`: the minimal page and proxy; the branch name to use, `feat/p1a-foundation`; the files that must not be committed (`.env`, `data/`, `node_modules`, `dist`, logs); a reminder that `.env.example` was created. Then wait for the user's approval before any push.
