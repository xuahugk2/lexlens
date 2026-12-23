import type { RescanResponse } from '@shared/contracts';
import { useEffect, useRef } from 'react';
import { useRescan } from '../hooks/useRescan';
import { useStrays } from '../hooks/useStrays';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { TrashIcon } from './ui/TrashIcon';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Summary({ result }: { result: RescanResponse }) {
  const found = result.added.length;
  return (
    <p className="rescan-summary">
      {found === 0
        ? `No new files. ${plural(result.alreadyIndexed, 'document', 'documents')} already indexed.`
        : `${plural(found, 'document', 'documents')} added. ${result.alreadyIndexed} already indexed.`}
    </p>
  );
}

function StrayRow({
  path,
  detail,
  reason,
  disabled,
  onDelete,
}: {
  path: string;
  detail: string;
  reason: string | undefined;
  disabled: boolean;
  onDelete: () => void;
}) {
  return (
    <li className="stray-row">
      <div className="stray-line">
        <div className="stray-name">
          <span className="stray-path">{path}</span>
          <span className="stray-detail">{detail}</span>
        </div>
        <Button
          className="stray-delete"
          aria-label={`Delete ${path}`}
          title="Delete"
          disabled={disabled}
          onClick={onDelete}
        >
          <TrashIcon />
        </Button>
      </div>
      {reason && <p className="stray-reason">{reason}</p>}
    </li>
  );
}

/** Runs a rescan as soon as it opens and reports what it found. */
export function RescanDialog({
  onClose,
  onOpenDocument,
  onFillIn,
}: {
  onClose: () => void;
  onOpenDocument: (id: number) => void;
  /** Starts filling in the documents that need details, one after another. */
  onFillIn: () => void;
}) {
  const rescan = useRescan();
  const strays = useStrays(rescan.data);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    rescan.mutate();
  }, [rescan]);

  // idle is the first render, before the effect has started the scan
  const scanning = rescan.isPending || rescan.isIdle;
  const result = rescan.data;
  const open = (id: number) => {
    onOpenDocument(id);
    onClose();
  };

  return (
    <Dialog title="Rescan storage" onClose={onClose} closable={!scanning}>
      <div className="doc-form rescan">
        {scanning && <p role="status">Scanning storage…</p>}
        {rescan.error && (
          <>
            <Banner tone="danger">{rescan.error.message}</Banner>
            <div className="form-actions">
              <Button onClick={onClose}>Close</Button>
              <Button variant="primary" onClick={() => rescan.mutate()}>
                Try again
              </Button>
            </div>
          </>
        )}
        {result && (
          <>
            <Summary result={result} />
            {result.added.length > 0 && (
              <section>
                <p>Edit their details to clear "Needs metadata".</p>
                <ul className="rescan-list">
                  {result.added.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="link-button" onClick={() => open(d.id)}>
                        {d.docNumber}
                      </button>
                      <span> in {d.type.nameVi}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {result.skippedFolders.length > 0 && (
              <section>
                <ul className="rescan-list">
                  {result.skippedFolders.map((f) => (
                    <li key={f}>No document type for the folder: {f}</li>
                  ))}
                </ul>
              </section>
            )}
            {result.skippedFiles && result.skippedFiles.length > 0 && (
              <section>
                <p>Could not read these files. Rescan again when they finish copying.</p>
                <ul className="rescan-list">
                  {result.skippedFiles.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </section>
            )}
            {strays.copies.length > 0 && (
              <section>
                <p>
                  These PDFs have the same content as a stored document, so they were not added.
                </p>
                <ul className="rescan-list">
                  {strays.copies.map((c) => (
                    <StrayRow
                      key={c.path}
                      path={c.path}
                      detail={`Same content as ${c.duplicateOf.docNumber}`}
                      reason={strays.reasons[c.path]}
                      disabled={strays.busy || strays.pending !== null}
                      onDelete={() => strays.ask([c.path])}
                    />
                  ))}
                </ul>
              </section>
            )}
            {strays.folders.length > 0 && (
              <section>
                <p>
                  Only PDFs directly inside a type folder are added. These folders hold more files,
                  so none of them were added.
                </p>
                <ul className="rescan-list">
                  {strays.folders.map((f) => (
                    <StrayRow
                      key={f.path}
                      path={f.path}
                      detail={plural(f.files, 'file', 'files')}
                      reason={strays.reasons[f.path]}
                      disabled={strays.busy || strays.pending !== null}
                      onDelete={() => strays.ask([f.path])}
                    />
                  ))}
                </ul>
              </section>
            )}
            {strays.deletedCount > 0 && (
              <p role="status">Deleted {plural(strays.deletedCount, 'item', 'items')}.</p>
            )}
            {strays.error && <Banner tone="danger">{strays.error.message}</Banner>}
            {result.missingFiles.length > 0 && (
              <section>
                <p>The PDF is no longer on disk for these documents. They were not deleted.</p>
                <ul className="rescan-list">
                  {result.missingFiles.map((d) => (
                    <li key={d.id}>
                      <button type="button" className="link-button" onClick={() => open(d.id)}>
                        {d.docNumber}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {strays.pending ? (
              <div className="form-actions stray-confirm">
                <p>{strays.question}</p>
                <Button onClick={strays.keep}>Keep</Button>
                <Button variant="danger" onClick={strays.confirm}>
                  Delete
                </Button>
              </div>
            ) : (
              <div className="form-actions">
                {strays.total > 0 && (
                  <Button
                    variant="danger"
                    disabled={strays.busy}
                    onClick={() => strays.ask(strays.allPaths())}
                  >
                    Delete all ({strays.total})
                  </Button>
                )}
                {result.added.length > 0 && (
                  <Button
                    onClick={() => {
                      onClose();
                      onFillIn();
                    }}
                  >
                    Fill in details
                  </Button>
                )}
                <Button variant="primary" onClick={onClose}>
                  Done
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
