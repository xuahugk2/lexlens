# LexLens

A local web app for looking up the content of a small set of Vietnamese legal PDFs from a few remembered keywords.
It runs on your own computer and only listens on `127.0.0.1`.

## Prerequisites

- Node.js 20.12 or newer
- No database server: data is one SQLite file
- **Open folder** only works on Windows (it starts Explorer); everything else works on any system

## Setup

```bash
npm ci
cp .env.example .env      # Windows (cmd): copy .env.example .env
```

`.env` is optional: without it every variable below has its default.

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

- Type a few words in any order, with or without accents; a word that is misspelled and occurs nowhere is corrected (`xư phat`, `gieet nguoi`), while a word that does occur is searched as typed.
- Put words in quotes to search them exactly, as one phrase: `"giết người"`.
- To find an Article by its name, open the **Search in** chip (first under the search box) and choose **Article titles**: only Article titles are searched, so `giết` lists "Tội giết người" and not every Article that mentions killing in its text. Choose **Everything** to go back.
- `Điều 5` or `dieu 5` puts that Article first; `71/2026` finds a document by its number.
- If no Article has every word, the best matches are shown with how many words they match ("3 of 4").
- The chips under the search box filter by type, issuing body, issued date (DD-MM-YYYY) and status; the sort menu switches between relevance and newest issued. All of it is kept in the address bar.

### Keyboard shortcuts

| Key             | Does                                                |
| --------------- | --------------------------------------------------- |
| `/`             | Focus the search box and select its text            |
| `j` / `k`       | Open the next / previous result                     |
| `n` / `Shift+n` | Next / previous match in the open document          |
| `Esc`           | Close the open document (or a menu or dialog first) |

Shortcuts are ignored while you type in a field, with Ctrl, Alt or Meta held, and while a dialog or menu is open.

## Development

```bash
npm run dev
```

Backend: http://127.0.0.1:3000 (API docs at `/api/docs`). Frontend: http://127.0.0.1:5173, which proxies `/api` to the backend.

## Adding documents

**One at a time:** choose **Upload document**, pick the PDF, and the form is filled from the first page (number, type, issuing body, dates, signer, summary). Check each field, fix what is wrong, then save. A field you typed yourself is never overwritten. If the same PDF is already stored, the form says so and links to it.

**Many at once:** copy the PDFs into the folder of their type under `storage/documents/` (`luat`, `nghi-dinh`, `thong-tu`, `nghi-quyet`, `quyet-dinh`, `khac`), then press **Rescan storage** in the top bar. Each new file is added with placeholder details and the badge **Needs metadata**; press **Fill in details** in the rescan result (or open one and choose **Edit**), and use **Apply suggestions from the PDF** or type the details. **Save and next** then opens the next document that still needs details, and **Skip** moves on without saving; **Cancel** stops. Rescan deletes nothing by itself. It reports what it did not add: a PDF with the same content as a stored document (a copy), and a folder inside a type folder (only PDFs directly in a type folder are added). Folders that match no type are reported too, and rows whose file has disappeared are listed ("The PDF is no longer on disk"). Each copy and each inside-folder has a trash-icon button at the end of its line, and **Delete all** removes every one listed; each delete asks first and cannot be undone, and a folder is deleted after the files in it. The stored file of a document is never deleted this way.

**Rebuild the search index:** **More** (top bar) then **Rebuild search index** re-reads every PDF and rebuilds the Article index. Use it after a version update or if results look stale. Search keeps working while it runs (a banner says so); starting a second rebuild or a rescan during one is refused.

Indexing runs in the background; `GET /api/index/status` shows how many documents are pending. A PDF with no text layer is stored with status `need_ocr` (OCR is not part of the app). The API is documented in the Swagger UI at `/api/docs`.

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

## Troubleshooting

- **Port already in use:** another program owns port 3000. Set `PORT` in `.env` (for example `3001`) and start again.
- **A document says "Not searchable yet":** the PDF has no text layer (a scan). It is stored and shows up by its details, but its content cannot be searched.
- **`FILE_MISSING` or "The PDF file is missing from storage":** the file was moved or deleted outside the app. Put it back in `storage/documents/<type folder>/` under the same name, or delete the document and upload it again. Rescan lists such rows ("The PDF is no longer on disk for these documents").
- **Results look out of date after copying files by hand:** press **Rescan storage**; if it still looks wrong use **Rebuild search index**.
- **Open folder does nothing:** it only works on Windows, on the same computer that runs the server.

## Performance check (optional)

`node scripts/make-perf-corpus.mjs <temp folder> 300 40` writes 300 generated PDFs (40 Articles each) into `<temp folder>/documents/...`. Start a second server on it with `DATA_DIR=<temp>/data STORAGE_DIR=<temp folder> PORT=3100` and press **Rescan storage**. The script refuses to write inside the repository.

## Versioning

LexLens uses `MAJOR.MINOR.PATCH`. The root, `backend` and `frontend` `package.json` always carry the same number.

- **MAJOR:** a change that breaks existing data or needs manual work (a database change that cannot migrate itself, a new place for the PDFs). `0.x` means the app is not declared stable yet; the move to `1.0.0` is decided by the owner.
- **MINOR:** a new feature that existing data keeps working with. Branches named `feat/...`.
- **PATCH:** fixes and small tweaks. Branches named `fix/...`.
- `docs/`, `test/`, `chore/`, `style/`, `refactor/`, `perf/`, `build/`, `ci/` and `revert/` branches leave the number alone.

The running version is shown at the bottom of the **More** menu and as `version` in `GET /api/health`.

The running version is shown at the bottom of the **More** menu and as `version` in `GET /api/health`.

Each version change gets one line in `docs/PROGRESS.md`. Tags and releases on GitHub are created by the owner.

## Backups

Back up `data/` and `storage/documents/`. Nothing else is needed. Do not copy `data/` by hand while the app is running: the database is in WAL mode and a plain copy can be incomplete. Use the command instead, which is safe while the app runs (the same backup is also in the app: More → "Back up…", type the folder and press Back up):

```
npm run build        # once, if you have not built since the last update
npm run backup -- D:\Backups
```

It creates `D:\Backups\lexlens-backup-2026-12-22-053007\` (the date and time of the backup) holding `lexlens.db` and `documents\`, and prints the number of documents, the number of PDFs and the size. Every run makes a new folder and nothing is overwritten. The folder you name must exist and must be outside the project. Keep copies on another disk or a cloud folder, because a backup on the same disk does not survive that disk failing.

**Restore** (this replaces what the app has now, so do it only when you mean to):

1. Stop the app.
2. Rename the current `data/` and `storage/documents/` folders (for example to `data-old` and `documents-old`) so that nothing is lost if you change your mind.
3. Make a new `data/` folder and copy `lexlens.db` from the backup into it; copy the backup's `documents\` folder to `storage\documents\`.
4. Start the app. The search index is rebuilt from the database on start, and **Rebuild search index** in the More menu is there if results look stale.
