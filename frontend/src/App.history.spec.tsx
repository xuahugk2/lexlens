import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeApi } from './test-support/fake-api';
import { doc, facets, IDLE, searchResponse } from './test-support/fixtures';
import { renderWithProviders } from './test-support/render';

afterEach(() => vi.unstubAllGlobals());

function Probe({ log }: { log: string[] }) {
  const loc = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    log.push(loc.search);
  }, [loc, log]);
  return <button onClick={() => navigate(-1)}>history back</button>;
}

const base = () => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  'GET /api/search': { json: searchResponse() },
  'GET /api/index/status': { json: IDLE },
});
const notFound = {
  status: 404,
  json: { statusCode: 404, error: 'Not Found', code: 'NOT_FOUND', message: 'Document not found.' },
};

describe('history', () => {
  it('does not bounce back into a document that no longer exists', async () => {
    fakeApi({ ...base(), 'GET /api/documents/:id': notFound });
    const log: string[] = [];
    renderWithProviders(
      <>
        <App />
        <Probe log={log} />
      </>,
      { history: ['/', '/?doc=99999'], historyIndex: 1 },
    );
    await waitFor(() => expect(log.at(-1)).toBe(''));
    await act(async () => userEvent.click(screen.getByRole('button', { name: 'history back' })));
    await new Promise((r) => setTimeout(r, 50));
    expect(log.slice(1).filter((s) => s.includes('doc=99999'))).toHaveLength(0);
  });

  it('does not leave the deleted document in the back history', async () => {
    fakeApi({
      ...base(),
      'GET /api/documents/:id': { json: doc() },
      'DELETE /api/documents/:id': { status: 204 },
    });
    const log: string[] = [];
    renderWithProviders(
      <>
        <App />
        <Probe log={log} />
      </>,
      { history: ['/', '/?doc=1&p=2'], historyIndex: 1 },
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Delete document' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete document' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete document' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'history back' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(log.at(-1)).toBe('');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });
});
