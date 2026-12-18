function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the words occur one after another (any run of spaces between), as whole words. */
export function textHasPhrase(normalized: string, words: string[]): boolean {
  if (words.length === 0) return false;
  const re = new RegExp(`(?<![a-z0-9])${words.map(escapeRegExp).join('\\s+')}(?![a-z0-9])`);
  return re.test(normalized);
}
