import { describe, expect, it } from 'vitest';
import { parsePageState, toApiSearchParams, toSearchParams } from './url-state';

describe('url state', () => {
  it('ignores junk values', () => {
    expect(parsePageState(new URLSearchParams('doc=abc&typeId=zzz&p=-3'))).toEqual({ q: '' });
    expect(parsePageState(new URLSearchParams('doc=0&p=1.5&typeId=-1'))).toEqual({ q: '' });
  });
  it('parses a viewer state', () => {
    expect(parsePageState(new URLSearchParams('q=giet+nguoi&doc=1&p=52&typeId=2'))).toEqual({
      q: 'giet nguoi',
      doc: 1,
      p: 52,
      typeId: 2,
    });
  });
  it('round-trips and omits empty values', () => {
    const state = { q: 'giet nguoi', doc: 1, p: 52 };
    expect(toSearchParams(state).toString()).toBe('q=giet+nguoi&doc=1&p=52');
    expect(parsePageState(toSearchParams(state))).toEqual(state);
    expect(toSearchParams({ q: '' }).toString()).toBe('');
  });
  it('builds API params without doc and p', () => {
    const api = toApiSearchParams({ q: 'abc', typeId: 2, doc: 5, p: 9 }, 3);
    expect(api).toEqual({ q: 'abc', typeId: 2, page: 3 });
    expect(toApiSearchParams({ q: '  ' }, 1)).toEqual({ page: 1 });
  });
});
