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
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setQuery('');
      setActiveIndex(0);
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
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === 'Enter' && filtered.length > 0) {
                event.preventDefault();
                onClose();
                filtered[Math.min(activeIndex, filtered.length - 1)].run();
              }
            }}
            aria-activedescendant={filtered.length > 0 ? `command-${activeIndex}` : undefined}
            placeholder="Search commands…"
            aria-label="Search commands"
          />
          <kbd>ESC</kbd>
        </label>
        <div className="command-palette-list" role="listbox" aria-label="Available commands">
          {filtered.length === 0 ? (
            <p className="command-palette-empty">No matching commands.</p>
          ) : filtered.map((command, index) => (
            <button
              type="button"
              className="command-palette-item"
              key={command.label}
              id={`command-${index}`}
              role="option"
              aria-selected={activeIndex === index}
              onMouseEnter={() => setActiveIndex(index)}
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
