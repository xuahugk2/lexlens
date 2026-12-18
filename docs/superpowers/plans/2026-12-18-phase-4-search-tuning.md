# Phase 4 Search Tuning and Filters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search tolerates typos and partial words, honours quoted phrases, ranks "Điều N" and document-number queries first, falls back to "most words matched" when nothing matches all words, and can be filtered (type, issuing body, issued date range, status) and sorted, with the matched words highlighted in snippets and in the PDF.

**Architecture:** The query is parsed into terms (plain words and quoted phrases). For each plain word the index computes its *expansions* from its own vocabulary (the word itself, close spellings, and longer words that start with it); MiniSearch is then queried with exact index words only, so `highlightTerms` is exactly what was searched. The search service runs all-words-required first, reruns with any-word-allowed when fewer than 3 rows come back, verifies phrases against the unit text from SQLite, puts exact "Điều N" and document-number hits first, then applies filters and sort. The frontend gets three new filter chips and a sort menu that live in the URL.

**Tech Stack:** Existing: NestJS, MiniSearch, better-sqlite3, React, TanStack Query, Vitest, Jest. No new dependencies.

**Spec:** `docs/lexlens-design.md` sections 8 (Search), 9 (Result row, Filters, Viewer URL), 13 (Phase 4), 14 (Contracts: `SearchParams`, `SearchResponse` already contain every field needed). Phase 3 state: `docs/PROGRESS.md`.

## Global Constraints

- The frontend-design skill is applied to every UI task (the filter chips and sort menu); a "Filters" section is added to the design note and judged with real screenshots.
- No contract change is planned (`SearchParams`, `SearchResult*`, `FacetsResponse` already carry everything); if one turns out to be needed it is additive and recorded in `docs/PROGRESS.md`.
- All SQL stays parameterized; user text never reaches a regex unescaped; snippets contain only `<mark>` tags.
- Fuzzy distance scales with word length: none under 4 letters, 1 for 4 to 7, 2 for 8 or more. Prefix expansion only for query words of 3 or more letters. At most 10 expansions per query word, the word itself first. A quoted word or phrase is exact: no fuzzy, no prefix.
- At most 10 terms are used (a phrase counts as one); the rest go to `ignoredTerms`. Stop words are dropped from plain words but kept inside phrases.
- The relaxed rerun happens when the all-words search gives fewer than 3 rows; a phrase is never relaxed.
- UI text in English; document data in Vietnamese. Dates typed as DD-MM-YYYY, sent as `YYYY-MM-DD`.
- Out of scope: Rescan, suggestions, keyboard shortcuts (Phase 5), OCR (Phase 6).

## Review Focus

- Hostile queries never throw, hang or return 500: `""`, one unclosed quote, only stop words, `Điều` alone, `Điều 99999`, 500 characters, regex characters inside a phrase, 40 words, a query of digits and slashes only.
- A phrase never matches across two units, and never ignores diacritic-insensitive equality; a phrase with only stop words still works.
- Expansion cost: a short word that is a prefix of thousands of index words stays within 10 expansions and answers quickly on the 225-page and 213-page stand-ins.
- Filters: `issuedFrom` later than `issuedTo` (empty result, not an error), `status` with a missing effective date, an issuing body that no longer exists, filters combined with browse mode, with sort, and with the relaxed rerun.
- Frontend URL state: garbage values for `issuingBody`, `issuedFrom`, `issuedTo`, `status`, `sort` are ignored, never sent to the API as-is, and never crash the page; clearing a chip removes only its own parameter and resets the list.

## File Structure

```
backend/src/search/
  query.ts                 parseQuery: words and quoted phrases   (modify)
  vocabulary.ts            edit distance, expansion rules          (create)
  search-index.service.ts  vocabulary, expand(), searchTerms()     (modify)
  phrase.ts                phrase check on normalized text         (create)
  search.service.ts        flow, special queries, filters, sort    (modify)
  snippet.ts               expansions, phrases, heading skip       (modify)
  dto/search-params.dto.ts comment fix only                        (modify)
frontend/src/
  lib/url-state.ts         issuingBody, issuedFrom, issuedTo, status, sort (modify)
  lib/dates.ts             reuse parse/format of DD-MM-YYYY
  hooks/useSearch.ts       query key from every filter             (modify)
  components/filters/{FilterMenu,BodyFilter,DateFilter,StatusFilter,SortMenu}.tsx (create)
  components/FilterRow.tsx hosts every chip                        (create; App uses it)
  lib/highlight.ts         raise the term cap                      (modify)
```

