import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { searchResponse, unitItem } from '../test-support/fixtures';
import { makeQueryClient } from '../test-support/render';
import { useSearch } from './useSearch';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function wrapperFor(client = makeQueryClient()) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useSearch', () => {
  it('flattens pages and loads the next page on demand', async () => {
    const fake = fakeApi({
      'GET /api/search': (req) => {
        const page = Number(req.url.searchParams.get('page'));
        const items = Array.from({ length: page === 1 ? 20 : 5 }, (_, i) =>
          unitItem(page * 100 + i),
        );
        return { json: searchResponse({ items, total: 25, page, totalDocuments: 1 }) };
      },
    });
    const { result } = renderHook(() => useSearch({ q: 'giet nguoi' }), { wrapper: wrapperFor() });
    await waitFor(() => expect(result.current.items).toHaveLength(20));
    expect(result.current.total).toBe(25);
    expect(result.current.hasNextPage).toBe(true);
    expect(result.current.highlightTerms).toEqual(['giet', 'nguoi']);
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(25));
    expect(result.current.hasNextPage).toBe(false);
    expect(fake.calls.map((c) => c.url.searchParams.get('page'))).toEqual(['1', '2']);
    expect(fake.calls[0].url.searchParams.get('q')).toBe('giet nguoi');
  });

  it('does not share cache between different queries', async () => {
    const fake = fakeApi({
      'GET /api/search': (req) => ({
        json: searchResponse({ items: [unitItem(req.url.searchParams.get('q') === 'a' ? 1 : 2)] }),
      }),
    });
    const client = makeQueryClient();
    const a = renderHook(() => useSearch({ q: 'a' }), { wrapper: wrapperFor(client) });
    const b = renderHook(() => useSearch({ q: 'b' }), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(a.result.current.items).toHaveLength(1));
    await waitFor(() => expect(b.result.current.items).toHaveLength(1));
    expect(a.result.current.items[0].unit?.label).toBe('Điều 1');
    expect(b.result.current.items[0].unit?.label).toBe('Điều 2');
    expect(fake.count('GET /api/search')).toBe(2);
  });

  it('retries INDEX_LOADING after 1 s and then succeeds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    fakeApi({
      'GET /api/search': () => {
        calls += 1;
        return calls === 1
          ? {
              status: 503,
              json: {
                statusCode: 503,
                error: 'Service Unavailable',
                code: 'INDEX_LOADING',
                message: 'loading',
              },
            }
          : { json: searchResponse() };
      },
    });
    const { result } = renderHook(() => useSearch({ q: 'x' }), { wrapper: wrapperFor() });
    await waitFor(() => expect(calls).toBe(1));
    expect(result.current.items).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1100);
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(calls).toBe(2);
  });

  it('does not retry other errors', async () => {
    const fake = fakeApi({
      'GET /api/search': {
        status: 400,
        json: { statusCode: 400, error: 'Bad Request', code: 'VALIDATION_FAILED', message: 'bad' },
      },
    });
    const { result } = renderHook(() => useSearch({ q: 'x' }), { wrapper: wrapperFor() });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(fake.count('GET /api/search')).toBe(1);
  });
});

describe('useSearch while documents are being indexed', () => {
  it('refetches every 1.5 s while a result is pending, then stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let status: 'pending' | 'done' = 'pending';
    const fake = fakeApi({
      'GET /api/search': () => ({
        json: searchResponse({
          items: [{ ...unitItem(1), document: { ...unitItem(1).document, indexStatus: status } }],
        }),
      }),
    });
    const { result } = renderHook(() => useSearch({ q: '' }), { wrapper: wrapperFor() });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    status = 'done';
    await vi.advanceTimersByTimeAsync(1600);
    await waitFor(() => expect(result.current.items[0].document.indexStatus).toBe('done'));
    const n = fake.count('GET /api/search');
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.count('GET /api/search')).toBe(n);
  });
});
