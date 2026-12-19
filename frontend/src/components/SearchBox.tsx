import { useEffect, useRef, useState } from 'react';

const DEBOUNCE_MS = 250;

/**
 * The search field. It commits the text 250 ms after the last keystroke and never while an
 * IME composition (Vietnamese Telex or VNI) is still open, so half-typed words are not searched.
 */
export function SearchBox({ value, onCommit }: { value: string; onCommit: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [composing, setComposing] = useState(false);
  const lastCommitted = useRef(value);

  useEffect(() => {
    if (value !== lastCommitted.current) {
      lastCommitted.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (composing || text === lastCommitted.current) return;
    const timer = setTimeout(() => {
      lastCommitted.current = text;
      onCommit(text);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, composing, onCommit]);

  return (
    <input
      type="search"
      className="search-box"
      aria-label="Search documents"
      title="Shortcuts: / search, j k results, n N matches, Esc close"
      placeholder="Search by a few words, a number or an Article"
      autoFocus
      autoComplete="off"
      spellCheck={false}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={(e) => {
        setText(e.currentTarget.value);
        setComposing(false);
      }}
    />
  );
}
