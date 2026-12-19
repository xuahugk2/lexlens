import type { SuggestionResponse } from '@shared/contracts';
import { useEffect, useRef, useState } from 'react';
import { suggestForFile } from '../lib/api';

export type FileSuggestion =
  { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; suggestion: SuggestionResponse };

/**
 * The first-page suggestion for the chosen PDF. An answer that arrives after another file was
 * chosen is dropped, and a failed call is not an error the user needs to see.
 */
export function useFileSuggestion(
  file: File | null,
  onReady?: (suggestion: SuggestionResponse) => void,
): FileSuggestion {
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  });
  const [result, setResult] = useState<{ file: File; value: FileSuggestion } | null>(null);
  useEffect(() => {
    if (!file) return;
    let current = true;
    suggestForFile(file).then(
      (suggestion) => {
        if (!current) return;
        setResult({ file, value: { status: 'ready', suggestion } });
        ready.current?.(suggestion);
      },
      () => current && setResult({ file, value: { status: 'failed' } }),
    );
    return () => {
      current = false;
    };
  }, [file]);
  if (!file) return { status: 'idle' };
  return result && result.file === file ? result.value : { status: 'loading' };
}
