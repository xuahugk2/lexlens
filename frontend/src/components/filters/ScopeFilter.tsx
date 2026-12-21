import { FilterMenu } from './FilterMenu';

/** What the query is matched against: everything, or only Article labels and titles. */
export function ScopeFilter({
  value,
  onChange,
}: {
  value: 'titles' | undefined;
  onChange: (v: 'titles' | undefined) => void;
}) {
  return (
    <FilterMenu
      label="Search in"
      value={value === 'titles' ? 'Article titles' : undefined}
      clearLabel="Search in everything"
      onClear={() => onChange(undefined)}
      menuLabel="Search in"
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
            Everything
          </button>
          <button
            type="button"
            aria-pressed={value === 'titles'}
            onClick={() => {
              onChange('titles');
              close();
            }}
          >
            Article titles
          </button>
        </>
      )}
    </FilterMenu>
  );
}
