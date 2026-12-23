# LexLens design

This is the only specification for LexLens. Everything needed to build it is in this file.

## 1. Intent

One person uses LexLens on their own Windows PC to look up the content of a small, mostly fixed group of Vietnamese legal PDFs (for example the Penal Code and the Criminal Procedure Code, plus guiding decrees and circulars) when they remember only some keywords, not the exact wording or word order. They type a few words, see which Articles and documents contain them, and read the match highlighted in the PDF.

## 2. Goals

- Keywords in any order; accent-insensitive; tolerant of typos and missing diacritics ("xu phat" finds "Xử phạt").
- Words in double quotes are searched verbatim: `"tội giết người"` finds only places where those words appear consecutively and in that order.
- When one remembered word is wrong or absent, results still appear: all-words matches come first, otherwise units matching most of the words, with a visible line such as "No Article has all 4 words; showing Articles with 3 of 4."
- Results are Articles ("Điều 123. Tội giết người", with its page) for documents that have Articles, and pages for documents that do not.
- Matches are highlighted in snippets and in the PDF viewer, which jumps to the right page.
- Documents are stored as PDF only, organized by type in Vietnamese-named folders, and can be opened in the viewer or revealed in Windows Explorer.
- One process and one data file: no database server, no separate search server.

### Anti-goals (a failure even if it technically works)

- An empty result page because one remembered word was wrong.
- Search that makes the 8 GB machine sluggish, or startup that takes more than a few seconds.
- Any way for the API to be reached from outside this PC, or for a web page the user happens to visit to call it.
- Losing the user's data: the PDFs and the data file must be all that needs backing up.

### Constraints

