# Phase 2 Frontend Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A usable single-page UI: search and browse, result rows by Article, document type filter with counts, upload, edit and delete from the UI, index status badges, light and dark theme, phone-width layout, served by the backend in production.

**Architecture:** One page at `/` whose whole state lives in the query string (`q`, `typeId`, `doc`, `p`). A typed `api()` client generic over `ApiEndpoints` feeds TanStack Query hooks. The viewer is a placeholder panel (metadata header, Edit, Delete) until Phase 3. The backend serves `frontend/dist` and falls back to `index.html` for non-`/api` paths.

**Tech Stack:** React 19, Vite 8, TypeScript strict, Tailwind CSS v4 (`@tailwindcss/vite`), `@tanstack/react-query` v5, `react-router` v7 (`useSearchParams`), `@fontsource/be-vietnam-pro` and `@fontsource/literata` (bundled, the app is offline), Vitest + `@testing-library/react` + `@testing-library/user-event` + jsdom. All new dependencies are installed with `--save-exact`.

**Spec:** `docs/lexlens-design.md` (sections 3, 4, 9, 10, 13 Phase 2, 14). Phase 1b state: `docs/PROGRESS.md`.

## Global Constraints

- All UI text in English; document data (type names, issuing body, summary, snippets) stays Vietnamese and is never translated.
- TypeScript strict; no `any` without a comment. ESLint and Prettier clean. Colors are CSS variables only.
- API types come only from `@shared/contracts`; the client does not compile for a path, query, body or response not in `ApiEndpoints`. The page branches on `ApiError.code`, never on message text.
- Dates cross the API as `YYYY-MM-DD`; the UI shows and edits them as `DD-MM-YYYY`.
- `localStorage` keys start with `lexlens-` (`lexlens-theme`); every access is wrapped in try/catch.
- Fonts: "Be Vietnam Pro" for UI, "Literata" for titles and snippets. Light `paper #F6F7F9`, `ink #1F2D4A`, `rule #D9DEE7`, `highlight #FFD84D`; dark derived from deep navy, highlight stays yellow with dark text.
- Result rows: dense rows with thin rules, type-colour bar at the left edge, no cards grid, no hero, no gradients, no all-caps eyebrow labels. Body line length under 80 characters.
- Polling: `GET /api/index/status` every 1500 ms while `pending > 0` or `rebuilding`, then refetch results, facets and the open document. `INDEX_LOADING` retries every 1000 ms.
- Motion only on user action; honour `prefers-reduced-motion`. Visible focus. Buttons carry specific labels ("Upload document", "Save changes", "Delete document").
- Design process (user's standing rule: the `frontend-design` skill applies to every UI task): before writing any component, write a short design plan (tokens, type scale, layout wireframe, principles) and review it against the generic AI-default looks; the spec's fixed tokens above win where they pin a choice. Spend boldness in one place (the Article row typography), avoid template chrome (all-caps eyebrows, middle-dot meta strings, arrow-suffixed buttons, identical rounded cards). Critique with real screenshots.
- Out of this phase (do not build): Rescan storage and Rebuild buttons (Phase 5), suggestion calls (Phase 5), issuing body / date / status filter chips and the sort menu (Phase 4), PDF rendering, highlight, Open folder, keyboard shortcuts (Phase 3, 5).

## Review Focus

- A snippet from the server containing anything but `<mark>` (a `<script>`, an `<img onerror>`, a nested `<mark>`): only `<mark>`/`</mark>` may reach the DOM. Pinned in Task 2.
- Fast typing and slow responses: an older response must never replace the result of a newer query, and IME composition (Vietnamese Telex/VNI) must not fire searches or rewrite the URL mid-word. Pinned in Task 5.
- A stale or hostile URL: `?doc=abc`, `?doc=99999` (deleted), `?typeId=zzz`, `?p=-3`. Nothing crashes; a missing document closes the viewer and refreshes the list. Pinned in Tasks 2 and 7.
- Upload failures (`NOT_A_PDF`, `FILE_TOO_LARGE`, `DUPLICATE_FILE`, `DUPLICATE_NUMBER`, `VALIDATION_FAILED`, network down): the form stays open, keeps everything the user typed, and shows the message beside the right field. Pinned in Task 8.
- Empty and in-between states: no documents yet, no results, index still loading at startup, document `pending` / `need_ocr` / `failed`, server unreachable. Each says what happened and what to do next. Pinned in Tasks 6 and 7.

## File Structure

```
frontend/src/
  main.tsx                    QueryClientProvider + BrowserRouter + App
  App.tsx                     page shell: TopBar, FilterRow, ResultList, ViewerPanel, modals
  styles/{tokens.css,index.css}
  lib/{api.ts,api-error.ts,dates.ts,snippet.ts,url-state.ts,theme.ts,format.ts}
  hooks/{useHealth.ts,useFacets.ts,useSearch.ts,useDocument.ts,useIndexStatus.ts,useDocumentMutations.ts,useDebouncedValue.ts}
  components/ui/{Button.tsx,Chip.tsx,Badge.tsx,Dialog.tsx,Field.tsx,Banner.tsx}
  components/{TopBar.tsx,ThemeToggle.tsx,SearchBox.tsx,TypeFilter.tsx,ResultList.tsx,UnitRow.tsx,DocumentRow.tsx,ViewerPanel.tsx,DocumentForm.tsx,DeleteDialog.tsx,IndexBadge.tsx}
  test-support/{fake-api.ts,render.tsx}
backend/src/static-frontend.ts            serves frontend/dist + SPA fallback
```

Each hook and component has a sibling `*.spec.ts(x)`.

---

### Task 1: Tooling, tokens, theme and base components

**Files:**
- Modify: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/index.html`, `eslint.config.mjs`, root `package.json` (`"test": "npm test -w backend && npm test -w frontend"`)
- Create: `frontend/vitest.config.ts` (jsdom, setup file with `@testing-library/jest-dom`), `frontend/src/styles/{tokens.css,index.css}`, `lib/theme.ts`, `components/ThemeToggle.tsx`, `components/ui/*`, `test-support/render.tsx`
- Test: `lib/theme.spec.ts`, `components/ThemeToggle.spec.tsx`, `components/ui/Dialog.spec.tsx`

**Interfaces:**
- Produces: `type Theme = 'light' | 'dark'`; `readStoredTheme(): Theme | null`; `resolveTheme(stored: Theme | null, prefersDark: boolean): Theme`; `applyTheme(t: Theme): void` (sets `data-theme` on `<html>`, stores under `lexlens-theme`); `<ThemeToggle/>`. UI primitives: `Button({variant:'primary'|'secondary'|'danger', ...button props})`, `Chip({label, color?, onClear?})`, `Badge({tone:'neutral'|'warn'|'danger', children})`, `Dialog({title, onClose, children})` (native `<dialog>`, `showModal`, Esc closes, focus returns to opener), `Field({label, error?, children})` (label bound to control, error linked by `aria-describedby`), `Banner({tone, children})`. `renderWithProviders(ui, {route?, api?})` in `test-support/render.tsx`.

- [ ] **Step 0: Design plan.** Load the `frontend-design` skill. Write `docs/superpowers/design-notes/phase-2-ui.md`: 4–6 named colours per theme (the spec's four are fixed), type scale and weights for Be Vietnam Pro and Literata, an ASCII wireframe of desktop and phone layouts, and a one-paragraph critique of where it could read as a generic default and what was changed. Task 11 screenshots are judged against this note.
- [ ] **Step 1: Write failing tests** `theme.spec.ts`: `resolveTheme(null, true)` is `'dark'`; `resolveTheme('light', true)` is `'light'`; `readStoredTheme()` returns `null` when `localStorage.getItem` throws; `applyTheme('dark')` sets `document.documentElement.dataset.theme === 'dark'` and stores `lexlens-theme`, and does not throw when `setItem` throws. `ThemeToggle.spec.tsx`: clicking the button labelled "Switch to dark theme" flips `data-theme` and its label becomes "Switch to light theme". `Dialog.spec.tsx`: opens modal with the given title as its accessible name, Escape calls `onClose`.
- [ ] **Step 2: Run** `npm test -w frontend` — Expected: FAIL (modules and vitest config missing).
- [ ] **Step 3: Install and configure.** `npm i -w frontend --save-exact tailwindcss @tailwindcss/vite @tanstack/react-query react-router @fontsource/be-vietnam-pro @fontsource/literata`; dev: `vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`. Add the Tailwind plugin to Vite; add `"test": "vitest run"` to the frontend scripts; add `eslint-plugin-react-hooks` to `eslint.config.mjs` for `frontend/**`. `index.html` gets an inline script that reads `lexlens-theme` (try/catch) and sets `data-theme` before first paint, falling back to `prefers-color-scheme`.
- [ ] **Step 4: Implement** `tokens.css` (`:root[data-theme=light|dark]` CSS variables for paper, ink, rule, highlight, surface, muted, danger, warn, type colours are data), `index.css` (Tailwind import, `@theme` mapping the variables, `@fontsource` imports for latin and vietnamese subsets, `mark` style using the highlight variable with dark text, `:focus-visible` ring, `@media (prefers-reduced-motion: reduce)` disables transitions), `theme.ts`, `ThemeToggle.tsx`, and the `ui/*` primitives.
- [ ] **Step 5: Run** `npm test -w frontend && npm run lint && npm run build -w frontend` — Expected: PASS, exit 0.
- [ ] **Step 6: Commit** `feat(frontend): add tooling, design tokens, theme toggle and base components`

### Task 2: Pure libraries — dates, snippet, URL state, formatting

**Files:**
- Create: `lib/dates.ts`, `lib/snippet.ts`, `lib/url-state.ts`, `lib/format.ts`
- Test: matching `*.spec.ts`

**Interfaces:**
- Produces:
  - `isoToDisplay(iso: string): string` (`2026-03-07` → `07-03-2026`; non-ISO input returned unchanged); `displayToIso(text: string): string | null` (accepts `DD-MM-YYYY`, also `/` and `.` separators and single-digit day or month; `null` for impossible dates such as `31-02-2026`).
  - `sanitizeSnippet(html: string): string` — keeps only `<mark>` and `</mark>`, HTML-escapes everything else, drops unbalanced or nested marks.
  - `type PageState = { q: string; typeId?: number; doc?: number; p?: number }`; `parsePageState(params: URLSearchParams): PageState` (ignores non-integer, zero, negative or non-numeric `typeId`, `doc`, `p`); `toSearchParams(state: PageState): URLSearchParams` (omits empty values); `toApiSearchParams(state: PageState, page: number): SearchParams` (never sends `doc` or `p`).
  - `resultsLine(total: number, totalDocuments: number): string` → `"5 results in 1 document"`, `"1 result in 1 document"`, `"No results"`; `relaxedLine(maxMatched: number, termTotal: number): string` using the two sentences in design section 9.

- [ ] **Step 1: Write failing tests.** dates: round trips, `31-02-2026` → `null`, `7/3/2026` → `2026-03-07`, garbage → `null`. snippet: `'a <mark>b</mark> c'` is unchanged; `'<script>x</script><mark>b</mark>'` becomes `&lt;script&gt;x&lt;/script&gt;<mark>b</mark>`; `'<img src=x onerror=alert(1)>'` is fully escaped; `'<mark onclick="x">b</mark>'` has its opening tag escaped as text (only the exact string `<mark>` counts as a mark), leaving `&lt;mark onclick=&quot;x&quot;&gt;b` followed by a stray `</mark>` that is also escaped; `'<mark><mark>b</mark></mark>'` yields one balanced `<mark>b</mark>`; an unclosed `<mark>b` yields `<mark>b</mark>`. url-state: `parsePageState(new URLSearchParams('doc=abc&typeId=zzz&p=-3'))` equals `{ q: '' }`; `?q=giet+nguoi&doc=1&p=52` parses to the three values; `toSearchParams` round-trips and omits empties; `toApiSearchParams` has no `doc`/`p` and `page` set. format: the lines above, including the plural forms and the two relaxed sentences.
- [ ] **Step 2: Run** `npm test -w frontend -- lib` — Expected: FAIL.
- [ ] **Step 3: Implement** the functions in the files named above. `sanitizeSnippet` tokenises on `<\/?mark>` and escapes the rest (`& < > " '`).
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add date, snippet, URL state and text helpers`

### Task 3: Typed API client and error mapping

**Files:**
- Create: `lib/api.ts`, `lib/api-error.ts`, `test-support/fake-api.ts`
- Test: `lib/api.spec.ts`, `lib/api-error.spec.ts`

**Interfaces:**
- Consumes: `ApiEndpoints`, `ApiError`, `ApiErrorCode`, `FieldError`, `DuplicateDetails` from `@shared/contracts`.
- Produces:
  - `api<K extends JsonEndpoint>(key: K, options: RequestOptions<K>): Promise<ApiEndpoints[K]['response']>` where `RequestOptions<K>` makes `params`, `query`, `body` required exactly when `ApiEndpoints[K]` declares them (a conditional type); path templates are filled from `params`, `query` is serialised with empty values dropped; `body` is sent as JSON for `PATCH`.
  - `uploadDocument(input: DocumentInput, file: File): Promise<DocumentDto>` — the one multipart call (`FormData`; absent or empty `effectiveDate` and `signer` are omitted).
  - `class ApiRequestError extends Error { status: number; code?: ApiErrorCode; details?: FieldError[] | DuplicateDetails; network: boolean }`; non-JSON or failed `fetch` becomes `network: true` with the message "Cannot reach the server. Check that LexLens is running."
  - `fieldErrors(err: unknown): Record<string, string>` (first message per field, only for `VALIDATION_FAILED`), `duplicateId(err: unknown): number | null`.
  - `fileUrl(id: number): string` → `/api/documents/${id}/file` (for Phase 3).
  - Test double `fakeApi(routes)` replacing `globalThis.fetch`, recording calls.

- [ ] **Step 1: Write failing tests.** `api('GET /api/documents/:id', { params: { id: 7 } })` calls `/api/documents/7`; `api('GET /api/search', { query: { q: 'giet nguoi', typeId: 2, issuingBody: '' } })` calls `/api/search?q=giet+nguoi&typeId=2`; `PATCH` sends JSON with `Content-Type: application/json`; 204 resolves to `undefined`; a 409 body `{code:'DUPLICATE_FILE', details:{existingDocumentId:3}}` rejects with `ApiRequestError` whose `code` is `DUPLICATE_FILE` and `duplicateId(err) === 3`; a 400 `VALIDATION_FAILED` with two details gives `fieldErrors` keyed by field; `fetch` rejecting gives `network: true`; `uploadDocument` posts `multipart/form-data` (no manual content-type header) with `typeId`, `docNumber`, `file` present and `signer` absent when empty. A type-level test file `api.types.spec.ts` uses `// @ts-expect-error` on `api('GET /api/nope', {})`, on `api('GET /api/search', { query: { sort: 'bogus' } })` and on a missing `params` for `GET /api/documents/:id`; `tsc -b` is what proves these.
- [ ] **Step 2: Run** `npm test -w frontend -- lib/api` — Expected: FAIL.
- [ ] **Step 3: Implement** `api.ts` and `api-error.ts` as specified; the multipart helper lives in `api.ts`.
- [ ] **Step 4: Run** `npm test -w frontend -- lib/api && npm run build -w frontend` — Expected: PASS and `tsc -b` exit 0.
- [ ] **Step 5: Commit** `feat(frontend): add the typed API client and error mapping`

### Task 4: Data hooks and index-status polling

**Files:**
- Create: `hooks/{useHealth,useFacets,useSearch,useDocument,useIndexStatus,useDebouncedValue}.ts`, `components/IndexBadge.tsx`
- Modify: `main.tsx` (providers; one `QueryClient` with `retry: false` for 4xx)
- Test: `hooks/*.spec.tsx`, `components/IndexBadge.spec.tsx`

**Interfaces:**
- Consumes: `api`, `ApiRequestError` (Task 3); `toApiSearchParams` (Task 2).
- Produces:
  - `useHealth()` → query `['health']`, refetch every 1000 ms while `indexReady` is false.
  - `useFacets()` → `['facets']`.
  - `useSearch(state: PageState)` → `useInfiniteQuery` keyed `['search', apiParams-without-page]`, `getNextPageParam` stops when `items so far >= total`, retries every 1000 ms only on `INDEX_LOADING`; returns `{ items, total, totalDocuments, highlightTerms, relaxed, termTotal, maxMatched, fetchNextPage, hasNextPage, ... }`.
  - `useDocument(id?: number)` → `['document', id]`, disabled when `id` is undefined.
  - `useIndexStatus()` → `['index-status']`, `refetchInterval` 1500 while `pending > 0 || rebuilding`; an effect invalidates `['search']`, `['facets']` and `['document']` when status goes from busy to idle.
  - `useDebouncedValue<T>(value: T, ms: number): T`.
  - `<IndexBadge status indexError?>`: `pending` → "Indexing...", `need_ocr` → "Not searchable yet", `failed` → "Failed" (with `indexError` as title); `done` renders nothing.

- [ ] **Step 1: Write failing tests.** useIndexStatus: with fake timers and a fake API returning `pending: 1` then `pending: 0`, it polls at 1500 ms, stops polling after idle, and invalidates `['search']` exactly once at the transition. useSearch: a first page of 20 with `total: 45` makes `hasNextPage` true and `fetchNextPage` requests `page=2`; two keys with different `q` do not share cache; a 503 `INDEX_LOADING` is retried after 1000 ms and then succeeds. useHealth keeps polling until `indexReady`. IndexBadge: the three labels and nothing for `done`.
- [ ] **Step 2: Run** `npm test -w frontend -- hooks components/IndexBadge` — Expected: FAIL.
- [ ] **Step 3: Implement** hooks and the badge.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add data hooks and index status polling`

### Task 5: Page shell, search box, type filter, URL sync

**Files:**
- Create: `components/{TopBar,SearchBox,TypeFilter}.tsx`
- Modify: `App.tsx` (shell and the two regions), `main.tsx`
- Test: `components/SearchBox.spec.tsx`, `components/TypeFilter.spec.tsx`, `App.shell.spec.tsx`

**Interfaces:**
- Consumes: `useSearchParams` from `react-router`, `parsePageState`, `toSearchParams` (Task 2), `useFacets`, `useHealth`, `useDebouncedValue`.
- Produces: `<SearchBox value onCommit>` — autofocus, `type="search"`, accessible name "Search documents"; `onCommit(q)` is called 250 ms after the last keystroke and never between `compositionstart` and `compositionend`. `<TypeFilter types selectedId onChange>` — a chip "Type" opening a menu "All types" plus each type with its `documentCount`; active filter shows the type's `nameVi` with a clear button "Clear type filter". `App` keeps the page state in the URL (`replace` for typing, `push` for opening a document) and shows `Banner` "Search index is loading" while `indexReady` is false, and "Cannot reach the server" when health fails.

- [ ] **Step 1: Write failing tests.** SearchBox: typing "giet" then "giet nguoi" within 250 ms calls `onCommit` once with `"giet nguoi"`; during composition (`compositionstart`, input events, then `compositionend`) `onCommit` fires only after `compositionend`; the field is focused on mount. TypeFilter: lists "All types" and `Luật (2)` style entries from `nameVi` and `documentCount`; choosing one calls `onChange(id)`; the clear button calls `onChange(undefined)`. App shell: rendering at `/?q=abc&typeId=2` fills the box with `abc` and marks the type active; typing updates the URL `q` with replace semantics; `/?typeId=zzz&doc=abc` renders without errors and without the filter active; health `indexReady: false` shows "Search index is loading" and hides it once true; a stale response (first request resolves after the second) does not overwrite the newer list.
- [ ] **Step 2: Run** `npm test -w frontend -- SearchBox TypeFilter App.shell` — Expected: FAIL.
- [ ] **Step 3: Implement** the three components and the shell: top bar (logo "LexLens", search box, "Upload document" button wired in Task 8, theme toggle), filter row under it, `<main>` with a 500 px list column and a viewer region (hidden until `doc` is set; full-screen overlay below the `lg` breakpoint).
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add the page shell, search box and type filter`

### Task 6: Result list, rows, count line, empty and error states

**Files:**
- Create: `components/{ResultList,UnitRow,DocumentRow}.tsx`
- Modify: `App.tsx`
- Test: `components/ResultList.spec.tsx`, `UnitRow.spec.tsx`, `DocumentRow.spec.tsx`

**Interfaces:**
- Consumes: `useSearch`, `sanitizeSnippet`, `resultsLine`, `relaxedLine`, `isoToDisplay`, `IndexBadge`.
- Produces: `<ResultList state onOpen(docId, page)>`. `UnitRow` — line 1 the label in serif semibold plus heading (`Page 12` for `page`, `Preamble` for `preamble`), then the sanitized snippet in serif, then a meta line (type chip, summary, number, page) with badges "Not yet effective" (`effectiveStatus === 'upcoming'`) and "Needs metadata"; type-colour bar on the left edge; whole row is one button, no inner buttons; when `termMatch` is present it adds "3 of 4 words". `DocumentRow` — type chip, number, summary, issuing body, dates as DD-MM-YYYY, signer, badges and `IndexBadge`; opens at page 1. Above the list: `resultsLine`, and when `relaxed` the `relaxedLine`. Bottom: "Show more Articles" while `hasNextPage` (label "Show more documents" in browse mode). States: loading skeleton rows; no results → "No results for 'xư phat'. Try fewer words or choose All types."; empty library → "No documents yet. Choose Upload document to add a PDF."; error → message by code (`INDEX_LOADING`, `FOREIGN_ORIGIN`, network) with "Try again".

- [ ] **Step 1: Write failing tests.** UnitRow renders `<mark>` as `mark` elements and a hostile snippet `<img src=x onerror=alert(1)>` as text with no `img` element; label/heading variants; badges; clicking calls `onOpen(docId, pageNo)`; the row has no nested button. DocumentRow shows `15-03-2026` for `2026-03-15`, the `Indexing...` badge for a `pending` document, `Not searchable yet` for `need_ocr`, and opens at page 1. ResultList: `total 5, totalDocuments 1` shows "5 results in 1 document"; `relaxed` with `maxMatched 3, termTotal 4` shows "No result has all 4 words; showing the best matches (3 of 4)"; zero results with `q='xư phat'` shows the exact empty message; zero results in browse mode with no filter shows the empty-library message; "Show more Articles" calls `fetchNextPage`.
- [ ] **Step 2: Run** `npm test -w frontend -- ResultList UnitRow DocumentRow` — Expected: FAIL.
- [ ] **Step 3: Implement** the components and wire them into `App.tsx`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add the result list with Article and document rows`

### Task 7: Viewer placeholder panel

**Files:**
- Create: `components/ViewerPanel.tsx`
- Modify: `App.tsx`
- Test: `components/ViewerPanel.spec.tsx`

**Interfaces:**
- Consumes: `useDocument`, `IndexBadge`, `ApiRequestError`.
- Produces: `<ViewerPanel docId page onClose onEdit(doc) onDelete(doc)>`: header row 1 type chip, document number, summary, close button "Close viewer"; row 2 issuing body, issued date, effective date, signer (dashes for null); actions "Edit document" and "Delete document"; body text "PDF viewing arrives in the next version. The document is stored and searchable." plus the page the row pointed at. `NOT_FOUND` from `useDocument` calls `onClose` and invalidates `['search']` and `['facets']`. Slides in with a transition disabled under reduced motion; on narrow screens it is a full-screen overlay with a back button.

- [ ] **Step 1: Write failing tests.** Renders both header rows from a `DocumentDto` with `signer: null` showing "—"; a `failed` document shows the Failed badge with the `indexError`; a 404 `NOT_FOUND` response calls `onClose` once and invalidates the search query; `docId` undefined renders nothing; Edit and Delete call their callbacks with the loaded document.
- [ ] **Step 2: Run** `npm test -w frontend -- ViewerPanel` — Expected: FAIL.
- [ ] **Step 3: Implement** the panel and mount it in `App.tsx` driven by `doc` and `p` from the URL; opening a row `push`es `doc` and `p`, closing removes both.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add the viewer placeholder panel`

### Task 8: Upload and edit form

**Files:**
- Create: `components/DocumentForm.tsx`, `hooks/useDocumentMutations.ts`
- Modify: `components/TopBar.tsx`, `App.tsx`
- Test: `components/DocumentForm.spec.tsx`

**Interfaces:**
- Consumes: `uploadDocument`, `api('PATCH …')`, `fieldErrors`, `duplicateId`, `useFacets` (types and issuing-body suggestions), `useHealth` (`maxUploadBytes`), `displayToIso`, `isoToDisplay`, `Dialog`, `Field`.
- Produces: `<DocumentForm mode="upload" | {mode:'edit', document} onDone(doc) onOpenExisting(id)>` inside a `Dialog`. Fields: PDF file (drop area and a "Choose PDF" button, PDF only, upload mode only), document number, document type (select of `nameVi`), issuing body (text with `<datalist>` of facets), issued date and effective date (text `DD-MM-YYYY`), signer, summary (textarea). Submit labels "Upload document" / "Save changes". `useDocumentMutations()` exposes `create`, `update`, `remove`; on success each invalidates `['search']`, `['facets']`, `['index-status']` (so polling starts) and `['document']`. Edit sends only changed fields. Client-side checks before sending: file present and `.pdf`, size within `maxUploadBytes` (message "This file is over 50 MB."), required fields, valid dates; server errors map by code: `VALIDATION_FAILED` beside fields; `NOT_A_PDF`, `FILE_TOO_LARGE` under the drop area; `DUPLICATE_FILE` → "This PDF is already stored as <number>" with a button that calls `onOpenExisting`; `DUPLICATE_NUMBER` beside the number field with the same link; network error as a banner in the dialog. The form never clears on failure.

- [ ] **Step 1: Write failing tests.** Submitting empty shows a message under each required field and sends nothing; a non-PDF file name shows the message under the drop area; `31-02-2026` shows a date error; a valid submit posts multipart with `issuedDate=2026-03-07` and closes; a 409 `DUPLICATE_FILE` keeps the dialog open, keeps typed values, shows "This PDF is already stored as 12/2026/QH15" and the link calls `onOpenExisting(3)`; a 413 shows the message under the drop area; a 400 with `details` shows the message beside `docNumber`; a 409 `DUPLICATE_NUMBER` shows the link beside the number field; `fetch` rejecting shows the network banner and keeps values; edit mode prefills with `DD-MM-YYYY` and sends a `PATCH` containing only the changed field; the submit button is disabled while the request runs (no double submit).
- [ ] **Step 2: Run** `npm test -w frontend -- DocumentForm` — Expected: FAIL.
- [ ] **Step 3: Implement** the form, the mutations hook, and the "Upload document" button in the top bar and "Edit document" in the viewer.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add the upload and edit form`

### Task 9: Delete with confirmation

**Files:**
- Create: `components/DeleteDialog.tsx`
- Modify: `App.tsx`
- Test: `components/DeleteDialog.spec.tsx`

**Interfaces:**
- Consumes: `useDocumentMutations().remove`, `Dialog`, `Button`.
- Produces: `<DeleteDialog document onClose onDeleted>`: text "Delete <docNumber>? The PDF file and its search entries are removed. This cannot be undone." with buttons "Delete document" (danger) and "Cancel"; focus starts on Cancel. After success: closes the viewer (removes `doc` and `p` from the URL), invalidates the lists. `NOT_FOUND` on delete is treated as success. Other errors show inside the dialog and keep it open.

- [ ] **Step 1: Write failing tests.** Cancel does not call the API; confirm sends `DELETE /api/documents/7`, then calls `onDeleted`; a 404 still calls `onDeleted`; a 500 shows the message and keeps the dialog open; the confirm button is disabled while pending; initial focus is on Cancel.
- [ ] **Step 2: Run** `npm test -w frontend -- DeleteDialog` — Expected: FAIL.
- [ ] **Step 3: Implement** the dialog and connect it from the viewer's "Delete document" action.
- [ ] **Step 4: Run** the same command and `npm test -w frontend` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): add delete with confirmation`

### Task 10: Backend serves the built frontend

**Files:**
- Create: `backend/src/static-frontend.ts` (+ `static-frontend.spec.ts`)
- Modify: `backend/src/app.ts` (call it for production only), `backend/src/config/app-config.ts` (optional `frontendDist` path defaulting to `<repo>/frontend/dist`), `backend/src/routes.spec.ts` (exclude the static fallback), README, `docs/PROGRESS.md`

**Interfaces:**
- Produces: `serveFrontend(app: INestApplication, distDir: string): boolean` — registers `express.static(distDir)` and a fallback returning `index.html` for any `GET` whose path does not start with `/api`; returns `false` (and logs one warning line "Frontend not built: run npm run build") when `distDir/index.html` is missing. `npm start` after `npm run build` serves UI and API on one port.

- [ ] **Step 1: Write failing tests** with a temp `dist` containing `index.html` and `assets/a.js`: `GET /` returns the HTML; `GET /assets/a.js` returns the file; `GET /anything?doc=1` returns `index.html`; `GET /api/nope` still returns the JSON `ApiError` 404 (not HTML); `GET /api/health` is unchanged; a foreign `Host` still gets 403 `FOREIGN_ORIGIN` on `/`; with no `dist`, the app starts and `/` is 404; `routes.spec` still equals the endpoint list.
- [ ] **Step 2: Run** `npm test -w backend -- static-frontend routes` — Expected: FAIL.
- [ ] **Step 3: Implement** `serveFrontend`; call it from `createApp` only when `NODE_ENV === 'production'` or the `dist` exists and tests pass an explicit `frontendDist`.
- [ ] **Step 4: Run** `npm test -w backend` — Expected: PASS, all previous suites still green.
- [ ] **Step 5: Commit** `feat(backend): serve the built frontend from the API server`

### Task 11: Real-browser verification, docs, final checks

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`
- Scratch only (not committed): a Playwright script in the scratchpad driving the built app.

- [ ] **Step 1: Clean build and checks.** `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test` — Expected: all exit 0.
- [ ] **Step 2: Start** `npm start -w backend`, open `http://127.0.0.1:3000/` with Playwright (Chromium, collecting `console` errors and `pageerror`), and run the Phase 2 "done when" flow with a stand-in PDF from `test-data/`: upload via the form → "Indexing..." badge appears → badge disappears after polling → search `giet nguoi` returns Article rows with `<mark>` → open a row (URL gets `doc` and `p`) → Edit the summary → Delete with confirmation → list shows the empty-library message. Expected: no console or page errors at any step.
- [ ] **Step 3: Theme and layout.** Toggle theme, reload, confirm `lexlens-theme` persisted and `data-theme` restored; screenshots (`deviceScaleFactor: 1`) at 1280 px and 390 px wide in light and dark; confirm no horizontal scroll at 390 px and that the viewer opens full-screen there. Look at the screenshots; fix anything clipped or unreadable, then critique them against `design-notes/phase-2-ui.md` (what reads as a template, what one thing is memorable, what to remove) and fix what the critique finds.
- [ ] **Step 4: Reload and hostile URLs.** Reload `/?q=giet+nguoi&doc=1&p=2` restores the list and the panel; `/?doc=abc`, `/?doc=99999`, `/?typeId=zzz&p=-3` show no error and no crash.
- [ ] **Step 5: Update docs.** README: one-command run (`npm run build`, `npm start`, open `http://127.0.0.1:3000`), the UI in a few lines. `docs/PROGRESS.md`: last completed phase `2 Frontend foundation`; contract changes `none`; deviations; known issues (placeholder viewer, no Rescan/Rebuild/sort/other filters/shortcuts until their phases); inputs for Phase 3 (the `p` URL param and `fileUrl` helper exist; `highlightTerms` is available from `useSearch`).
- [ ] **Step 6: Commit** `docs: update README and PROGRESS for phase 2`

---

## Self-review notes

- Spec coverage (section 13, Phase 2): design tokens, light/dark and fonts → T1; typed client and TanStack Query → T3, T4; layout and placeholder viewer → T5, T7; type menu with counts and search box → T5; result rows and browse mode → T6; upload and edit → T8; delete with confirmation → T9; index status badges → T4, T6, T7; empty, loading, error states → T5–T8; done-when (UI flow, theme persistence, phone width, no console errors, build and lint) → T11. One-command run (design section 4) → T10.
- Types: `PageState`, `ApiRequestError`, `useSearch` result and the hook names are used identically in later tasks.
- Rescan storage is in the design's top-bar description but its endpoint belongs to Phase 5, so the button is not shown now.
