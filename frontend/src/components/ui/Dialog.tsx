import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Modal built on the native <dialog>: Esc closes it and focus returns to what opened it. */
export function Dialog({
  title,
  onClose,
  closable = true,
  children,
}: {
  title: string;
  onClose: () => void;
  /** False while a request is running: Escape and the close button then do nothing. */
  closable?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (closable) onClose();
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
