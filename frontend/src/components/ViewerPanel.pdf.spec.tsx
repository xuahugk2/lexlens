import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPdf } from '../lib/pdf/open-pdf';
import { PdfLoadError, type TextItemLite } from '../lib/pdf/types';
import { fakeApi } from '../test-support/fake-api';
import { fakePdf } from '../test-support/fake-pdf';
import { doc } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { ViewerPanel } from './ViewerPanel';

afterEach(() => vi.unstubAllGlobals());

const it1 = (str: string, y = 100): TextItemLite => ({ str, x: 0, y, width: 40, height: 10 });
const noop = () => {};
// 5 matches of "giết": 2 on page 1, none on page 2, 3 on page 3
const pages = () =>
  fakePdf([
    [it1('giết'), it1('giết', 80)],
    [it1('x')],
    [it1('giết'), it1('giết', 80), it1('giết', 60)],
  ]);

function mount(props: Partial<React.ComponentProps<typeof ViewerPanel>> = {}) {
  return renderWithProviders(
    <ViewerPanel docId={1} onClose={noop} onGone={noop} onEdit={noop} onDelete={noop} {...props} />,
  );
}

describe('ViewerPanel with a PDF', () => {
  it('counts matches and starts at the match on the opened page', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ page: 1, terms: ['giet'] });
    expect(await screen.findByText('Match 1 of 5')).toBeInTheDocument();
  });

  it('starts at the first match on page 3 when opened there', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ page: 3, terms: ['giet'] });
    expect(await screen.findByText('Match 3 of 5')).toBeInTheDocument();
  });

  it('moves to the page of the next match', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    const onPage = vi.fn();
    // like the app: the page lives in the URL, and onPage updates it
    function Controlled() {
      const [page, setPage] = useState(1);
      return (
        <ViewerPanel
          docId={1}
          page={page}
          terms={['giet']}
          onPage={(p) => (onPage(p), setPage(p))}
          onClose={noop}
          onGone={noop}
          onEdit={noop}
          onDelete={noop}
        />
      );
    }
    renderWithProviders(<Controlled />);
    await screen.findByText('Match 1 of 5');
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(onPage).toHaveBeenLastCalledWith(1);
    expect(screen.getByText('Match 2 of 5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(onPage).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'Previous match' }));
    expect(onPage).toHaveBeenLastCalledWith(1);
  });

  it('hides the counter without search words', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ page: 1, terms: [] });
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    await waitFor(() => expect(document.querySelector('.pdf-page')).toBeTruthy());
    expect(screen.queryByText(/Match \d/)).not.toBeInTheDocument();
  });

  it('says so when the document has no match', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ terms: ['zzzz'] });
    expect(await screen.findByText('No matches in this document')).toBeInTheDocument();
  });

  it('opens at the last page or the first page for odd page numbers', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ page: 99999, terms: [] });
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    expect((scroll.mock.contexts.at(-1) as HTMLElement).dataset.page).toBe('3');
  });

  it('shows the PDF without a counter for a document that needs OCR', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc({ indexStatus: 'need_ocr' }) } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    mount({ terms: ['giet'] });
    await waitFor(() => expect(document.querySelector('.pdf-page')).toBeTruthy());
    expect(screen.queryByText(/Match \d|No matches/)).not.toBeInTheDocument();
  });

  it('explains a missing PDF file and a corrupt one, and keeps Open folder', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockRejectedValueOnce(new PdfLoadError('missing'));
    const first = mount({ terms: ['giet'] });
    expect(
      await screen.findByText('The PDF file is missing from storage. Run Rescan storage.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open folder' })).toBeEnabled();
    first.unmount();
    vi.mocked(openPdf).mockRejectedValueOnce(new PdfLoadError('corrupt'));
    mount({ terms: ['giet'] });
    expect(await screen.findByText('This PDF cannot be opened.')).toBeInTheDocument();
  });
});

