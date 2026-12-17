import { screen, waitFor, within } from '@testing-library/react';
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
  'GET /api/search': { json: searchResponse() },
  'GET /api/index/status': { json: IDLE },
  'GET /api/documents/:id': { json: doc() },
});

describe('App forms', () => {
  it('opens the upload form from the top bar and closes it with Cancel', async () => {
    fakeApi(routes());
    renderWithProviders(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Upload document' }));
    expect(screen.getByRole('dialog', { name: 'Upload document' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the edit form from the document panel', async () => {
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?doc=1&p=3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit document' }));
    expect(await screen.findByRole('dialog', { name: 'Edit document' })).toBeInTheDocument();
    expect(screen.getByLabelText('Document number')).toHaveValue('100/2015/QH13');
  });
});

describe('App delete', () => {
  it('closes the document panel after a confirmed delete', async () => {
    fakeApi({ ...routes(), 'DELETE /api/documents/:id': { status: 204 } });
    renderWithProviders(<App />, { route: '/?doc=1&p=3' });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete document' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete document' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(screen.queryByRole('complementary')).not.toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('App on a phone', () => {
  const phone = (matches: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matches && query.includes('max-width'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      onchange: null,
      dispatchEvent: () => false,
    }));

  it('makes the page behind the full-screen viewer inert and moves focus into the viewer', async () => {
    phone(true);
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?doc=1' });
    const panel = await screen.findByRole('complementary');
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    expect(document.querySelector('.top-bar')).toHaveAttribute('inert');
    expect(screen.getByRole('region', { name: 'Results' })).toHaveAttribute('inert');
    await waitFor(() => expect(panel).toHaveFocus());
  });

  it('keeps the page interactive beside the viewer on a wide screen', async () => {
    phone(false);
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?doc=1' });
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    expect(document.querySelector('.top-bar')).not.toHaveAttribute('inert');
  });

  it('returns focus to the row that opened the viewer', async () => {
    phone(true);
    fakeApi(routes());
    renderWithProviders(<App />, { route: '/?q=giet' });
    const row = await screen.findByRole('button', { name: /Điều 105/ });
    await userEvent.click(row);
    await userEvent.click(await screen.findByRole('button', { name: 'Close viewer' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Điều 105/ })).toHaveFocus());
  });
});
