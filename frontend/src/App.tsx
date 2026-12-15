import { useEffect, useState } from 'react';
import type { HealthResponse } from '@shared/contracts';

export function App() {
  const [status, setStatus] = useState<'loading' | 'ok' | 'down'>('loading');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? (r.json() as Promise<HealthResponse>) : Promise.reject(new Error())))
      .then((h) => setStatus(h.status === 'ok' ? 'ok' : 'down'))
      .catch(() => setStatus('down'));
  }, []);

  return (
    <main>
      <h1>LexLens</h1>
      <p>
        {status === 'loading'
          ? 'Checking server…'
          : status === 'ok'
            ? 'Server: ok'
            : 'Server unreachable.'}
      </p>
    </main>
  );
}
