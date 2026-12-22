import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { IDLE } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { StorageMenu } from './StorageMenu';

afterEach(() => vi.unstubAllGlobals());

describe('StorageMenu', () => {
  it('asks before rebuilding, then starts the rebuild', async () => {
    const fake = fakeApi({
      'POST /api/index/rebuild': { status: 202, json: { pending: 3, rebuilding: true } },
      'GET /api/index/status': { json: IDLE },
    });
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    const dialog = screen.getByRole('dialog', { name: 'Rebuild search index' });
    expect(dialog).toHaveTextContent('re-reads every PDF');
    expect(fake.calls.some((c) => c.url.pathname === '/api/index/rebuild')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    await waitFor(() =>
      expect(
        fake.calls.some((c) => c.url.pathname === '/api/index/rebuild' && c.method === 'POST'),
      ).toBe(true),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens the Back up dialog from the menu', async () => {
    fakeApi({});
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: 'Back up…' }));
    expect(screen.getByRole('dialog', { name: 'Back up' })).toBeInTheDocument();
  });

  it('does nothing when cancelled', async () => {
    const fake = fakeApi({});
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fake.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('keeps the dialog open with the reason when a rebuild is already running', async () => {
    fakeApi({
      'POST /api/index/rebuild': {
        status: 409,
        json: { status: 409, code: 'INDEX_BUSY', message: 'A rebuild is already running.' },
      },
    });
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    expect(await screen.findByText('A rebuild is already running.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows the app version as plain text under the actions', async () => {
    fakeApi({
      'GET /api/health': {
        json: { status: 'ok', indexReady: true, maxUploadBytes: 1, version: '0.6.1' },
      },
    });
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    const line = await screen.findByText('Version 0.6.1');
    expect(line.closest('button')).toBeNull();
  });

  it('leaves the version out when the server cannot be reached', async () => {
    fakeApi({ 'GET /api/health': { networkError: true } });
    renderWithProviders(<StorageMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Rebuild search index' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/^Version /)).not.toBeInTheDocument());
  });
});
