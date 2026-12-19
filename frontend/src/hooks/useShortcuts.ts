import { useEffect, useRef } from 'react';

export interface ShortcutHandlers {
  /** `/` */
  focusSearch?: () => void;
  /** `j` (1) and `k` (-1): move to the next or previous result and open it. */
  step?: (dir: 1 | -1) => void;
  /** `n` (1) and `Shift+n` (-1): next or previous match in the open document. */
  match?: (dir: 1 | -1) => void;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['', 'true', 'plaintext-only'].includes(target.getAttribute('contenteditable') ?? 'false') ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  );
}

/**
 * Single-key shortcuts. They never fire while the person types, with Ctrl/Alt/Meta held, while
 * a dialog or menu is open, or when another handler already took the key. Each component
 * registers only the keys it owns; a key with no handler is left alone.
 */
export function useShortcuts(handlers: ShortcutHandlers) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (isEditable(e.target)) return;
      if (document.querySelector('dialog[open]')) return;
      if (document.querySelector('[aria-expanded="true"]')) return;
      const h = latest.current;
      switch (e.key) {
        case '/':
          if (!h.focusSearch) return;
          e.preventDefault();
          h.focusSearch();
          return;
        case 'j':
        case 'k':
          h.step?.(e.key === 'j' ? 1 : -1);
          return;
        case 'n':
          h.match?.(1);
          return;
        case 'N':
          h.match?.(-1);
          return;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
