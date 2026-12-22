import { describe, expect, it } from 'vitest';
import { formatBytes, relaxedLine, resultsLine } from './format';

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

describe('formatBytes', () => {
  it('shows bytes, KB, MB and GB with one decimal from 1 KB up', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1_572_864)).toBe('1.5 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
  });
});
