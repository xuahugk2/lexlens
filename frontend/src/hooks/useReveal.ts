import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { ApiRequestError } from '../lib/api-error';

/** "Open folder": asks the server to show the PDF in Explorer. One request at a time. */
export function useReveal(docId: number) {
  const [status, setStatus] = useState<'idle' | 'working' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const reveal = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setStatus('working');
    setError(null);
    api('POST /api/documents/:id/reveal', { params: { id: docId } })
      .then(() => {
        if (!mounted.current) return;
        setStatus('done');
        timer.current = setTimeout(() => setStatus('idle'), 3000);
      })
      .catch((err: unknown) => {
        if (!mounted.current) return;
        setStatus('idle');
        setError(err instanceof ApiRequestError ? err.message : 'Could not open the folder.');
      })
      .finally(() => {
        busy.current = false;
      });
  }, [docId]);

  return { reveal, status, error };
}
