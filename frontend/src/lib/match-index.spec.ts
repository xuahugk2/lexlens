import { describe, expect, it } from 'vitest';
import { buildMatchIndex, startMatch, stepMatch } from './match-index';

const idx = buildMatchIndex(['giết người, giết', '', 'người giết người'], ['giet', 'nguoi']);

describe('match index', () => {
  it('counts matches per page and in total', () => {
    expect(idx.perPage).toEqual([3, 0, 3]);
    expect(idx.matches).toHaveLength(6);
    expect(idx.matches[3]).toEqual({ page: 3, ordinalInPage: 0 });
  });

  it('finds the first match on or after a page', () => {
    expect(startMatch(idx, 1)).toBe(0);
    expect(startMatch(idx, 2)).toBe(3);
    expect(startMatch(idx, 9)).toBe(5);
    expect(startMatch(buildMatchIndex(['x'], ['giet']), 1)).toBe(-1);
  });

  it('wraps around in both directions', () => {
    expect(stepMatch(idx, 5, 1)).toBe(0);
    expect(stepMatch(idx, 0, -1)).toBe(5);
    expect(stepMatch(idx, 2, 1)).toBe(3);
    expect(stepMatch(buildMatchIndex(['x'], ['giet']), -1, 1)).toBe(-1);
  });

  it('has no matches without terms', () => {
    expect(buildMatchIndex(['giết'], []).matches).toEqual([]);
  });
});
