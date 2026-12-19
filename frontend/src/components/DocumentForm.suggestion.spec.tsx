import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi, type FakeHandler } from '../test-support/fake-api';
import { doc, facets } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { DocumentForm } from './DocumentForm';

afterEach(() => vi.unstubAllGlobals());

const base = (extra: Record<string, FakeHandler> = {}) => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  ...extra,
});
const pdf = (name = 'luat.pdf') => new File(['%PDF-1.4 test'], name, { type: 'application/pdf' });
const SUGGESTION = {
  typeCode: 'decree',
  docNumber: '71/2026/NĐ-CP',
  issuedDate: '2026-11-19',
  effectiveDate: '2027-01-01',
  issuingBody: 'Chính phủ',
  signer: 'Nguyễn Văn An',
  summary: 'Nghị định Quy định thử',
};
const mountUpload = () =>
  renderWithProviders(
    <DocumentForm mode="upload" onDone={() => {}} onClose={() => {}} onOpenExisting={vi.fn()} />,
  );
async function ready() {
  await screen.findByRole('option', { name: 'Luật' });
  await waitFor(() => expect(screen.getByLabelText('PDF file')).toBeInTheDocument());
}

describe('DocumentForm suggestions (upload)', () => {
  it('fills every field from the first page and says to check them', async () => {
    fakeApi(base({ 'POST /api/documents/suggestion': { json: SUGGESTION } }));
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    expect(
      await screen.findByText('Filled from the first page. Check each field before saving.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Document number')).toHaveValue('71/2026/NĐ-CP');
    expect(screen.getByLabelText('Document type')).toHaveValue('2');
    expect(screen.getByLabelText('Issuing body')).toHaveValue('Chính phủ');
    expect(screen.getByLabelText('Issued date')).toHaveValue('19-11-2026');
    expect(screen.getByLabelText('Effective date')).toHaveValue('01-01-2027');
    expect(screen.getByLabelText('Signer')).toHaveValue('Nguyễn Văn An');
    expect(screen.getByLabelText('Summary')).toHaveValue('Nghị định Quy định thử');
  });

  it('never overwrites a field the user already typed', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    fakeApi(
      base({
        'POST /api/documents/suggestion': async () => {
          await gate;
          return { json: SUGGESTION };
        },
      }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    await user.type(screen.getByLabelText('Document number'), 'my own');
    release();
    await waitFor(() => expect(screen.getByLabelText('Issuing body')).toHaveValue('Chính phủ'));
    expect(screen.getByLabelText('Document number')).toHaveValue('my own');
  });

  it('ignores a late answer for a file that is no longer chosen', async () => {
    const releases: (() => void)[] = [];
    let n = 0;
    fakeApi(
      base({
        'POST /api/documents/suggestion': async () => {
          const mine = ++n;
          await new Promise<void>((r) => releases.push(r));
          return {
            json:
              mine === 1
                ? { ...SUGGESTION, docNumber: 'FIRST' }
                : { ...SUGGESTION, docNumber: 'SECOND' },
          };
        },
      }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf('a.pdf'));
    await user.upload(screen.getByLabelText('PDF file'), pdf('b.pdf'));
    await waitFor(() => expect(releases).toHaveLength(2));
    releases[1]();
    await waitFor(() => expect(screen.getByLabelText('Document number')).toHaveValue('SECOND'));
    releases[0]();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByLabelText('Document number')).toHaveValue('SECOND');
  });

  it('stays quiet and empty when the suggestion call fails', async () => {
    fakeApi(
      base({
        'POST /api/documents/suggestion': { status: 500, json: { code: 'INTERNAL', message: 'x' } },
      }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.getByLabelText('Document number')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/Filled from the first page/)).not.toBeInTheDocument();
  });

  it('leaves the type empty for an unknown type code', async () => {
    fakeApi(
      base({ 'POST /api/documents/suggestion': { json: { ...SUGGESTION, typeCode: 'zzz' } } }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    await waitFor(() =>
      expect(screen.getByLabelText('Document number')).toHaveValue('71/2026/NĐ-CP'),
    );
    expect(screen.getByLabelText('Document type')).toHaveValue('');
  });

  it('says when the PDF is already stored, links to it and blocks the upload', async () => {
    fakeApi(
      base({
        'POST /api/documents/suggestion': {
          json: { ...SUGGESTION, duplicateOf: doc({ id: 4, docNumber: '71/2026/NĐ-CP' }) },
        },
        'GET /api/documents/:id': { json: doc({ id: 4, docNumber: '71/2026/NĐ-CP' }) },
      }),
    );
    const user = userEvent.setup();
    const onOpenExisting = vi.fn();
    renderWithProviders(
      <DocumentForm
        mode="upload"
        onDone={() => {}}
        onClose={() => {}}
        onOpenExisting={onOpenExisting}
      />,
    );
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf());
    expect(
      await screen.findByText(/This PDF is already stored as 71\/2026\/NĐ-CP\./),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open existing document' }));
    expect(onOpenExisting).toHaveBeenCalledWith(4);
    expect(screen.getAllByRole('button', { name: 'Upload document' }).at(-1)).toBeDisabled();
  });
});

describe('DocumentForm suggestions (edit)', () => {
  const needs = doc({
    id: 8,
    docNumber: 'Thong tu moi',
    issuingBody: 'Chưa rõ',
    summary: 'Thong tu moi',
    needsMetadata: true,
  });
  const mountEdit = (document = needs) =>
    renderWithProviders(
      <DocumentForm
        mode="edit"
        document={document}
        onDone={() => {}}
        onClose={() => {}}
        onOpenExisting={() => {}}
      />,
    );

  it('offers to apply suggestions for a document that needs metadata', async () => {
    fakeApi(base({ 'GET /api/documents/:id/metadata-suggestion': { json: SUGGESTION } }));
    const user = userEvent.setup();
    mountEdit();
    await user.click(await screen.findByRole('button', { name: 'Apply suggestions from the PDF' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Document number')).toHaveValue('71/2026/NĐ-CP'),
    );
    expect(screen.getByLabelText('Issuing body')).toHaveValue('Chính phủ');
    expect(
      screen.getByText('Filled from the first page. Check each field before saving.'),
    ).toBeInTheDocument();
  });

  it('keeps what the user already edited', async () => {
    fakeApi(base({ 'GET /api/documents/:id/metadata-suggestion': { json: SUGGESTION } }));
    const user = userEvent.setup();
    mountEdit();
    await screen.findByRole('option', { name: 'Luật' });
    await user.clear(screen.getByLabelText('Summary'));
    await user.type(screen.getByLabelText('Summary'), 'mine');
    await user.click(screen.getByRole('button', { name: 'Apply suggestions from the PDF' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Document number')).toHaveValue('71/2026/NĐ-CP'),
    );
    expect(screen.getByLabelText('Summary')).toHaveValue('mine');
  });

  it('does not offer it for a document with complete metadata', async () => {
    fakeApi(base());
    mountEdit(doc({ needsMetadata: false }));
    await screen.findByRole('option', { name: 'Luật' });
    expect(
      screen.queryByRole('button', { name: 'Apply suggestions from the PDF' }),
    ).not.toBeInTheDocument();
  });

  it('says so quietly when nothing could be read', async () => {
    fakeApi(base({ 'GET /api/documents/:id/metadata-suggestion': { json: {} } }));
    const user = userEvent.setup();
    mountEdit();
    await user.click(await screen.findByRole('button', { name: 'Apply suggestions from the PDF' }));
    expect(
      await screen.findByText('Nothing could be read from the first page.'),
    ).toBeInTheDocument();
  });

  it("replaces the first file's values when another PDF is chosen, but not typed ones", async () => {
    const second = { ...SUGGESTION, docNumber: '72/2026/NĐ-CP', summary: 'Nghị định khác' };
    let calls = 0;
    fakeApi(
      base({
        'POST /api/documents/suggestion': () => ({ json: ++calls === 1 ? SUGGESTION : second }),
      }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf('a.pdf'));
    await waitFor(() => expect(screen.getByLabelText('Summary')).toHaveValue(SUGGESTION.summary));
    await user.type(screen.getByLabelText('Signer'), '!');
    await user.upload(screen.getByLabelText('PDF file'), pdf('b.pdf'));
    await waitFor(() =>
      expect(screen.getByLabelText('Document number')).toHaveValue('72/2026/NĐ-CP'),
    );
    expect(screen.getByLabelText('Summary')).toHaveValue('Nghị định khác');
    expect(screen.getByLabelText('Signer')).toHaveValue('Nguyễn Văn An!');
  });

  it("clears the first file's values when the next PDF gives nothing", async () => {
    let calls = 0;
    fakeApi(
      base({ 'POST /api/documents/suggestion': () => ({ json: ++calls === 1 ? SUGGESTION : {} }) }),
    );
    const user = userEvent.setup();
    mountUpload();
    await ready();
    await user.upload(screen.getByLabelText('PDF file'), pdf('a.pdf'));
    await waitFor(() => expect(screen.getByLabelText('Summary')).toHaveValue(SUGGESTION.summary));
    await user.upload(screen.getByLabelText('PDF file'), pdf('b.pdf'));
    await waitFor(() => expect(screen.getByLabelText('Summary')).toHaveValue(''));
    expect(screen.getByLabelText('Document number')).toHaveValue('');
  });
});
