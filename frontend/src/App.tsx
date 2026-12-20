import type { DocumentDto } from '@shared/contracts';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DeleteDialog } from './components/DeleteDialog';
import { DocumentForm } from './components/DocumentForm';
import { RescanDialog } from './components/RescanDialog';
import { ResultList } from './components/ResultList';
import { ViewerPanel } from './components/ViewerPanel';
import { TopBar } from './components/TopBar';
import { FilterRow } from './components/FilterRow';
import { Banner } from './components/ui/Banner';
import { useFacets } from './hooks/useFacets';
import { useHealth } from './hooks/useHealth';
import { useIndexStatus } from './hooks/useIndexStatus';
import { useSearch } from './hooks/useSearch';
import { useShortcuts } from './hooks/useShortcuts';
import { useMediaQuery } from './hooks/useMediaQuery';
import { api } from './lib/api';
import { ApiRequestError } from './lib/api-error';
import { parsePageState, toSearchParams, type PageState } from './lib/url-state';

export function App() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => parsePageState(params), [params]);
  const [form, setForm] = useState<
    { mode: 'upload' } | { mode: 'edit'; document: DocumentDto } | null
  >(null);
  const [deleting, setDeleting] = useState<DocumentDto | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const phoneOverlay = useMediaQuery('(max-width: 1023px)');
  const opener = useRef<HTMLElement | null>(null);
  const health = useHealth();
  const facets = useFacets();
  const indexStatus = useIndexStatus();
  // same cache entry as the result list: the words to highlight in the PDF
  const { highlightTerms } = useSearch(state);

  const update = useCallback(
    (patch: Partial<PageState>, push = false) => {
      setParams((prev) => toSearchParams({ ...parsePageState(prev), ...patch }), {
        replace: !push,
      });
    },
    [setParams],
  );
  /** Opens the next document after `afterId` that still needs details, or closes the form. */
  const openNext = useCallback(
    async (afterId: number) => {
      try {
        const list = await api('GET /api/documents/needs-metadata');
        const next = list.find((d) => d.id > afterId);
        if (next) {
          setForm({ mode: 'edit', document: next });
          update({ doc: next.id, p: 1 }, true);
          return;
        }
      } catch {
        // the chain just ends; the user can open any document by hand
      }
      setForm(null);
    },
    [update],
  );
  const onSearch = useCallback((q: string) => update({ q }), [update]);
  /** Leaving a document replaces its history entry when it no longer exists (404, deleted). */
  const closeDoc = useCallback(
    (push = true) => {
      update({ doc: undefined, p: undefined }, push);
      // give focus back to what opened the panel, or to the search box if that is gone
      const el = opener.current;
      opener.current = null;
      setTimeout(() => {
        (el?.isConnected ? el : document.querySelector<HTMLElement>('.search-box'))?.focus();
      }, 0);
    },
    [update],
  );
  const onOpen = useCallback(
    (doc: number, p: number) => {
      opener.current = document.activeElement as HTMLElement | null;
      update({ doc, p }, true);
    },
    [update],
  );
  useShortcuts({
    focusSearch: () => {
      const box = document.querySelector<HTMLInputElement>('.search-box');
      box?.focus();
      box?.select();
    },
  });
  const behindOverlay = phoneOverlay && state.doc !== undefined;

  const unreachable =
    health.error instanceof ApiRequestError && health.error.network ? health.error.message : null;

  return (
    <div className="app">
      <TopBar
        inert={behindOverlay}
        q={state.q}
        onSearch={onSearch}
        onUpload={() => setForm({ mode: 'upload' })}
        onRescan={() => setRescanning(true)}
      />
      {unreachable && <Banner tone="danger">{unreachable}</Banner>}
      {health.data && !health.data.indexReady && <Banner>Search index is loading</Banner>}
      {indexStatus.data?.rebuilding && <Banner>Rebuilding search index…</Banner>}
      <FilterRow state={state} facets={facets.data} inert={behindOverlay} onChange={update} />
      <main className="workspace">
        <section className="results-column" aria-label="Results" inert={behindOverlay}>
          <ResultList state={state} onOpen={onOpen} />
        </section>
        {state.doc !== undefined && (
          <div className="viewer-column">
            <ViewerPanel
              docId={state.doc}
              page={state.p}
              terms={state.q.trim() === '' ? [] : highlightTerms}
              onPage={(p) => update({ p })}
              onClose={() => closeDoc()}
              onGone={() => closeDoc(false)}
              onEdit={(document) => setForm({ mode: 'edit', document })}
              onDelete={setDeleting}
            />
          </div>
        )}
      </main>
      {rescanning && (
        <RescanDialog
          onClose={() => setRescanning(false)}
          onOpenDocument={(id) => update({ doc: id, p: undefined }, true)}
          onFillIn={() => void openNext(0)}
        />
      )}
      {deleting && (
        <DeleteDialog
          document={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            if (state.doc === deleting.id) closeDoc(false);
            setDeleting(null);
          }}
        />
      )}
      {form && (
        <DocumentForm
          key={form.mode === 'edit' ? form.document.id : 'upload'}
          {...form}
          onDone={(saved) =>
            form.mode === 'edit' && form.document.needsMetadata
              ? void openNext(saved.id)
              : setForm(null)
          }
          onSkip={form.mode === 'edit' ? () => void openNext(form.document.id) : undefined}
          onClose={() => setForm(null)}
          onOpenExisting={(id) => {
            setForm(null);
            update({ doc: id, p: 1 }, true);
          }}
        />
      )}
    </div>
  );
}
