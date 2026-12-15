# LexLens

A local web app for looking up the content of a small set of Vietnamese legal PDFs from a few remembered keywords.
It runs on your own computer and only listens on `127.0.0.1`.

## Prerequisites

- Node.js 20.12 or newer
- No database server: data is one SQLite file

## Setup

```bash
npm install
cp .env.example .env
```

## Environment variables

| Variable            | Default     | Meaning                             |
| ------------------- | ----------- | ----------------------------------- |
| `PORT`              | `3000`      | Backend port (binds to `127.0.0.1`) |
| `DATA_DIR`          | `./data`    | Folder of the SQLite data file      |
| `STORAGE_DIR`       | `./storage` | Folder of the stored PDFs           |
| `MAX_UPLOAD_BYTES`  | `52428800`  | Largest accepted upload (50 MB)     |
| `FRONTEND_DEV_PORT` | `5173`      | Vite dev server port                |

An invalid value stops startup with a message naming the variable.

## Database migrations

SQL files in `backend/migrations/` (`NNN_description.sql`) run automatically at startup, or manually with `npm run migrate`.
A migration that was already applied must never be edited; add a new one instead.

## Development

```bash
npm run dev
```

Backend: http://127.0.0.1:3000 (API docs at `/api/docs`). Frontend: http://127.0.0.1:5173, which proxies `/api` to the backend.

## Tests

```bash
npm test
npm run lint
npm run build
```

## Layout

```
backend/    NestJS API, SQLite migrations
frontend/   React + Vite app
shared/     API types shared by both (contracts.ts)
storage/documents/<folder>/   PDF files (luat, nghi-dinh, thong-tu, quyet-dinh, nghi-quyet, khac)
data/       SQLite data file (git-ignored)
docs/       Design and progress notes
```

## Backups

Back up `data/` and `storage/documents/`. Nothing else is needed.
