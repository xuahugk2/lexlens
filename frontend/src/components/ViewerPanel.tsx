import type { DocumentDto } from '@shared/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDocument } from '../hooks/useDocument';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useEscapeToClose } from '../hooks/useEscapeToClose';
import { useShortcuts } from '../hooks/useShortcuts';
import { usePageTexts } from '../hooks/usePageTexts';
import { usePdfSource } from '../hooks/usePdfSource';
import { useReveal } from '../hooks/useReveal';
import { ApiRequestError } from '../lib/api-error';
import { isoToDisplay } from '../lib/dates';
import { buildMatchIndex, startMatch, stepMatch } from '../lib/match-index';
import { DocBadges } from './DocBadges';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { MatchControls, type MatchState } from './viewer/MatchControls';
import { PdfViewer } from './viewer/PdfViewer';

const MISSING = 'The PDF file is missing from storage. Run Rescan storage.';

/**
 * The document panel: facts, match navigation, Open folder, and the PDF itself.
 * A document that no longer exists closes the panel.
 */
export function ViewerPanel({
  docId,
  page,
  terms = [],
  onPage,
  onClose,
  onGone,
  onEdit,
  onDelete,
}: {
  docId: number | undefined;
  page?: number;
  /** Search words to highlight; empty when the viewer was opened without a query. */
  terms?: string[];
  /** The viewer moved to another page (next or previous match). */
  onPage?: (page: number) => void;
  onClose: () => void;
  /** The document no longer exists: leave it without adding to the history. */
  onGone: () => void;
  onEdit: (doc: DocumentDto) => void;
  onDelete: (doc: DocumentDto) => void;
}) {
  const client = useQueryClient();
  const query = useDocument(docId);
  const panel = useRef<HTMLElement>(null);
  const gone = query.error instanceof ApiRequestError && query.error.code === 'NOT_FOUND';
  useEscapeToClose(onClose, docId !== undefined && !gone);

  useEffect(() => {
    if (!gone) return;
    void client.invalidateQueries({ queryKey: ['search'] });
    void client.invalidateQueries({ queryKey: ['facets'] });
    onGone();
    // onGone changes identity on every render of the parent; only the 404 itself should trigger this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone, client]);

  const doc = query.data;
  const loadedId = doc?.id;
  // move focus into the panel once per opened document, so keyboard users land in it
  useEffect(() => {
    if (loadedId !== undefined) panel.current?.focus();
  }, [loadedId]);

  if (docId === undefined || gone) return null;

  return (
    <aside className="viewer" aria-label="Document" tabIndex={-1} ref={panel}>
      {query.error && (
        <div className="list-state" role="alert">
          <p>
            {query.error instanceof ApiRequestError
              ? query.error.message
              : 'Could not load this document.'}
          </p>
          <Button onClick={() => void query.refetch()}>Try again</Button>
          <Button onClick={onClose}>Close viewer</Button>
        </div>
      )}
      {!query.error && !doc && <p className="list-state">Loading…</p>}
      {doc && (
        <ViewerContent
          key={doc.id}
          doc={doc}
          page={page}
          terms={terms}
          onPage={onPage}
          onClose={onClose}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </aside>
  );
}

function ViewerContent({
  doc,
  page,
  terms,
  onPage,
  onClose,
  onEdit,
  onDelete,
}: {
  doc: DocumentDto;
  page: number | undefined;
  terms: string[];
  onPage?: (page: number) => void;
  onClose: () => void;
  onEdit: (doc: DocumentDto) => void;
  onDelete: (doc: DocumentDto) => void;
}) {
  const phone = useMediaQuery('(max-width: 1023px)');
  const { source, error: pdfError } = usePdfSource(doc.id);
  const texts = usePageTexts(source);
  const reveal = useReveal(doc.id);
  const [pick, setPick] = useState<{ index: number; key: string } | null>(null);
  const termKey = JSON.stringify(terms);
  const chosen = pick && pick.key === termKey ? pick.index : null;
  const requested = Math.min(Math.max(page ?? 1, 1), source?.numPages ?? Number.MAX_SAFE_INTEGER);
  const searchable = doc.indexStatus === 'done' || doc.indexStatus === 'pending';

  const index = useMemo(
    () => buildMatchIndex(texts.done ? texts.pages : [], terms),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [texts.done, texts.pages, termKey],
  );
  const total = index.matches.length;
  const current =
    chosen !== null && index.matches[chosen]?.page === requested
      ? chosen
      : startMatch(index, requested);

  // a page opened without a match on it (a metadata-only hit) stays where it is
  const onThisPage = current >= 0 && index.matches[current].page === requested;

  let matchState: MatchState = { kind: 'none' };
  if (terms.length > 0 && source && searchable) {
    matchState = !texts.done
      ? { kind: 'reading' }
      : total === 0
        ? { kind: 'empty' }
        : { kind: 'ready', current: onThisPage ? current + 1 : null, total };
  }

  const go = (dir: 1 | -1) => {
    const next = onThisPage
      ? stepMatch(index, current, dir)
      : dir === 1 || index.matches[current].page < requested
        ? current
        : stepMatch(index, current, -1);
    if (next < 0) return;
    setPick({ index: next, key: termKey });
    onPage?.(index.matches[next].page);
  };

  // n / Shift+n: only when the match counter is showing a ready list
  useShortcuts({ match: (dir) => matchState.kind === 'ready' && go(dir) });

  const pdfMessage =
    pdfError?.reason === 'missing'
      ? MISSING
      : pdfError
        ? pdfError.reason === 'password'
          ? 'This PDF is password protected and cannot be opened.'
          : 'This PDF cannot be opened.'
        : null;

  const facts = (
    <>
      <div className="viewer-facts-row">
        <dl className="viewer-facts">
          <div>
            <dt>Issued by</dt>
            <dd>{doc.issuingBody}</dd>
          </div>
          <div>
            <dt>Issued</dt>
            <dd>{isoToDisplay(doc.issuedDate)}</dd>
          </div>
          <div>
            <dt>Effective</dt>
            <dd>{doc.effectiveDate ? isoToDisplay(doc.effectiveDate) : '—'}</dd>
          </div>
          <div>
            <dt>Signed by</dt>
            <dd>{doc.signer ?? '—'}</dd>
          </div>
        </dl>
        <div className="viewer-actions">
          <Button onClick={() => onEdit(doc)}>Edit document</Button>
          <Button onClick={() => onDelete(doc)}>Delete document</Button>
        </div>
      </div>
      <div className="viewer-status">
        <DocBadges document={doc} />
      </div>
    </>
  );

  return (
    <>
      <header className="viewer-head">
        <div className="viewer-title-row">
          <div className="viewer-title">
            <span className="type-name">
              <span
                className="ui-swatch"
                style={{ backgroundColor: doc.type.color }}
                aria-hidden="true"
              />
              {doc.type.nameVi}
            </span>
            <span className="viewer-number">{doc.docNumber}</span>
            <h2>{doc.summary}</h2>
          </div>
          <div className="viewer-tools">
            <MatchControls state={matchState} onPrevious={() => go(-1)} onNext={() => go(1)} />
            <Button onClick={reveal.reveal} disabled={reveal.status === 'working'}>
              Open folder
            </Button>
            <button
              type="button"
              className="ui-icon-button"
              aria-label="Close viewer"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>
        {phone ? (
          <details className="viewer-more">
            <summary>Document details</summary>
            {facts}
          </details>
        ) : (
          facts
        )}
        {reveal.error && <Banner tone="warn">{reveal.error}</Banner>}
        <p className="viewer-notice" role="status" aria-live="polite">
          {reveal.status === 'done' ? 'Opened in Explorer' : ''}
        </p>
      </header>
      {pdfMessage ? (
        <div className="viewer-body" role="alert">
          <p>{pdfMessage}</p>
        </div>
      ) : source ? (
        <PdfViewer
          source={source}
          page={requested}
          terms={terms}
          activeMatch={onThisPage && texts.done ? index.matches[current] : null}
        />
      ) : (
        <p className="viewer-body">Loading the PDF…</p>
      )}
    </>
  );
}
