import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { docItem, searchResponse, unitItem } from '../test-support/fixtures';
import { renderWithProviders } from '../test-support/render';
import { ResultList } from './ResultList';

afterEach(() => vi.unstubAllGlobals());

describe('ResultList', () => {
  it('counts results and documents', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [unitItem(1), unitItem(2)], total: 5, totalDocuments: 1 }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'giet' }} onOpen={() => {}} />);
    expect(await screen.findByText('5 results in 1 document')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('explains a relaxed search', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ relaxed: true, termTotal: 4, maxMatched: 3, items: [unitItem(1)] }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'a b c d' }} onOpen={() => {}} />);
    expect(
      await screen.findByText('No result has all 4 words; showing the best matches (3 of 4)'),
    ).toBeInTheDocument();
  });

  it('says what to do when nothing matches', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [], total: 0, totalDocuments: 0, maxMatched: 0 }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'xư phat' }} onOpen={() => {}} />);
    expect(
      await screen.findByText("No results for 'xư phat'. Try fewer words."),
    ).toBeInTheDocument();
  });

  it('says what to do when no Article title matches', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [], total: 0, totalDocuments: 0, maxMatched: 0 }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'xư phat', scope: 'titles' }} onOpen={() => {}} />);
    expect(
      await screen.findByText(
        "No Article title matches 'xư phat'. Try fewer words or search everything.",
      ),
    ).toBeInTheDocument();
  });

  it('says so when the query has no searchable word', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({
          items: [],
          total: 0,
          totalDocuments: 0,
          maxMatched: 0,
          termTotal: 0,
        }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'và của' }} onOpen={() => {}} />);
    expect(
      await screen.findByText("There are no searchable words in 'và của'. Try other words."),
    ).toBeInTheDocument();
  });

  it('suggests clearing a filter when one is active', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [], total: 0, totalDocuments: 0, maxMatched: 0 }),
      },
    });
    renderWithProviders(
      <ResultList state={{ q: 'xư phat', status: 'upcoming' }} onOpen={() => {}} />,
    );
    expect(
      await screen.findByText("No results for 'xư phat'. Try fewer words or clear a filter."),
    ).toBeInTheDocument();
  });

  it('invites the first upload when the library is empty', async () => {
    fakeApi({
      'GET /api/search': { json: searchResponse({ items: [], total: 0, totalDocuments: 0 }) },
    });
    renderWithProviders(<ResultList state={{ q: '' }} onOpen={() => {}} />);
    expect(
      await screen.findByText('No documents yet. Choose Upload document to add a PDF.'),
    ).toBeInTheDocument();
  });

  it('says when a type has no documents in browse mode', async () => {
    fakeApi({
      'GET /api/search': { json: searchResponse({ items: [], total: 0, totalDocuments: 0 }) },
    });
    renderWithProviders(<ResultList state={{ q: '', typeId: 2 }} onOpen={() => {}} />);
    expect(
      await screen.findByText('No documents match these filters. Clear a filter or upload one.'),
    ).toBeInTheDocument();
  });

  it('lists documents in browse mode', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [docItem(), docItem()], total: 2, totalDocuments: 2 }),
      },
    });
    renderWithProviders(<ResultList state={{ q: '' }} onOpen={() => {}} />);
    expect(await screen.findByText('2 documents')).toBeInTheDocument();
  });

  it('opens the clicked row', async () => {
    const onOpen = vi.fn();
    fakeApi({ 'GET /api/search': { json: searchResponse({ items: [unitItem(9)] }) } });
    renderWithProviders(<ResultList state={{ q: 'x' }} onOpen={onOpen} />);
    await userEvent.click(await screen.findByRole('button', { name: /Điều 9/ }));
    expect(onOpen).toHaveBeenCalledWith(1, 39);
  });

  it('loads more on demand', async () => {
    const fake = fakeApi({
      'GET /api/search': (req) => {
        const page = Number(req.url.searchParams.get('page'));
        return {
          json: searchResponse({ items: [unitItem(page)], total: 2, page, totalDocuments: 1 }),
        };
      },
    });
    renderWithProviders(<ResultList state={{ q: 'x' }} onOpen={() => {}} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Show more Articles' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Show more Articles' })).not.toBeInTheDocument();
    expect(fake.count('GET /api/search')).toBe(2);
  });

  it('shows an error with a retry when the server cannot be reached', async () => {
    let fail = true;
    fakeApi({
      'GET /api/search': () => (fail ? { networkError: true } : { json: searchResponse() }),
    });
    renderWithProviders(<ResultList state={{ q: 'x' }} onOpen={() => {}} />);
    expect(
      await screen.findByText('Cannot reach the server. Check that LexLens is running.'),
    ).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 result in 1 document')).toBeInTheDocument();
  });

  it('never lets an older response replace a newer query', async () => {
    let releaseSlow: () => void = () => {};
    const slow = new Promise<void>((r) => (releaseSlow = r));
    fakeApi({
      'GET /api/search': async (req) => {
        if (req.url.searchParams.get('q') === 'a') {
          await slow;
          return { json: searchResponse({ items: [unitItem(1)] }) };
        }
        return { json: searchResponse({ items: [unitItem(2)] }) };
      },
    });
    const { rerender } = renderWithProviders(<ResultList state={{ q: 'a' }} onOpen={() => {}} />);
    rerender(<ResultList state={{ q: 'ab' }} onOpen={() => {}} />);
    expect(await screen.findByRole('button', { name: /Điều 2/ })).toBeInTheDocument();
    await act(async () => releaseSlow());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('button', { name: /Điều 1\b/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Điều 2/ })).toBeInTheDocument();
  });

  it('announces the result count politely to screen readers', async () => {
    fakeApi({
      'GET /api/search': { json: searchResponse({ items: [unitItem(1)], total: 1 }) },
    });
    renderWithProviders(<ResultList state={{ q: 'giet' }} onOpen={() => {}} />);
    expect(await screen.findByRole('status')).toHaveTextContent('1 result in 1 document');
  });

  it('announces an empty result too', async () => {
    fakeApi({
      'GET /api/search': {
        json: searchResponse({ items: [], total: 0, totalDocuments: 0, maxMatched: 0 }),
      },
    });
    renderWithProviders(<ResultList state={{ q: 'giet' }} onOpen={() => {}} />);
    expect(await screen.findByRole('status')).toHaveTextContent("No results for 'giet'");
  });
});
