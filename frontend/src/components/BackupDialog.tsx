import { useState } from 'react';
import { useBackup, useRevealBackup } from '../hooks/useBackup';
import { formatBytes } from '../lib/format';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';

const STORE_KEY = 'lexlens.backupFolder';

function remembered(): string {
  try {
    return localStorage.getItem(STORE_KEY) ?? '';
  } catch {
    return '';
  }
}

function remember(folder: string): void {
  try {
    localStorage.setItem(STORE_KEY, folder);
  } catch {
    // a remembered folder is only a convenience
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Copies the database and the PDFs into a new dated folder inside a folder the person names. */
export function BackupDialog({ onClose }: { onClose: () => void }) {
  const backup = useBackup();
  const reveal = useRevealBackup();
  const [folder, setFolder] = useState(remembered);
  const [missing, setMissing] = useState(false);
  const result = backup.data;

  const start = () => {
    const value = folder.trim();
    if (value === '') {
      setMissing(true);
      return;
    }
    setMissing(false);
    backup.mutate(value, { onSuccess: () => remember(value) });
  };

  if (result) {
    return (
      <Dialog title="Back up" onClose={onClose}>
        <div className="doc-form">
          {reveal.error && <Banner tone="danger">{reveal.error.message}</Banner>}
          <p role="status">Backup saved to</p>
          <p className="backup-path">{result.folder}</p>
          <p>
            {plural(result.documents, 'document', 'documents')},{' '}
            {plural(result.files, 'PDF', 'PDFs')}, {formatBytes(result.bytes)}
          </p>
          <div className="form-actions">
            <Button disabled={reveal.isPending} onClick={() => reveal.mutate()}>
              Open folder
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title="Back up" onClose={onClose} closable={!backup.isPending}>
      <form
        className="doc-form"
        onSubmit={(e) => {
          e.preventDefault();
          start();
        }}
      >
        {backup.error && <Banner tone="danger">{backup.error.message}</Banner>}
        <p>
          Copies the database and every PDF into a new dated folder. The app keeps working while it
          runs.
        </p>
        <Field
          label="Save the backup in this folder"
          hint="A folder on this computer, for example D:\Backups."
          error={missing ? 'Type the folder to save the backup in.' : undefined}
        >
          <input
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <div className="form-actions">
          <Button type="button" disabled={backup.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={backup.isPending}>
            {backup.isPending ? 'Backing up…' : 'Back up'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
