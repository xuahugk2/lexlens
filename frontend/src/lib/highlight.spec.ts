import { describe, expect, it } from 'vitest';
import {
  buildHighlightRegex,
  buildPageText,
  findMatches,
  segmentsByItem,
  type TextItemLite,
} from './highlight';

const item = (
  str: string,
  x: number,
  y = 100,
  extra: Partial<TextItemLite> = {},
): TextItemLite => ({
  str,
  x,
  y,
  width: str.length * 5,
  height: 10,
  ...extra,
});

function hits(text: string, terms: string[]): string[] {
  return findMatches(text, buildHighlightRegex(terms)).map((m) => text.slice(m.start, m.end));
}

describe('buildHighlightRegex', () => {
  it('matches accented and upper-case text from an unaccented term', () => {
    expect(hits('Tội giết người và GIẾT', ['giet'])).toEqual(['giết', 'GIẾT']);
    expect(hits('Tội giết người', ['nguoi'])).toEqual(['người']);
    expect(hits('Điều 5. điều khoản', ['dieu'])).toEqual(['Điều', 'điều']);
  });

  it('matches text stored with combining marks', () => {
    expect(hits('gie\u0302\u0301t va\u0323', ['giet', 'va'])).toEqual([
      'gie\u0302\u0301t',
      'va\u0323',
    ]);
  });

  it('does not match inside a longer word or next to digits', () => {
    expect(hits('nguoiabc abcnguoi giết1 người', ['nguoi', 'giet'])).toEqual(['người']);
  });

  it('treats regex metacharacters literally and never throws', () => {
    expect(hits('a.b axb', ['a.b'])).toEqual(['a.b']);
    for (const t of ['(', '[', '\\', '+', '*', '?', '^$', '(?<=', '{1,}']) {
      expect(() => findMatches('x ( [ \\ + * ? ^$ {1,}', buildHighlightRegex([t]))).not.toThrow();
    }
    expect(hits('x ( y', ['('])).toEqual(['(']);
  });

  it('handles terms with a hyphen, slash and comma', () => {
    expect(hits('nghị định 71/2026/nd-cp, và', ['nd-cp', '71/2026/nd-cp'])).toEqual([
      '71/2026/nd-cp',
    ]);
    expect(() =>
      buildHighlightRegex(['a-b', 'a,b', 'a/b', 'a:b', 'a&b', 'a#b', 'a~b', 'a!b', 'a%b']),
    ).not.toThrow();
  });

  it('cuts a huge term and stays fast on a big page', () => {
    const page = 'giết người '.repeat(20000);
    const t0 = Date.now();
    findMatches(page, buildHighlightRegex(['a'.repeat(5000)]));
    findMatches(
      page,
      buildHighlightRegex([
        'giet',
        'nguoi',
        'toi',
        'dieu',
        'khoan',
        'phat',
        'tu',
        'hinh',
        'luat',
        'bo',
      ]),
    );
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('stays fast with 100 terms on a 200 KB page', () => {
    const page = 'giết người tội phạm '.repeat(10000);
    const terms = Array.from({ length: 100 }, (_, i) =>
      i < 4 ? ['giet', 'nguoi', 'toi', 'pham'][i] : `tu${i}`,
    );
    const t0 = Date.now();
    const found = findMatches(page, buildHighlightRegex(terms));
    expect(found).toHaveLength(40000);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('returns null for no usable terms', () => {
    expect(buildHighlightRegex([])).toBeNull();
    expect(buildHighlightRegex(['  ', ''])).toBeNull();
  });

  it('keeps ten words with their expansions (up to 100 terms) and ignores the 101st', () => {
    const terms = Array.from({ length: 101 }, (_, i) => `w${String(i).padStart(3, '0')}x`);
    expect(hits('w099x w100x w000x', terms)).toEqual(['w099x', 'w000x']);
  });

  it('matches a phrase across spaces and newlines only', () => {
    expect(
      hits('tội giết  người, tội giết\nngười, tội giết con người', ['toi giet nguoi']),
    ).toEqual(['tội giết  người', 'tội giết\nngười']);
  });

  it('prefers the longer term at the same start', () => {
    expect(hits('giết người', ['giet', 'giet nguoi'])).toEqual(['giết người']);
  });
});

describe('findMatches', () => {
  it('returns ordered, non-overlapping ranges', () => {
    const r = findMatches('a b a b', buildHighlightRegex(['a', 'b']));
    expect(r).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 3 },
      { start: 4, end: 5 },
      { start: 6, end: 7 },
    ]);
  });

  it('returns nothing without a regex', () => {
    expect(findMatches('abc', null)).toEqual([]);
  });
});

describe('buildPageText', () => {
  it('puts one space between separated items on one line', () => {
    const items = [item('giết', 0), item('người', 40)];
    const { text, starts } = buildPageText(items);
    expect(text).toBe('giết người');
    expect(starts).toEqual([0, 5]);
  });

  it('does not split a word cut by a kerning run', () => {
    const { text } = buildPageText([item('gi', 0), item('ết', 10)]);
    expect(text).toBe('giết');
    expect(hits(text, ['giet'])).toEqual(['giết']);
  });

  it('adds a space at an end of line and on a lower line', () => {
    expect(buildPageText([item('a', 0, 100, { hasEOL: true }), item('b', 0, 100)]).text).toBe(
      'a b',
    );
    expect(buildPageText([item('a', 0, 100), item('b', 0, 80)]).text).toBe('a b');
  });

  it('keeps offsets and length when a string contains NUL', () => {
    const { text } = buildPageText([item('a\u0000b', 0)]);
    expect(text).toBe('a b');
  });

  it('handles empty items and no items', () => {
    expect(buildPageText([]).text).toBe('');
    expect(
      buildPageText([item('a', 0), item('', 5, 100, { hasEOL: true }), item('b', 5, 100)]).text,
    ).toBe('a b');
  });
});

describe('segmentsByItem', () => {
  it('gives one segment for a match inside one item', () => {
    const items = [item('Tội giết người', 0)];
    const { text, starts } = buildPageText(items);
    const segs = segmentsByItem(starts, items, findMatches(text, buildHighlightRegex(['giet'])));
    expect(segs).toEqual([[{ from: 4, to: 8, matchIndex: 0 }]]);
  });

  it('marks a wrapped phrase on each line and not on the inserted space', () => {
    const items = [item('tội giết', 0, 100, { hasEOL: true }), item('người khác', 0, 80)];
    const { text, starts } = buildPageText(items);
    const matches = findMatches(text, buildHighlightRegex(['toi giet nguoi']));
    expect(matches).toHaveLength(1);
    expect(segmentsByItem(starts, items, matches)).toEqual([
      [{ from: 0, to: 8, matchIndex: 0 }],
      [{ from: 0, to: 5, matchIndex: 0 }],
    ]);
  });

  it('gives a segment for each of three items', () => {
    const items = [
      item('tội', 0, 100, { hasEOL: true }),
      item('giết', 0, 80, { hasEOL: true }),
      item('người', 0, 60),
    ];
    const { text, starts } = buildPageText(items);
    const segs = segmentsByItem(
      starts,
      items,
      findMatches(text, buildHighlightRegex(['toi giet nguoi'])),
    );
    expect(segs.map((s) => s.length)).toEqual([1, 1, 1]);
  });
});
