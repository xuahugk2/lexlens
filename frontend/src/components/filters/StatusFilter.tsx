import type { EffectiveStatus } from '@shared/contracts';
import { FilterMenu } from './FilterMenu';

const OPTIONS: { value: EffectiveStatus; label: string }[] = [
  { value: 'in_force', label: 'In force' },
  { value: 'upcoming', label: 'Upcoming' },
];

export function StatusFilter({
  value,
  onChange,
}: {
  value: EffectiveStatus | undefined;
  onChange: (v: EffectiveStatus | undefined) => void;
}) {
  return (
    <FilterMenu
      label="Status"
      value={OPTIONS.find((o) => o.value === value)?.label}
      clearLabel="Clear status filter"
      onClear={() => onChange(undefined)}
      menuLabel="Status"
    >
      {(close) => (
        <>
          <button
            type="button"
            aria-pressed={value === undefined}
            onClick={() => {
              onChange(undefined);
              close();
            }}
          >
            Any status
          </button>
          {OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={value === o.value}
              onClick={() => {
                onChange(o.value);
                close();
              }}
            >
              {o.label}
            </button>
          ))}
        </>
      )}
    </FilterMenu>
  );
}
