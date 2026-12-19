function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const compiled = new Map<string, RegExp>();
function phraseRegExp(words: string[]): RegExp {
  const key = words.join(' ');
  let re = compiled.get(key);
  if (!re) {
    if (compiled.size >= 64) compiled.clear();
    re = new RegExp(`(?<![a-z0-9])${words.map(escapeRegExp).join('\\s+')}(?![a-z0-9])`);
    compiled.set(key, re);
  }
  return re;
}

/** True when the words occur one after another (any run of spaces between), as whole words. */
export function textHasPhrase(normalized: string, words: string[]): boolean {
  if (words.length === 0) return false;
  return phraseRegExp(words).test(normalized);
}
