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

## Storage and shortcuts (Phase 5)

- **Rescan storage** is a top-bar button next to Upload, because the design lists it there; it opens a dialog that starts scanning at once, so there is no separate confirm step for a safe, read-mostly action. The result is a plain sentence ("3 documents added. 12 already indexed.") followed by thin-ruled lists: added documents (each a button that opens the document), folders with no type, and rows whose PDF is gone. No icons, no counters in coloured circles.
- **Rebuild search index** is deliberately quiet: a "More" menu at the far right of the top bar, then a confirmation that says what it does and that searching keeps working. It is slow and rarely needed, so it must not sit beside the everyday buttons.
- While a rebuild runs, a banner under the top bar says "Rebuilding search index…" (the same banner style as "Search index is loading"); it disappears when polling sees the rebuild finish.
- Generic defaults rejected: success toasts, spinner animations, an "all done" illustration, coloured status pills in the dialog.
- **Suggestions in the form:** one quiet line under the file field ("Filled from the first page. Check each field before saving."), not a toast and not a coloured banner; filled fields look exactly like typed ones, because the user must read and own every value. An already-stored PDF shows the same kind of line with a link and the upload button is disabled. For a document flagged "Needs metadata", a secondary "Apply suggestions from the PDF" button sits above the fields.
- Shortcuts are single keys with no on-screen chrome: `/` focuses and selects the search box, `j`/`k` open the next or previous result, `n`/`Shift+n` step through matches in the open document, `Esc` closes the viewer. They stay silent while typing, with Ctrl/Alt/Meta, and while a dialog or menu is open. The only hint is the search box tooltip, so the screen stays free of cheat-sheet clutter.
- Version (0.7.0): one muted line, "Version 0.7.0", at the bottom of the More menu behind a hairline rule. It is text, not a button, so it never looks like an action, and it stays out of the main screen. It appears only after the server has answered; no placeholder.
- **Copy (0.8.0):** a quiet text button, "Copy", at the top right of each Article/preamble row; no icon, no border, underline on hover. It becomes "Copied" for 2 seconds ("Could not copy" for 4) and the same words go to a `role="status"` line for screen readers, so there is no toast. It is a sibling of the row button, not inside it, so clicking it never opens the viewer. The row reserves 88 px of right padding so headings and snippets never run under it, checked at 1280 and 390 px, light and dark. Document rows have no Copy button.
- **Next document (0.9.0):** no wizard, no progress bar. Editing a "Needs metadata" document adds one quiet hint line at the top of the same form ("3 documents still need details.") and two buttons: "Skip" beside Cancel, and the primary button reads "Save and next" while a later flagged document exists, "Save changes" on the last. The form is the same dialog, re-opened on the next document, with that document also opened in the viewer behind it. "Fill in details" in the rescan dialog is a secondary button next to "Done". Checked at 1280 and 390 px, light and dark: three footer buttons fit at 390 px. Generic defaults rejected: step counters ("2 of 5") with a progress bar, a success toast per document.
- **Edit form beside the PDF (0.10.0):** at 1024 px and wider the edit form is a 500 px column pinned to the left edge, as tall as the window, with no backdrop and no new chrome; it is the same dialog element, opened non-modally, so Escape (handled by hand there), the close button and focus return behave as before. Only editing docks: the upload form has no PDF to read and stays a centred modal, as do narrow screens, where there is one column. Checked at 1280 and 1024 px and at 390 px, light and dark. Rejected: a second PDF viewer inside the dialog (heavy), and a smaller off-centre modal (still covers the viewer).
- **Search in (0.11.0):** one more chip, the first in the filter row, built from the same FilterMenu as the others: "Search in", with "Everything" and "Article titles" inside. When Article titles is chosen the chip shows the value and a clear button, like any active filter, so the narrowing is visible and one click undoes it. No toggle beside the search box and no tabs: the choice rarely changes while typing and the row already holds every other way to narrow results. The empty state names the mode ("No Article title matches '…'. Try fewer words or search everything."). Checked at 1280 and 390 px, light and dark.

## Back up (0.13.0)

- **Where:** the first item of the "More" menu ("Back up…", with the ellipsis because it asks for something), above "Rebuild search index". Backing up is occasional, so it stays out of the everyday buttons.
- **Dialog, before:** one sentence saying what it copies and that the app keeps working, then one field, "Save the backup in this folder", with the hint "A folder on this computer, for example D:\Backups." The last folder used is pre-filled from the browser. Enter submits. An empty field is answered on the field itself ("Type the folder to save the backup in.") and nothing is sent.
- **While running:** the button reads "Backing up…" and the dialog cannot be closed, as in the rebuild dialog. No spinner.
- **Dialog, after:** the same dialog turns into the result: "Backup saved to", the full folder path in a bordered monospace block that wraps anywhere (it is a path, so it can be selected and copied), then "2 documents, 2 PDFs, 1.5 MB". Buttons: "Open folder" (shows the backup in Explorer, same wording as the PDF button) and "Done".
- **Errors:** the server's own sentence in a danger banner above the field (the folder does not exist, it is inside the project); the typed path stays, so one character can be fixed.
- Generic defaults rejected: a success toast, a progress bar for a two-second copy, a folder-picker button that cannot return a real path from a browser, a "backup complete" illustration.

## Copies and folders in the Rescan result (0.14.0)

- Two new sections under "added", each opening with one plain sentence saying why the files were not added (same content as a stored document; only PDFs directly in a type folder are added). Each row is a single line: the path, a quiet second line ("Same content as 100/2015/QH13", "3 files") and an icon-only trash button (label "Delete <path>" for screen readers, tooltip "Delete") at the right end of the same line.
- "Delete all (N)" is the one danger-coloured button, at the left of the footer next to Done, text only. N counts what is still listed and falls as rows go.
- Every delete is confirmed in place: the footer is replaced by one sentence ("Delete 2 copies and 1 folder? The files in a folder are deleted first, then the folder. This cannot be undone.") with Keep and Delete. No second dialog on top of a dialog; row buttons are disabled while the question is open.
- Rows leave the list when the server confirms them; a row the server kept stays, with the reason in red under it. "Deleted 3 items." is a plain status line, no toast.
- The owner asked for icon-only row buttons and a text-only Delete all. The icon is an inline outlined bin in the text colour; it appears only on the row buttons, so it marks "this destroys a file" and nothing else.
- Real screenshots at 1280 and 390 px, light and dark: the row button stays one line high, the confirm text on its own line with the two buttons right-aligned below it on the phone, long paths wrap and never push the Delete button off the line.

