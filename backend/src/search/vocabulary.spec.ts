import { maxDistance, withinDistance } from './vocabulary';

describe('maxDistance', () => {
  it('scales with word length', () => {
    expect(maxDistance('abc')).toBe(0);
    expect(maxDistance('abcd')).toBe(1);
    expect(maxDistance('abcdefg')).toBe(1);
    expect(maxDistance('abcdefgh')).toBe(2);
  });
});

describe('withinDistance', () => {
  it('returns the distance when it is small enough', () => {
    expect(withinDistance('giet', 'giet', 1)).toBe(0);
    expect(withinDistance('giet', 'giiet', 1)).toBe(1);
    expect(withinDistance('giet', 'gie', 1)).toBe(1);
    expect(withinDistance('giet', 'gaet', 1)).toBe(1);
  });
  it('counts a swap of neighbours as one', () => {
    expect(withinDistance('giet', 'geit', 1)).toBe(1);
  });
  it('returns null above the limit', () => {
    expect(withinDistance('giet', 'nguoi', 1)).toBeNull();
    expect(withinDistance('abcdefgh', 'abcdxxgh', 1)).toBeNull();
    expect(withinDistance('abcdefgh', 'abcdxxgh', 2)).toBe(2);
    expect(withinDistance('a', 'abcdef', 2)).toBeNull();
  });
});
