export type MatchState =
  | { kind: 'none' }
  | { kind: 'reading' }
  | { kind: 'empty' }
  | { kind: 'ready'; current: number | null; total: number };

export function MatchControls({
  state,
  onPrevious,
  onNext,
}: {
  state: MatchState;
  onPrevious: () => void;
  onNext: () => void;
}) {
  if (state.kind === 'none') return null;
  const ready = state.kind === 'ready';
  const label = ready
    ? state.current === null
      ? `${state.total} ${state.total === 1 ? 'match' : 'matches'}`
      : `Match ${state.current} of ${state.total}`
    : state.kind === 'reading'
      ? 'Reading text…'
      : 'No matches in this document';
  return (
    <div className="match-controls">
      <span className="match-count" role="status">
        {label}
      </span>
      <button type="button" className="ui-button" disabled={!ready} onClick={onPrevious}>
        Previous match
      </button>
      <button type="button" className="ui-button" disabled={!ready} onClick={onNext}>
        Next match
      </button>
    </div>
  );
}
