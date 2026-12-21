import { useShortcuts } from '../hooks/useShortcuts';
import { useSearch } from '../hooks/useSearch';
import { ApiRequestError } from '../lib/api-error';
import { relaxedLine, resultsLine } from '../lib/format';
import { hasFilter, type PageState } from '../lib/url-state';
import { DocumentRow } from './DocumentRow';
import { UnitRow } from './UnitRow';
import { Button } from './ui/Button';

function errorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  return 'Something went wrong while searching.';
}

export function ResultList({
  state,
  onOpen,
}: {
  state: PageState;
  onOpen: (docId: number, page: number) => void;
}) {
  const search = useSearch(state);
  const q = state.q.trim();
  const browse = q === '';
  const filtered = hasFilter(state);

  // j / k open the next or previous result; the open one is found by document and page
  useShortcuts({
    step: (dir) => {
      const list = document.querySelector('.results-column');
      if (!list || list.closest('[inert]') || list.hasAttribute('inert')) return;
      const items = search.items;
      if (items.length === 0) return;
      const pageOf = (i: (typeof items)[number]) => i.unit?.pageNo ?? 1;
      const page = state.p ?? 1;
      let at = -1;
      if (state.doc !== undefined) {
        let best = Infinity;
        items.forEach((item, i) => {
          if (item.document.id !== state.doc) return;
          const gap = Math.abs(pageOf(item) - page);
          if (gap < best) {
            best = gap;
            at = i;
          }
        });
      }
      const next = at < 0 ? (dir === 1 ? 0 : -1) : at + dir;
      if (next < 0 || next >= items.length) return;
      const item = items[next];
      onOpen(item.document.id, pageOf(item));
      setTimeout(() => {
        document
          .querySelectorAll('.result-list > ul > li')
          [next]?.scrollIntoView?.({ block: 'nearest' });
      }, 0);
    },
  });

  if (search.error) {
    return (
      <div className="list-state" role="alert">
        <p>{errorMessage(search.error)}</p>
        <Button onClick={() => void search.refetch()}>Try again</Button>
      </div>
    );
  }
  if (search.isPending) {
    return (
      <ul className="skeleton" aria-busy="true" aria-label="Loading results">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} />
        ))}
      </ul>
    );
  }
  if (search.items.length === 0) {
    const text =
      !browse && search.termTotal === 0
        ? `There are no searchable words in '${q}'. Try other words.`
        : !browse && state.scope === 'titles'
          ? `No Article title matches '${q}'. Try fewer words or search everything.`
          : !browse
            ? `No results for '${q}'. Try fewer words${filtered ? ' or clear a filter' : ''}.`
            : filtered
              ? 'No documents match these filters. Clear a filter or upload one.'
              : 'No documents yet. Choose Upload document to add a PDF.';
    return (
      <p className="list-state" role="status">
        {text}
      </p>
    );
  }

  const count = browse
    ? search.total === 1
      ? '1 document'
      : `${search.total} documents`
    : resultsLine(search.total, search.totalDocuments);

  return (
    <div className="result-list">
      <p className="count-line" role="status">
        {count}
      </p>
      {search.relaxed && (
        <p className="note-line">{relaxedLine(search.maxMatched, search.termTotal)}</p>
      )}
      {search.ignoredTerms.length > 0 && (
        <p className="note-line">Only the first {search.termTotal} words were used.</p>
      )}
      <ul>
        {search.items.map((item, i) => (
          <li key={item.unit ? `u${item.unit.unitId}` : `d${item.document.id}-${i}`}>
            {item.unit ? (
              <UnitRow item={item} onOpen={onOpen} />
            ) : (
              <DocumentRow item={item} onOpen={onOpen} />
            )}
          </li>
        ))}
      </ul>
      {search.hasNextPage && (
        <div className="more">
          <Button disabled={search.isFetchingNextPage} onClick={() => void search.fetchNextPage()}>
            {browse ? 'Show more documents' : 'Show more Articles'}
          </Button>
        </div>
      )}
    </div>
  );
}
