import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc } from '../test-support/fixtures';
import { makeQueryClient } from '../test-support/render';
import { useDocument } from './useDocument';
import { useHealth } from './useHealth';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={makeQueryClient()}>{children}</QueryClientProvider>
);

describe('useHealth', () => {
  it('keeps polling every second until the index is ready', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let ready = false;
    const fake = fakeApi({
      'GET /api/health': () => ({
        json: { status: 'ok', indexReady: ready, maxUploadBytes: 52428800 },
      }),
    });
    const { result } = renderHook(() => useHealth(), { wrapper });
    await waitFor(() => expect(result.current.data?.indexReady).toBe(false));
    await vi.advanceTimersByTimeAsync(1000);
    await waitFor(() => expect(fake.count('GET /api/health')).toBe(2));
    ready = true;
    await vi.advanceTimersByTimeAsync(1000);
    await waitFor(() => expect(result.current.data?.indexReady).toBe(true));
    const n = fake.count('GET /api/health');
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.count('GET /api/health')).toBe(n);
  });
});

describe('useDocument', () => {
  it('does not fetch without an id', async () => {
    const fake = fakeApi({});
    renderHook(() => useDocument(undefined), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(fake.calls).toHaveLength(0);
  });
});

describe('useDocument while indexing', () => {
  it('refetches every 1.5 s while the document is pending, then stops', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let status: 'pending' | 'done' = 'pending';
    const fake = fakeApi({
      'GET /api/documents/:id': () => ({ json: doc({ indexStatus: status }) }),
    });
    const { result } = renderHook(() => useDocument(1), { wrapper });
    await waitFor(() => expect(result.current.data?.indexStatus).toBe('pending'));
    status = 'done';
    await vi.advanceTimersByTimeAsync(1600);
    await waitFor(() => expect(result.current.data?.indexStatus).toBe('done'));
    const n = fake.count('GET /api/documents/:id');
    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.count('GET /api/documents/:id')).toBe(n);
  });
});
