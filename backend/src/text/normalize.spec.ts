import {
  STOP_WORDS_ACCENTED,
  STOP_WORDS_PLAIN,
  normalizeForSearch,
  tokenize,
  toNfc,
} from './normalize';
import { slugify } from './slugify';

describe('normalizeForSearch', () => {
  it('lowercases and strips Vietnamese diacritics', () => {
    expect(normalizeForSearch('Điều 123. Tội giết người')).toBe('dieu 123. toi giet nguoi');
  });

  it('preserves length and character positions', () => {
    const input = 'Đường lối, ĐẶC BIỆT, ổ';
    const out = normalizeForSearch(input);
    expect(out).toHaveLength(toNfc(input).length);
    expect(out[0]).toBe('d');
    expect(out.indexOf('duong')).toBe(0);
    expect(out.indexOf('dac biet')).toBe(toNfc(input).indexOf('ĐẶC BIỆT'));
  });

  it('applies NFC first, so decomposed input normalizes to one letter', () => {
    const decomposed = 'ế';
    expect(normalizeForSearch(decomposed)).toBe('e');
    expect(toNfc(decomposed)).toBe('ế');
  });

  it('keeps the length when a stray combining mark is left', () => {
    const input = '́a';
    expect(normalizeForSearch(input)).toHaveLength(toNfc(input).length);
  });
});

describe('tokenize', () => {
  it('splits on anything that is not a-z or 0-9', () => {
    expect(tokenize('dieu 5, khoan 2 (a)')).toEqual(['dieu', '5', 'khoan', '2', 'a']);
    expect(tokenize('71/2026/tt-bct')).toEqual(['71', '2026', 'tt', 'bct']);
    expect(tokenize('')).toEqual([]);
  });
});

describe('stop words', () => {
  it('lists function words by accented spelling, and a few safe ones unaccented', () => {
    expect(STOP_WORDS_ACCENTED.has('của')).toBe(true);
    expect(STOP_WORDS_ACCENTED.has('tài')).toBe(false);
    expect(STOP_WORDS_PLAIN.has('cua')).toBe(true);
    expect(STOP_WORDS_PLAIN.has('tai')).toBe(false);
  });
});

describe('slugify', () => {
  it('produces lowercase ASCII hyphenated slugs', () => {
    expect(slugify('71/2026/TT-BCT')).toBe('71-2026-tt-bct');
    expect(slugify('Nghị định về đường')).toBe('nghi-dinh-ve-duong');
    expect(slugify('Quyết định số 5')).toBe('quyet-dinh-so-5');
    expect(slugify('  ')).toBe('untitled');
  });
});

describe('normalizeForSearch equivalence', () => {
  // the straightforward version the cached one replaced
  const reference = (s: string): string => {
    let out = '';
    for (const ch of s.normalize('NFC')) {
      const units = ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD').replace(/\p{M}/gu, '');
      out += units.length === 0 ? ' ' : units.charAt(0).toLowerCase();
    }
    return out;
  };
  it('gives the same text as the plain algorithm and keeps the length', () => {
    const sample =
      'Điều 105. Tội giết người — Người nào giết người thì bị phạt tù từ 07 năm đến 15 năm. ĐƯỜNG BỘ Ở ẾỀỂỄỆ e\u0301 \u0301';
    expect(normalizeForSearch(sample)).toHaveLength(sample.normalize('NFC').length);
    expect(normalizeForSearch(sample)).toBe(reference(sample));
    expect(normalizeForSearch('Đường Bộ ÂM ẨM')).toBe(reference('Đường Bộ ÂM ẨM'));
  });
  it('matches a repeated phrase every time (compiled once)', async () => {
    const { textHasPhrase } = await import('../search/phrase');
    for (let i = 0; i < 3; i++) {
      expect(textHasPhrase('nguoi pham toi', ['nguoi', 'pham'])).toBe(true);
      expect(textHasPhrase('nguoi toi pham', ['nguoi', 'pham'])).toBe(false);
    }
  });
});