---

### Task 1: Query parser with quoted phrases

**Files:**
- Modify: `backend/src/search/query.ts`, `query.spec.ts`

**Interfaces:**
- Produces: `type QueryTerm = { kind: 'word'; text: string } | { kind: 'phrase'; words: string[] }`; `parseQuery(q: string | undefined): { terms: QueryTerm[]; ignoredTerms: string[]; dieuNumber?: string; numberQuery?: string }`.
  - `terms` in query order, each word normalized (`normalizeForSearch`), plain words without stop words and duplicates, a phrase = the normalized tokens between a pair of double quotes (stop words kept); an empty pair of quotes or one that holds no token is dropped; an unclosed quote is treated as plain words.
  - Only the first 10 terms are used; the rest are returned as `ignoredTerms` (plain text of the word or phrase).
  - `dieuNumber` is set (for example `'5'` or `'5a'`) when the whole normalized query is `dieu <number>[letter]` with 1 to 4 digits; `numberQuery` is set when the whole query is only digits, `/`, `-` and letters of a document number such as `71/2026` (contains a digit and a `/`).

- [ ] **Step 1: Write failing tests** (`query.spec.ts`): `"xư phat"` → words `xu`, `phat`; `'"giết người" tù'` → `[phrase [giet, nguoi], word tu]`; `'tội "của người"'` keeps `cua` inside the phrase; `""` and `" "` and `'"'` add no term and do not throw; `'"abc'` → plain `abc`; duplicates and stop words dropped from plain words only; 12 words → 10 terms plus 2 in `ignoredTerms`; `Điều 5` and `dieu 5a` → `dieuNumber` `'5'` / `'5a'`, `dieu 99999` → not set; `71/2026` → `numberQuery`, `71 2026` → not set; a 500-character query is fine.
- [ ] **Step 2: Run** `npm test -w backend -- query` — Expected: FAIL.
- [ ] **Step 3: Implement** with a single left-to-right scan for quotes (no backtracking regex); update the one caller in `search.service.ts` minimally so the suite still compiles (full use comes in Task 3).
- [ ] **Step 4: Run** `npm test -w backend` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): parse quoted phrases and special queries`

### Task 2: Vocabulary and word expansion

**Files:**
- Create: `backend/src/search/vocabulary.ts`, `vocabulary.spec.ts`
- Modify: `search-index.service.ts`, `search-index.service.spec.ts`

**Interfaces:**
- Produces: `maxDistance(word: string): 0 | 1 | 2`; `withinDistance(a: string, b: string, max: number): number | null` (bounded Damerau-Levenshtein: the distance or `null` when above `max`, cut off early); `SearchIndexService.expand(word: string): string[]` — the word first if it is in the vocabulary, then words within `maxDistance` (nearest first), then, for words of 3 or more letters, longer words that start with it (most frequent first); at most 10 in total; the word itself is returned alone when nothing else qualifies, even if it is not in the vocabulary; `SearchIndexService.searchTerms(groups: string[][], mode: 'all' | 'any')` — each group is the expansions of one query term; `all`: every group must match (some word of the group); `any`: at least one; returns `RawHit` with `matchedGroups: number[]` (indexes of groups that matched) and the existing fields.
- The vocabulary is a `Map<string, number>` (word → number of units containing it) kept up to date in `addDocument`/`removeDocument`.

- [ ] **Step 1: Write failing tests:** `maxDistance` 3 → 0, 4 → 1, 7 → 1, 8 → 2; `withinDistance('giet','giiet',1)` → 1, transposition `giet`/`geit` → 1, far words → `null`; `expand('giet')` includes `giet`, a one-typo neighbour and a prefix word, with the word itself first and at most 10 entries; `expand('xu')` (2 letters) returns neither fuzzy nor prefix words; `expand('zzzz')` returns `['zzzz']`; removing a document removes its words from expansion; `searchTerms` with groups `[['giet','giiet'],['nguoi']]` in `all` mode returns only units having both groups and reports `matchedGroups` `[0,1]`; `any` mode returns units with one group and reports which.
- [ ] **Step 2: Run** `npm test -w backend -- vocabulary search-index` — Expected: FAIL.
- [ ] **Step 3: Implement** `vocabulary.ts` and the index methods. MiniSearch is queried with a nested query (`combineWith` AND or OR over groups, each group an OR of exact words, `fuzzy: false`, `prefix: false`); `matchedGroups` comes from the result's `terms`, mapped back through a word-to-group map.
- [ ] **Step 4: Run** `npm test -w backend` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): expand query words with close spellings and prefixes`

