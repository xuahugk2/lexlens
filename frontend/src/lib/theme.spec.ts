import { describe, expect, it, vi } from 'vitest';
import { applyTheme, readStoredTheme, resolveTheme } from './theme';

describe('theme', () => {
  it('follows the system preference when nothing is stored', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it('prefers the stored choice over the system preference', () => {
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('reads a stored theme and ignores junk', () => {
    localStorage.setItem('lexlens-theme', 'dark');
    expect(readStoredTheme()).toBe('dark');
    localStorage.setItem('lexlens-theme', 'purple');
    expect(readStoredTheme()).toBeNull();
  });

  it('returns null when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStoredTheme()).toBeNull();
  });

  it('applies and stores the theme, and survives a storage failure', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('lexlens-theme')).toBe('dark');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => applyTheme('light')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
