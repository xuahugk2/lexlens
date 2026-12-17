import type { DocumentDto } from '@shared/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useDocument } from '../hooks/useDocument';
import { ApiRequestError } from '../lib/api-error';
import { isoToDisplay } from '../lib/dates';
import { DocBadges } from './DocBadges';
import { Button } from './ui/Button';

/**
 * The document panel. Until the PDF viewer arrives it shows the document's facts and the
 * Edit and Delete actions. A document that no longer exists closes the panel.
 */
export function ViewerPanel({
  docId,
  page,
  onClose,
  onGone,
  onEdit,
  onDelete,
}: {
  docId: number | undefined;
  page?: number;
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
              <button
                type="button"
                className="ui-icon-button"
                aria-label="Close viewer"
                onClick={onClose}
              >
                ×
              </button>
            </div>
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
            <div className="viewer-status">
              <DocBadges document={doc} />
            </div>
            <div className="viewer-actions">
              <Button onClick={() => onEdit(doc)}>Edit document</Button>
              <Button onClick={() => onDelete(doc)}>Delete document</Button>
            </div>
          </header>
          <div className="viewer-body">
            <p>PDF viewing arrives in the next version. This document is stored and searchable.</p>
            {page !== undefined && (
              <p className="viewer-page">The result you opened is on page {page}.</p>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
