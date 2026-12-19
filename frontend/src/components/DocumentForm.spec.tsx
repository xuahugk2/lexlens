import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, type FakeHandler } from '../test-support/fake-api';
import { doc, facets } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { DocumentForm } from './DocumentForm';

afterEach(() => vi.unstubAllGlobals());

const health = (maxUploadBytes = 52428800) => ({
  json: { status: 'ok', indexReady: true, maxUploadBytes },
});
const base = (extra: Record<string, FakeHandler> = {}, max?: number) => ({
  'GET /api/health': health(max),
  'GET /api/facets': { json: facets() },
  ...extra,
});
const apiError = (status: number, code: string, message: string, details?: unknown) => ({
  status,
  json: { statusCode: status, error: 'Error', code, message, details },
});
const pdf = () => new File(['%PDF-1.4 test'], 'luat.pdf', { type: 'application/pdf' });

async function ready() {
  await screen.findByRole('option', { name: 'Luật' });
  await waitFor(() => expect(screen.getByLabelText('PDF file')).toBeInTheDocument());
}
async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText('PDF file'), pdf());
  await user.selectOptions(screen.getByLabelText('Document type'), 'Luật');
  await user.type(screen.getByLabelText('Document number'), '12/2026/QH15');
  await user.type(screen.getByLabelText('Issuing body'), 'Quốc hội');
  await user.type(screen.getByLabelText('Issued date'), '07-03-2026');
  await user.type(screen.getByLabelText('Summary'), 'Luật thử nghiệm');
}
const uploadButton = () => screen.getAllByRole('button', { name: 'Upload document' }).at(-1)!;

