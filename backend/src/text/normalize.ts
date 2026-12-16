export function toNfc(s: string): string {
  return s.normalize('NFC');
}

const MARK = /\p{M}/u;

function normalizeUnit(ch: string): string {
  if (ch === 'đ' || ch === 'Đ') return 'd';
  const base = ch.normalize('NFD');
  let out = '';
  for (const c of base) if (!MARK.test(c)) out += c;
  if (out.length === 0) return ' '; // a stray combining mark keeps its position as a space
  return out.charAt(0).toLowerCase();
}

/**
 * NFC, lowercase, strip diacritics, đ to d. The result has exactly the same length as
 * toNfc(s) so offsets in the normalized text line up with the original text.
 */
export function normalizeForSearch(s: string): string {
  const nfc = toNfc(s);
  let out = '';
  for (let i = 0; i < nfc.length; i++) out += normalizeUnit(nfc.charAt(i));
  return out;
}

export function tokenize(normalized: string): string[] {
  return normalized.split(/[^a-z0-9]+/).filter((t) => t.length > 0);
}

export const STOP_WORDS: ReadonlySet<string> = new Set([
  'cua',
  'va',
  'cac',
  'la',
  'nhung',
  'mot',
  'the',
  'duoc',
  'trong',
  'cho',
  'voi',
  'khi',
  'thi',
  'nay',
  'do',
  'tai',
  've',
]);
