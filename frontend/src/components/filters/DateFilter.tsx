import { useState } from 'react';
import { displayToIso, isoToDisplay } from '../../lib/dates';
import { FilterMenu } from './FilterMenu';

interface Range {
  issuedFrom: string | undefined;
  issuedTo: string | undefined;
}

function chipText(from?: string, to?: string): string | undefined {
  if (from && to) return `${isoToDisplay(from)} to ${isoToDisplay(to)}`;
  if (from) return `From ${isoToDisplay(from)}`;
  if (to) return `Until ${isoToDisplay(to)}`;
  return undefined;
}

export function DateFilter({
  from,
  to,
  onChange,
}: {
  from: string | undefined;
  to: string | undefined;
  onChange: (range: Range) => void;
}) {
  const [a, setA] = useState(from ? isoToDisplay(from) : '');
  const [b, setB] = useState(to ? isoToDisplay(to) : '');
  const [error, setError] = useState<string | null>(null);

  const apply = (close: () => void) => {
    const f = a.trim() ? (displayToIso(a) ?? undefined) : undefined;
    const t = b.trim() ? (displayToIso(b) ?? undefined) : undefined;
    if ((a.trim() && !f) || (b.trim() && !t)) {
      setError('Use DD-MM-YYYY, for example 31-01-2020.');
      return;
    }
    if (f && t && f > t) {
      setError('The start date is after the end date.');
      return;
    }
    setError(null);
    onChange({ issuedFrom: f, issuedTo: t });
    close();
  };

  return (
    <FilterMenu
      label="Issued"
      value={chipText(from, to)}
      clearLabel="Clear issued date filter"
      onClear={() => {
        setA('');
        setB('');
        setError(null);
        onChange({ issuedFrom: undefined, issuedTo: undefined });
      }}
      menuLabel="Issued date"
    >
      {(close) => (
        <form
          className="menu-form"
          onSubmit={(e) => {
            e.preventDefault();
            apply(close);
          }}
        >
          <label>
            From
            <input
              inputMode="numeric"
              placeholder="DD-MM-YYYY"
              value={a}
              onChange={(e) => setA(e.target.value)}
              autoFocus
            />
          </label>
          <label>
            To
            <input
              inputMode="numeric"
              placeholder="DD-MM-YYYY"
              value={b}
              onChange={(e) => setB(e.target.value)}
            />
          </label>
          {error && (
            <p className="menu-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="menu-apply">
            Apply
          </button>
        </form>
      )}
    </FilterMenu>
  );
}