### Task 3: Search flow: relaxed rerun, phrases, special queries, highlight terms

**Files:**
- Create: `backend/src/search/phrase.ts`, `phrase.spec.ts`
- Modify: `search.service.ts`, `search.service.spec.ts`

**Interfaces:**
- Consumes: Task 1 `parseQuery`, Task 2 `expand`/`searchTerms`.
- Produces:
  - `phraseRegExp(words: string[]): RegExp` — words joined by `\s+`, escaped, bounded as whole words, on already normalized text; `textHasPhrase(normalized: string, words: string[]): boolean`.
  - `SearchService.search` returns `highlightTerms` = for each term in order: the word and its expansions, or the whole phrase as one entry (normalized, words joined by a space); `termTotal` = number of terms used; `relaxed: true` and `termMatch` on every item when the rerun happened; `maxMatched` = best matched count over all rows (not just the page); `totalDocuments` unchanged.
  - Flow: phrases are applied to candidates by reading the candidates' units from SQLite in one batch query and testing the normalized text (or, for a metadata-only candidate, the normalized metadata); a candidate that fails any phrase is dropped in both the strict and the relaxed run. With only phrases, relaxing is skipped.
  - Special queries: `numberQuery` puts the documents whose normalized document number contains it first as document rows with `matchedIn: ['number']`, ahead of everything else; `dieuNumber` puts the units whose label normalizes to exactly `dieu <number>` first (Article 5, not 51 or 500), then the normal results, no row twice.

- [ ] **Step 1: Write failing tests** (service spec with the seeded documents, extended with an Article 5 / 51 / 500 document and a document numbered `71/2026/NĐ-CP`): `xư phat` and `xu phat` find the Article about "xử phạt"; `dieu 5` and `Điều 5` return Article 5 first and neither 51 nor 500 before it; `71/2026` returns the document row first; a one-letter typo (`giiet nguoi`) still finds `Điều 123`; a quoted phrase `"giết người"` returns only units with those words consecutively (also across a line break), and a unit that has both words apart is excluded while `giet nguoi` without quotes keeps it; `"giet"` does not match a typo neighbour; a query with one wrong word (`giet nguoi zzzz`) returns results with `relaxed: true`, `termTotal: 3`, `maxMatched: 2` and `termMatch` `{matched: 2, total: 3}`, ordered by matched count; a relaxed rerun keeps a phrase required; fewer than 3 strict rows triggers the rerun, 3 or more does not; `highlightTerms` contains expansions and the phrase as one entry and is the same for page 1 and page 2; the Review Focus queries (`""`, `'"'`, `Điều`, `Điều 99999`, a 500-character query, regex characters inside quotes, 40 words, only stop words) all answer 200 with a well-formed body.
- [ ] **Step 2: Run** `npm test -w backend -- search phrase` — Expected: FAIL.
- [ ] **Step 3: Implement** `phrase.ts` and rewrite `searchRows` in `search.service.ts` around groups; keep browse mode and the existing response keys.
- [ ] **Step 4: Run** `npm test -w backend` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): relaxed matching, quoted phrases and Điều or number ranking`

### Task 4: Filters, sort and snippets

**Files:**
- Modify: `backend/src/search/search.service.ts`, `snippet.ts`, `dto/search-params.dto.ts`, their specs

**Interfaces:**
- Consumes: Task 3 rows.
- Produces: filters applied to the document map before searching, for both search and browse mode: `typeId`; `issuingBody` (equal after normalization); `issuedFrom`/`issuedTo` (inclusive, ISO strings; `issuedFrom > issuedTo` gives no rows); `status` (`upcoming` when the effective date is after today, `in_force` otherwise, same function as the document DTO). `sort`: `relevance` (default with a query) or `issued_desc`; in browse mode both mean newest first. `makeSnippet(text: string, terms: string[], options?: { skipHeading?: boolean }, maxLength?: number)`: terms may contain a space (a phrase, matched across runs of spaces) and expansions; when `skipHeading` is set and the unit is an Article, the heading line is left out of the snippet unless the only matches are in it. The search service passes `highlightTerms` and `skipHeading` for Article units, which fixes the duplicated heading noted in `docs/PROGRESS.md`.

- [ ] **Step 1: Write failing tests:** each filter alone and in pairs (type + body, body + dates, status + sort) in search and in browse mode; `issuedFrom` after `issuedTo` → empty `items`, status 200; unknown `issuingBody` → empty; `status=upcoming` with a missing effective date excludes the document; `sort=issued_desc` orders by date with a query; filters shrink `totalDocuments` and `total` consistently and the relaxed rerun respects them. Snippet: expansion words and a phrase are wrapped in `<mark>`, the heading line is not repeated at the start for an Article, a match only in the heading still shows the heading, HTML in text stays escaped.
- [ ] **Step 2: Run** `npm test -w backend -- search snippet` — Expected: FAIL.
- [ ] **Step 3: Implement** filter and sort handling in `search.service.ts` and the snippet changes; remove the "accepted now, applied in Phase 4" comment in the DTO.
- [ ] **Step 4: Run** `npm test -w backend && npm run lint` — Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat(search): filters, sort and snippets that follow the expanded terms`

