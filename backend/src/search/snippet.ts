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
export function makeSnippet(text: string, terms: string[], maxLength = 220): string {
  const original = toNfc(text).replace(/\s/g, ' ');
  const normalized = normalizeForSearch(original);

  const ranges: [number, number][] = [];
  for (const term of terms) {
    const re = new RegExp(`(?<![a-z0-9])${escapeRegExp(term)}(?![a-z0-9])`, 'g');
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
