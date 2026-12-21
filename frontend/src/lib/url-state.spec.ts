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
  it('round-trips the Phase 4 filters under the API names', () => {
    const state = {
      q: 'x',
      issuingBody: 'Chính phủ',
      issuedFrom: '2020-01-31',
      issuedTo: '2021-12-01',
      status: 'upcoming' as const,
      sort: 'issued_desc' as const,
    };
    const url = toSearchParams(state);
    expect(url.get('issuingBody')).toBe('Chính phủ');
    expect(url.get('status')).toBe('upcoming');
    expect(parsePageState(url)).toEqual(state);
    expect(toApiSearchParams(state, 2)).toEqual({
      q: 'x',
      page: 2,
      issuingBody: 'Chính phủ',
      issuedFrom: '2020-01-31',
      issuedTo: '2021-12-01',
      status: 'upcoming',
      sort: 'issued_desc',
    });
  });
  it('drops invalid filter values and the default sort', () => {
    const bad = new URLSearchParams(
      'issuedFrom=31-01-2020&issuedTo=2021-13-45&status=gone&sort=relevance&issuingBody=%20%20',
    );
    expect(parsePageState(bad)).toEqual({ q: '' });
    expect(toSearchParams({ q: '', sort: 'relevance' as never }).toString()).toBe('');
    expect(parsePageState(new URLSearchParams('issuedFrom=2020-02-30'))).toEqual({ q: '' });
  });
  it('cuts a pasted paragraph to the 500 characters the API accepts', () => {
    const long = 'a'.repeat(900);
    expect(parsePageState(new URLSearchParams({ q: long })).q).toHaveLength(500);
  });

  it('keeps "search in Article titles" under in=titles and sends it as scope', () => {
    expect(parsePageState(new URLSearchParams('q=a&in=titles'))).toEqual({
      q: 'a',
      scope: 'titles',
    });
    expect(parsePageState(new URLSearchParams('q=a&in=everything'))).toEqual({ q: 'a' });
    expect(toSearchParams({ q: 'a', scope: 'titles' }).get('in')).toBe('titles');
    expect(toSearchParams({ q: 'a' }).has('in')).toBe(false);
    expect(toApiSearchParams({ q: 'a', scope: 'titles' }, 1)).toEqual({
      q: 'a',
      scope: 'titles',
      page: 1,
    });
    expect(toApiSearchParams({ q: 'a' }, 1)).toEqual({ q: 'a', page: 1 });
  });
});