### Task 5: Filter chips and sort menu in the UI

**Files:**
- Create: `frontend/src/components/FilterRow.tsx`, `components/filters/{FilterMenu,BodyFilter,DateFilter,StatusFilter,SortMenu}.tsx`, specs
- Modify: `lib/url-state.ts` (+ spec), `hooks/useSearch.ts`, `App.tsx`, `components/TypeFilter.tsx` (use `FilterMenu`), `styles/index.css`, `docs/superpowers/design-notes/phase-2-ui.md`

**Interfaces:**
- Consumes: `FacetsResponse.issuingBodies`, `useFacets`, `lib/dates.ts` (DD-MM-YYYY ↔ ISO).
- Produces: `PageState` gains `issuingBody?: string; issuedFrom?: string; issuedTo?: string; status?: EffectiveStatus; sort?: SortOrder`; `parsePageState` accepts only: a non-empty `issuingBody` of at most 200 characters, valid `YYYY-MM-DD` dates, `status` in `upcoming|in_force`, `sort` equal to `issued_desc` (relevance is the default and is not written to the URL); `toSearchParams` and `toApiSearchParams` write them back under the API parameter names; `useSearch`'s query key includes every filter. `FilterMenu` is the shared chip with menu behaviour already in `TypeFilter` (open/close, Escape returns focus to the chip, blur closes, active value plus clear button); `BodyFilter` has a search field over the facet list; `DateFilter` has two text fields ("From", "To", DD-MM-YYYY) applied on blur or Enter, invalid text shows an inline message and is not applied; `StatusFilter` offers "Any status", "In force", "Not yet effective"; `SortMenu` offers "Relevance" and "Newest first" and is shown on the right of the row. Changing any filter or the sort resets the viewer-independent list (the viewer parameters `doc` and `p` stay).
- Copy: the empty state reads "No results for 'q'. Try fewer words or clear a filter." when any filter is active.

- [ ] **Step 1: Write failing tests:** url-state round trips and rejects garbage (`status=bad`, `sort=x`, `issuedFrom=2026-13-45`, a 300-character body, `issuedFrom` without `issuedTo`); choosing a body, a date range, a status, a sort each updates the URL, sends the right API query (fake API sees `issuingBody`, `issuedFrom`, `issuedTo`, `status`, `sort`) and shows the active chip with a working clear button; clearing one chip leaves the others; an invalid date shows its message and sends nothing; the body list filters as you type; Escape closes only the open menu; phone width keeps every chip reachable (the row wraps).
- [ ] **Step 2: Run** `npm test -w frontend -- url-state filters FilterRow App` — Expected: FAIL.
- [ ] **Step 3: Design pass, then implement.** Load the `frontend-design` skill; append a "Filters (Phase 4)" section to the design note (chips stay quiet, active chips use the type-colour swatch only for type, a single row that wraps, no icon soup); implement the components and wire them in `App`.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run build` — Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat(frontend): filter chips for body, dates and status, and a sort menu`