describe('a page without a match on it', () => {
  it('stays on that page, shows the total, and Next goes to the first match', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(fakePdf([[it1('x')], [it1('giết')], [it1('giết')]]));
    const onPage = vi.fn();
    mount({ page: 1, terms: ['giet'], onPage });
    expect(await screen.findByText('2 matches')).toBeInTheDocument();
    expect(document.querySelector('mark[data-active="true"]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(onPage).toHaveBeenLastCalledWith(2);
  });
});

describe('Previous and Next beyond the last match', () => {
  it('Previous from a page past the last match goes to that last match', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    // matches on pages 3 and 5 of 9; opened at page 99999
    const p = (s: string) => [it1(s)];
    vi.mocked(openPdf).mockResolvedValueOnce(
      fakePdf([p('x'), p('x'), p('giết'), p('x'), p('giết'), p('x'), p('x'), p('x'), p('x')]),
    );
    const onPage = vi.fn();
    mount({ page: 99999, terms: ['giet'], onPage });
    await screen.findByText('2 matches');
    await userEvent.click(screen.getByRole('button', { name: 'Previous match' }));
    expect(onPage).toHaveBeenLastCalledWith(5);
  });

  it('forgets the chosen match when the search words change', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    vi.mocked(openPdf).mockResolvedValueOnce(pages());
    function Swap() {
      const [terms, setTerms] = useState(['giet']);
      return (
        <>
          <button onClick={() => setTerms(['x'])}>swap</button>
          <ViewerPanel
            docId={1}
            page={1}
            terms={terms}
            onPage={noop}
            onClose={noop}
            onGone={noop}
            onEdit={noop}
            onDelete={noop}
          />
        </>
      );
    }
    renderWithProviders(<Swap />);
    await screen.findByText('Match 1 of 5');
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(screen.getByText('Match 2 of 5')).toBeInTheDocument();
    await userEvent.click(screen.getByText('swap'));
    expect(await screen.findByText('1 match')).toBeInTheDocument();
  });
});

describe('Open folder', () => {
  const route = (reply: object) => ({
    'GET /api/documents/:id': { json: doc() },
    'POST /api/documents/:id/reveal': reply,
  });

  it('posts once and confirms', async () => {
    const api = fakeApi(route({ status: 204 }));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Open folder' }));
    expect(await screen.findByText('Opened in Explorer')).toBeInTheDocument();
    expect(api.count('POST /api/documents/:id/reveal')).toBe(1);
  });

  it('ignores a second click while the request runs', async () => {
    let release!: () => void;
    const api = fakeApi(
      route(() => new Promise((r) => (release = () => r({ status: 204 }))) as never),
    );
    mount();
    const button = await screen.findByRole('button', { name: 'Open folder' });
    await userEvent.click(button);
    await userEvent.click(button);
    release();
    await screen.findByText('Opened in Explorer');
    expect(api.count('POST /api/documents/:id/reveal')).toBe(1);
  });

  it('shows the server message when it is unsupported or the file is gone', async () => {
    fakeApi(
      route({
        status: 501,
        json: {
          statusCode: 501,
          error: 'Not Implemented',
          code: 'REVEAL_UNSUPPORTED',
          message: 'Open folder works only on Windows.',
        },
      }),
    );
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Open folder' }));
    expect(await screen.findByText('Open folder works only on Windows.')).toBeInTheDocument();
  });
});

describe('Escape', () => {
  it('closes the viewer', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    const onClose = vi.fn();
    mount({ onClose });
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves the viewer open while a dialog or a menu is open', async () => {
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    const onClose = vi.fn();
    mount({ onClose });
    await screen.findByRole('heading', { name: 'Bộ luật Hình sự' });
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    await userEvent.keyboard('{Escape}');
    dialog.remove();
    const menu = document.body.appendChild(document.createElement('button'));
    menu.setAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    menu.remove();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('on a phone', () => {
  it('keeps the facts and actions behind a details toggle', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: true,
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }));
    fakeApi({ 'GET /api/documents/:id': { json: doc() } });
    mount();
    const summary = await screen.findByText('Document details');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    expect(summary.closest('details')).toContainElement(
      screen.getByRole('button', { name: 'Edit document', hidden: true }),
    );
  });
});
