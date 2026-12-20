import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { RescanDialog } from './RescanDialog';

afterEach(() => vi.unstubAllGlobals());

const reply = (over = {}) => ({
  added: [],
  alreadyIndexed: 0,
  skippedFolders: [],
  missingFiles: [],
  ...over,
});

describe('RescanDialog', () => {
  it('scans on open, then lists what it found', async () => {
    const fake = fakeApi({
      'POST /api/documents/rescan': {
        json: reply({
          added: [
            doc({ id: 11, docNumber: 'new-a' }),
            doc({ id: 12, docNumber: 'new-b' }),
            doc({ id: 13, docNumber: 'new-c' }),
          ],
          alreadyIndexed: 12,
          skippedFolders: ['random'],
          missingFiles: [doc({ id: 5, docNumber: '5/2020/QH14' })],
        }),
      },
    });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(screen.getByRole('dialog', { name: 'Rescan storage' })).toBeInTheDocument();
    expect(screen.getByText('Scanning storage…')).toBeInTheDocument();
    expect(await screen.findByText('3 documents added. 12 already indexed.')).toBeInTheDocument();
    expect(screen.getByText(/new-a/)).toBeInTheDocument();
    expect(screen.getByText(/Edit their details to clear "Needs metadata"/)).toBeInTheDocument();
    expect(screen.getByText('No document type for the folder: random')).toBeInTheDocument();
    expect(screen.getByText(/5\/2020\/QH14/)).toBeInTheDocument();
    expect(screen.getByText(/PDF is no longer on disk/)).toBeInTheDocument();
    expect(fake.calls.filter((c) => c.url.pathname === '/api/documents/rescan')).toHaveLength(1);
  });

  it('says plainly when nothing is new', async () => {
    fakeApi({ 'POST /api/documents/rescan': { json: reply({ alreadyIndexed: 12 }) } });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(
      await screen.findByText('No new files. 12 documents already indexed.'),
    ).toBeInTheDocument();
  });

  it('uses the singular for one document', async () => {
    fakeApi({
      'POST /api/documents/rescan': { json: reply({ added: [doc({ id: 1 })], alreadyIndexed: 1 }) },
    });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(await screen.findByText('1 document added. 1 already indexed.')).toBeInTheDocument();
  });

  it('shows the busy message when a rebuild is running', async () => {
    fakeApi({
      'POST /api/documents/rescan': {
        status: 409,
        json: {
          status: 409,
          code: 'INDEX_BUSY',
          message: 'A rebuild is running. Try again when it finishes.',
        },
      },
    });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(
      await screen.findByText('A rebuild is running. Try again when it finishes.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('offers Try again after a network error and scans again', async () => {
    let n = 0;
    fakeApi({
      'POST /api/documents/rescan': () =>
        ++n === 1 ? { networkError: true } : { json: reply({ alreadyIndexed: 2 }) },
    });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('No new files. 2 documents already indexed.'),
    ).toBeInTheDocument();
  });

  it('opens a listed document and closes', async () => {
    fakeApi({
      'POST /api/documents/rescan': {
        json: reply({ added: [doc({ id: 11, docNumber: 'new-a' })] }),
      },
    });
    const onOpenDocument = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(
      <RescanDialog onClose={onClose} onOpenDocument={onOpenDocument} onFillIn={() => {}} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: /new-a/ }));
    expect(onOpenDocument).toHaveBeenCalledWith(11);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('cannot be closed while scanning', async () => {
    fakeApi({ 'POST /api/documents/rescan': () => new Promise(() => {}) as never });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  });

  it('names files it could not read and says to scan again', async () => {
    fakeApi({
      'POST /api/documents/rescan': { json: reply({ skippedFiles: ['luat/half copied.pdf'] }) },
    });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    expect(await screen.findByText(/Could not read these files/)).toBeInTheDocument();
    expect(screen.getByText('luat/half copied.pdf')).toBeInTheDocument();
  });

  it('offers to fill in the new documents one by one, and closes first', async () => {
    fakeApi({
      'POST /api/documents/rescan': {
        json: reply({ added: [doc({ id: 11, docNumber: 'new-a' })], alreadyIndexed: 1 }),
      },
    });
    const onFillIn = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(
      <RescanDialog onClose={onClose} onOpenDocument={() => {}} onFillIn={onFillIn} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Fill in details' }));
    expect(onFillIn).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has no Fill in details button when nothing was added', async () => {
    fakeApi({ 'POST /api/documents/rescan': { json: reply({ alreadyIndexed: 3 }) } });
    renderWithProviders(
      <RescanDialog onClose={() => {}} onOpenDocument={() => {}} onFillIn={() => {}} />,
    );
    await screen.findByText(/No new files/);
    expect(screen.queryByRole('button', { name: 'Fill in details' })).not.toBeInTheDocument();
  });
});
