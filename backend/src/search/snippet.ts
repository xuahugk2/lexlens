import { normalizeForSearch, toNfc } from '../text/normalize';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Crops `text` around the first whole-word match of any term (terms are normalized) and wraps
 * the matches in <mark>. Everything else is HTML-escaped. Positions in the normalized text
 * equal positions in the NFC text, so the match offsets apply to the original letters.
 */
export interface SnippetOptions {
  /** Start after the first line (an Article heading) when something matches below it. */
  skipHeading?: boolean;
  /** The heading as shown ("Điều 5. Title"), so a title the PDF wrapped over several lines is skipped whole. */
  headingText?: string;
}

/** Index just past the line on which the heading ends (-1 when the text has no further line). */
function headingEnd(full: string, headingText?: string): number {
  let nl = full.indexOf('\n');
  if (!headingText) return nl;
  const want = headingText.replace(/\s/g, '').length;
  let seen = 0;
  let pos = 0;
  while (pos < full.length) {
    const end = full.indexOf('\n', pos);
    const line = end < 0 ? full.slice(pos) : full.slice(pos, end);
    seen += line.replace(/\s/g, '').length;
    if (seen >= want || end < 0) {
      nl = end;
      break;
    }
    pos = end + 1;
  }
  return nl;
}

function termPattern(term: string): string {
  // a term with spaces is a quoted phrase: its words may be separated by any run of spaces
  return term.split(' ').filter(Boolean).map(escapeRegExp).join('\\s+');
}

export function makeSnippet(
  text: string,
  terms: string[],
  opts: SnippetOptions = {},
  maxLength = 220,
): string {
  const full = toNfc(text);
  let body = full;
  if (opts.skipHeading) {
    const nl = headingEnd(full, opts.headingText);
    if (nl >= 0) {
      const rest = normalizeForSearch(full.slice(nl + 1).replace(/\s/g, ' '));
      const hit = terms.some((t) =>
        new RegExp(`(?<![a-z0-9])${termPattern(t)}(?![a-z0-9])`).test(rest),
      );
      if (hit) body = full.slice(nl + 1);
    }
  }
  const original = body.replace(/\s/g, ' ');
  const normalized = normalizeForSearch(original);

  const ranges: [number, number][] = [];
  for (const term of terms) {
    const re = new RegExp(`(?<![a-z0-9])${termPattern(term)}(?![a-z0-9])`, 'g');
    for (const m of normalized.matchAll(re)) ranges.push([m.index, m.index + m[0].length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }

  if (merged.length === 0) {
    const head = original.slice(0, maxLength);
    return escapeHtml(head) + (original.length > maxLength ? '…' : '');
  }

  let start = Math.max(0, merged[0][0] - Math.floor(maxLength / 4));
  if (start > 0) {
    const space = original.indexOf(' ', start);
    if (space >= 0 && space < merged[0][0]) start = space + 1;
  }
  const end = Math.min(original.length, start + maxLength);

  let out = start > 0 ? '…' : '';
  let pos = start;
  for (const [a, b] of merged) {
    if (b <= start || a >= end) continue;
    const from = Math.max(a, start);
    const to = Math.min(b, end);
    out += escapeHtml(original.slice(pos, from));
    out += `<mark>${escapeHtml(original.slice(from, to))}</mark>`;
    pos = to;
  }
  out += escapeHtml(original.slice(pos, end));
  if (end < original.length) out += '…';
  return out;
}
