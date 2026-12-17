import { describe, expect, it } from 'vitest';
import { displayToIso, isoToDisplay } from './dates';

describe('dates', () => {
  it('formats an ISO date as DD-MM-YYYY', () => {
    expect(isoToDisplay('2026-03-07')).toBe('07-03-2026');
  });
  it('returns unrecognised input unchanged', () => {
    expect(isoToDisplay('soon')).toBe('soon');
    expect(isoToDisplay('')).toBe('');
  });
  it('parses DD-MM-YYYY and tolerant separators', () => {
    expect(displayToIso('07-03-2026')).toBe('2026-03-07');
    expect(displayToIso('7/3/2026')).toBe('2026-03-07');
    expect(displayToIso(' 07.03.2026 ')).toBe('2026-03-07');
  });
  it('rejects impossible and malformed dates', () => {
    expect(displayToIso('31-02-2026')).toBeNull();
    expect(displayToIso('2026-03-07')).toBeNull();
    expect(displayToIso('garbage')).toBeNull();
    expect(displayToIso('')).toBeNull();
    expect(displayToIso('00-01-2026')).toBeNull();
  });
  it('accepts 29 February only in a leap year', () => {
    expect(displayToIso('29-02-2024')).toBe('2024-02-29');
    expect(displayToIso('29-02-2026')).toBeNull();
  });
});
