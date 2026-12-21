import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { doc, facets } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { DocumentForm } from './DocumentForm';

afterEach(() => vi.unstubAllGlobals());

const flagged = (id: number) => doc({ id, docNumber: `file-${id}`, needsMetadata: true });
const routes = (list = [flagged(1), flagged(2), flagged(3)]) => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  'GET /api/documents/needs-metadata': { json: list },
});
const mount = (document = flagged(1), onSkip = vi.fn()) => {
  renderWithProviders(
    <DocumentForm
      mode="edit"
      document={document}
      onDone={() => {}}
      onClose={() => {}}
      onSkip={onSkip}
      onOpenExisting={() => {}}
    />,
  );
  return onSkip;
};

describe('DocumentForm (documents that need details)', () => {
  it('says how many still need details and offers Skip and Save and next', async () => {
    fakeApi(routes());
    mount();
    expect(await screen.findByText('3 documents still need details.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save and next' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeInTheDocument();
  });

  it('calls onSkip when Skip is pressed, without saving', async () => {
    const fake = fakeApi(routes());
    const onSkip = mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(fake.calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('plain Save changes and no Skip on the last one', async () => {
    fakeApi(routes());
    mount(flagged(3));
    expect(await screen.findByText('3 documents still need details.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
  });

  it('shows nothing extra when only this document needs details', async () => {
    fakeApi(routes([flagged(1)]));
    mount();
    await screen.findByRole('option', { name: 'Luật' });
    expect(screen.queryByText(/still need details/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('a document that already has its details is a plain edit and asks nothing extra', async () => {
    const fake = fakeApi(routes());
    mount(doc({ id: 1 }));
    await screen.findByRole('option', { name: 'Luật' });
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
    expect(fake.calls.some((c) => c.url.pathname === '/api/documents/needs-metadata')).toBe(false);
  });
});

describe('DocumentForm (docked beside the PDF)', () => {
  const wide = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(min-width: 1024px)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));

  it('editing sits beside the PDF on a wide screen', async () => {
    wide();
    fakeApi(routes());
    mount();
    expect(await screen.findByRole('dialog', { name: 'Edit document' })).toHaveClass('is-docked');
  });

  it('uploading stays a centred modal', async () => {
    wide();
    fakeApi(routes());
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    expect(await screen.findByRole('dialog', { name: 'Upload document' })).not.toHaveClass(
      'is-docked',
    );
  });
});
