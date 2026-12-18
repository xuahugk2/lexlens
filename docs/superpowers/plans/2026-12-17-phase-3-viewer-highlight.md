# Phase 3 Viewer, Highlight, Open Folder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clicking a hit opens the PDF on the right page with the search words highlighted (also when the query has no diacritics), "Match 2 of 7" with previous and next, "Open folder" selecting the file in Windows Explorer, `Esc` to close, and a reload restores the viewer.

**Architecture:** A small backend endpoint `POST /api/documents/:id/reveal`. In the frontend, a PDF viewer built directly on `pdfjs-dist` (not `@react-pdf-viewer`): lazily rendered pages (canvas plus text layer), and a pure `lib/highlight.ts` that turns `highlightTerms` into diacritic-insensitive matches over each page's text and maps them back to the text items, so a match that wraps across lines is marked on every line it occupies. All pages' text is extracted once in the background to give the document-wide match count. The existing `ViewerPanel` gets the new header and hosts the viewer.

**Tech Stack:** `pdfjs-dist@3.11.174` in the frontend (same version as the backend, `--save-exact`), existing React, Vite, TanStack Query, Vitest; backend NestJS `child_process.spawn`.

**Spec:** `docs/lexlens-design.md` (sections 5, 9 incl. "PDF highlighting" and "Viewer URL", 10, 11, 13 Phase 3, 14). Phase 2 state: `docs/PROGRESS.md`, design note `docs/superpowers/design-notes/phase-2-ui.md`.

## Global Constraints

- The user's standing rule applies: the `frontend-design` skill is used for every UI task; the Phase 2 design note and tokens stay, and the viewer is judged against them with real screenshots.
- UI text in English; document data in Vietnamese. Sentence case, specific button labels ("Open folder", "Previous match", "Next match", "Close viewer").
- Reveal: spawns `explorer.exe` with an arguments array (no shell string), takes only a document id, the path is built on the server from database data via the storage service, and Explorer's exit code 1 counts as success. Any other platform answers 501 `REVEAL_UNSUPPORTED`.
- Highlight: `highlightTerms` are normalized words (lowercase, no diacritics) or a quoted phrase as one entry; each term becomes a diacritic-insensitive, case-insensitive regex (base letter → class of its accented forms, `d` → `[dđ]`, `[\u0300-\u036f]*` allowed after each letter for text stored with combining marks). Highlighting is piece by piece: each occurrence on its own, a phrase on each line it occupies.
- Viewer URL: `?doc=<id>&p=<page>&q=<query>` plus the filters; `p` is 1-based and is clamped to `1..pageCount`; the result list's page is not in the URL.
- The PDF is fetched from `GET /api/documents/:id/file` (Range supported); nothing is downloaded whole before the first page shows.
- Done in this phase: the viewer, counter, previous/next, Open folder, `Esc`. Not in this phase: `/`, `j`, `k`, `n`, `Shift+n` shortcuts (Phase 5), fuzzy or expanded `highlightTerms` and quoted-phrase search (Phase 4; the viewer already handles multi-word entries), Rescan (Phase 5).
- The backend cannot be tested against real Windows here: the reveal spawn is covered through an injected spawner, and the Windows-only behaviour is listed in `docs/PROGRESS.md` for the user to check on their PC.

## Review Focus

- Terms that are hostile to regexes: `.`, `(`, `[`, `\`, very long terms, 10 terms at once, and page text in NFD (decomposed) or with NULs. Must never throw or hang. Pinned in Task 2.
- A page with no extractable text (scanned page, the Penal Code's last two pages), a `need_ocr` or `failed` document, and a missing PDF file (`FILE_MISSING`): the PDF still shows (or a clear message), the counter is hidden, nothing crashes. Pinned in Tasks 3 and 5.
- A 200+ page document: only pages near the viewport render, switching to another document quickly never shows the old one, and unmounting cancels loads and renders. Pinned in Task 4.
- A match that wraps across lines or sits in a text item split in the middle of a word (kerning runs). Pinned in Task 2.
- Stale or hostile URL state: `p=0`, `p=99999`, `p=abc`, `doc` changed while the viewer is open, reload at `p=52`, `Esc` while a dialog or the type menu is open (must close that, not the viewer). Pinned in Tasks 4 and 5.

## File Structure

```
backend/src/documents/
  reveal.service.ts        spawns explorer.exe (injectable spawner and platform)
  reveal.service.spec.ts, reveal.e2e.spec.ts
