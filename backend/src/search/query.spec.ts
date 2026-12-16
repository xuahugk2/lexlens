import { parseQuery } from './query';

describe('parseQuery', () => {
  it('normalizes and tokenizes words', () => {
    expect(parseQuery('Giết người')).toEqual({
      terms: ['giet', 'nguoi'],
      ignoredTerms: [],
      highlightTerms: ['giet', 'nguoi'],
    });
  });

  it('drops stop words, leaving no terms for a query of only stop words', () => {
    expect(parseQuery('của và').terms).toEqual([]);
  });

  it('uses the first 10 words and reports the rest as ignored', () => {
    const r = parseQuery('a1 b2 c3 d4 e5 f6 g7 h8 i9 j10 k11 l12');
    expect(r.terms).toHaveLength(10);
    expect(r.ignoredTerms).toEqual(['k11', 'l12']);
  });

  it('dedupes repeated words and ignores quote characters', () => {
    expect(parseQuery('"tội" tội').terms).toEqual(['toi']);
  });

  it('handles undefined and blank input', () => {
    expect(parseQuery(undefined).terms).toEqual([]);
    expect(parseQuery('   ').terms).toEqual([]);
  });
});
