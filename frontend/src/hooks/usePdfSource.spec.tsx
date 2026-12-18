import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePdfSource } from './usePdfSource';
import { fakePdf } from '../test-support/fake-pdf';
import { PdfLoadError, type PdfSource } from '../lib/pdf/types';

const item = { str: 'a', x: 0, y: 0, width: 5, height: 10 };

describe('usePdfSource', () => {
  it('loads the file of the document', async () => {
    const urls: string[] = [];
    const pdf = fakePdf([[item]]);
    const open = async (u: string) => (urls.push(u), pdf);
    const { result } = renderHook(() => usePdfSource(7, open));
    await waitFor(() => expect(result.current.source).toBe(pdf));
    expect(urls).toEqual(['/api/documents/7/file']);
  });

  it('never shows a late result of the previous document and destroys the old source', async () => {
    const first = fakePdf([[item]]);
    const second = fakePdf([[item], [item]]);
    let release!: (s: PdfSource) => void;
    const open = (u: string) =>
      u.includes('/1/') ? new Promise<PdfSource>((r) => (release = r)) : Promise.resolve(second);
    const { result, rerender } = renderHook(({ id }) => usePdfSource(id, open), {
      initialProps: { id: 1 },
    });
    rerender({ id: 2 });
    await waitFor(() => expect(result.current.source).toBe(second));
    release(first);
    await waitFor(() => expect(first.calls.destroyed).toBe(true));
    expect(result.current.source).toBe(second);
  });

  it('destroys the source on unmount', async () => {
    const pdf = fakePdf([[item]]);
    const { result, unmount } = renderHook(() => usePdfSource(1, async () => pdf));
    await waitFor(() => expect(result.current.source).toBe(pdf));
    unmount();
    expect(pdf.calls.destroyed).toBe(true);
  });

  it('surfaces the load error reason', async () => {
    const { result } = renderHook(() =>
      usePdfSource(1, async () => {
        throw new PdfLoadError('missing');
      }),
    );
    await waitFor(() => expect(result.current.error?.reason).toBe('missing'));
  });

  it('loads nothing without an id', () => {
    const { result } = renderHook(() => usePdfSource(undefined, async () => fakePdf([])));
    expect(result.current.loading).toBe(false);
    expect(result.current.source).toBeNull();
  });
});
