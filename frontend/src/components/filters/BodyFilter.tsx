import { useState } from 'react';
import { fold } from '../../lib/fold';
import { FilterMenu } from './FilterMenu';
import { Input } from '../motion/input';

export function BodyFilter({
  bodies,
  value,
  onChange,
}: {
  bodies: { name: string; count: number }[];
  value: string | undefined;
  onChange: (v: string | undefined) => void;
}) {
  const [find, setFind] = useState('');
  const needle = fold(find);
  const shown = bodies.filter((b) => fold(b.name).includes(needle));
  return (
    <FilterMenu
      label="Issuing body"
      value={value}
      clearLabel="Clear issuing body filter"
      onClear={() => onChange(undefined)}
      menuLabel="Issuing body"
    >
      {(close) => (
        <>
          <Input
            type="search"
            className="w-full"
            classNames={{ field: 'menu-search-field', input: 'menu-search' }}
            aria-label="Find an issuing body"
            placeholder="Find an issuing body"
            value={find}
            onChange={setFind}
            autoFocus
          />
          {shown.length === 0 && <p className="menu-empty">No issuing body matches.</p>}
          {shown.map((b) => (
            <button
              key={b.name}
              type="button"
              aria-pressed={b.name === value}
              onClick={() => {
                onChange(b.name);
                close();
              }}
            >
              <span>{b.name}</span>
              <span className="count">{b.count}</span>
            </button>
          ))}
        </>
      )}
    </FilterMenu>
  );
}
