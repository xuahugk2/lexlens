import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeApi } from './test-support/fake-api';
import { doc, facets, IDLE, searchResponse, unitItem } from './test-support/fixtures';
import { renderWithProviders } from './test-support/render';

afterEach(() => vi.unstubAllGlobals());

const routes = () => ({
  'GET /api/health': { json: { status: 'ok', indexReady: true, maxUploadBytes: 52428800 } },
  'GET /api/facets': { json: facets() },
  'GET /api/search': {
    json: searchResponse({
      items: [unitItem(1), unitItem(2), unitItem(3)],
      highlightTerms: ['giet'],
    }),
  },
  'GET /api/index/status': { json: IDLE },
  'GET /api/documents/:id': { json: doc() },
});

function Where() {
  const l = useLocation();
  return <output data-testid="where">{l.search}</output>;
}
const where = () => screen.getByTestId('where').textContent;

function mount(route: string) {
  fakeApi(routes());
  renderWithProviders(
    <>
      <App />
      <Where />
    </>,
    { route },
  );
}

// the three results are on pages 31, 32 and 33 of document 1;
// the default fake PDF has "giết" on pages 2 and 3

describe('App shortcuts', () => {
  it('/ focuses and selects the search box', async () => {
    mount('/?q=giet');
    const box = await screen.findByRole('searchbox', { name: 'Search documents' });
    await screen.findByText('Điều 1');
    screen.getByRole('button', { name: /Upload/ }).focus();
    await userEvent.keyboard('/');
    expect(box).toHaveFocus();
    expect(box).toHaveValue('giet');
  });

  it('does not type a slash into the box it focuses', async () => {
    mount('/?q=giet');
    const box = await screen.findByRole('searchbox', { name: 'Search documents' });
    await screen.findByText('Điều 1');
    box.blur();
    await userEvent.keyboard('/');
    expect(box).toHaveValue('giet');
  });

  it('j opens the first result when none is open, then the next and previous', async () => {
    mount('/?q=giet');
    await screen.findByText('Điều 1');
    (document.activeElement as HTMLElement).blur(); // the search box has focus on load
    await userEvent.keyboard('j');
    expect(where()).toContain('p=31');
    await userEvent.keyboard('j');
    expect(where()).toContain('p=32');
    await userEvent.keyboard('k');
    expect(where()).toContain('p=31');
  });

  it('j and k stop at the ends of the list', async () => {
    mount('/?q=giet&doc=1&p=33');
    await screen.findByText('Điều 3');
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('j');
    expect(where()).toContain('p=33');
  });

  it('k stays on the first result', async () => {
    mount('/?q=giet&doc=1&p=31');
    await screen.findByText('Điều 1');
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('k');
    expect(where()).toContain('p=31');
  });

  it('does not move through results while typing in the search box', async () => {
    mount('/?q=giet');
    const box = await screen.findByRole('searchbox', { name: 'Search documents' });
    await screen.findByText('Điều 1');
    await userEvent.click(box);
    await userEvent.keyboard('j');
    expect(box).toHaveValue('gietj');
    expect(where()).not.toContain('doc=');
  });

  it('n and Shift+n step through the matches of the open document', async () => {
    mount('/?q=giet&doc=1&p=2');
    expect(await screen.findByText('Match 1 of 2')).toBeInTheDocument();
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('n');
    expect(await screen.findByText('Match 2 of 2')).toBeInTheDocument();
    await userEvent.keyboard('{Shift>}n{/Shift}');
    expect(await screen.findByText('Match 1 of 2')).toBeInTheDocument();
  });

  it('n does nothing when no document is open', async () => {
    mount('/?q=giet');
    await screen.findByText('Điều 1');
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard('n');
    expect(where()).not.toContain('doc=');
  });

  it('shortcuts are off while a dialog is open', async () => {
    mount('/?q=giet');
    await screen.findByText('Điều 1');
    await userEvent.click(screen.getByRole('button', { name: /Upload/ }));
    await userEvent.keyboard('j');
    expect(where()).not.toContain('doc=');
  });
});
