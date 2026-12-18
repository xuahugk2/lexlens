import { buildHighlightRegex, findMatches } from './highlight';

export interface MatchRef {
  page: number;
  ordinalInPage: number;
}

export interface MatchIndex {
  matches: MatchRef[];
  perPage: number[];
}

/** Every match of the terms in the document, in reading order. `pageTexts[i]` is page i+1. */
export function buildMatchIndex(pageTexts: string[], terms: string[]): MatchIndex {
  const re = buildHighlightRegex(terms);
  const matches: MatchRef[] = [];
  const perPage: number[] = [];
  pageTexts.forEach((text, i) => {
    const found = text === '' ? [] : findMatches(text, re);
    perPage.push(found.length);
    for (let k = 0; k < found.length; k++) matches.push({ page: i + 1, ordinalInPage: k });
  });
  return { matches, perPage };
}

/** The first match on or after `page`, else the last one; -1 when there are none. */
export function startMatch(index: MatchIndex, page: number): number {
  if (index.matches.length === 0) return -1;
  const i = index.matches.findIndex((m) => m.page >= page);
  return i === -1 ? index.matches.length - 1 : i;
}

export function stepMatch(index: MatchIndex, current: number, dir: 1 | -1): number {
  const n = index.matches.length;
  if (n === 0) return -1;
  return (((current + dir) % n) + n) % n;
}