describe('DocumentForm (upload)', () => {
  it('shows a message under each required field and sends nothing', async () => {
    const fake = fakeApi(base());
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await user.click(uploadButton());
    expect(screen.getByText('Choose a PDF file.')).toBeInTheDocument();
    expect(screen.getByText('Choose a document type.')).toBeInTheDocument();
    expect(screen.getByText('Enter the document number.')).toBeInTheDocument();
    expect(screen.getByText('Enter the issuing body.')).toBeInTheDocument();
    expect(screen.getByText('Enter the issued date (DD-MM-YYYY).')).toBeInTheDocument();
    expect(screen.getByText('Enter a summary.')).toBeInTheDocument();
    expect(fake.count('POST /api/documents')).toBe(0);
  });

  it('rejects a file that is not a PDF under the drop area', async () => {
    fakeApi(base());
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    const input = screen.getByLabelText('PDF file');
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    });
    await userEvent.click(uploadButton());
    expect(screen.getByText('Only PDF files are accepted.')).toBeInTheDocument();
  });

  it('rejects a file over the server limit before sending it', async () => {
    const fake = fakeApi(base({}, 5));
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    expect(screen.getByText(/This file is over/)).toBeInTheDocument();
    expect(fake.count('POST /api/documents')).toBe(0);
  });

  it('rejects an impossible date', async () => {
    fakeApi(base());
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    const date = screen.getByLabelText('Issued date');
    await user.clear(date);
    await user.type(date, '31-02-2026');
    await user.click(uploadButton());
    expect(screen.getByText('Use a real date in DD-MM-YYYY.')).toBeInTheDocument();
  });

  it('posts multipart with an ISO date and reports the new document', async () => {
    const created = doc({ id: 5, docNumber: '12/2026/QH15', indexStatus: 'pending' });
    const fake = fakeApi(base({ 'POST /api/documents': { status: 201, json: created } }));
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={onDone} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(created));
    const form = fake.calls.find((c) => c.method === 'POST' && c.url.pathname === '/api/documents')!
      .body as FormData;
    expect(form.get('issuedDate')).toBe('2026-03-07');
    expect(form.get('docNumber')).toBe('12/2026/QH15');
    expect(form.get('typeId')).toBe('1');
    expect(form.has('effectiveDate')).toBe(false);
  });

  it('keeps the dialog and the typed values on DUPLICATE_FILE and links to the existing document', async () => {
    fakeApi(
      base({
        'POST /api/documents': apiError(409, 'DUPLICATE_FILE', 'dup', { existingDocumentId: 3 }),
        'GET /api/documents/:id': { json: doc({ id: 3, docNumber: '12/2026/QH15' }) },
      }),
    );
    const onOpenExisting = vi.fn();
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm
        mode="upload"
        onDone={onDone}
        onClose={() => {}}
        onOpenExisting={onOpenExisting}
      />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    expect(
      await screen.findByText(/This PDF is already stored as 12\/2026\/QH15/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Summary')).toHaveValue('Luật thử nghiệm');
    expect(onDone).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Open existing document' }));
    expect(onOpenExisting).toHaveBeenCalledWith(3);
  });

  it('shows a FILE_TOO_LARGE answer under the drop area', async () => {
    fakeApi(
      base({
        'POST /api/documents': apiError(
          413,
          'FILE_TOO_LARGE',
          'The file is larger than the 50 MB limit.',
        ),
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    expect(await screen.findByText('The file is larger than the 50 MB limit.')).toBeInTheDocument();
  });

  it('shows server validation messages beside their fields', async () => {
    fakeApi(
      base({
        'POST /api/documents': apiError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
          {
            field: 'docNumber',
            message: 'docNumber must be shorter than or equal to 100 characters',
          },
        ]),
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    const field = screen.getByLabelText('Document number');
    await waitFor(() => expect(field).toHaveAccessibleDescription(/shorter than or equal to 100/));
  });

  it('links to the existing document on DUPLICATE_NUMBER', async () => {
    fakeApi(
      base({
        'POST /api/documents': apiError(409, 'DUPLICATE_NUMBER', 'exists', {
          existingDocumentId: 8,
        }),
        'GET /api/documents/:id': { json: doc({ id: 8 }) },
      }),
    );
    const onOpenExisting = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm
        mode="upload"
        onDone={() => {}}
        onClose={() => {}}
        onOpenExisting={onOpenExisting}
      />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    const field = await screen.findByLabelText('Document number');
    await waitFor(() => expect(field).toHaveAccessibleDescription(/already exists/));
    await user.click(screen.getByRole('button', { name: 'Open existing document' }));
    expect(onOpenExisting).toHaveBeenCalledWith(8);
  });

  it('keeps everything when the server cannot be reached', async () => {
    fakeApi(base({ 'POST /api/documents': { networkError: true } }));
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    expect(
      await screen.findByText('Cannot reach the server. Check that LexLens is running.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Summary')).toHaveValue('Luật thử nghiệm');
    expect(uploadButton()).toBeEnabled();
  });

  it('disables the button while the request runs, so it cannot be sent twice', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const fake = fakeApi(
      base({
        'POST /api/documents': async () => {
          await gate;
          return { status: 201, json: doc({ id: 9 }) };
        },
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={() => {}} />,
    );
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    await waitFor(() => expect(uploadButton()).toBeDisabled());
    await user.click(uploadButton());
    release();
    await waitFor(() => expect(fake.count('POST /api/documents')).toBe(1));
  });
});

describe('DocumentForm (edit)', () => {
  it('prefills the fields with dates as DD-MM-YYYY and sends only what changed', async () => {
    const existing = doc();
    const updated = doc({ summary: 'Bộ luật Hình sự (sửa đổi)' });
    const fake = fakeApi(base({ 'PATCH /api/documents/:id': { json: updated } }));
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm
        mode="edit"
        document={existing}
        onDone={onDone}
        onClose={() => {}}
        onOpenExisting={() => {}}
      />,
    );
    await screen.findByRole('option', { name: 'Luật' });
    expect(screen.getByLabelText('Issued date')).toHaveValue('27-11-2015');
    expect(screen.getByLabelText('Effective date')).toHaveValue('01-07-2016');
    expect(screen.queryByLabelText('PDF file')).not.toBeInTheDocument();
    const summary = screen.getByLabelText('Summary');
    await user.clear(summary);
    await user.type(summary, 'Bộ luật Hình sự (sửa đổi)');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(updated));
    expect(fake.calls.find((c) => c.method === 'PATCH')!.body).toEqual({
      summary: 'Bộ luật Hình sự (sửa đổi)',
    });
  });

  it('closes without a request when nothing changed', async () => {
    const fake = fakeApi(base());
    const onClose = vi.fn();
    renderWithProviders(
      <DocumentForm
        mode="edit"
        document={doc()}
        onDone={() => {}}
        onClose={onClose}
        onOpenExisting={() => {}}
      />,
    );
    await screen.findByRole('option', { name: 'Luật' });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onClose).toHaveBeenCalled();
    expect(fake.count('PATCH /api/documents/:id')).toBe(0);
  });

  it('clears the effective date by sending null', async () => {
    const fake = fakeApi(
      base({ 'PATCH /api/documents/:id': { json: doc({ effectiveDate: null }) } }),
    );
    const user = userEvent.setup();
    renderWithProviders(
      <DocumentForm
        mode="edit"
        document={doc()}
        onDone={() => {}}
        onClose={() => {}}
        onOpenExisting={() => {}}
      />,
    );
    await screen.findByRole('option', { name: 'Luật' });
    await user.clear(screen.getByLabelText('Effective date'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fake.count('PATCH /api/documents/:id')).toBe(1));
    expect(fake.calls.find((c) => c.method === 'PATCH')!.body).toEqual({ effectiveDate: null });
  });
});

describe('DocumentForm (file choice and closing)', () => {
  const mountUpload = (onClose = vi.fn()) => {
    renderWithProviders(
      <DocumentForm mode="upload" onDone={() => {}} onClose={onClose} onOpenExisting={() => {}} />,
    );
    return onClose;
  };

  it('shows the file that is chosen and sends the file that was last dropped', async () => {
    const fake = fakeApi(base({ 'POST /api/documents': { status: 201, json: doc({ id: 5 }) } }));
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(
      screen.getByLabelText('PDF file'),
      new File(['%PDF-1.4 a'], 'a.pdf', { type: 'application/pdf' }),
    );
    expect(screen.getByTestId('drop-area')).toHaveTextContent('a.pdf');
    const b = new File(['%PDF-1.4 b'], 'b.pdf', { type: 'application/pdf' });
    fireEvent.drop(screen.getByTestId('drop-area'), { dataTransfer: { files: [b] } });
    expect(screen.getByTestId('drop-area')).toHaveTextContent('b.pdf');
    expect(screen.getByTestId('drop-area')).not.toHaveTextContent('a.pdf');
    await user.selectOptions(screen.getByLabelText('Document type'), 'Luật');
    await user.type(screen.getByLabelText('Document number'), '1/2026');
    await user.type(screen.getByLabelText('Issuing body'), 'Quốc hội');
    await user.type(screen.getByLabelText('Issued date'), '07-03-2026');
    await user.type(screen.getByLabelText('Summary'), 'x');
    await user.click(uploadButton());
    await waitFor(() => expect(fake.count('POST /api/documents')).toBe(1));
    expect(
      (
        (
          fake.calls.find((c) => c.method === 'POST' && c.url.pathname === '/api/documents')!
            .body as FormData
        ).get('file') as File
      ).name,
    ).toBe('b.pdf');
  });

  it('forgets the file when the picker is cancelled', async () => {
    const fake = fakeApi(base());
    mountUpload();
    await ready();
    const input = screen.getByLabelText('PDF file');
    fireEvent.change(input, { target: { files: [pdf()] } });
    expect(screen.getByTestId('drop-area')).toHaveTextContent('luat.pdf');
    fireEvent.change(input, { target: { files: [] } });
    expect(screen.getByTestId('drop-area')).not.toHaveTextContent('luat.pdf');
    await userEvent.click(uploadButton());
    expect(screen.getByText('Choose a PDF file.')).toBeInTheDocument();
    expect(fake.count('POST /api/documents')).toBe(0);
  });

  it('cannot be closed while the request runs', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    fakeApi(
      base({
        'POST /api/documents': async () => {
          await gate;
          return { status: 201, json: doc({ id: 9 }) };
        },
      }),
    );
    const user = userEvent.setup();
    const onClose = mountUpload();
    await ready();
    await fillValid(user);
    await user.click(uploadButton());
    await waitFor(() => expect(uploadButton()).toBeDisabled());
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    screen
      .getByRole('dialog', { name: 'Upload document' })
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    release();
  });
});
