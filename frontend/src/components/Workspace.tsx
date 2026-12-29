import type { DocumentDto } from '@shared/contracts';
import type { PageState } from '../lib/url-state';
import { ResultList } from './ResultList';
import { ViewerPanel } from './ViewerPanel';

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
  const hasViewer = state.doc !== undefined;
  return (
    <section className="workspace-section" aria-label="Document workspace">
      <div className="workspace-heading">
        <div>
          <span className="section-kicker">{hasViewer ? 'READING WORKSPACE' : 'YOUR LIBRARY'}</span>
          <h2>{state.q.trim() ? 'Search results' : hasViewer ? 'Reading your document' : 'Browse documents'}</h2>
          <p>{state.q.trim()
            ? 'Relevant documents and matching passages, gathered in one place.'
            : 'Select a document to open its PDF, inspect its details, and explore matching articles.'}</p>
        </div>
        <div className="workspace-shortcuts" aria-label="Keyboard shortcuts">
          <span><kbd>J</kbd><kbd>K</kbd> Navigate results</span>
          <span><kbd>N</kbd> Next match</span>
        </div>
      </div>
      <main className={`workspace ${hasViewer ? 'has-viewer' : 'is-browsing'}`}>
        <section className="results-column" aria-label="Results" inert={inert}>
          <ResultList state={state} onOpen={onOpen} />
        </section>
        {hasViewer && (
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
    </section>
  );
}
