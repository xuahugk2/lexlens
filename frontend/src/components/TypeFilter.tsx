import type { DocumentTypeDto } from '@shared/contracts';
import { FilterMenu } from './filters/FilterMenu';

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
  const selected = types.find((t) => t.id === selectedId);
  return (
    <FilterMenu
      label="Type"
      value={selected?.nameVi}
      swatch={selected?.color}
      clearLabel="Clear type filter"
      onClear={() => onChange(undefined)}
      menuLabel="Document type"
    >
      {(close) => (
        <>
          <button
            type="button"
            aria-pressed={!selected}
            onClick={() => {
              onChange(undefined);
              close();
            }}
          >
            All types
          </button>
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === selectedId}
              onClick={() => {
                onChange(t.id);
                close();
              }}
            >
              <span className="ui-swatch" style={{ backgroundColor: t.color }} aria-hidden="true" />
              <span>{t.nameVi}</span>
              <span className="count">{t.documentCount}</span>
            </button>
          ))}
        </>
      )}
    </FilterMenu>
  );
}
