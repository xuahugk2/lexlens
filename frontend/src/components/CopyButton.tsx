import { useEffect, useRef, useState } from 'react';
import type { SearchResultItem } from '@shared/contracts';
import { api } from '../lib/api';
import { formatForCopy } from '../lib/copy-text';

type State = 'idle' | 'working' | 'copied' | 'failed';

const LABEL: Record<State, string> = {
  idle: 'Copy',
  working: 'Copy',
  copied: 'Copied',
  failed: 'Could not copy',
};

/** Copies one result's full text with a line saying where it came from. */
export function CopyButton({ item }: { item: SearchResultItem }) {
  const [state, setState] = useState<State>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busy = useRef(false); // state lags behind a fast double click, a ref does not
  useEffect(() => () => clearTimeout(timer.current), []);

  const { unit, document } = item;
  if (!unit) return null;

  const copy = async () => {
    if (busy.current) return;
    busy.current = true;
    clearTimeout(timer.current);
    setState('working');
    let next: State = 'copied';
    try {
      const { text } = await api('GET /api/units/:id', { params: { id: unit.unitId } });
      await navigator.clipboard.writeText(formatForCopy({ text, unit, document }));
    } catch {
      next = 'failed';
    }
    busy.current = false;
    setState(next);
    timer.current = setTimeout(() => setState('idle'), next === 'failed' ? 4000 : 2000);
  };

  return (
    <>
      <button
        type="button"
        className={`copy-button${state === 'copied' ? ' is-done' : ''}`}
        disabled={state === 'working'}
        onClick={() => void copy()}
      >
        {LABEL[state]}
      </button>
      {(state === 'copied' || state === 'failed') && (
        <span role="status" className="sr-only">
          {LABEL[state]}
        </span>
      )}
    </>
  );
}