### Task 6: Highlight cap, real-data tuning

**Files:**
- Modify: `frontend/src/lib/highlight.ts` (+ spec), `backend/src/real-data.spec.ts`, `backend/src/text/normalize.ts` only if a stop word needs adding

**Interfaces:**
- Consumes: Tasks 3 and 4 behaviour.
- Produces: `buildHighlightRegex` uses up to 80 terms (query words come first in `highlightTerms`, expansions after) and 60 characters per term; the existing performance test is extended to 80 terms on a 200 KB page and stays under 500 ms. Real-data tests (run only when the two stand-in or real PDFs exist in `test-data/`): `xư phat`, `dieu 5`, `Điều 5`, a quoted phrase taken from the text, a typo of a real word, and a query with one wrong word return the expected Articles; the thresholds in `vocabulary.ts` are changed only if a measured result is wrong, and each change is recorded in the ledger.

- [ ] **Step 1: Write failing tests:** the extended highlight performance test and the real-data cases.
- [ ] **Step 2: Run** `npm test -w frontend -- highlight` and `npm test -w backend -- real-data` — Expected: FAIL (cap) and, if thresholds are wrong, the failing queries.
- [ ] **Step 3: Implement** the cap change; adjust thresholds only where a real-data case fails, with the measured evidence in the ledger.
- [ ] **Step 4: Run** `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): tune thresholds on the real documents and raise the highlight cap`

### Task 7: Real-browser check, docs, final checks

**Files:**
- Modify: `README.md`, `docs/PROGRESS.md`; scratch Playwright script only.

- [ ] **Step 1: Clean checks.** `rm -rf data dist backend/dist frontend/dist && npm run lint && npm run build && npm test` — Expected: all exit 0.
- [ ] **Step 2: Run the Phase 4 "Done when" list** against `npm start -w backend` with the stand-in PDFs and a second small document numbered `71/2026/NĐ-CP`: `xư phat`, `dieu 5`, `Điều 5`, `71/2026` return the right results; a typo is tolerated; a quoted phrase is exact (a wrapped phrase is highlighted on each line in the PDF); a query with one wrong word shows "3 of 4 words" rows and the explanation line; expanded words are marked in snippets and in the PDF; each filter and the sort work alone and combined; reload keeps every filter; no console errors; screenshots of the filter row at 1280 and 390 px, light and dark, reviewed against the design note.
- [ ] **Step 3: Documents.** README: search tips (quotes, `Điều 5`, document numbers) and the filters. `docs/PROGRESS.md`: last completed phase `4 Search tuning and filters`, contract changes, deviations, known issues, inputs for Phase 5.
- [ ] **Step 4: Commit** `docs: update README and PROGRESS for phase 4`

---

## Self-review notes

- Spec coverage (sections 8, 9, 13 Phase 4): fuzzy and prefix with length-scaled distance, stop words, 10-word limit → T1, T2; all-words then relaxed rerun, `termMatch`, `termTotal`, `maxMatched` → T3; quoted phrases (exact, never relaxed, one `highlightTerms` entry) → T3; document-number and "Điều N" ranking → T3; filters, sort, browse with filters → T4; chips, sort menu, URL sync, empty-state copy → T5; expanded terms in snippets and PDF → T4, T6; tuning on real PDFs → T6; "Done when" list → T7.
- Types: `QueryTerm`, `expand`, `searchTerms(groups, mode)`, `matchedGroups`, `textHasPhrase`, `makeSnippet` options are named the same in every task that uses them.
- Judgment calls I made where the spec leaves a choice (open to change): own vocabulary-based expansion instead of MiniSearch's built-in fuzzy search (so highlighting matches exactly what was searched); distance 1 for 4 to 7 letters and 2 from 8 letters; prefix expansion only from 3 letters; an unclosed quote counts as plain words; "Điều N" and number hits come first and the normal results follow; the relaxed rerun counts rows (a document row counts as one).
