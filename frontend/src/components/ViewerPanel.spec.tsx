import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { ViewerPanel } from './ViewerPanel';

afterEach(() => vi.unstubAllGlobals());

const noop = () => {};
const notFound = {
  status: 404,
  json: { statusCode: 404, error: 'Not Found', code: 'NOT_FOUND', message: 'Document not found.' },
};

describe('ViewerPanel', () => {
  it('shows both header rows, with dashes for missing values', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc({ signer: null, effectiveDate: null }) } });
    renderWithProviders(
      <ViewerPanel
        docId={1}
        page={52}
        onClose={noop}
        onGone={noop}
        onEdit={noop}
        onDelete={noop}
      />,
    );
    expect(await screen.findByRole('heading', { name: 'Bộ luật Hình sự' })).toBeInTheDocument();
    expect(screen.getByText('100/2015/QH13')).toBeInTheDocument();
    expect(screen.getByText('Quốc hội')).toBeInTheDocument();
    expect(screen.getByText('27-11-2015')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText(/page 52/i)).toBeInTheDocument();
  });

  it('shows why a failed document cannot be searched', async () => {
    fakeApi({
      'GET /api/documents/:id': {
        json: doc({ indexStatus: 'failed', indexError: 'The PDF is corrupt and cannot be read.' }),
      },
    });
    renderWithProviders(
      <ViewerPanel docId={1} onClose={noop} onGone={noop} onEdit={noop} onDelete={noop} />,
    );
    expect(await screen.findByText('Failed')).toHaveAttribute(
      'title',
      'The PDF is corrupt and cannot be read.',
    );
  });

  it('closes itself and refreshes the lists when the document no longer exists', async () => {
    fakeApi({ 'GET /api/documents/:id': notFound });
    const onClose = vi.fn();
    const onGone = vi.fn();
    const { client } = renderWithProviders(
      <ViewerPanel docId={99999} onClose={onClose} onGone={onGone} onEdit={noop} onDelete={noop} />,
    );
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await waitFor(() => expect(onGone).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['search'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['facets'] });
  });

  it('shows a retry for other errors', async () => {
    let fail = true;
    fakeApi({ 'GET /api/documents/:id': () => (fail ? { networkError: true } : { json: doc() }) });
    renderWithProviders(
      <ViewerPanel docId={1} onClose={noop} onGone={noop} onEdit={noop} onDelete={noop} />,
    );
    expect(
      await screen.findByText('Cannot reach the server. Check that LexLens is running.'),
    ).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Bộ luật Hình sự' })).toBeInTheDocument();
  });

  it('renders nothing without a document id', () => {
    fakeApi({});
    const { container } = renderWithProviders(
      <ViewerPanel docId={undefined} onClose={noop} onGone={noop} onEdit={noop} onDelete={noop} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('hands the loaded document to Edit and Delete, and closes on request', async () => {
    const loaded = doc();
    fakeApi({ 'GET /api/documents/:id': { json: loaded } });
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(
      <ViewerPanel docId={1} onClose={onClose} onGone={noop} onEdit={onEdit} onDelete={onDelete} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Edit document' }));
    expect(onEdit).toHaveBeenCalledWith(loaded);
    await userEvent.click(screen.getByRole('button', { name: 'Delete document' }));
    expect(onDelete).toHaveBeenCalledWith(loaded);
    await userEvent.click(screen.getByRole('button', { name: 'Close viewer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
