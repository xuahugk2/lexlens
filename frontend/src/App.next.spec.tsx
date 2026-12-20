import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeApi } from './test-support/fake-api';
import { doc, facets, IDLE, searchResponse } from './test-support/fixtures';
import { renderWithProviders } from './test-support/render';

afterEach(() => vi.unstubAllGlobals());

const flagged = (id: number) => doc({ id, docNumber: `file-${id}`, needsMetadata: true });
const routes = (list: () => ReturnType<typeof flagged>[]) => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  'GET /api/search': { json: searchResponse() },
  'GET /api/index/status': { json: IDLE },
  'GET /api/documents/needs-metadata': () => ({ json: list() }),
  'GET /api/documents/:id': (req: { url: URL }) => ({
    json: flagged(Number(req.url.pathname.split('/').pop())),
  }),
  'PATCH /api/documents/:id': (req: { url: URL }) => ({
    json: doc({ id: Number(req.url.pathname.split('/').pop()), needsMetadata: false }),
  }),
});

async function openEdit(id: number) {
  renderWithProviders(<App />, { route: `/?doc=${id}` });
  await userEvent.click(await screen.findByRole('button', { name: 'Edit document' }));
  return screen.findByRole('dialog', { name: 'Edit document' });
}

describe('App: filling in documents one after another', () => {
  it('after saving, opens the next document that needs details and shows its PDF', async () => {
    let pending = [flagged(1), flagged(2), flagged(3)];
    const fake = fakeApi(routes(() => pending));
    await openEdit(1);
    await userEvent.type(await screen.findByLabelText('Summary'), ' sửa');
    pending = [flagged(2), flagged(3)];
    await userEvent.click(screen.getByRole('button', { name: 'Save and next' }));
    await waitFor(() => expect(screen.getByLabelText('Document number')).toHaveValue('file-2'));
    expect(screen.getByRole('dialog', { name: 'Edit document' })).toBeInTheDocument();
    expect(fake.calls.filter((c) => c.url.pathname === '/api/documents/2').length).toBeGreaterThan(
      0,
    );
  });

  it('closes the form after saving the last one', async () => {
    let pending = [flagged(1)];
    fakeApi(routes(() => pending));
    await openEdit(1);
    await userEvent.type(await screen.findByLabelText('Summary'), ' sửa');
    pending = [];
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Skip opens the next one without saving, and Cancel ends the chain', async () => {
    const fake = fakeApi(routes(() => [flagged(1), flagged(2), flagged(3)]));
    await openEdit(1);
    await userEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.getByLabelText('Document number')).toHaveValue('file-2'));
    expect(fake.calls.some((c) => c.method === 'PATCH')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never goes back to a document that was skipped', async () => {
    fakeApi(routes(() => [flagged(1), flagged(2)]));
    await openEdit(2);
    expect(await screen.findByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
  });
});
