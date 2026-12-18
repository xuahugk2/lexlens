import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeApi } from './test-support/fake-api';
import { doc, facets, IDLE, searchResponse } from './test-support/fixtures';
import { renderWithProviders } from './test-support/render';

afterEach(() => vi.unstubAllGlobals());

const routes = () => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  'GET /api/search': { json: searchResponse({ highlightTerms: ['giet'] }) },
  'GET /api/index/status': { json: IDLE },
  'GET /api/documents/:id': { json: doc() },
});

// the default fake PDF (test-support/setup.ts) has "giết" on pages 2 and 3

describe('App viewer', () => {
  it('opens on the page in the URL with the search words of the query', async () => {
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?q=giet&doc=1&p=3' });
    expect(await screen.findByText('Match 2 of 2')).toBeInTheDocument();
  });

  it('keeps the viewer without a counter when there is no query', async () => {
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?doc=1&p=2' });
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    expect(screen.queryByText(/Match \d/)).not.toBeInTheDocument();
  });

  it('moves between matches with Next and closes with Escape', async () => {
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?q=giet&doc=1&p=2' });
    expect(await screen.findByText('Match 1 of 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(await screen.findByText('Match 2 of 2')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('closes only the type menu when Escape is pressed with it open', async () => {
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?q=giet&doc=1&p=2' });
    await screen.findByText('Match 1 of 2');
    await userEvent.click(screen.getByRole('button', { name: /Type/ }));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
