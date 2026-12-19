export function toNfc(s: string): string {
  return s.normalize('NFC');
}

const MARK = /\p{M}/u;

function computeUnit(ch: string): string {
  if (ch === 'đ' || ch === 'Đ') return 'd';
  const base = ch.normalize('NFD');
  let out = '';
  for (const c of base) if (!MARK.test(c)) out += c;
  if (out.length === 0) return ' '; // a stray combining mark keeps its position as a space
  return out.charAt(0).toLowerCase();
}

// every character is normalized once; a corpus has only a few hundred distinct characters
const NON_ASCII_UNIT = /[^\x00-\x7f]/g;
const unitCache = new Map<string, string>();
function normalizeUnit(ch: string): string {
  let out = unitCache.get(ch);
  if (out === undefined) {
    out = computeUnit(ch);
    unitCache.set(ch, out);
  }
  return out;
}

/**
 * NFC, lowercase, strip diacritics, đ to d. The result has exactly the same length as
 * toNfc(s) so offsets in the normalized text line up with the original text.
 */
export function normalizeForSearch(s: string): string {
  // only non-ASCII units need work; each maps to one ASCII unit, so ASCII-only lowercasing
  // afterwards cannot change the length
  return toNfc(s).replace(NON_ASCII_UNIT, normalizeUnit).toLowerCase();
}

export function tokenize(normalized: string): string[] {
  return normalized.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
}

/**
 * Words dropped from a query. They are matched on the accented spelling, so "tài sản",
 * "thị trường" and "đô thị" keep their first word; `STOP_WORDS_PLAIN` are the few that are
 * also dropped when typed without accents because no common legal word shares their letters.
 */
export const STOP_WORDS_ACCENTED: ReadonlySet<string> = new Set(
  [
    'của',
    'và',
    'các',
    'là',
    'những',
    'một',
    'được',
    'trong',
    'cho',
    'với',
    'khi',
    'thì',
    'này',
    'do',
    'tại',
    'về',
  ].map((w) => w.normalize('NFC')),
);

export const STOP_WORDS_PLAIN: ReadonlySet<string> = new Set([
  'cua',
  'va',
  'cac',
  'nhung',
  'duoc',
  'trong',
  'voi',
  'khi',
  'nay',
]);
