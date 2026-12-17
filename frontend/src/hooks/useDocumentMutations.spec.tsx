import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc } from '../test-support/fixtures';
import { makeQueryClient } from '../test-support/render';
import { useDocumentMutations } from './useDocumentMutations';

afterEach(() => vi.unstubAllGlobals());

describe('useDocumentMutations', () => {
  it('finishes without waiting for the lists to refetch', async () => {
    fakeApi({ 'DELETE /api/documents/:id': { status: 204 } });
    const client = makeQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    // an active search query whose refetch never settles, like INDEX_LOADING retrying at startup
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: ['search'], queryFn: () => new Promise(() => {}) });
        return useDocumentMutations();
      },
      { wrapper },
    );
    const outcome = await Promise.race([
      result.current.remove.mutateAsync(1).then(() => 'done'),
      new Promise((r) => setTimeout(() => r('hung'), 500)),
    ]);
    expect(outcome).toBe('done');
    void doc;
    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
  });
});
