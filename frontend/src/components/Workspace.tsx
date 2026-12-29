import type { DocumentDto } from '@shared/contracts';
import type { PageState } from '../lib/url-state';
import { ResultList } from './ResultList';
import { ViewerPanel } from './ViewerPanel';

/** Coordinates the results list and the optional PDF viewer without owning either feature's state. */
export function Workspace({
  state,
  highlightTerms,
  inert,
  onOpen,
  onPage,
  onClose,
  onGone,
  onEdit,
  onDelete,
}: {
  state: PageState;
  highlightTerms: string[];
  inert?: boolean;
  onOpen: (docId: number, page: number) => void;
  onPage: (page: number) => void;
  onClose: () => void;
  onGone: () => void;
  onEdit: (document: DocumentDto) => void;
  onDelete: (document: DocumentDto) => void;
}) {
  return (
    <main className="workspace">
      <section className="results-column" aria-label="Results" inert={inert}>
        <ResultList state={state} onOpen={onOpen} />
      </section>
      {state.doc !== undefined && (
        <div className="viewer-column">
          <ViewerPanel
            docId={state.doc}
            page={state.p}
            terms={state.q.trim() === '' ? [] : highlightTerms}
            onPage={onPage}
            onClose={onClose}
            onGone={onGone}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
      )}
    </main>
  );
}
