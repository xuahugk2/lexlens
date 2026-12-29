import { CommandPalette } from './components/CommandPalette';
import { DeleteDialog } from './components/DeleteDialog';
import { DocumentForm } from './components/DocumentForm';
import { FilterRow } from './components/FilterRow';
import { RescanDialog } from './components/RescanDialog';
import { TopBar } from './components/TopBar';
import { Workspace } from './components/Workspace';
import { Banner } from './components/ui/Banner';
import { useAppController } from './hooks/useAppController';

export function App() {
  const {
    state,
    form,
    setForm,
    deleting,
    setDeleting,
    rescanning,
    setRescanning,
    paletteOpen,
    setPaletteOpen,
    behindOverlay,
    health,
    facets,
    indexStatus,
    highlightTerms,
    unreachable,
    commands,
    update,
    onSearch,
    onOpen,
    closeDoc,
    openNext,
  } = useAppController();

  return (
    <div className="app">
      <TopBar
        inert={behindOverlay}
        q={state.q}
        onSearch={onSearch}
        onUpload={() => setForm({ mode: 'upload' })}
        onRescan={() => setRescanning(true)}
        onOpenCommands={() => setPaletteOpen(true)}
      />
      <CommandPalette
        open={paletteOpen}
        commands={commands}
        onClose={() => setPaletteOpen(false)}
      />
      <div className="app-main">
        <section className="welcome-panel" aria-labelledby="welcome-title">
          <div className="welcome-copy">
            <span className="eyebrow"><span className="eyebrow-dot" /> DOCUMENT INTELLIGENCE WORKSPACE</span>
            <h2 id="welcome-title">Every document.<br /><em>One clear view.</em></h2>
            <p>Find the detail you need, follow every article, and keep your document library in order.</p>
            <div className="welcome-points">
              <span><i className="point-icon point-search">⌕</i> Precise search</span>
              <span><i className="point-icon point-pages">▤</i> Article-level results</span>
              <span><i className="point-icon point-reader">▧</i> Focused PDF reader</span>
            </div>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-glow" />
            <div className="art-document art-document-back">
              <span className="art-doc-line short" /><span className="art-doc-line" /><span className="art-doc-line" />
              <span className="art-doc-line medium" />
            </div>
            <div className="art-document art-document-front">
              <span className="art-doc-mark">L</span>
              <span className="art-doc-kicker">DOCUMENT / 2026</span>
              <span className="art-doc-title">A library<br />in focus.</span>
              <span className="art-doc-rule" />
              <span className="art-doc-line" /><span className="art-doc-line medium" /><span className="art-doc-line short" />
              <span className="art-doc-page">01 / 24</span>
            </div>
            <div className="art-float art-float-search"><span>⌕</span><div><b>Smart search</b><small>Find what matters</small></div></div>
            <div className="art-float art-float-pdf"><span>▤</span><div><b>PDF reader</b><small>Read in context</small></div></div>
          </div>
          <div className="welcome-index">LEXLENS <span>·</span> YOUR KNOWLEDGE, ORGANIZED</div>
        </section>
        {unreachable && <Banner tone="danger">{unreachable}</Banner>}
        {health.data && !health.data.indexReady && <Banner>Search index is loading</Banner>}
        {indexStatus.data?.rebuilding && <Banner>Rebuilding search index…</Banner>}
        <FilterRow state={state} facets={facets.data} inert={behindOverlay} onChange={update} />
        <Workspace
          state={state}
          highlightTerms={highlightTerms}
          inert={behindOverlay}
          onOpen={onOpen}
          onPage={(page) => update({ p: page })}
          onClose={() => closeDoc()}
          onGone={() => closeDoc(false)}
          onEdit={(document) => setForm({ mode: 'edit', document })}
          onDelete={setDeleting}
        />
      </div>
      {rescanning && (
        <RescanDialog
          onClose={() => setRescanning(false)}
          onOpenDocument={(id) => update({ doc: id, p: undefined }, true)}
          onFillIn={() => void openNext(0)}
        />
      )}
      {deleting && (
        <DeleteDialog
          document={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            if (state.doc === deleting.id) closeDoc(false);
            setDeleting(null);
          }}
        />
      )}
      {form && (
        <DocumentForm
          key={form.mode === 'edit' ? form.document.id : 'upload'}
          {...form}
          onDone={(saved) =>
            form.mode === 'edit' && form.document.needsMetadata
              ? void openNext(saved.id)
              : setForm(null)
          }
          onSkip={form.mode === 'edit' ? () => void openNext(form.document.id) : undefined}
          onClose={() => setForm(null)}
          onOpenExisting={(id) => {
            setForm(null);
            update({ doc: id, p: 1 }, true);
          }}
        />
      )}
    </div>
  );
}
