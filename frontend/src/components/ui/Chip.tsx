import type { ReactNode } from 'react';

export function Chip({
  label,
  color,
  onClear,
  clearLabel,
  children,
}: {
  label: string;
  color?: string;
  onClear?: () => void;
  clearLabel?: string;
  children?: ReactNode;
}) {
  return (
    <span className="ui-chip">
      {color && (
        <span className="ui-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
      )}
      <span>{label}</span>
      {children}
      {onClear && (
        <button
          type="button"
          className="ui-chip-clear"
          aria-label={clearLabel ?? `Clear ${label}`}
          onClick={onClear}
        >
          ×
        </button>
      )}
    </span>
  );
}
