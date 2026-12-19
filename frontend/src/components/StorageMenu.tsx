import { useState } from 'react';
import { useRebuild } from '../hooks/useRebuild';
import { FilterMenu } from './filters/FilterMenu';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';

function RebuildDialog({ onClose }: { onClose: () => void }) {
  const rebuild = useRebuild();
  const start = async () => {
    try {
      await rebuild.mutateAsync();
      onClose();
    } catch {
      // the message is shown from rebuild.error
    }
  };
  return (
    <Dialog title="Rebuild search index" onClose={onClose} closable={!rebuild.isPending}>
      <div className="doc-form">
        {rebuild.error && <Banner tone="danger">{rebuild.error.message}</Banner>}
        <p>
          This re-reads every PDF and rebuilds the search index, so improvements to the reader reach
          documents already stored. Searching keeps working meanwhile, but a large library can take
          a while.
        </p>
        <div className="form-actions">
          <Button disabled={rebuild.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={rebuild.isPending} onClick={() => void start()}>
            Rebuild search index
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Rarely used storage actions, kept out of the everyday buttons. */
export function StorageMenu() {
  const [rebuilding, setRebuilding] = useState(false);
  return (
    <>
      <FilterMenu label="More" menuLabel="More actions" align="end">
        {(close) => (
          <button
            type="button"
            onClick={() => {
              close();
              setRebuilding(true);
            }}
          >
            Rebuild search index
          </button>
        )}
      </FilterMenu>
      {rebuilding && <RebuildDialog onClose={() => setRebuilding(false)} />}
    </>
  );
}
