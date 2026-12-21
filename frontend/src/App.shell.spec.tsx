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

  it('keeps filters and sort in the URL and sends them to the API', async () => {
    const { calls } = fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/?q=abc&status=upcoming&issuingBody=Qu%E1%BB%91c+h%E1%BB%99i');
    expect(await screen.findByRole('button', { name: /Upcoming/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Sort: Relevance/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Newest issued' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('sort=issued_desc'));
    expect(screen.getByTestId('where')).toHaveTextContent('status=upcoming');
    await userEvent.click(screen.getByRole('button', { name: 'Clear status filter' }));
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('status='));
    const sent = calls
      .filter((c) => c.url.pathname === '/api/search')
      .map((c) => c.url.searchParams);
    expect(sent[0].get('status')).toBe('upcoming');
    expect(sent[0].get('issuingBody')).toBe('Quốc hội');
    expect(sent.some((p) => p.get('sort') === 'issued_desc')).toBe(true);
  });

  it('searches Article titles only when asked, and keeps that in the URL', async () => {
    const { calls } = fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: IDLE },
    });
    mount('/?q=giet');
    await userEvent.click(await screen.findByRole('button', { name: 'Search in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Article titles' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('in=titles'));
    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.url.pathname === '/api/search' && c.url.searchParams.get('scope') === 'titles',
        ),
      ).toBe(true),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Search in everything' }));
    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('in='));
  });

  it('shows a banner while the index rebuilds and has a Rescan storage button', async () => {
    fakeApi({
      'GET /api/health': health(),
      'GET /api/facets': { json: facets() },
      'GET /api/search': { json: searchResponse() },
      'GET /api/index/status': { json: { pending: 2, rebuilding: true } },
    });
    mount('/');
    expect(await screen.findByText('Rebuilding search index…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rescan storage' })).toBeInTheDocument();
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
