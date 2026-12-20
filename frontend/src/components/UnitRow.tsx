import type { CSSProperties } from 'react';
import type { SearchResultItem } from '@shared/contracts';
import { sanitizeSnippet } from '../lib/snippet';
import { CopyButton } from './CopyButton';
import { DocBadges } from './DocBadges';

/**
 * One matching unit. The Article label hangs in a gutter on the left like a margin note, so the
 * eye can scan down the numbers and then read across. The row opens the document; a small Copy
 * button sits beside it (a button cannot hold a button).
 */
export function UnitRow({
  item,
  onOpen,
}: {
  item: SearchResultItem;
  onOpen: (docId: number, page: number) => void;
}) {
  const { document, unit } = item;
  if (!unit) return null;
  const gutter =
    unit.kind === 'article'
      ? (unit.label ?? 'Article')
      : unit.kind === 'page'
        ? `Page ${unit.pageNo}`
        : 'Preamble';
  return (
    <div className="unit-wrap" style={{ '--type-color': document.type.color } as CSSProperties}>
      <button
        type="button"
        className="row unit-row"
        onClick={() => onOpen(document.id, unit.pageNo)}
      >
        <span className="row-gutter">{gutter}</span>
        <span className="row-body">
          {unit.kind === 'article' && unit.heading && (
            <span className="row-heading">{unit.heading}</span>
          )}
          <span
            className="row-snippet"
            dangerouslySetInnerHTML={{ __html: sanitizeSnippet(unit.snippet) }}
          />
          <span className="row-meta">
            <span className="type-name">
              <span
                className="ui-swatch"
                style={{ backgroundColor: document.type.color }}
                aria-hidden="true"
              />
              {document.type.nameVi}
            </span>
            <span>{document.summary}</span>
            <span>{document.docNumber}</span>
            {unit.kind === 'article' && <span>Page {unit.pageNo}</span>}
            {item.termMatch && (
              <span>
                {item.termMatch.matched} of {item.termMatch.total} words
              </span>
            )}
            <DocBadges document={document} />
          </span>
        </span>
      </button>
      <CopyButton item={item} />
    </div>
  );
}
