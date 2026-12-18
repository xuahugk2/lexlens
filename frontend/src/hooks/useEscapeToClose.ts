import { useEffect, useRef } from 'react';

/**
 * Escape closes the viewer, unless something else on top is using it: an open dialog,
 * an open menu, or a handler that already took the key.
 */
export function useEscapeToClose(onClose: () => void, enabled: boolean) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      if (document.querySelector('[aria-expanded="true"]')) return;
      latest.current();
    };
    // capture: runs before the menu's own Escape handler changes what is open
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}
