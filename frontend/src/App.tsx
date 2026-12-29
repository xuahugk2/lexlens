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
