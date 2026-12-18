# Phase 2 UI design note

Subject: a reading and research tool. A law student with a few remembered words wants to land on the right Article in seconds, then read it. Quiet surfaces, strong reading typography, one memorable device.

## Tokens

Fixed by the spec (section 9): paper `#F6F7F9`, ink `#1F2D4A`, rule `#D9DEE7`, highlight `#FFD84D`. Fonts: Be Vietnam Pro (UI), Literata (titles, snippets).

| Role | Light | Dark |
|---|---|---|
| paper (page) | `#F6F7F9` | `#0F1A2E` |
| surface (list, panels) | `#FFFFFF` | `#152340` |
| ink (text) | `#1F2D4A` | `#E6EAF2` |
| muted (secondary text) | `#5A6683` | `#9DA9C2` |
| rule (thin lines) | `#D9DEE7` | `#2A3A5E` |
| highlight (mark) | `#FFD84D` on ink text | `#FFD84D` on `#1F2D4A` text |
| focus | `#2F5FD0` | `#8FB0FF` |
| danger / warn | `#B3261E` / `#8A5A00` | `#FF9A92` / `#F2C36B` |

No separate brand accent: primary buttons are ink-filled (paper text), so the only saturated colours on screen are the document-type colours and the highlight. That keeps the yellow mark the loudest thing in the list.

## Type scale (px / line-height)

UI: Be Vietnam Pro 13 / 18 for meta, 14 / 20 for controls, 500 for buttons and chips. Document text: Literata 15 / 24 for snippets (about 60 characters per line in the 500 px column), Literata 600 at 17 / 22 for the Article label, Literata 600 at 18 / 26 for the viewer title. Sentence case everywhere, no all-caps labels.

## Layout

```
Desktop (>= 1024)
+----------------------------------------------------------------+
| LexLens   [ Search documents......................... ] Upload  ◐|
| Type ▾                                                         |
+---------------------------+------------------------------------+
| 5 results in 1 document   |  viewer panel (slides in)          |
|                           |  type chip, number, summary   [x]  |
| Điều 105  Tội giết người  |  issuer, dates, signer             |
| (gutter)  snippet snippet |  Edit document   Delete document   |
| ------------------------- |                                    |
| Điều 123  Tội giết người  |                                    |
+---------------------------+------------------------------------+

Phone (< 1024): one column; the panel covers the screen with a back button.
```

Left-aligned throughout; the list column is about 500 px, the panel takes the rest.

## The memorable device: the hanging Article number

Each Article row is a two-column grid like a statute's margin: the Article label ("Điều 105") hangs in a fixed gutter in Literata semibold, and the heading, snippet and meta line sit to its right. The eye scans down the gutter to find the Article number, then reads across. Page and preamble rows put "Page 12" or "Preamble" in the same gutter. The document-type colour is a 3 px bar on the row's left edge. Everything else is plain: thin rules, no cards, no shadows, no gradients.

## Review against the generic defaults

- Warm cream plus terracotta serif look: avoided; the palette is the spec's cool grey-blue paper with navy ink and no clay accent.
- Broadsheet hairline-and-zero-radius look: the thin rules are structural (they separate rows), but controls have a small consistent radius (6 px) and the panel is a surface, not a column of newspaper text.
- Card kit: no cards; rows are separated by rules only.
- Template chrome: no eyebrow labels, no middle-dot meta strings (the meta line uses separate spans with spacing and a type swatch), no arrows on buttons, no monospace data labels.
- Changed after review: dropped the idea of a coloured primary accent (it competed with the yellow mark), and moved the type colour from a chip fill to a left bar plus a small swatch beside the type name.

Motion: only the viewer panel sliding in and the dialog opening, both off under reduced motion.

## Viewer (Phase 3)

The PDF sits on the `wash` colour as light sheets with a thin rule and no shadow; the page number hangs under each sheet's right edge, echoing the hanging Article label of the result list. Marks keep the spec's yellow at about half strength so the print stays readable through them (a multiply blend does not work here: pdf.js text spans are transformed and so isolate the blend); the active match adds a 2 px focus-colour outline, so "current" does not depend on colour alone. Pages that are not on screen are plain empty sheets (no spinner per page), so scrolling a 200-page code looks calm. Header: row 1 holds identity on the left and the match counter, previous/next, Open folder and close on the right; row 2 holds the facts, with Edit and Delete at its end. Review against the generic defaults: no cards, no gradients, no icon-in-circle buttons; the counter is plain text ("Match 2 of 7"); buttons are labelled with words.

## Filters (Phase 4)

- One chip shell (`FilterMenu`) for every filter, so type, issuing body, issued date and status look and behave alike: pill, caret, and when active an inked border with the value and a × that clears it. The only memorable element stays the highlighted result text; the filter row stays quiet.
- Sort sits alone on the right of the same row and appears only when there is a query (browse is always newest first). On a phone the row wraps and the sort chip drops to its own line, still right-aligned.
- Issuing body menu has a search box that ignores accents; issued date is two DD-MM-YYYY fields with an Apply button and inline errors ("Use DD-MM-YYYY, for example 31-01-2020."); status is Any / In force / Upcoming.
- Rejected generic defaults: no icons in chips, no coloured dots except the existing type swatch, no counts on chips, no motion.
- Critique from real screenshots (1280 and 390 px, light and dark): no horizontal overflow, menus stay inside the viewport, active chips are distinguishable by border alone in both themes.