frontend/src/
  lib/highlight.ts         terms -> regex, page text builder, match ranges, per-item segments
  lib/match-index.ts       document-wide match list, start match for a page, next/previous
  lib/pdf/types.ts         PdfSource, PdfPageSource, TextItemLite (what the viewer needs from pdfjs)
  lib/pdf/open-pdf.ts      the real implementation on pdfjs-dist (the only file that imports it)
  hooks/usePdfSource.ts, hooks/usePageTexts.ts, hooks/useReveal.ts, hooks/useEscapeToClose.ts
  components/viewer/{PdfViewer,PdfPage,MatchControls}.tsx
  components/ViewerPanel.tsx   new header, hosts the viewer
  test-support/fake-pdf.ts     a fake PdfSource for component tests
```

---

### Task 1: Reveal endpoint ("Open folder")

**Files:**
- Create: `backend/src/documents/reveal.service.ts`, `reveal.service.spec.ts`, `reveal.e2e.spec.ts`
- Modify: `backend/src/documents/documents.controller.ts`, `documents.module.ts`, `backend/src/routes.spec.ts` (move `POST /api/documents/:id/reveal` from phase `'3'` to the registered set)

**Interfaces:**
- Consumes: `StorageService.resolve(rel)`, `DocumentsRepository.findById`, `ApiError` codes `NOT_FOUND`, `FILE_MISSING`, `REVEAL_UNSUPPORTED`.
- Produces: `RevealService.reveal(id: number): Promise<void>`; injection tokens `REVEAL_PLATFORM` (default `process.platform`) and `REVEAL_SPAWN` (default `child_process.spawn`) so tests never start a process; route `POST /api/documents/:id/reveal` → `204`.

- [ ] **Step 1: Write failing tests.** Service (fake spawner and platform): on `win32` it calls the spawner once with `'explorer.exe'` and exactly `['/select,', <absolute path of the stored file>]`, `shell` not set, and resolves when the child exits with code `0` and also with code `1`; exit code `2` or an `error` event rejects; on `linux` and `darwin` it throws `REVEAL_UNSUPPORTED` (501, message "Open folder works only on Windows.") without calling the spawner; unknown id → `NOT_FOUND`; row exists but the file is gone → `FILE_MISSING` (404, "The PDF file is missing from storage. Run Rescan storage."), spawner not called. E2E (supertest, seeded document, fake platform `win32`): `POST /api/documents/<id>/reveal` → 204 and the spawner received the path under `storage/documents/<folder>/`; `POST /api/documents/abc/reveal` → 400 `VALIDATION_FAILED` field `id`; a foreign `Host` → 403; a body carrying `path: "../../etc/passwd"` is ignored (the spawned path is still the stored one).
- [ ] **Step 2: Run** `npm test -w backend -- reveal routes` — Expected: FAIL (service and route missing; `routes.spec` fails once the key is moved).
- [ ] **Step 3: Implement** `RevealService` and the controller route (`@HttpCode(204)`, `ParseIdPipe`); register the two tokens in `DocumentsModule`; spawn with `{ windowsHide: true, stdio: 'ignore' }`.
- [ ] **Step 4: Run** `npm test -w backend` — Expected: PASS, all suites green.
- [ ] **Step 5: Commit** `feat(documents): add the Open folder endpoint`

### Task 2: Highlight engine (pure functions)

**Files:**
- Create: `frontend/src/lib/highlight.ts`, `frontend/src/lib/highlight.spec.ts`

**Interfaces:**
- Produces:
  - `interface TextItemLite { str: string; x: number; y: number; width: number; height: number; hasEOL?: boolean }`
  - `buildPageText(items: TextItemLite[]): { text: string; starts: number[] }` — concatenates items in reading order, inserting one space between two items when the first has `hasEOL`, or their `y` differs by more than half the item height, or the horizontal gap exceeds 0.15 × height; never inserts a space inside a word that was split by a kerning run; `starts[i]` is the offset of item `i` in `text`.
  - `buildHighlightRegex(terms: string[]): RegExp | null` — `null` for no usable terms; each term is split on whitespace into words joined by `\s+`; a word's letters are mapped through a class table generated from the Vietnamese precomposed characters (`ch.normalize('NFD')[0]` gives the base letter; `đ` joins `d`), followed by `[\u0300-\u036f]*`; regex metacharacters are escaped; matches are whole words (not preceded or followed by `\p{L}`, `\p{M}` or digits); longest term first; flags `giu`; at most 10 terms and 60 characters per term are used.
  - `findMatches(text: string, re: RegExp | null): Array<{ start: number; end: number }>` — non-overlapping, in order; zero-length matches impossible.
  - `segmentsByItem(starts: number[], items: TextItemLite[], matches: Array<{start:number;end:number}>): Array<Array<{ from: number; to: number; matchIndex: number }>>` — for each item the sub-ranges (relative to `item.str`) covered by each match; a match spanning several items yields one segment per item, whitespace the builder inserted between items is not part of any segment.

- [ ] **Step 1: Write failing tests** (`highlight.spec.ts`, all with the real functions): `giet` matches `giết` and `GIẾT`; `nguoi` matches `người`; `dieu` matches `Điều` and `điều`; text in NFD (`gie\u0302\u0301t`) matches `giet`; a term does not match inside a longer word (`nguoi` vs `nguoiabc`, `giet` vs `giết1` digit); `a.b` matches only the literal `a.b`, not `axb`; `(`, `[`, `\`, `+`, `*` terms never throw and match literally; a 5,000-character term is cut to 60 and runs in under 50 ms against a 200 KB page; 10 terms against a 200 KB page finish in under 100 ms; an empty list, whitespace-only terms and an 11th term are handled (`null` or ignored); the phrase `"tội giết người"` matches across a space, a newline and several spaces, and not across other words; `findMatches` returns ordered, non-overlapping ranges and prefers the longer term at the same start; `buildPageText`: two items on one line with a gap get one space, a kerning split (`gi` + `ết`, gap 0) stays `giết` and matches `giet`, `hasEOL` and a lower `y` insert a space, `starts` are correct; `segmentsByItem`: a phrase wrapped over two lines yields a segment in each item with the right relative offsets and none for the inserted space, a match inside one item yields one segment, a match covering three items yields three.
- [ ] **Step 2: Run** `npm test -w frontend -- highlight` — Expected: FAIL.
- [ ] **Step 3: Implement** the four functions in `highlight.ts`; `buildHighlightRegex` builds the character-class table once at module load from a fixed list of the Vietnamese precomposed vowels, `y` and `đ`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(viewer): add the diacritic-insensitive highlight engine`

### Task 3: PDF source, page texts and the match index

**Files:**
- Create: `frontend/src/lib/pdf/types.ts`, `lib/pdf/open-pdf.ts`, `lib/match-index.ts`, `hooks/usePdfSource.ts`, `hooks/usePageTexts.ts`, `test-support/fake-pdf.ts`
- Modify: `frontend/package.json` (`npm i -w frontend --save-exact pdfjs-dist@3.11.174`), `vite.config.ts` only if the worker import needs it
- Test: `lib/match-index.spec.ts`, `hooks/usePdfSource.spec.tsx`, `hooks/usePageTexts.spec.tsx`

**Interfaces:**
- Consumes: Task 2 (`buildPageText`, `buildHighlightRegex`, `findMatches`, `TextItemLite`), `fileUrl(id)` from `lib/api.ts`, `ApiRequestError`.
- Produces:
  - `interface PdfPageSource { getSize(scale: number): { width: number; height: number }; getItems(): Promise<TextItemLite[]>; render(canvas: HTMLCanvasElement, scale: number): { promise: Promise<void>; cancel(): void }; renderTextLayer(container: HTMLElement, scale: number): { promise: Promise<HTMLElement[]>; cancel(): void } }`
  - `interface PdfSource { numPages: number; getPage(n: number): Promise<PdfPageSource>; destroy(): void }`
  - `openPdf(url: string): Promise<PdfSource>` in `open-pdf.ts` (sets the worker with `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'`; maps a 404 with `code: 'FILE_MISSING'` and a pdfjs `PasswordException` or `InvalidPDFException` to `PdfLoadError{ reason: 'missing' | 'password' | 'corrupt' }`).
  - `usePdfSource(docId: number | undefined, open = openPdf)` → `{ source, error, loading }`; a new `docId` destroys the previous source and ignores a late result of the previous load.
  - `usePageTexts(source)` → `{ pages: string[] (index = page-1, '' until read), items: TextItemLite[][], done: boolean }`, extracting sequentially and yielding to the event loop between pages, cached per source, cancelled on unmount; a page whose extraction throws is treated as empty text.
  - `buildMatchIndex(pageTexts: string[], terms: string[]): { matches: Array<{ page: number; ordinalInPage: number }>; perPage: number[] }`; `startMatch(index, page): number` (first match on or after `page`, else the last, `-1` when none); `stepMatch(index, current, dir: 1 | -1): number` (wraps around).
  - `test-support/fake-pdf.ts`: `fakePdf(pages: TextItemLite[][]): PdfSource` with deterministic sizes, a canvas render that records calls, and a text layer that creates one `<span>` per item.

- [ ] **Step 1: Write failing tests.** match-index: counts across pages (`[2, 0, 3]` → 5 matches, `perPage` `[2,0,3]`), `startMatch` for page 1, page 2 (skips to page 3's first), page 9 (last), empty index `-1`; `stepMatch` wraps both ways; no terms → no matches. usePdfSource: a late load for doc 1 after switching to doc 2 never becomes `source`; the first source is destroyed on switch and on unmount; a `PdfLoadError` surfaces as `error.reason`; `docId` undefined loads nothing. usePageTexts: a 5-page fake source is read in order, `done` becomes true, a page that throws gives `''` and does not stop the rest, unmount stops further reads (no calls after unmount).
- [ ] **Step 2: Run** `npm test -w frontend -- match-index usePdfSource usePageTexts` — Expected: FAIL.
- [ ] **Step 3: Implement** the files above. `open-pdf.ts` uses `getDocument({ url, disableAutoFetch: true, rangeChunkSize: 262144 })`, `page.getTextContent()` mapped to `TextItemLite` (`x = transform[4]`, `y = transform[5]`, `height = Math.hypot(transform[2], transform[3])`), and `renderTextLayer` from `pdfjs-dist/web/pdf_viewer`-free API (`pdfjsLib.renderTextLayer`).
- [ ] **Step 4: Run** the same command and `npm run build -w frontend` — Expected: PASS, `tsc -b` exit 0.
- [ ] **Step 5: Commit** `feat(viewer): add the PDF source, page text extraction and match index`

### Task 4: PDF viewer component

**Files:**
- Create: `components/viewer/PdfViewer.tsx`, `components/viewer/PdfPage.tsx`, `components/viewer/PdfViewer.spec.tsx`
- Modify: `styles/index.css` (page slots, text layer, `mark` on the text layer, active match)

**Interfaces:**
- Consumes: `PdfSource`, `PdfPageSource` (Task 3), `segmentsByItem`, `buildHighlightRegex`, `findMatches`, `buildPageText` (Task 2).
- Produces: `<PdfViewer source={PdfSource} page={number} terms={string[]} activeMatch={{ page: number; ordinalInPage: number } | null} onVisiblePage?(n: number)>`. Page slots for all `numPages` pages with the size of page 1 until a page's real size is known; a slot renders its canvas and text layer only while within `200%` of the viewport (IntersectionObserver), and releases them (cancelling render tasks) when far away; fit-to-width scale from the container width, device pixel ratio capped at 2, re-rendered after a resize (debounced 150 ms). After a page's text layer exists, the highlight engine wraps the matched segments in `<mark>` inside the text items; the active match's mark gets `data-active="true"`. When `page` or `activeMatch` changes the viewer scrolls the slot (or the active mark, once rendered) into view; `page` is clamped to `1..numPages`. Pages with no text render normally with no marks.

- [ ] **Step 1: Write failing tests** with `fakePdf` and a stubbed `IntersectionObserver` that the test can drive: all slots exist for a 200-page fake source but only the visible ones render (render calls ≤ 5); marking a slot visible renders it and its text items contain `<mark>` for `giet nguoi` against `Giết người` text; a phrase `["tội giết người"]` split over two text items on two lines marks both items; `activeMatch` sets `data-active` on exactly that mark and scrolls it (`scrollIntoView` called); changing `page` scrolls the slot; `page={0}`, `page={99999}` and `NaN` clamp and do not throw; unmounting cancels every pending render and text-layer task; a source whose `getItems` throws shows that page without marks; marks are plain text (a text item containing `<img src=x onerror=alert(1)>` produces no `img` element); a change of `terms` re-marks already rendered pages without re-rendering the canvas.
- [ ] **Step 2: Run** `npm test -w frontend -- PdfViewer` — Expected: FAIL.
- [ ] **Step 3: Design pass, then implement.** Load the `frontend-design` skill and append a "Viewer" section to `docs/superpowers/design-notes/phase-2-ui.md` (page background `wash`, pages as light sheets with a thin rule, active mark with a 2 px focus-colour outline in addition to the yellow, a quiet loading state per page); implement the two components and the CSS.
- [ ] **Step 4: Run** the same command and `npm run lint && npm run build -w frontend` — Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat(viewer): add the PDF viewer with highlighted pages`

### Task 5: Viewer panel header, match controls, Open folder, Esc, URL state

**Files:**
- Create: `components/viewer/MatchControls.tsx`, `hooks/useReveal.ts`, `hooks/useEscapeToClose.ts`, specs for each
- Modify: `components/ViewerPanel.tsx`, `App.tsx`, `lib/url-state.ts` only if `p` handling needs it, `styles/index.css`, `ViewerPanel.spec.tsx`, `App.forms.spec.tsx`

**Interfaces:**
- Consumes: `usePdfSource`, `usePageTexts`, `buildMatchIndex`, `startMatch`, `stepMatch` (Task 3), `<PdfViewer>` (Task 4), `useSearch(state).highlightTerms`, `useDocument`, `api('POST /api/documents/:id/reveal')`.
- Produces:
  - `<ViewerPanel docId page terms onPage(p) onClose onGone onEdit onDelete>`: header row 1 — type chip, number and summary on the left; on the right `<MatchControls>` ("Match 2 of 7", "Previous match", "Next match"), "Open folder", close; row 2 — issuing body, issued date, effective date, signer, with "Edit document" and "Delete document" at the end of that row; below the header the `<PdfViewer>`. The counter shows "Reading text…" until `usePageTexts` is done when there are terms, nothing when there are no terms, and "No matches in this document" when there are none; previous and next are disabled when there are no matches. The current match starts at `startMatch(index, page)`; previous/next call `onPage` (URL `p`, `replace`) with the match's page.
  - `useReveal(docId)` → `{ reveal(): void; status: 'idle' | 'working' | 'done'; error: string | null }`; a 501 or 404 error message is shown as a `Banner` in the panel; success shows "Opened in Explorer" for 3 s in an `aria-live` region.
  - `useEscapeToClose(onClose: () => void, enabled: boolean)`: `Escape` on `document` calls `onClose` only when the event is not already `defaultPrevented`, no `dialog[open]` exists and the type menu is closed.
  - In `App`, `p` is passed as `page`, `onPage` updates the URL with replace, `terms` come from `useSearch(state).highlightTerms` (a shared cache entry, no extra request), and `Esc` closes the viewer.
  - A `failed` or `need_ocr` document still opens its PDF (if the file exists) with the counter hidden; `FILE_MISSING` shows "The PDF file is missing from storage. Run Rescan storage." in place of the viewer; a corrupt or password PDF shows "This PDF cannot be opened." with "Open folder" still available; the Phase 2 focus handling (focus into the panel on open, back to the row on close, `inert` behind the phone overlay) keeps working.

- [ ] **Step 1: Write failing tests** (fake PDF and fake API). MatchControls: "Match 2 of 7", buttons disabled at no matches, clicking Next at 7 wraps to 1. ViewerPanel: with terms and a fake 3-page PDF holding 5 matches, the counter reads "Match 1 of 5" for `page=1` and "Match 3 of 5" for `page=3` when page 3 holds the third; Next calls `onPage` with the next match's page; no terms hides the counter; zero matches reads "No matches in this document"; `page=99999` opens on the last page and `page=0` on page 1; a document with `indexStatus: 'need_ocr'` shows the PDF and no counter; `FILE_MISSING` and corrupt PDFs show their messages; "Open folder" posts `/api/documents/<id>/reveal` once (second click while working does nothing), 501 shows the server message, 404 `FILE_MISSING` shows its message, success shows "Opened in Explorer"; header row 2 and Edit/Delete as before. useEscapeToClose: Escape closes; Escape with an open `<dialog>` does not; a `defaultPrevented` Escape does not. App: from `/?q=giet&doc=1&p=52` the panel receives `page=52` and the terms from the search response; Next updates the URL `p` with replace (history length unchanged); `Esc` closes the viewer; `Esc` with the type menu open closes only the menu.
- [ ] **Step 2: Run** `npm test -w frontend` — Expected: FAIL in the new specs.
- [ ] **Step 3: Design pass, then implement.** Use the `frontend-design` skill for the header layout (one row of controls on desktop, wrapping to two rows at phone width without horizontal scroll); implement the components and hooks and wire `App`.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build` — Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat(viewer): add the viewer header, match navigation and Open folder`

### Task 6: Real-browser verification, docs, final checks

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`
- Scratch only: a Playwright script in the scratchpad.

- [ ] **Step 1: Clean build and checks.** `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test` — Expected: all exit 0.
- [ ] **Step 2: Run the Phase 3 "done when" flow** against `npm start -w backend` with the stand-in PDFs from `test-data/`, collecting console and page errors: upload the Penal Code, search `giet nguoi` (no diacritics), click a hit → the PDF opens on that page, `mark` elements exist in the text layer, the active match is visible in the viewport; the counter shows "Match 1 of N" with N equal to the number of matches counted independently from the text layer of all pages; Next and Previous move the page and the active mark; reload keeps `doc` and `p` and the viewer shows the same page; a metadata-only match (search by document number) opens at page 1 without a counter; `p=99999` and `p=0` open on the last and first page; Esc closes the viewer; "Open folder" shows the 501 message on this Linux sandbox (Windows behaviour is covered by the injected-spawner tests); a 200+ page document keeps fewer than 15 canvases alive after scrolling through 100 pages (check `document.querySelectorAll('canvas').length`); time-to-first-page for the 230-page stand-in is recorded.
- [ ] **Step 3: Look and critique.** Screenshots at 1280 and 390 px, light and dark, of the open viewer; critique against the design note (what reads as a template, what to remove) and fix what the critique finds; confirm no horizontal scroll at 390 px and that the header controls wrap cleanly.
- [ ] **Step 4: Documents.** README: the viewer and Open folder in a few lines. `docs/PROGRESS.md`: last completed phase `3 Viewer, highlight, open folder`; contract changes `none`; deviations (pdfjs-dist directly instead of `@react-pdf-viewer`: why; `['/select,', path]` spawn arguments; Edit/Delete moved to header row 2); known issues (Open folder untested on real Windows — please try it; a scanned page has no highlights until OCR; phrase highlighting is ready but quoted search arrives in Phase 4); inputs for Phase 4 (`highlightTerms` already accepts multi-word entries and expansions, `segmentsByItem` is the place to adjust).
- [ ] **Step 5: Commit** `docs: update README and PROGRESS for phase 3`

---

## Self-review notes

- Spec coverage (section 13, Phase 3): `POST /reveal` → T1; PDF viewer panel with metadata header, jump to the page of a hit, highlight from `highlightTerms`, "Match 2 of 7" with previous and next, "Open folder", `Esc`, URL state → T4–T5; done-when items (opens on the right page, no-diacritics query, wrapped phrase on each line, next/previous, Open folder, metadata-only match at page 1, reload restores) → T2 (phrase), T5, T6.
- Types: `TextItemLite`, `PdfSource`, `PdfPageSource`, `buildMatchIndex`, `startMatch`, `stepMatch` are named identically in every task that uses them.
- Library choice: the spec allows `pdfjs-dist` directly "if needed"; it is needed here because the highlight must be piece by piece across lines with a document-wide count, and `@react-pdf-viewer` is unmaintained and declares no React 19 support.
