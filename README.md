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

## Running the app

```bash
npm run build
npm start -w backend
```

Open http://127.0.0.1:3000. The backend serves the built frontend, so one command and one port are enough. Choose **Upload document** to add a PDF, type a few words to search, and click a result to open the PDF on that page with your words highlighted. **Next match** and **Previous match** step through every hit in the document, **Open folder** shows the file in Windows Explorer (Windows only), and `Esc` closes the viewer. The address bar keeps the open document, page and query, so a reload brings the viewer back.

### Search tips

- Type a few words in any order, with or without accents; small typos are tolerated (`xư phat`, `gieet nguoi`).
- Put words in quotes to search them exactly, as one phrase: `"giết người"`.
- `Điều 5` or `dieu 5` puts that Article first; `71/2026` finds a document by its number.
- If no Article has every word, the best matches are shown with how many words they match ("3 of 4").
- The chips under the search box filter by type, issuing body, issued date (DD-MM-YYYY) and status; the sort menu switches between relevance and newest issued. All of it is kept in the address bar.

## Development

```bash
npm run dev
```

Backend: http://127.0.0.1:3000 (API docs at `/api/docs`). Frontend: http://127.0.0.1:5173, which proxies `/api` to the backend.

## Adding documents

The upload endpoint is `POST /api/documents` (multipart: `file` plus the fields of `DocumentInput`). Indexing runs in the background; `GET /api/index/status` shows how many documents are still pending. A PDF with no text layer is stored with status `need_ocr` (OCR is not part of the app). Search with `GET /api/search?q=...`; try it in the Swagger UI at `/api/docs`.

## Tests

Real-data tests use two local PDFs that are never committed. Put them in `test-data/` with these names:

- `test-data/bo-luat-hinh-su.pdf` (expects 415 Articles)
- `test-data/bo-luat-to-tung-hinh-su.pdf` (expects 527 Articles)

Without them those tests are skipped with a warning.

```bash
npm test
npm run lint
npm run build
```

## Layout

```
backend/    NestJS API, SQLite migrations
frontend/   React + Vite app
test-data/  Local test PDFs (git-ignored except .gitkeep)
shared/     API types shared by both (contracts.ts)
storage/documents/<folder>/   PDF files (luat, nghi-dinh, thong-tu, quyet-dinh, nghi-quyet, khac)
data/       SQLite data file (git-ignored)
docs/       Design and progress notes
```

## Backups

Back up `data/` and `storage/documents/`. Nothing else is needed.
