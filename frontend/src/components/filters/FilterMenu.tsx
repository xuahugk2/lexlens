import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

/**
 * The chip every filter shares: a button that opens a menu, and, when the filter is active,
 * shows its value with a × that clears it. `children` gets `close` to shut the menu after a pick.
 */
export function FilterMenu({
  label,
  value,
  swatch,
  clearLabel,
  onClear,
  menuLabel,
  align = 'start',
  children,
}: {
  /** Chip text while no value is set. */
  label: string;
  /** Chip text while a value is set; the chip then looks active. */
  value?: string;
  swatch?: string;
  /** Accessible name of the × button; without `onClear` there is none. */
  clearLabel?: string;
  onClear?: () => void;
  menuLabel: string;
  align?: 'start' | 'end';
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const active = value !== undefined;
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        chip.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      className="type-filter"
      ref={root}
      onBlur={(e) => {
        if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <div className={`filter-chip${active ? ' is-active' : ''}`}>
        <motion.button
          ref={chip}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          whileTap={reduce ? undefined : { scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        >
          {swatch && (
            <span className="ui-swatch" style={{ backgroundColor: swatch }} aria-hidden="true" />
          )}
          {value ?? label}
          <span aria-hidden="true" className="caret">
            ▾
          </span>
        </motion.button>
        {active && onClear && (
          <button
            type="button"
            className="ui-chip-clear"
            aria-label={clearLabel}
            onClick={() => {
              onClear();
              setOpen(false);
            }}
          >
            ×
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            role="group"
            aria-label={menuLabel}
            className={`menu${align === 'end' ? ' menu-end' : ''}`}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -5, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
