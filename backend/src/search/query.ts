import {
  STOP_WORDS_ACCENTED,
  STOP_WORDS_PLAIN,
  normalizeForSearch,
  toNfc,
  tokenize,
} from '../text/normalize';

export const MAX_TERMS = 10;

export type QueryTerm = { kind: 'word'; text: string } | { kind: 'phrase'; words: string[] };

export interface ParsedQuery {
  terms: QueryTerm[];
  ignoredTerms: string[];
  /** "Điều 5" asked for: the number with its optional letter, e.g. '5' or '5a'. */
  dieuNumber?: string;
  /** The whole query looks like a document number, e.g. '71/2026' (normalized). */
  numberQuery?: string;
}

const QUOTES = /["“”]/;
const DIEU = /^dieu\s+(\d{1,4}[a-z]?)$/;
const DOC_NUMBER = /^[0-9][0-9a-z-]*(?:\/[0-9a-z-]+)+$/;

/** Splits into plain and quoted pieces, left to right; an unclosed quote is dropped. */
function pieces(q: string): Array<{ text: string; quoted: boolean }> {
  const out: Array<{ text: string; quoted: boolean }> = [];
  let plain = '';
  let phrase: string | null = null;
  for (const ch of q) {
    if (QUOTES.test(ch)) {
      if (phrase === null) {
        if (plain) out.push({ text: plain, quoted: false });
        plain = '';
        phrase = '';
      } else {
        out.push({ text: phrase, quoted: true });
        phrase = null;
      }
    } else if (phrase === null) plain += ch;
    else phrase += ch;
  }
  if (plain) out.push({ text: plain, quoted: false });
  if (phrase !== null) out.push({ text: phrase, quoted: false }); // unclosed: plain words
  return out;
}

/** Plain words with the accented spelling each was typed in, to tell "tài" from the stop word "tai". */
function plainWords(text: string): string[] {
  const nfc = toNfc(text).toLowerCase();
  const normalized = normalizeForSearch(text);
  const sameLength = nfc.length === normalized.length;
  const out: string[] = [];
  for (const m of normalized.matchAll(/[a-z0-9]+/g)) {
    const typed = sameLength ? nfc.slice(m.index, m.index + m[0].length) : m[0];
    const stop = STOP_WORDS_ACCENTED.has(typed) || (typed === m[0] && STOP_WORDS_PLAIN.has(typed));
    if (!stop) out.push(m[0]);
  }
  return out;
}

/** Normalized query terms: plain words (no stop words) and quoted phrases; the first 10 are used. */
export function parseQuery(q: string | undefined): ParsedQuery {
  const raw = q ?? '';
  const seen = new Set<string>();
  const all: QueryTerm[] = [];
  for (const piece of pieces(raw)) {
    const tokens = tokenize(normalizeForSearch(piece.text));
    if (piece.quoted) {
      if (tokens.length === 0) continue;
      const key = `"${tokens.join(' ')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ kind: 'phrase', words: tokens });
    } else {
      for (const t of plainWords(piece.text)) {
        if (seen.has(t)) continue;
        seen.add(t);
        all.push({ kind: 'word', text: t });
      }
    }
  }
  const result: ParsedQuery = {
    terms: all.slice(0, MAX_TERMS),
    ignoredTerms: all.slice(MAX_TERMS).map((t) => (t.kind === 'word' ? t.text : t.words.join(' '))),
  };
  if (!QUOTES.test(raw)) {
    const whole = normalizeForSearch(raw).trim();
    const dieu = DIEU.exec(whole);
    if (dieu) result.dieuNumber = dieu[1];
    if (DOC_NUMBER.test(whole)) result.numberQuery = whole;
  }
  return result;
}
