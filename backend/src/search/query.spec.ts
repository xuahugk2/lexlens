import { parseQuery } from './query';

const words = (q: string) => parseQuery(q).terms.map((t) => (t.kind === 'word' ? t.text : t.words));

describe('parseQuery', () => {
  it('normalizes and tokenizes words', () => {
    expect(words('Giết người')).toEqual(['giet', 'nguoi']);
    expect(words('xư phat')).toEqual(['xu', 'phat']);
  });

  it('drops stop words, leaving no terms for a query of only stop words', () => {
    expect(parseQuery('của và').terms).toEqual([]);
  });

  it('keeps real words that only look like stop words once accents are gone', () => {
    expect(words('tài sản')).toEqual(['tai', 'san']);
    expect(words('thị trường')).toEqual(['thi', 'truong']);
    expect(words('đô thị')).toEqual(['do', 'thi']);
    expect(words('của tài sản')).toEqual(['tai', 'san']);
    expect(words('cua nguoi')).toEqual(['nguoi']);
  });

  it('keeps a quoted phrase as one term, stop words included', () => {
    expect(words('"giết người" tù')).toEqual([['giet', 'nguoi'], 'tu']);
    expect(words('tội "của người"')).toEqual(['toi', ['cua', 'nguoi']]);
    expect(words('“giết người”')).toEqual([['giet', 'nguoi']]);
  });

  it('drops empty quotes and treats an unclosed quote as plain words', () => {
    expect(parseQuery('""').terms).toEqual([]);
    expect(parseQuery('" "').terms).toEqual([]);
    expect(parseQuery('"').terms).toEqual([]);
    expect(words('"abc def')).toEqual(['abc', 'def']);
    expect(words('"tù" "')).toEqual([['tu']]);
  });

  it('uses the first 10 terms and reports the rest as ignored', () => {
    const r = parseQuery('a1 b2 c3 d4 e5 f6 g7 h8 i9 j10 k11 "l12 m13"');
    expect(r.terms).toHaveLength(10);
    expect(r.ignoredTerms).toEqual(['k11', 'l12 m13']);
  });

  it('dedupes repeated words and phrases', () => {
    expect(words('tội tội "tội"')).toEqual(['toi', ['toi']]);
    expect(words('"a1 b2" "A1  B2"')).toEqual([['a1', 'b2']]);
  });

  it('handles undefined, blank and very long input', () => {
    expect(parseQuery(undefined).terms).toEqual([]);
    expect(parseQuery('   ').terms).toEqual([]);
    expect(() => parseQuery('x '.repeat(250))).not.toThrow();
    expect(() => parseQuery('"'.repeat(500))).not.toThrow();
  });

  it('detects "Điều N" queries', () => {
    expect(parseQuery('Điều 5').dieuNumber).toBe('5');
    expect(parseQuery('dieu 5a').dieuNumber).toBe('5a');
    expect(parseQuery('điều   123').dieuNumber).toBe('123');
    expect(parseQuery('dieu 99999').dieuNumber).toBeUndefined();
    expect(parseQuery('dieu').dieuNumber).toBeUndefined();
    expect(parseQuery('dieu 5 tu').dieuNumber).toBeUndefined();
    expect(parseQuery('"dieu 5"').dieuNumber).toBeUndefined();
  });

  it('detects document-number queries', () => {
    expect(parseQuery('71/2026').numberQuery).toBe('71/2026');
    expect(parseQuery('100/2015/QH13').numberQuery).toBe('100/2015/qh13');
    expect(parseQuery('71/2026/NĐ-CP').numberQuery).toBe('71/2026/nd-cp');
    expect(parseQuery('71 2026').numberQuery).toBeUndefined();
    expect(parseQuery('2026').numberQuery).toBeUndefined();
    expect(parseQuery('tội 71/2026').numberQuery).toBeUndefined();
  });
});
