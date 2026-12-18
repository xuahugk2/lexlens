import type { SortOrder } from '@shared/contracts';
import { FilterMenu } from './FilterMenu';

const OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'issued_desc', label: 'Newest issued' },
];

export function SortMenu({
  value,
  onChange,
}: {
  value: SortOrder;
  onChange: (v: SortOrder) => void;
}) {
  const current = OPTIONS.find((o) => o.value === value) ?? OPTIONS[0];
  return (
    <FilterMenu label={`Sort: ${current.label}`} menuLabel="Sort results" align="end">
      {(close) =>
        OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === current.value}
            onClick={() => {
              onChange(o.value);
              close();
            }}
          >
            {o.label}
          </button>
        ))
      }
    </FilterMenu>
  );
}
