import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePageTexts } from './usePageTexts';
import { fakePdf } from '../test-support/fake-pdf';

const page = (s: string) => [{ str: s, x: 0, y: 0, width: 5, height: 10 }];

describe('usePageTexts', () => {
  it('reads every page in order and finishes', async () => {
    const pdf = fakePdf([page('một'), page('hai'), page('ba'), page('bốn'), page('năm')]);
    const { result } = renderHook(() => usePageTexts(pdf));
    await waitFor(() => expect(result.current.done).toBe(true));
    expect(result.current.pages).toEqual(['một', 'hai', 'ba', 'bốn', 'năm']);
    expect(pdf.calls.itemReads).toEqual([1, 2, 3, 4, 5]);
  });

  it('treats an unreadable page as empty and goes on', async () => {
    const pdf = fakePdf([page('a'), page('b'), page('c')], [2]);
    const { result } = renderHook(() => usePageTexts(pdf));
    await waitFor(() => expect(result.current.done).toBe(true));
    expect(result.current.pages).toEqual(['a', '', 'c']);
  });

  it('stops reading after unmount', async () => {
    const pdf = fakePdf(Array.from({ length: 50 }, (_, i) => page(`p${i}`)));
    const { unmount } = renderHook(() => usePageTexts(pdf));
    await waitFor(() => expect(pdf.calls.itemReads.length).toBeGreaterThan(0));
    unmount();
    const seen = pdf.calls.itemReads.length;
    await new Promise((r) => setTimeout(r, 50));
    expect(pdf.calls.itemReads.length).toBeLessThanOrEqual(seen + 1);
    expect(pdf.calls.itemReads.length).toBeLessThan(50);
  });

  it('has nothing without a source', () => {
    const { result } = renderHook(() => usePageTexts(null));
    expect(result.current).toEqual({ pages: [], items: [], done: false });
  });
});
