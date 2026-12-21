import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

/**
 * Modal built on the native <dialog>: Esc closes it and focus returns to what opened it.
 * With `docked`, a wide screen gets a column beside the page instead: no backdrop, and the
 * rest of the page (the PDF viewer) stays readable while the form is open.
 */
export function Dialog({
  title,
  onClose,
  closable = true,
  docked = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** False while a request is running: Escape and the close button then do nothing. */
  closable?: boolean;
  /** Sit beside the page, not over it, when the screen is wide enough. */
  docked?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const wide = useMediaQuery('(min-width: 1024px)');
  const side = docked && wide;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.open) el.close();
    if (side) el.show();
    else el.showModal();
  }, [side]);

  useEffect(() => {
    const el = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      if (el?.open) el.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={side ? 'ui-dialog is-docked' : 'ui-dialog'}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (closable) onClose();
      }}
      onKeyDown={(e) => {
        // a non-modal dialog gets no native Escape handling
        if (side && e.key === 'Escape') {
          e.preventDefault();
          if (closable) onClose();
        }
      }}
    >
      <div className="ui-dialog-head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="ui-icon-button"
          aria-label="Close"
          disabled={!closable}
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="ui-dialog-body">{children}</div>
    </dialog>
  );
}
