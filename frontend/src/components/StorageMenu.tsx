import { useState } from 'react';
import { useHealth } from '../hooks/useHealth';
import { useRebuild } from '../hooks/useRebuild';
import { BackupDialog } from './BackupDialog';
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

/** The running version, once the server has answered; nothing when it has not. */
function VersionLine() {
  const version = useHealth().data?.version;
  return version ? <p className="menu-version">Version {version}</p> : null;
}

/** Rarely used storage actions, kept out of the everyday buttons. */
export function StorageMenu() {
  const [rebuilding, setRebuilding] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  return (
    <>
      <FilterMenu label="More" menuLabel="More actions" align="end">
        {(close) => (
          <>
            <button
              type="button"
              onClick={() => {
                close();
                setBackingUp(true);
              }}
            >
              Back up…
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                setRebuilding(true);
              }}
            >
              Rebuild search index
            </button>
            <VersionLine />
          </>
        )}
      </FilterMenu>
      {backingUp && <BackupDialog onClose={() => setBackingUp(false)} />}
      {rebuilding && <RebuildDialog onClose={() => setRebuilding(false)} />}
    </>
  );
}
