import type { CSSProperties } from 'react';
import type { SearchResultItem } from '@shared/contracts';
import { isoToDisplay } from '../lib/dates';
import { DocBadges } from './DocBadges';

/** A document as one row: browse mode, or a match on metadata only. Opens at page 1. */
export function DocumentRow({
  item,
  onOpen,
}: {
  item: SearchResultItem;
  onOpen: (docId: number, page: number) => void;
}) {
  const { document } = item;
  return (
    <button
      type="button"
      className="row doc-row"
      style={{ '--type-color': document.type.color } as CSSProperties}
      onClick={() => onOpen(document.id, 1)}
    >
      <span className="row-body">
        <span className="row-heading">{document.summary}</span>
        <span className="row-meta">
          <span className="type-name">
            <span
              className="ui-swatch"
              style={{ backgroundColor: document.type.color }}
              aria-hidden="true"
            />
            {document.type.nameVi}
          </span>
          <span>{document.docNumber}</span>
          <DocBadges document={document} />
        </span>
        <span className="row-meta">
          <span>{document.issuingBody}</span>
          <span>Issued {isoToDisplay(document.issuedDate)}</span>
          {document.effectiveDate && <span>Effective {isoToDisplay(document.effectiveDate)}</span>}
          {document.signer && <span>{document.signer}</span>}
        </span>
      </span>
    </button>
  );
}
