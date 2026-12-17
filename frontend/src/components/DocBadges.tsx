import type { DocumentDto } from '@shared/contracts';
import { Badge } from './ui/Badge';
import { IndexBadge } from './IndexBadge';

/** Not yet effective, needs metadata and index state, for one document. */
export function DocBadges({ document }: { document: DocumentDto }) {
  return (
    <>
      {document.effectiveStatus === 'upcoming' && <Badge tone="warn">Not yet effective</Badge>}
      {document.needsMetadata && <Badge tone="warn">Needs metadata</Badge>}
      <IndexBadge status={document.indexStatus} indexError={document.indexError} />
    </>
  );
}
