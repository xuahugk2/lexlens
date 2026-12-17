import type { DocumentTypeDto } from '@shared/contracts';
import { useEffect, useRef, useState } from 'react';

/** A chip that opens a menu of document types with their document counts. */
export function TypeFilter({
  types,
  selectedId,
  onChange,
}: {
  types: DocumentTypeDto[];
  selectedId: number | undefined;
  onChange: (id: number | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const selected = types.find((t) => t.id === selectedId);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        chip.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (id: number | undefined) => {
    onChange(id);
    setOpen(false);
  };

  return (
    <div
      className="type-filter"
      ref={root}
      onBlur={(e) => {
        if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <div className={`filter-chip${selected ? ' is-active' : ''}`}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {selected && (
            <span
              className="ui-swatch"
              style={{ backgroundColor: selected.color }}
              aria-hidden="true"
            />
          )}
          {selected ? selected.nameVi : 'Type'}
          <span aria-hidden="true" className="caret">
            ▾
          </span>
        </button>
        {selected && (
          <button
            type="button"
            className="ui-chip-clear"
            aria-label="Clear type filter"
            onClick={() => choose(undefined)}
          >
            ×
          </button>
        )}
      </div>
      {open && (
        <div role="group" aria-label="Document type" className="menu">
          <button type="button" aria-pressed={!selected} onClick={() => choose(undefined)}>
            All types
          </button>
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === selectedId}
              onClick={() => choose(t.id)}
            >
              <span className="ui-swatch" style={{ backgroundColor: t.color }} aria-hidden="true" />
              <span>{t.nameVi}</span>
              <span className="count">{t.documentCount}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
