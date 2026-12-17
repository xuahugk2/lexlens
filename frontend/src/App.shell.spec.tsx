import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeApi } from './test-support/fake-api';
import { facets, IDLE, searchResponse } from './test-support/fixtures';
import { renderWithProviders } from './test-support/render';

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{loc.search}</output>;
}
const mount = (route: string) =>
  renderWithProviders(
    <>
      <App />
      <Where />
    </>,
    { route },
  );
const health = (indexReady = true) => ({
  json: { status: 'ok', indexReady, maxUploadBytes: 52428800 },
});

afterEach(() => vi.unstubAllGlobals());

describe('App shell', () => {
  it('restores the search box and the type filter from the URL', async () => {
    fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/?q=abc&typeId=2');
    expect(screen.getByRole('searchbox', { name: 'Search documents' })).toHaveValue('abc');
    expect(await screen.findByRole('button', { name: /Nghị định/ })).toBeInTheDocument();
  });

  it('writes the typed query to the URL', async () => {
    fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search documents' }), 'giet nguoi');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?q=giet+nguoi'));
  });

  it('survives a hostile URL', async () => {
    fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/?typeId=zzz&doc=abc&p=-3');
    expect(await screen.findByRole('button', { name: 'Type' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear type filter' })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('says the index is loading until the server reports it ready', async () => {
    let ready = false;
    fakeApi({
      'GET /api/health': () => health(ready),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/');
    expect(await screen.findByText('Search index is loading')).toBeInTheDocument();
    ready = true;
    await waitFor(
      () => expect(screen.queryByText('Search index is loading')).not.toBeInTheDocument(),
      {
        timeout: 3000,
      },
    );
  });

  it('tells the user when the server cannot be reached', async () => {
    fakeApi({
      'GET /api/health': { networkError: true },
      'GET /api/facets': { networkError: true },
      'GET /api/search': { networkError: true },
      'GET /api/index/status': { networkError: true },
    });
    mount('/');
    expect(
      await screen.findAllByText('Cannot reach the server. Check that LexLens is running.'),
    ).not.toHaveLength(0);
  });
});
