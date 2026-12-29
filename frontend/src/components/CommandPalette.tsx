import { useEffect, useMemo, useRef, useState } from 'react';

export type PaletteCommand = {
  label: string;
  description: string;
  shortcut?: string;
  run: () => void;
};

export function CommandPalette({
  open,
  commands,
  onClose,
}: {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setQuery('');
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.description}`.toLocaleLowerCase().includes(term),
    );
  }, [commands, query]);

  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-label="Command palette"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="command-palette-panel">
        <label className="command-palette-search">
          <span aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search commands…"
            aria-label="Search commands"
          />
          <kbd>ESC</kbd>
        </label>
        <div className="command-palette-list" role="listbox" aria-label="Available commands">
          {filtered.length === 0 ? (
            <p className="command-palette-empty">No matching commands.</p>
          ) : filtered.map((command) => (
            <button
              type="button"
              className="command-palette-item"
              key={command.label}
              role="option"
              aria-selected="false"
              onClick={() => {
                onClose();
                command.run();
              }}
            >
              <span className="command-palette-item-copy">
                <strong>{command.label}</strong>
                <small>{command.description}</small>
              </span>
              {command.shortcut && <kbd>{command.shortcut}</kbd>}
              <span className="command-palette-arrow" aria-hidden="true">↵</span>
            </button>
          ))}
        </div>
        <footer className="command-palette-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Run command</span>
          <span><kbd>Ctrl</kbd> <kbd>K</kbd> Open</span>
        </footer>
      </div>
    </dialog>
  );
}
