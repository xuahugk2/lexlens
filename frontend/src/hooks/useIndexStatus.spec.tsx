import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { makeQueryClient } from '../test-support/render';
import { useIndexStatus } from './useIndexStatus';

function setup() {
  const client = makeQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useIndexStatus', () => {
  it('polls every 1.5 s while documents are pending, stops when idle and refetches data once', async () => {
    let pending = 1;
    const fake = fakeApi({
      'GET /api/index/status': () => ({ json: { pending, rebuilding: false } }),
    });
    const { client, wrapper } = setup();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    renderHook(() => useIndexStatus(), { wrapper });
    await waitFor(() => expect(fake.count('GET /api/index/status')).toBe(1));

    await vi.advanceTimersByTimeAsync(1500);
    await waitFor(() => expect(fake.count('GET /api/index/status')).toBe(2));

    pending = 0;
    await vi.advanceTimersByTimeAsync(1500);
    await waitFor(() => expect(fake.count('GET /api/index/status')).toBe(3));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['search'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['facets'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['document'] });
    const searchCalls = invalidate.mock.calls.filter(
      (c) => JSON.stringify(c[0]) === '{"queryKey":["search"]}',
    );
    expect(searchCalls).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(5000);
    expect(fake.count('GET /api/index/status')).toBe(3);
  });

  it('keeps polling while a rebuild runs', async () => {
    const fake = fakeApi({ 'GET /api/index/status': { json: { pending: 0, rebuilding: true } } });
    const { wrapper } = setup();
    renderHook(() => useIndexStatus(), { wrapper });
    await waitFor(() => expect(fake.count('GET /api/index/status')).toBe(1));
    await vi.advanceTimersByTimeAsync(3100);
    await waitFor(() => expect(fake.count('GET /api/index/status')).toBeGreaterThanOrEqual(3));
  });
});
