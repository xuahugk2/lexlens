import { STOP_WORDS, normalizeForSearch, tokenize } from '../text/normalize';

export const MAX_TERMS = 10;

export interface ParsedQuery {
  terms: string[];
  ignoredTerms: string[];
  highlightTerms: string[];
}

/** Normalized query words without stop words and duplicates; the first 10 are used. */
export function parseQuery(q: string | undefined): ParsedQuery {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const t of tokenize(normalizeForSearch(q ?? ''))) {
    if (STOP_WORDS.has(t) || seen.has(t)) continue;
    seen.add(t);
    words.push(t);
  }
  const terms = words.slice(0, MAX_TERMS);
  return { terms, ignoredTerms: words.slice(MAX_TERMS), highlightTerms: terms };
}
