/** One run of text on a PDF page, in the shape the viewer needs from pdf.js. */
export interface TextItemLite {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
}

export interface Range {
  start: number;
  end: number;
}

export interface Segment {
  from: number;
  to: number;
  matchIndex: number;
}

// ten query words, each with up to ten close spellings
const MAX_TERMS = 100;
const MAX_TERM_LENGTH = 60;
const MARKS = '[\\u0300-\\u036f]*';

/** Base letter -> every Vietnamese precomposed form of it. */
const ACCENTED = 'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ';

const LETTER_CLASS: Map<string, string> = (() => {
  const forms = new Map<string, string>();
  for (const ch of ACCENTED) {
    const base = ch.normalize('NFD')[0];
    forms.set(base, (forms.get(base) ?? base) + ch);
  }
  forms.set('d', (forms.get('d') ?? 'd') + 'đ');
  const out = new Map<string, string>();
  for (const [base, chars] of forms) out.set(base, `[${chars}]`);
  return out;
})();

function stripToBase(term: string): string {
  return term
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function escapeChar(ch: string): string {
  return /[\\^$.*+?()[\]{}|/]/.test(ch) ? `\\${ch}` : ch;
}

function wordPattern(word: string): string {
  let out = '';
  for (const ch of word) {
    out += (LETTER_CLASS.get(ch) ?? escapeChar(ch)) + MARKS;
  }
  return out;
}

/** A diacritic-insensitive, case-insensitive regex for the terms, or null when none is usable. */
export function buildHighlightRegex(terms: string[]): RegExp | null {
  const patterns: Array<{ pattern: string; length: number }> = [];
  const seen = new Set<string>();
  for (const raw of terms) {
    const words = stripToBase(raw.slice(0, MAX_TERM_LENGTH))
      .split(/\s+/)
      .filter((w) => w !== '');
    if (words.length === 0) continue;
    const key = words.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    patterns.push({ pattern: words.map(wordPattern).join('\\s+'), length: key.length });
    if (patterns.length === MAX_TERMS) break;
  }
  if (patterns.length === 0) return null;
  patterns.sort((a, b) => b.length - a.length);
  const body = patterns.map((p) => p.pattern).join('|');
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${body})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
}

export function findMatches(text: string, re: RegExp | null): Range[] {
  if (!re) return [];
  const out: Range[] = [];
  for (const m of text.matchAll(re)) {
    if (m[0].length > 0) out.push({ start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Joins the items of a page into one string; `starts[i]` is where item i begins in it. */
export function buildPageText(items: TextItemLite[]): { text: string; starts: number[] } {
  let text = '';
  const starts: number[] = [];
  let prev: TextItemLite | null = null;
  let pendingBreak = false;
  for (const it of items) {
    const str = it.str.replace(/\u0000/g, ' ');
    if (str === '') {
      if (it.hasEOL) pendingBreak = true;
      starts.push(text.length);
      continue;
    }
    if (prev && text !== '' && !/\s$/.test(text) && !/^\s/.test(str)) {
      const sameLine = Math.abs(it.y - prev.y) <= it.height * 0.5;
      const gap = it.x - (prev.x + prev.width);
      if (pendingBreak || prev.hasEOL || !sameLine || gap > it.height * 0.15) text += ' ';
    }
    starts.push(text.length);
    text += str;
    prev = it;
    pendingBreak = false;
  }
  return { text, starts };
}

/** For each item, the sub-ranges (relative to its string) covered by a match. */
export function segmentsByItem(
  starts: number[],
  items: TextItemLite[],
  matches: Range[],
): Segment[][] {
  const out: Segment[][] = [];
  let first = 0;
  for (let i = 0; i < items.length; i++) {
    const s = starts[i];
    const e = s + items[i].str.length;
    const segs: Segment[] = [];
    while (first < matches.length && matches[first].end <= s) first++;
    for (let k = first; k < matches.length && matches[k].start < e; k++) {
      const from = Math.max(matches[k].start, s) - s;
      const to = Math.min(matches[k].end, e) - s;
      if (to > from) segs.push({ from, to, matchIndex: k });
    }
    out.push(segs);
  }
  return out;
}
