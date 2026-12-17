import type { DocumentDto } from '@shared/contracts';
import { useEffect, useRef, useState } from 'react';
import { useDocumentMutations } from '../hooks/useDocumentMutations';
import { ApiRequestError } from '../lib/api-error';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

/** Asks before deleting; focus starts on Cancel so Enter never deletes by accident. */
export function DeleteDialog({
  document,
  onClose,
  onDeleted,
}: {
  document: DocumentDto;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { remove } = useDocumentMutations();
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  // runs after the dialog has been opened by <Dialog>'s own effect
  useEffect(() => cancel.current?.focus(), []);

  const confirm = async () => {
    if (remove.isPending) return;
    setError(null);
    try {
      await remove.mutateAsync(document.id);
      onDeleted();
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'NOT_FOUND') {
        onDeleted();
        return;
      }
      setError(err instanceof Error ? err.message : 'The document could not be deleted.');
    }
  };

  return (
    <Dialog title="Delete document" onClose={onClose} closable={!remove.isPending}>
      <div className="doc-form">
        {error && <Banner tone="danger">{error}</Banner>}
        <p>
          Delete {document.docNumber}? The PDF file and its search entries are removed. This cannot
          be undone.
        </p>
        <div className="form-actions">
          <Button ref={cancel} disabled={remove.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => void confirm()}>
            Delete document
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
