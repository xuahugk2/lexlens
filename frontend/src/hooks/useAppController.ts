import type { DocumentDto } from '@shared/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useUiFeedback } from '../components/MotionUiProvider';
import type { PaletteCommand } from '../components/CommandPalette';
import { useFacets } from './useFacets';
import { useHealth } from './useHealth';
import { useIndexStatus } from './useIndexStatus';
import { useMediaQuery } from './useMediaQuery';
import { useSearch } from './useSearch';
import { useShortcuts } from './useShortcuts';
import { api } from '../lib/api';
import { ApiRequestError } from '../lib/api-error';
import { parsePageState, toSearchParams, type PageState } from '../lib/url-state';

export type DocumentEditorState =
  | { mode: 'upload' }
  | { mode: 'edit'; document: DocumentDto }
  | null;

/** Owns URL-backed workspace state and the UI workflows launched from the application shell. */
export function useAppController() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => parsePageState(params), [params]);
  const [form, setForm] = useState<DocumentEditorState>(null);
  const [deleting, setDeleting] = useState<DocumentDto | null>(null);
  const [rescanning, setRescanning] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const phoneOverlay = useMediaQuery('(max-width: 1023px)');
  const opener = useRef<HTMLElement | null>(null);
  const health = useHealth();
  const facets = useFacets();
  const indexStatus = useIndexStatus();
  const { toast } = useUiFeedback();
  const { highlightTerms } = useSearch(state);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const update = useCallback(
    (patch: Partial<PageState>, push = false) => {
      setParams((previous) => toSearchParams({ ...parsePageState(previous), ...patch }), {
        replace: !push,
      });
    },
    [setParams],
  );

  /** Opens the next document that still needs metadata, or closes the editor when none remain. */
  const openNext = useCallback(
    async (afterId: number) => {
      try {
        const documents = await api('GET /api/documents/needs-metadata');
        const next = documents.find((document) => document.id > afterId);
        if (next) {
          setForm({ mode: 'edit', document: next });
          update({ doc: next.id, p: 1 }, true);
          return;
        }
      } catch {
        // The workflow ends safely; the user can continue from the document list.
      }
      setForm(null);
    },
    [update],
  );

  const onSearch = useCallback((query: string) => update({ q: query }), [update]);

  /** Closes the viewer and restores focus to its opener or the search field. */
  const closeDoc = useCallback(
    (push = true) => {
      update({ doc: undefined, p: undefined }, push);
      const element = opener.current;
      opener.current = null;
      setTimeout(() => {
        (element?.isConnected ? element : document.querySelector<HTMLElement>('.search-box'))?.focus();
      }, 0);
    },
    [update],
  );

  const onOpen = useCallback(
    (docId: number, page: number) => {
      opener.current = document.activeElement as HTMLElement | null;
      update({ doc: docId, p: page }, true);
    },
    [update],
  );

  useShortcuts({
    focusSearch: () => {
      const input = document.querySelector<HTMLInputElement>('.search-box');
      input?.focus();
      input?.select();
    },
  });

  const behindOverlay = phoneOverlay && state.doc !== undefined;
  const unreachable =
    health.error instanceof ApiRequestError && health.error.network ? health.error.message : null;

  const commands = useMemo<PaletteCommand[]>(
    () => [
      {
        label: 'Focus search',
        description: 'Jump to the document search field',
        shortcut: '/',
        run: () => {
          const input = document.querySelector<HTMLInputElement>('.search-box');
          input?.focus();
          input?.select();
          toast('Search is ready.', 'success');
        },
      },
      {
        label: 'Upload document',
        description: 'Add a PDF to your legal document library',
        run: () => {
          setForm({ mode: 'upload' });
          toast('Upload form opened.', 'success');
        },
      },
      {
        label: 'Rescan storage',
        description: 'Check the document storage folder for changes',
        run: () => {
          setRescanning(true);
          toast('Storage scan opened.');
        },
      },
    ],
    [toast],
  );

  return {
    state,
    form,
    setForm,
    deleting,
    setDeleting,
    rescanning,
    setRescanning,
    paletteOpen,
    setPaletteOpen,
    behindOverlay,
    health,
    facets,
    indexStatus,
    highlightTerms,
    unreachable,
    commands,
    update,
    onSearch,
    onOpen,
    closeDoc,
    openNext,
  };
}
