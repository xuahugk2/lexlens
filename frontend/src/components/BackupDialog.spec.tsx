import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { renderWithProviders } from '../test-support/render';
import { BackupDialog } from './BackupDialog';

const DONE = {
  folder: 'D:\\Backups\\lexlens-backup-2026-12-22-183000',
  documents: 2,
  files: 2,
  bytes: 1_572_864,
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('BackupDialog', () => {
  it('sends the typed folder and then shows where the backup went and what it holds', async () => {
    const fake = fakeApi({ 'POST /api/backup': { status: 201, json: DONE } });
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'D:\\Backups');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    expect(await screen.findByText(DONE.folder)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent('2 documents, 2 PDFs, 1.5 MB');
    expect(fake.calls.find((c) => c.method === 'POST')?.body).toEqual({ folder: 'D:\\Backups' });
    expect(screen.getByRole('button', { name: 'Open folder' })).toBeInTheDocument();
  });

  it('remembers the folder for next time', async () => {
    fakeApi({ 'POST /api/backup': { status: 201, json: DONE } });
    const { unmount } = renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'D:\\Backups');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    await screen.findByText(DONE.folder);
    unmount();
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    expect(screen.getByLabelText('Save the backup in this folder')).toHaveValue('D:\\Backups');
  });

  it('does not call the server for an empty folder and says what to do', async () => {
    const fake = fakeApi({});
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    expect(screen.getByText('Type the folder to save the backup in.')).toBeInTheDocument();
    expect(fake.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('keeps the form and shows the server reason when the backup fails', async () => {
    fakeApi({
      'POST /api/backup': {
        status: 400,
        json: {
          statusCode: 400,
          code: 'BACKUP_FAILED',
          message: 'The folder "X:\\" does not exist.',
        },
      },
    });
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'X:\\');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    expect(await screen.findByText('The folder "X:\\" does not exist.')).toBeInTheDocument();
    expect(screen.getByLabelText('Save the backup in this folder')).toHaveValue('X:\\');
    expect(screen.getByRole('button', { name: 'Back up' })).toBeEnabled();
  });

  it('opens the finished backup in Explorer', async () => {
    const fake = fakeApi({
      'POST /api/backup': { status: 201, json: DONE },
      'POST /api/backup/reveal': { status: 204 },
    });
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'D:\\Backups');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open folder' }));
    await waitFor(() =>
      expect(fake.calls.some((c) => c.url.pathname === '/api/backup/reveal')).toBe(true),
    );
  });

  it('says so when Explorer cannot be opened', async () => {
    fakeApi({
      'POST /api/backup': { status: 201, json: DONE },
      'POST /api/backup/reveal': {
        status: 501,
        json: {
          statusCode: 501,
          code: 'REVEAL_UNSUPPORTED',
          message: 'Open folder works only on Windows.',
        },
      },
    });
    renderWithProviders(<BackupDialog onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'D:\\Backups');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open folder' }));
    expect(await screen.findByText('Open folder works only on Windows.')).toBeInTheDocument();
  });

  it('closes with Done', async () => {
    const onClose = vi.fn();
    fakeApi({ 'POST /api/backup': { status: 201, json: DONE } });
    renderWithProviders(<BackupDialog onClose={onClose} />);
    await userEvent.type(screen.getByLabelText('Save the backup in this folder'), 'D:\\Backups');
    await userEvent.click(screen.getByRole('button', { name: 'Back up' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalled();
  });
});