Windows 10, 8 GB RAM, no GPU. Free tools only. No cloud services, no Docker requirement. Expected size: tens of documents, a few thousand pages, a few MB of text (an estimate, to be measured on the user's real PDFs). Documents are added occasionally and are not edited.

## 3. Language and conventions

- Everything is in English: UI text, code identifiers, comments, commit messages, table and column names, API paths, README, error messages.
- Exception: document data stays Vietnamese (type names such as "Thông tư", issuing body, signer, summary, PDF content). Never translate stored data.
- TypeScript strict mode everywhere. ESLint and Prettier. No `any` unless justified in a comment.
- Small, focused modules. Configuration through `.env`, with a `.env.example`.
- Product name: `LexLens`. UI display name and browser tab title `LexLens`; repo folder `lexlens`; npm packages `lexlens-backend` and `lexlens-frontend`; `localStorage` keys prefixed `lexlens-` (for example `lexlens-theme`); README title `LexLens`.

## 4. Tech stack

- Frontend: React, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router. PDF viewer: `@react-pdf-viewer/core` with the search and page-navigation plugins (or `pdfjs-dist` directly if needed).
- Backend: NestJS, TypeScript, `better-sqlite3`, `multer` for upload, `pdfjs-dist` (Node, legacy build) for text extraction, `minisearch`, `class-validator`, Swagger. In production the backend serves the built frontend, so there is one command and one port.
- Data: one SQLite file, plain SQL migrations. If `better-sqlite3` will not build on the user's Windows setup, the builder may use Node's built-in `node:sqlite` and records that in `docs/PROGRESS.md`.

```
lexlens/
├── docs/PROGRESS.md
├── shared/contracts.ts              # single source of truth for API types (section 14)
├── backend/src/{documents,search,indexing,storage,common}/
├── frontend/src/{pages,components,hooks,lib,styles}/
├── data/                            # SQLite file and saved index (git-ignored), set by DATA_DIR
├── storage/documents/{luat,nghi-dinh,thong-tu,quyet-dinh,nghi-quyet,khac}/
└── README.md
```

## 5. Documents

### Metadata

- Document number, for example `71/2026/TT-BCT`
- Issued date, for example 19-11-2026
- Effective date, for example 08-01-2027 (optional)
- Document type: Law, Decree, Circular, Decision, Resolution, Other, shown with the official Vietnamese name
- Issuing body, for example "Bộ Công thương"
- Signer, for example "Nguyễn Việt Sơn" (optional)
- Summary (trích yếu), for example "Quy định tiêu chí phân loại, phân hạng trung tâm logistics"

### Behaviour

- Upload accepts PDF only: validate extension, MIME type and the `%PDF-` magic bytes; maximum size configurable (default 50 MB); reject duplicates by SHA-256.
- Edit metadata without re-uploading. Changing the type or the document number renames or moves the file (new folder and `{id}_{slug}.pdf`) before the database is updated, and undoes the move if the update fails. Saving an edit clears "Needs metadata". A duplicate (type, number) is rejected as `DUPLICATE_NUMBER`. Delete removes the file, its rows and its index entries, and cancels indexing still queued for it.
- Effective status is computed, never stored: `upcoming` if `effective_date` is later than today, otherwise `in_force`. Upcoming documents show a "Not yet effective" badge.
- Browse and filter by type, issuing body, issued date range and effective status.
- "Open folder" reveals the file in Windows Explorer (`explorer.exe /select,<path>`) using a path built on the server from database data only, never a client-supplied path.
- "Rescan storage" indexes PDF files copied by hand into the type folders. Only PDFs directly inside a type folder are added. It also reports what it did not add and why: a PDF whose content is already stored as another document (a copy; the stored file itself is never listed) and a folder inside a type folder (with the number of files in it at any depth). Each one has a trash-icon button (no text) at the end of its line, and a text button "Delete all (N)" deletes every listed one. Every delete asks first and cannot be undone. Deleting a folder deletes the files in it first and then the folder. The server checks each path again before deleting: it must be a PDF whose content is stored under another path, or a folder directly inside a type folder that holds no stored document's file; the stored file of a document, a type folder, a folder without a type, a path outside storage and a file inside a nested folder on its own are refused with a reason. A symbolic link inside a folder is removed, never followed.

### Storage folders

- Folder names are Vietnamese, lowercase, without diacritics, words separated by a single `-`, for example `storage/documents/thong-tu/`. The `folder` value must match `^[a-z0-9]+(-[a-z0-9]+)*$` (checked in the database with a `GLOB` check and in request validation).
- Files are named `{id}_{slug}.pdf`, where `slug` is an unaccented, lowercase, hyphenated version of the document number or summary.
- The folder always comes from `document_types.folder`; never derive it from `code` and never hard-code folder names in services.
- A new document type later gets its folder from `name_vi` through a slugify helper (strip diacritics including `đ` to `d`, lowercase, spaces to `-`).
- Documents are exposed by `id`, not by path. Paths are built on the server only. The storage service creates a missing folder on demand and rejects any resolved path that escapes `storage/documents/`.

## 6. Data (SQLite)

SQL migration files numbered `NNN_description.sql`, never edited after being run; fix forward with a new migration.

```sql
CREATE TABLE document_types (
  id       INTEGER PRIMARY KEY,
  code     TEXT NOT NULL UNIQUE,
  name_vi  TEXT NOT NULL,
  name_en  TEXT NOT NULL,
  folder   TEXT NOT NULL UNIQUE    -- Vietnamese, lowercase, no diacritics, hyphen-separated
           CHECK (folder <> '' AND folder NOT GLOB '*[^a-z0-9-]*'
                  AND folder NOT GLOB '-*' AND folder NOT GLOB '*-' AND folder NOT GLOB '*--*'),
  color    TEXT NOT NULL           -- '#RRGGBB'
);

CREATE TABLE documents (
  id              INTEGER PRIMARY KEY,
  type_id         INTEGER NOT NULL REFERENCES document_types(id),
  doc_number      TEXT NOT NULL,
  issued_date     TEXT NOT NULL,   -- ISO 'YYYY-MM-DD'
  effective_date  TEXT,
  issuing_body    TEXT NOT NULL,
  signer          TEXT,
  summary         TEXT NOT NULL,
  file_name       TEXT NOT NULL,
  file_path       TEXT NOT NULL,   -- relative to storage/
  sha256          TEXT NOT NULL UNIQUE,
  page_count      INTEGER,
  index_status    TEXT NOT NULL DEFAULT 'pending'
                  CHECK (index_status IN ('pending','done','failed','need_ocr')),
  index_error     TEXT,
  needs_metadata  INTEGER NOT NULL DEFAULT 0,   -- 1 for files found by rescan
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (type_id, doc_number)
);
CREATE INDEX idx_documents_issued ON documents (issued_date DESC);
CREATE INDEX idx_documents_body ON documents (issuing_body);

-- Derived data: can always be rebuilt from the PDFs.
CREATE TABLE sections (
  id           INTEGER PRIMARY KEY,
  document_id  INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('article','page','preamble')),
  label        TEXT NOT NULL DEFAULT '',   -- 'Điều 123'; empty for pages
  heading      TEXT NOT NULL DEFAULT '',   -- the Article title line
  page_start   INTEGER NOT NULL,
  page_end     INTEGER NOT NULL,
  ordinal      INTEGER NOT NULL,
  text         TEXT NOT NULL
);
CREATE INDEX idx_sections_document ON sections (document_id, ordinal);
```

Seed `document_types`:

| code | name_vi | name_en | folder | color |
|---|---|---|---|---|
| law | Luật | Law | luat | `#8C2F39` |
| decree | Nghị định | Decree | nghi-dinh | `#1F6F6B` |
| circular | Thông tư | Circular | thong-tu | `#5B4B9A` |
| decision | Quyết định | Decision | quyet-dinh | `#B26A1E` |
| resolution | Nghị quyết | Resolution | nghi-quyet | `#3F6FA3` |
| other | Khác | Other | khac | `#5F6B7A` |

The Resolution color is the designer's choice; the others are fixed. Colors brighten slightly in dark mode.

Source of truth: the PDF files plus the `documents` rows. Back up the data file and `storage/documents`; nothing else. `npm run backup -- <folder>` does it while the app is running: it writes a new `lexlens-backup-YYYY-MM-DD-HHMMSS` folder under `<folder>` holding `lexlens.db` (copied with SQLite's own backup, as one file, and checked with an integrity check) and `documents/` (every stored PDF), prints the document count, the PDF count and the size, never overwrites an earlier backup, removes a half-written one on failure, and refuses a target inside the project, the data folder or the storage folder, or one that does not exist. A relative `<folder>` is read from where the command was typed. The same backup is available from More → "Back up…": the dialog asks for the folder (a path with surrounding quotes or spaces is cleaned, and the last folder used is remembered by the browser), shows where the backup went with the document count, the PDF count and the size, and has an "Open folder" button that shows that backup in Explorer. Restoring is manual (see the README). Data file location: `DATA_DIR` (default `./data`).

## 7. Indexing pipeline

1. Upload, validate, compute SHA-256, reject duplicates, save the file to its type folder, insert the `documents` row as `pending`.
2. A background job (in-process queue, no external service) extracts text per page with pdfjs, splits it into units (below), stores them in `sections`, sets `page_count` and adds the units to the in-memory index. It should not freeze the API on a large PDF (a worker thread or chunked async work; the builder decides). On startup, every document still `pending` is queued again, so nothing stays pending after a restart.
3. If the average text per page is under 50 characters, set `index_status = 'need_ocr'` and show a "Not searchable yet" badge. Otherwise set `done`.
4. Corrupt or password-protected PDFs end as `failed` with a readable reason in `index_error`.
5. Metadata suggestion: from the first page text, suggest document number, issued date, effective date, issuing body, signer, summary and the likely type (from the code in the number, for example `TT` for a circular) by regular expressions (for example `Số: 71/2026/TT-BCT`, `ngày 19 tháng 11 năm 2026`). It runs before anything is stored: when the user picks a PDF in the upload form, the file is sent to `POST /api/documents/suggestion`, which also reports whether the same PDF is already stored. Suggestions only prefill the form; the user confirms before saving.
6. Rescan walks `storage/documents/*`, maps each sub-folder to a type through `document_types.folder`, reports and skips sub-folders that match no type, matches files by SHA-256 and indexes only unknown files, and reports documents whose file is no longer on disk (it never deletes them). They get placeholder values for the required fields (the document number placeholder is derived from the file name so it stays unique within the type) and `needs_metadata = 1`, shown with a "Needs metadata" badge until the user edits them.
7. "Rebuild search index" re-extracts every PDF, rebuilds `sections` and the index, so parser improvements reach documents already stored.

### Units: Articles, with pages as the fallback

- Convert the extracted text to Unicode NFC first (a PDF may store a Vietnamese letter as a base letter plus combining marks). The stored text and the one-to-one position mapping in section 8 use the NFC form.
- Join the pages' text while remembering which page every line came from, then split at lines that start an Article (a line beginning with "Điều", a number and optionally a letter suffix, then a full stop). Text before the first Article becomes one unit of kind `preamble`, shown as "Preamble".
- A document with fewer than 3 detected Articles is indexed as one unit per page instead. Detection is automatic.
- An Article that runs across pages is one unit with `page_start` and `page_end`; results open the PDF at `page_start`.
- Known risk, to be tested on the real PDFs: a table of contents lists the same "Điều N." lines without bodies and must not produce duplicate or empty units; page headers, footers and page numbers should not end up inside Article text. Amending documents quote other Articles at the start of lines, which can look like new Articles, so an Article label is not unique within a document. Some older PDFs use legacy Vietnamese fonts and extract as garbled text even though the text layer is not empty; the average-characters check does not catch this, so check the real PDFs and record any such file in `docs/PROGRESS.md`.

## 8. Search

Input: query `q`, optional filters, pagination, sort (`relevance` or `issued_desc`).

- **Engine:** one in-memory MiniSearch index of all units, where each unit also carries its document's metadata fields (document number, summary, issuing body, signer) at lower weight, so a query can mix a metadata word and a content word. A unit becomes a result row only if at least one query word matched in its own text; when a document matches only through its metadata, its units are replaced by one document row (`unit` absent). A document-number match adds the document row first, with `matchedIn: ['number']`. Metadata words count toward the matched-word total. Built at startup from SQLite, kept current on upload, edit, delete and rescan. It may be saved to a file in `DATA_DIR` to speed up startup, and is rebuilt automatically if that file is missing or stale. Snippet text is read from SQLite for returned results only.
- **Normalization:** lowercase, strip diacritics, `đ` to `d`, mapped one character to one character so positions in the normalized text line up with the original text; snippet cropping and `<mark>` placement depend on it.
- **Matching:** prefix matching, fuzzy matching with a distance scaled to word length (none under 4 letters; tuned on real PDFs) that applies only to a word that occurs nowhere in the index, so a word that does occur is never widened to its neighbours ("giết" does not pull in "giật" or "biết"), and a small Vietnamese stop-word list ("của", "và", "các", and similar). Query words past the first 10 are ignored with a visible note.
- **Flow:** run with all words required; if fewer than 3 results come back, rerun with any word allowed and rank by how many words matched, then proximity and field. Each result reports how many query words it matched (`termMatch`, always present when the search was relaxed). The response reports `termTotal` (the number of query terms used, a quoted phrase counting as one, after stop words and the 10-word limit) and `maxMatched` (the highest matched count over all results, not only the page fetched).
- **Quoted phrases:** after MiniSearch returns candidates, each candidate's normalized text is re-checked from SQLite for the exact consecutive words, treating any run of spaces or line breaks between words as one space. The check is case- and accent-insensitive like the rest of search; a phrase is never dropped by the relaxed rerun (only the plain words around it are relaxed); the whole phrase is highlighted and returned in `highlightTerms` as one entry.
- **Special queries:** a query that looks like a document number (digits and `/`, for example `71/2026`) first does a substring match on the normalized document number and puts those documents first. A query like "Điều 5" matches the label exactly (Article 5, not 51 or 500) and ranks those units first.
- **Article titles only (`scope=titles`):** the query is matched only against each Article's label and title (the whole title: when the PDF wraps a title onto further lines, up to three, those lines are joined to it; a continuation line is recognised by starting in lower case, so a wrapped line that starts with a capital letter, a number or a lettered point is treated as body text and not joined. Documents stored before this rule need "Rebuild search index" to pick it up), through a separate `title` field in the same index. Everything else behaves as in a normal search (all words required then relaxed, prefix and fuzzy matching, accents, quoted phrases checked against the title only, "Điều N" exact first, filters, pagination), with three differences: only Article units are returned (no page units, preamble or document rows, and a document-number query adds nothing), a word typed exactly ranks above longer words that start with it, and the snippet starts at the first title line instead of after the whole title. A document without Articles never matches. With an empty query the scope has no effect.
- **Results:** one row per matching unit (an Article, or a page for documents without Articles), ranked by relevance, each carrying its document's metadata; a document can appear in several rows. Pagination counts rows. A document that matches only by metadata (for example a document number) appears as one row with no unit and opens at page 1. With an empty query (browse mode) the rows are all documents that pass the filters, one row per document with no unit, newest first by default.
- **Snippets:** cropped around the first match, matched words wrapped in `<mark>`, all other HTML escaped on the server so only `<mark>` survives.
- **`highlightTerms`:** the query words plus the index words each of them expands to (fuzzy and prefix matches, at most 10 per query word), computed from the query alone so that it does not depend on which page of results was fetched. A quoted phrase is one entry.
- All SQL is parameterized.

## 9. Frontend design

Direction: a calm reading and research tool for long legal text, not a marketing page.

### Tokens

- Light (default): paper `#F6F7F9`, ink `#1F2D4A`, rule `#D9DEE7`, highlight `#FFD84D`.
- Dark: derived from a deep navy background; the highlight stays yellow with dark text on it.
- Type colors (vertical bar on each result row, and chips): see the seed table in section 6.
- Fonts: "Be Vietnam Pro" for the UI and "Literata" for document titles and snippets (both support Vietnamese diacritics). Body line length under 80 characters, generous line height for serif text.
- Colors are CSS variables. A theme toggle in the header; the default follows `prefers-color-scheme`; the choice persists in `localStorage` under `lexlens-theme`.

### Layout

A top bar and two regions on desktop; opening a PDF never navigates away. The top bar holds the logo, the wide search box (autofocus), "Rescan storage", "Upload document" and the theme toggle, with a row of filter controls under it.

- Filter row (under the top bar): chips for document type, issuing body, issued date and status, each opening a small menu (the type menu shows counts, the issuing body menu is searchable), and a sort menu on the right.
- Left, about 500 px: the result list, with a count line above it ("5 results in 1 document"). Dense rows separated by thin rules, not a grid of identical rounded cards. No hero, no gradients, no all-caps eyebrow labels.
- Right, the remaining width: the PDF viewer, which slides in when a result is selected. Its header has one row with the type chip, document number and summary on the left and "Match 2 of 7", previous and next, "Open folder" and a close button on the right, and a second row with issuing body, issued date, effective date and signer.
- Mobile: single column; the viewer opens full-screen.

### Result row

Each row is one unit, so the same document can appear in several rows. Line 1: the Article label in serif semibold and its heading (for a page unit: "Page 12"; for a preamble unit: "Preamble"). Then the snippet in serif with `<mark>` words. Then a meta line: the type chip, document summary, document number and page, plus a "Not yet effective" badge and a "Needs metadata" badge when applicable. A vertical bar in the type color sits at the row's left edge. Clicking a row opens the viewer at that unit's page; the only button on the row is a quiet "Copy" at its top right (article rows), which copies the Article's full text with PDF line breaks removed and a source line (`Nguồn: Điều 54, <summary>, <document number>, trang 16`), and "Open folder" lives in the viewer header.

A document that matched only by metadata (for example by document number), and every row in browse mode (no query), is shown as a document row: type chip, document number, summary (serif), issuing body, issued and effective dates, signer, and the same badges.

When results come from the relaxed search, each row also says how many words it matched (for example "3 of 4 words"), and a line above the list explains it: when `maxMatched` is below `termTotal` it reads "No result has all 4 words; showing the best matches (3 of 4)", otherwise "Not every word was required; results are ordered by how many words they match."

### Filters

Document type, issuing body (searchable list from `/api/facets`), issued date range and status, each a chip in the filter row that opens a menu, plus a sort control. The first chip, "Search in", chooses what the query is matched against: "Everything" (the default) or "Article titles"; with Article titles chosen the chip shows that and a clear button, and an empty result reads "No Article title matches '…'. Try fewer words or search everything." A chip with an active filter shows its value and a clear button, and filters live in the URL.

### Forms

Upload and edit share one form. From Phase 5, picking a PDF in the upload form first asks the server for a suggestion and prefills the fields for the user to edit and confirm (if that call fails the fields stay empty), and if the same PDF is already stored the form says so and links to that document instead. Before Phase 5 the form starts empty and a duplicate PDF is reported by the `DUPLICATE_FILE` error when the user saves. Fields: PDF file (drag and drop, PDF only), document number, document type (select), issuing body (text with suggestions), issued date and effective date (date pickers shown as DD-MM-YYYY), signer, summary (textarea). On screens at least 1024 px wide the edit form is a 500 px column fixed at the left edge, over the results list and with no backdrop, so the PDF in the viewer stays readable and scrollable while the user types; on narrower screens, and for the upload form, it is a centred modal dialog. When a document that "Needs metadata" is edited, the form says how many documents still need details and, if one with a higher id is still flagged, shows "Skip" and "Save and next"; saving or skipping opens the next flagged document in the form and in the viewer behind it, and Cancel ends the chain. The last one shows "Save changes", and saving it closes the form. After a rescan that added files, the dialog offers "Fill in details", which starts the chain at the first flagged document. Buttons have specific labels ("Upload document", "Save changes", "Open folder", "Rescan storage", "Rebuild search index"). Empty and error states say what happened and what to do next (for example "No results for 'xư phat'. Try fewer words or choose All types.").

### Keyboard

`/` focus search, `j` and `k` move between results, `n` and `Shift+n` next and previous match in the PDF, `Esc` closes the viewer.

### PDF highlighting

Pass `highlightTerms` to the viewer and jump to the matched page. Because the PDF text has diacritics and terms may not, build a diacritic-insensitive regular expression for each term (map each base letter to a class of its accented forms, plus `d` to `[dđ]`, and allow combining marks `[\u0300-\u036f]*` after each letter because the PDF's text layer may store accents as separate characters), ignoring case. Highlighting is done piece by piece: each occurrence of a search keyword (including its fuzzy variants) is highlighted on its own, and a quoted phrase is highlighted piece by piece too, so a phrase that wraps across lines is highlighted on each line it occupies.

### Motion and accessibility

Motion only in response to user actions (panel slide, expand), and `prefers-reduced-motion` is respected. Visible keyboard focus. Accessible contrast in both themes.

### Viewer URL

`?doc=<id>&p=<page>&q=<query>`, with the filters added to the same query string under the API's parameter names (section 14), so a viewer state can be reloaded. The result list's own page number is not in the URL.

## 10. REST API

All routes are under `/api` and use JSON unless noted. Errors always use `ApiError` (section 14). Every request and response type is in `shared/contracts.ts`, and the backend's DTO classes (`class-validator`, documented in Swagger at `/api/docs`) implement those types.

| Method and path | Request | Success | Used by |
|---|---|---|---|
| `GET /api/health` | none | `200 HealthResponse` | App start: shows "Search index is loading" until `indexReady`; the upload form reads `maxUploadBytes` |
| `GET /api/facets` | none | `200 FacetsResponse` | Filter chips (type counts, issuing bodies) and form suggestions |
| `GET /api/search` | query `SearchParams` | `200 SearchResponse` | The result list (also browse mode) and `highlightTerms` for the viewer |
| `GET /api/documents/:id` | none | `200 DocumentDto` | Viewer header, reload from the URL, edit form, checking a new upload |
| `POST /api/documents` | multipart: `file` plus the `DocumentInput` fields | `201 DocumentDto` with `indexStatus: 'pending'` | Upload form |
| `PATCH /api/documents/:id` | `UpdateDocumentRequest` | `200 DocumentDto` | Edit form |
| `DELETE /api/documents/:id` | none | `204` | Delete confirmation |
| `GET /api/documents/:id/file` | none | `200` PDF stream, inline, Range supported | Viewer |
| `GET /api/units/:id` | none | `200 UnitTextResponse`, or `404 NOT_FOUND` | "Copy" button on a result row |
| `POST /api/documents/:id/reveal` | none | `204` | "Open folder" |
| `POST /api/documents/suggestion` | multipart: `file` | `200 SuggestionResponse` | Upload form, as soon as the user picks a PDF |
| `GET /api/documents/needs-metadata` | none | `200 DocumentDto[]`, oldest first | Edit form and "Fill in details": which document comes next |
| `GET /api/documents/:id/metadata-suggestion` | none | `200 MetadataSuggestion` | Edit form of a document that "Needs metadata" |
| `POST /api/documents/rescan` | none | `200 RescanResponse` | "Rescan storage" |
| `POST /api/documents/rescan/delete` | `{ paths }` (1 to 500) | `200 DeleteStrayResponse` (`deleted`, and `failed` with a reason for each path that was kept) | The Delete buttons in the rescan result |
| `POST /api/backup` | `{ folder }` | `201 BackupResponse` | "Back up…" |
| `POST /api/backup/reveal` | none | `204` | "Open folder" in the Back up dialog (opens the last backup this server made; no path is accepted) |
| `POST /api/index/rebuild` | none | `202 IndexStatusResponse` | "Rebuild search index" |
| `GET /api/index/status` | none | `200 IndexStatusResponse` | Polling after an upload, a rescan or a rebuild |

### Behaviour that both sides rely on

- **Search parameters:** `q`, `typeId`, `issuingBody` (one value), `issuedFrom`, `issuedTo` (ISO dates), `status` (`upcoming` or `in_force`), `sort` (`relevance` or `issued_desc`), `scope` (`all`, the default, or `titles`), `page`, `pageSize`. Without `q` or with an empty `q` (browse mode) the response has one document row per document that passes the filters, sorted `issued_desc` unless told otherwise. The default sort is `relevance` when there is a query.
- **Result paging:** the page loads further rows with "Show more Articles", which requests the next `page`; the list's page number is not kept in the URL.
- **Asynchronous indexing:** `POST /api/documents` returns at once. While `GET /api/index/status` reports `pending > 0` or `rebuilding`, the page polls it every 1.5 seconds, then refetches the results, the facets and the open document. Upload, rescan and rebuild all use this one mechanism. During a rebuild, search keeps using the old index until the new one replaces it. If a rebuild fails, the old index stays and `lastRebuildError` is set.
- **Editing:** `PATCH` accepts any subset of the document fields. Changing the type or the document number moves or renames the stored file (section 5).
- **Facet counts:** `documentCount` is the number of documents of each type, independent of the current query.
- **Viewer reload:** the page rebuilds the viewer from `GET /api/documents/:id` and a search for `q` (which returns `highlightTerms`).

### Error codes

The page branches on `ApiError.code`, never on the message text.

| `code` | Status | When | What the page does |
|---|---|---|---|
| `VALIDATION_FAILED` | 400 | A field is missing or malformed; `details` is a list of `FieldError` (`field` is the `DocumentInput` property name) | Shows each message beside its field |
| `NOT_A_PDF` | 415 | The upload is not a PDF (extension, MIME type or `%PDF-` bytes) | Message under the file drop area |
| `FILE_TOO_LARGE` | 413 | The upload is over `maxUploadBytes` | Message under the file drop area |
| `DUPLICATE_FILE` | 409 | The same SHA-256 is already stored; `details.existingDocumentId` | "This PDF is already stored as <number>" with a link that opens it |
| `DUPLICATE_NUMBER` | 409 | The (type, number) pair exists; `details.existingDocumentId` | Message beside the number field with a link |
| `NOT_FOUND` | 404 | The document does not exist | Closes the viewer and refreshes the list |
| `FILE_MISSING` | 404 | The row exists but the PDF is not on disk | "The PDF file is missing from storage. Run Rescan storage." |
| `INDEX_LOADING` | 503 | Search was requested before the index was built | Shows "Search index is loading" and retries every second |
| `REVEAL_UNSUPPORTED` | 501 | "Open folder" on a system other than Windows | Shows the message |
| `BACKUP_FAILED` | 400 | The backup folder is missing, inside the project, `data` or `storage`, or the copy failed its checks | Message above the folder field |
| `FOREIGN_ORIGIN` | 403 | The `Origin` or `Host` check failed (section 11) | Shows the message |
| `INDEX_BUSY` | 409 | A rebuild or a rescan is requested while a rebuild is running | Shows the message and keeps polling |

## 11. Security and robustness

- The backend binds to `127.0.0.1` only.
- No CORS headers. Any request whose `Origin` or `Host` header is not `localhost` or `127.0.0.1` on the app's own port (the Vite dev port in development) is rejected. This stops a web page opened in the user's browser from calling the API and blocks DNS rebinding.
- Never trust client file names or paths; stored names are generated on the server; path traversal is prevented.
- Reveal spawns `explorer.exe` with an arguments array (no shell string), takes only a document id, and treats Explorer's exit code 1 as success.
- Snippets are sanitized on the server; only `<mark>` is allowed.
- Upload size is limited and non-PDF content is rejected.

## 12. Quality

- Unit tests: PDF text extraction; Article splitting; metadata regular expressions; normalization and offset mapping; query handling (fuzzy words, relaxed rerun, quoted phrases, document-number and "Điều N" queries); status computation; slugify including `đ`.
- Integration tests: upload, then index, then search, then `highlightTerms`; duplicate and non-PDF rejection; upload into `nghi-dinh`, read it back, delete it; "Open folder" on such a path; requests with a foreign `Origin` or `Host` are rejected.
- Real-data tests use the user's PDFs and skip with a clear message when the files are absent (section 13).
- Seed: document types only. Never invent legal documents; demo data comes from the user's own PDFs.
- README (English): prerequisites (Node), setup, environment variables, migrations, running in development, running tests, folder layout, how to rescan, how to rebuild the index, what to back up.

### Test data

The user provides the Penal Code and the Criminal Procedure Code as PDFs with a selectable text layer, available from the start of Phase 1b. They are the real-data test set for Article splitting, table-of-contents and header/footer handling, typo and relaxed-match tuning, quoted phrases, "Điều N" ranking and PDF highlighting. The PDFs are not committed to git. If a PDF has no usable text layer, note it in `docs/PROGRESS.md` and treat it as a `need_ocr` case.

## 13. Phases

Work one phase at a time and stop after each for the user's confirmation. A phase is finished only when every item of its definition of done passes.

**1a Foundation.** Repo skeleton, `shared/contracts.ts`, `.gitignore`, `.env.example`, README skeleton. Backend: config with environment validation, SQLite connection and migration runner, global error filter returning `ApiError`, Swagger, `GET /api/health`, the `Origin`/`Host` protection. Frontend: a minimal page proving the dev proxy to `/api` works. Migrations `001` for the three tables and `002` for the seed.
Done when: migrations run cleanly on an empty data folder; a request with a foreign `Origin` is rejected; `npm run build` passes in backend and frontend.

**1b Documents backend.** Storage service with path safety, upload with all validation, indexing into `sections`, the in-memory index, `GET /api/documents/:id`, `PATCH`, `DELETE`, file streaming with Range, `GET /api/facets`, `GET /api/index/status`, the index state in `GET /api/health`, and `GET /api/search` returning the final `SearchResponse` shape: unit rows with snippets, document rows for metadata-only matches and for browse mode (empty `q`), `typeId`, `sort`, `page` and `pageSize`, `matchedIn`, all words required and accent-insensitive; `highlightTerms` is the normalized query words, and `termTotal` and `maxMatched` are filled in.
Done when: uploading a real PDF creates the file in the correct folder and rows in `documents` and `sections`; a text-less PDF ends as `need_ocr` and a corrupt one as `failed` with a reason; searching returns one result row per matching unit with `<mark>` snippets, and `dieu` matches `Điều`; an empty query lists documents newest first, and a query that matches only a document's summary returns one document row; non-PDF and duplicate uploads are rejected; tests pass and `shared/contracts.ts` matches the real responses.

**2 Frontend foundation.** Design tokens, light and dark theme, fonts, base components; typed API client built on `shared/contracts.ts`; TanStack Query; layout of top bar, filter row, result list and a placeholder viewer panel; the document type menu with counts (the other filter chips arrive in Phase 4); search box wired to `/api/search`; result rows as in section 9; browse mode (an empty query on `/api/search`); upload and edit forms; delete with confirmation; index status badges ("Indexing...", "Not searchable yet", "Failed"); empty, loading and error states.
Done when: a document can be uploaded, edited, found by search and deleted entirely from the UI; the theme toggle works and persists; the layout works down to phone width; no console errors; build and lint pass.

**3 Viewer, highlight, open folder.** `POST /api/documents/:id/reveal`; the PDF viewer panel with metadata header, jump to the page of a chosen hit, highlight from `highlightTerms`, match counter with previous and next, "Open folder", `Esc`; URL state as in section 9.
Done when: clicking a hit opens the PDF on that page with the terms highlighted, also when the query has no diacritics; a quoted phrase that wraps across lines is highlighted on each line; next and previous match work; "Open folder" selects the file in Explorer; a metadata-only match opens at page 1; reloading the URL restores the viewer.

**4 Search tuning and filters.** Fuzzy and relaxed matching as in section 8, quoted phrases, document-number and "Điều N" ranking, expanded `highlightTerms`, filters (issuing body, issued date range, status), sort, filter chips and URL sync, tuning of thresholds on the real PDFs.
Done when: `xư phat`, `dieu 5`, `Điều 5` and `71/2026` return the right results; typos are tolerated; quoted phrases are exact; a query with one wrong word still returns results with the "matched 3 of 4" line; expanded terms are highlighted in snippets and in the PDF; each filter and sort works alone and combined; search tests pass.

**5 Rescan, suggestion, polish.** `POST /api/documents/rescan` and "Rescan storage"; both suggestion endpoints (`POST /api/documents/suggestion` and `GET /api/documents/:id/metadata-suggestion`) with form prefill; `POST /api/index/rebuild` and "Rebuild search index"; keyboard shortcuts; accessibility and reduced-motion pass; performance check on a few hundred documents; complete README.
Done when: a PDF copied into a type folder appears and becomes searchable after rescan; suggestions are correct on the sample PDFs or fail gracefully with empty fields; rebuilding the index leaves search results unchanged; all tests pass; the README lets a new machine reproduce the setup from scratch.

**6 OCR (optional, only if the user asks).** A "Run OCR" action for `need_ocr` documents using OCRmyPDF and Tesseract `vie`, then reindex, with progress and failure states in the UI.
Done when: a scanned PDF becomes searchable after OCR, with correct page numbers and highlights.

## 14. Contracts

`shared/contracts.ts` is the only place API types are defined; backend and frontend import from it through a path alias. Changes are additive by default; a breaking change must be recorded in `docs/PROGRESS.md` under "Contract changes" and applied to every consumer in the same phase. Dates cross the API as ISO strings (`YYYY-MM-DD`) and only the UI formats them as DD-MM-YYYY. `snippet` fields are HTML strings that contain only `<mark>` tags.

How the two sides are kept in step:

- The backend's request DTO classes implement the request types below, and every controller method is typed with the response type from this file.
- The frontend's API client is generic over `ApiEndpoints`, so a path, query, body or response that is not listed there does not compile.
- A backend test lists the routes the server registers and fails if one is missing from `ApiEndpoints` or if an entry has no route; the Swagger routes under `/api/docs` and the static page fallback are excluded.
- The page's URL parameters use the API's search parameter names, so the page passes them straight through.
- The frontend branches on `ApiError.code`, never on message text.

```ts
export type IndexStatus = 'pending' | 'done' | 'failed' | 'need_ocr';
export type EffectiveStatus = 'upcoming' | 'in_force';
export type SortOrder = 'relevance' | 'issued_desc';

export type ApiErrorCode =
  | 'VALIDATION_FAILED' | 'NOT_A_PDF' | 'FILE_TOO_LARGE' | 'DUPLICATE_FILE'
  | 'DUPLICATE_NUMBER' | 'NOT_FOUND' | 'FILE_MISSING' | 'INDEX_LOADING'
  | 'REVEAL_UNSUPPORTED' | 'BACKUP_FAILED' | 'FOREIGN_ORIGIN' | 'INDEX_BUSY';

export interface ApiError {
  statusCode: number;
  error: string;              // short label, e.g. "Not Found"
  code?: ApiErrorCode;        // what the frontend branches on
  message: string;            // human-readable English message
  details?: FieldError[] | DuplicateDetails;  // FieldError[] for VALIDATION_FAILED, DuplicateDetails for the two DUPLICATE_ codes
}

export interface FieldError {
  field: string;              // a DocumentInput property name
  message: string;
}

export interface DuplicateDetails {
  existingDocumentId: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;               // 1-based
  pageSize: number;           // default 20, maximum 100
}

export interface HealthResponse {
  status: 'ok';
  indexReady: boolean;        // false while the search index is being built at startup
  maxUploadBytes: number;
}

export interface DocumentTypeDto {
  id: number;
  code: string;               // 'law' | 'decree' | 'circular' | 'decision' | 'resolution' | 'other'
  nameVi: string;
  nameEn: string;
  color: string;              // '#RRGGBB'
  documentCount: number;
}

export interface DocumentDto {
  id: number;
  type: Pick<DocumentTypeDto, 'id' | 'code' | 'nameVi' | 'nameEn' | 'color'>;
  docNumber: string;
  issuedDate: string;
  effectiveDate: string | null;
  issuingBody: string;
  signer: string | null;
  summary: string;
  pageCount: number | null;
  indexStatus: IndexStatus;
  indexError: string | null;
  needsMetadata: boolean;
  effectiveStatus: EffectiveStatus;   // computed by the backend
  createdAt: string;
}

// Fields of the upload form (sent as multipart fields next to `file`) and of the edit form.
// In multipart, an absent or empty `effectiveDate` or `signer` means null; the server normalizes it.
export interface DocumentInput {
  typeId: number;
  docNumber: string;
  issuedDate: string;
  effectiveDate?: string | null;
  issuingBody: string;
  signer?: string | null;
  summary: string;
}
export type UpdateDocumentRequest = Partial<DocumentInput>;

export interface MetadataSuggestion {
  typeCode?: string;          // guessed from the code in the number, e.g. 'circular'
  docNumber?: string;
  issuedDate?: string;
  effectiveDate?: string;
  issuingBody?: string;
  signer?: string;
  summary?: string;
}
export interface SuggestionResponse extends MetadataSuggestion {
  duplicateOf?: DocumentDto;  // set when the same PDF is already stored
}

export type SearchScope = 'all' | 'titles';

export interface SearchParams {
  q?: string;                 // empty or absent: browse mode
  typeId?: number;
  issuingBody?: string;
  issuedFrom?: string;
  issuedTo?: string;
  status?: EffectiveStatus;
  sort?: SortOrder;           // default: relevance with a query, issued_desc without
  scope?: SearchScope;        // 'titles': only Article labels and titles are searched; default 'all'
  page?: number;
  pageSize?: number;
}

export interface UnitHit {
  unitId: number;             // sections.id
  kind: 'article' | 'page' | 'preamble';  // a preamble has no label; the page shows "Preamble"
  pageNo: number;             // 1-based; the unit's first page
  label?: string;             // e.g. 'Điều 123' (absent for page units)
  heading?: string;           // the Article title, e.g. 'Tội giết người'
  snippet: string;            // may contain <mark>...</mark>
}

export type MatchSource = 'number' | 'metadata' | 'content';

// One row of the result list: one matching unit, or one document (browse mode, or a metadata-only match).
export interface SearchResultItem {
  document: DocumentDto;
  unit?: UnitHit;             // absent for document rows (opens at page 1)
  score: number;
  matchedIn: MatchSource[];   // empty in browse mode
  termMatch?: { matched: number; total: number };  // always present when the search was relaxed
}

export interface SearchResponse extends Paginated<SearchResultItem> {
  highlightTerms: string[];   // query words with their expansions; a quoted phrase is one entry
  relaxed?: boolean;          // true when not every word was required
  totalDocuments: number;     // distinct documents among all matching rows
  ignoredTerms?: string[];    // query words past the 10-word limit
  termTotal: number;          // query terms used (a quoted phrase counts as one)
  maxMatched: number;         // best matched count over all results, not only this page
}

export interface FacetsResponse {
  types: DocumentTypeDto[];
  issuingBodies: { name: string; count: number }[];
}

export interface UnitTextResponse {
  unitId: number;
  text: string;               // the unit's full text as stored, heading line first
}

export interface BackupRequest { folder: string }
export interface BackupResponse { folder: string; documents: number; files: number; bytes: number }

export interface DuplicateFile { path: string; duplicateOf: { id: number; docNumber: string } }
export interface NestedFolder { path: string; files: number }
export interface DeleteStrayRequest { paths: string[] }
export interface DeleteStrayResponse { deleted: string[]; failed: { path: string; message: string }[] }

export interface RescanResponse {
  added: DocumentDto[];       // new files found, flagged needsMetadata
  alreadyIndexed: number;
  skippedFolders: string[];   // sub-folders that match no document type
  skippedFiles?: string[];    // files that could not be read this time (folder/name); the next rescan retries
  duplicates?: DuplicateFile[]; // copies of a stored PDF; kept on disk until deleted
  nestedFolders?: NestedFolder[];
  missingFiles: DocumentDto[];// rows whose PDF is no longer on disk (never deleted automatically)
}

export interface IndexStatusResponse {
  pending: number;            // documents still waiting for or in indexing
  rebuilding: boolean;
  lastRebuildError?: string;  // set when the last rebuild failed
}

// Every JSON endpoint, keyed by "METHOD path". The frontend client and the route test use this.
export interface ApiEndpoints {
  'GET /api/health': { response: HealthResponse };
  'GET /api/facets': { response: FacetsResponse };
  'GET /api/search': { query: SearchParams; response: SearchResponse };
  'GET /api/documents/needs-metadata': { response: DocumentDto[] };
  'GET /api/documents/:id': { params: { id: number }; response: DocumentDto };
  'POST /api/documents': { body: DocumentInput & { file: Blob }; response: DocumentDto };
  'PATCH /api/documents/:id': { params: { id: number }; body: UpdateDocumentRequest; response: DocumentDto };
  'DELETE /api/documents/:id': { params: { id: number }; response: void };
  'GET /api/documents/:id/file': { params: { id: number }; response: Blob };
  'GET /api/units/:id': { params: { id: number }; response: UnitTextResponse };
  'POST /api/documents/:id/reveal': { params: { id: number }; response: void };
  'POST /api/documents/suggestion': { body: { file: Blob }; response: SuggestionResponse };
  'GET /api/documents/:id/metadata-suggestion': { params: { id: number }; response: MetadataSuggestion };
  'POST /api/documents/rescan': { response: RescanResponse };
  'POST /api/documents/rescan/delete': { body: DeleteStrayRequest; response: DeleteStrayResponse };
  'POST /api/backup': { body: BackupRequest; response: BackupResponse };
  'POST /api/backup/reveal': { response: void };
  'POST /api/index/rebuild': { response: IndexStatusResponse };
  'GET /api/index/status': { response: IndexStatusResponse };
}
```

### Page URL

One page, `/`, with all state in the query string: `q`, `typeId`, `issuingBody`, `issuedFrom`, `issuedTo`, `status`, `sort` and `in` (`titles` for Article titles only; the API parameter is `scope`) (same names and values as the search parameters), plus `doc` (the open document's id) and `p` (the viewer's page, 1-based). Example: `/?q=giet+nguoi&doc=1&p=52`.

### Other conventions

Environment variables are listed in `.env.example` and the README, and every new variable is added to both; the minimal set is `DATA_DIR` (default `./data`), the storage folder, the port, and the maximum upload size.

## 15. Working agreement and git

### Working agreement

- Work one phase at a time (section 13) and do not build anything outside the current phase.
- At the start of a phase, run the existing build, lint and tests and fix anything broken from an earlier phase first.
- Update `docs/PROGRESS.md` at the end of every phase: current state and run commands, what exists, contract changes, deviations, known issues, inputs for the next phase, phase history. Never claim a definition-of-done item passed unless the check was actually run.

### How a phase is delivered

1. The phase is built and tested in the assistant's workspace. Nothing is written to GitHub in this step.
2. The assistant reports in the chat: a summary of what changed and how to run and test it, the results of the build, lint and tests it ran (and anything it could not run), the proposed commit message or messages (format below), and the list of files that must not be committed. No archive is sent. The user approves or asks for changes; changes are made and reported again. Nothing is pushed yet.
3. Only when the user approves the code, the assistant creates a new branch from `main` (naming rules below) and pushes the phase's files to it, one commit per proposed commit message.
4. The user does everything after the push: the pull request, reading and reviewing the code on GitHub, the merge and deleting the branch.
5. The assistant starts the next phase's branch only after the user confirms the previous branch is merged, and it checks that `main` contains that work first; if it does not, it asks the user to merge it.

### Repository

- The user creates a private GitHub repository and tells the assistant its name. Pushes go through the GitHub connection. Before the first push the assistant checks that the connection can see and write to that repository; if it cannot, it asks the user to grant access.
- Every push goes to a new branch created from the current `main`. The assistant never pushes to `main` or to a branch it did not create, never force-pushes, never opens or merges a pull request, never creates tags or releases, and never deletes a branch or the repository. It does not add or change CI configuration or hooks unless a phase asks for it. It may read the repository at any time.
- `.gitignore` is part of the project. It must exclude `node_modules`, `dist`, `.env`, `data/`, `storage/documents/**/*.pdf` and logs, while still tracking the `.gitkeep` files in the storage folders.

### Branch names

Format: `<type>/<phase>-<description>`, for example `feat/p1a-foundation`.

- All English. Only lowercase ASCII letters, digits and hyphens, with one `/` after the type. No spaces, underscores, diacritics, capital letters, dates or personal names. The description is 2 to 5 words joined by hyphens, the whole name is at most 50 characters, and it does not end with a hyphen.
- `<phase>` is the phase id from section 13 written `p1a`, `p1b`, `p2`, `p3`, `p4`, `p5` or `p6`. Work that belongs to no phase leaves it out (for example `chore/update-gitignore`).
- `<type>` is one of the eleven prefixes below. They are the same eleven types used in commit messages, so a branch prefix and the type of its main commit always agree.

| Prefix | Use for | Example |
|---|---|---|
| `feat` | New functionality, including the main work of a phase | `feat/p1b-documents-backend` |
| `fix` | A bug fix | `fix/p1b-article-split-toc` |
| `docs` | Documentation only (README, design, PROGRESS) | `docs/update-readme` |
| `style` | Formatting only, no change in behaviour | `style/p2-format-frontend` |
| `refactor` | Restructuring without a change in behaviour | `refactor/p4-split-search-service` |
| `perf` | A performance improvement | `perf/p4-faster-index-startup` |
| `test` | Adding or changing tests only | `test/p1b-real-pdf-fixtures` |
| `build` | Build tooling and dependencies | `build/p1a-upgrade-vite` |
| `ci` | CI configuration (only when a phase asks for it) | `ci/add-test-workflow` |
| `chore` | Upkeep that fits nowhere else (`.gitignore`, config, scripts) | `chore/update-gitignore` |
| `revert` | Undoing an earlier change | `revert/p3-viewer-highlight` |

- One branch per delivery. The main branch of each phase uses `feat`: `feat/p1a-foundation`, `feat/p1b-documents-backend`, `feat/p2-frontend-foundation`, `feat/p3-viewer-highlight`, `feat/p4-search-tuning-filters`, `feat/p5-rescan-suggestion-polish`, `feat/p6-ocr`.
- A defect found after a phase is merged gets its own branch (`fix/...`) from the updated `main`. A branch that holds several kinds of change takes the prefix of its largest part.
- If a name is already taken, add `-2`, then `-3`, and so on.

### Commit messages

At the end of every phase, after summarizing the work, the assistant gives a ready-to-use commit message in a code block, in this exact format:

```
<type>(<scope>): <short summary in imperative mood, max 72 chars>

- <what changed, one bullet per logical change>
- <what changed>

Phase: <phase id and name>
```

- English. `<type>` is one of the eleven prefixes in the table above. `<scope>` is the area touched (`documents`, `search`, `viewer`, `indexing`, `ui`, and so on).
- If a phase has clearly separate concerns (for example backend and frontend, or a migration and the feature code), the assistant proposes several commit messages and says which files belong to each; each becomes one commit on the phase's branch.
- Never put secrets or local absolute paths in a message.
- `docs/PROGRESS.md` and `shared/contracts.ts` are source files and go into the phase's commit.
- The assistant also lists files that must not be committed (`.env`, uploaded PDFs, the data folder, logs) and reminds the user when `.env.example` needs updating.

## 16. Left to the builder

- Exact fuzzy distance, stop-word list and the "fewer than 3" relaxing threshold, after testing on the real PDFs.
- Whether to save the built index to a file or rebuild at every startup, based on measured startup time.
- Whether indexing runs in a worker thread.
- How to handle the table of contents, headers and footers when splitting Articles.
- Placeholder values for the required fields of rescanned files.
- Which MiniSearch version to pin.
