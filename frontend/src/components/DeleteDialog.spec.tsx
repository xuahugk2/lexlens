import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { DeleteDialog } from './DeleteDialog';

afterEach(() => vi.unstubAllGlobals());

const document7 = doc({ id: 7, docNumber: '71/2026/NĐ-CP' });
const mount = (onClose = vi.fn(), onDeleted = vi.fn()) => {
  renderWithProviders(
    <DeleteDialog document={document7} onClose={onClose} onDeleted={onDeleted} />,
  );
  return { onClose, onDeleted };
};

describe('DeleteDialog', () => {
  it('names the document, warns, and starts with focus on Cancel', () => {
    fakeApi({});
    mount();
    expect(screen.getByRole('dialog', { name: 'Delete document' })).toBeInTheDocument();
    expect(screen.getByText(/Delete 71\/2026\/NĐ-CP\?/)).toBeInTheDocument();
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('does not call the API when cancelled', async () => {
    const fake = fakeApi({});
    const { onClose } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(fake.calls).toHaveLength(0);
  });

  it('deletes and reports it', async () => {
    const fake = fakeApi({ 'DELETE /api/documents/:id': { status: 204 } });
    const { onDeleted } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fake.calls[0].url.pathname).toBe('/api/documents/7');
    expect(fake.calls[0].method).toBe('DELETE');
  });

  it('treats a document that is already gone as deleted', async () => {
    fakeApi({
      'DELETE /api/documents/:id': {
        status: 404,
        json: {
          statusCode: 404,
          error: 'Not Found',
          code: 'NOT_FOUND',
          message: 'Document not found.',
        },
      },
    });
    const { onDeleted } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  });

  it('keeps the dialog open and shows other errors', async () => {
    fakeApi({
      'DELETE /api/documents/:id': {
        status: 500,
        json: {
          statusCode: 500,
          error: 'Internal Server Error',
          message: 'The document could not be deleted.',
        },
      },
    });
    const { onDeleted } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    expect(await screen.findByText('The document could not be deleted.')).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Delete document' })).toBeEnabled();
  });

  it('disables the confirm button while the request runs', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const fake = fakeApi({
      'DELETE /api/documents/:id': async () => {
        await gate;
        return { status: 204 };
      },
    });
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Delete document' })).toBeDisabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    release();
    await waitFor(() => expect(fake.count('DELETE /api/documents/:id')).toBe(1));
  });

  it('cannot be dismissed while the request runs', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    fakeApi({
      'DELETE /api/documents/:id': async () => {
        await gate;
        return { status: 204 };
      },
    });
    const { onClose } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
    screen
      .getByRole('dialog', { name: 'Delete document' })
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    release();
  });
});
