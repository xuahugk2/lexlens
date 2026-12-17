import { describe, expect, it } from 'vitest';
import { relaxedLine, resultsLine } from './format';

describe('format', () => {
  it('counts results and documents with plural forms', () => {
    expect(resultsLine(5, 1)).toBe('5 results in 1 document');
    expect(resultsLine(1, 1)).toBe('1 result in 1 document');
    expect(resultsLine(7, 3)).toBe('7 results in 3 documents');
    expect(resultsLine(0, 0)).toBe('No results');
  });
  it('explains a relaxed search', () => {
    expect(relaxedLine(3, 4)).toBe('No result has all 4 words; showing the best matches (3 of 4)');
    expect(relaxedLine(4, 4)).toBe(
      'Not every word was required; results are ordered by how many words they match.',
    );
  });
});
