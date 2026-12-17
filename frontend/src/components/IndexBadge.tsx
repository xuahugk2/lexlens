import type { IndexStatus } from '@shared/contracts';
import { Badge } from './ui/Badge';

/** Shows where a document is in indexing; a finished document shows nothing. */
export function IndexBadge({
  status,
  indexError,
}: {
  status: IndexStatus;
  indexError?: string | null;
}) {
  switch (status) {
    case 'pending':
      return <Badge>Indexing...</Badge>;
    case 'need_ocr':
      return (
        <Badge tone="warn" title="This PDF has no text layer, so it cannot be searched.">
          Not searchable yet
        </Badge>
      );
    case 'failed':
      return (
        <Badge tone="danger" title={indexError ?? undefined}>
          Failed
        </Badge>
      );
    default:
      return null;
  }
}
