import { useEffect, useState } from 'react';
import { fileUrl } from '../lib/api';
import { openPdf } from '../lib/pdf/open-pdf';
import { PdfLoadError, type PdfSource } from '../lib/pdf/types';

interface State {
  docId: number | undefined;
  source: PdfSource | null;
  error: PdfLoadError | null;
}

/** Opens the PDF of a document; a new id destroys the previous source and drops a late result. */
export function usePdfSource(
  docId: number | undefined,
  open: (url: string) => Promise<PdfSource> = openPdf,
) {
  const [state, setState] = useState<State>({ docId: undefined, source: null, error: null });

  useEffect(() => {
    if (docId === undefined) return;
    let live = true;
    let opened: PdfSource | null = null;
    open(fileUrl(docId)).then(
      (source) => {
        if (!live) {
          source.destroy();
          return;
        }
        opened = source;
        setState({ docId, source, error: null });
      },
      (err: unknown) => {
        if (!live) return;
        setState({
          docId,
          source: null,
          error: err instanceof PdfLoadError ? err : new PdfLoadError('corrupt'),
        });
      },
    );
    return () => {
      live = false;
      opened?.destroy();
    };
  }, [docId, open]);

  // a result that belongs to another document is never shown
  const current = state.docId === docId && docId !== undefined ? state : null;
  return {
    source: current?.source ?? null,
    error: current?.error ?? null,
    loading: docId !== undefined && current === null,
  };
}
