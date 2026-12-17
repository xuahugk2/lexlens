import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';

export function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

/** Renders with a fresh query client and an in-memory router at `route`. */
export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/',
    history,
    historyIndex,
    ...options
  }: { route?: string; history?: string[]; historyIndex?: number } & Omit<
    RenderOptions,
    'wrapper'
  > = {},
) {
  const client = makeQueryClient();
  const result = render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={history ?? [route]} initialIndex={historyIndex}>
          {children}
        </MemoryRouter>
      </QueryClientProvider>
    ),
    ...options,
  });
  return { ...result, client };
}
