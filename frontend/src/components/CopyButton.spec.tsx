import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { unitItem } from '../test-support/fixtures';
import { CopyButton } from './CopyButton';

const TEXT = 'Điều 7. Tội giết người\n1. Người nào giết\nngười thì bị phạt tù.';

let written: string[];
function stubClipboard(fail = false) {
  written = [];
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: vi.fn(async (t: string) => {
        if (fail) throw new Error('denied');
        written.push(t);
      }),
    },
  });
}

beforeEach(() => stubClipboard());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('CopyButton', () => {
  it('copies the Article text and the source line, then says Copied', async () => {
    const fake = fakeApi({ 'GET /api/units/:id': { json: { unitId: 7, text: TEXT } } });
    render(<CopyButton item={unitItem(7)} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(fake.calls.map((c) => c.url.pathname)).toEqual(['/api/units/7']);
    expect(written).toEqual([
      [
        'Điều 7. Tội giết người',
        '1. Người nào giết người thì bị phạt tù.',
        '',
        'Nguồn: Điều 7, Bộ luật Hình sự, 100/2015/QH13, trang 37',
      ].join('\n'),
    ]);
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
  });

  it('goes back to Copy after two seconds', async () => {
    fakeApi({ 'GET /api/units/:id': { json: { unitId: 7, text: TEXT } } });
    render(<CopyButton item={unitItem(7)} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await screen.findByRole('button', { name: 'Copied' });
    expect(
      await screen.findByRole('button', { name: 'Copy' }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it('says so when the browser refuses the clipboard', async () => {
    stubClipboard(true);
    fakeApi({ 'GET /api/units/:id': { json: { unitId: 7, text: TEXT } } });
    render(<CopyButton item={unitItem(7)} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('button', { name: 'Could not copy' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Could not copy');
  });

  it('says so when the server cannot be reached', async () => {
    fakeApi({ 'GET /api/units/:id': { networkError: true } });
    render(<CopyButton item={unitItem(7)} />);
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('button', { name: 'Could not copy' })).toBeInTheDocument();
    expect(written).toEqual([]);
  });

  it('is disabled while copying, so a double click asks once', async () => {
    const fake = fakeApi({ 'GET /api/units/:id': { json: { unitId: 7, text: TEXT } } });
    render(<CopyButton item={unitItem(7)} />);
    const btn = screen.getByRole('button', { name: 'Copy' });
    fireEvent.click(btn);
    fireEvent.click(btn); // both land before React re-renders
    await waitFor(() => expect(written).toHaveLength(1));
    expect(fake.calls).toHaveLength(1);
  });

  it('renders nothing for a document row', () => {
    const item = unitItem(1);
    delete item.unit;
    const { container } = render(<CopyButton item={item} />);
    expect(container).toBeEmptyDOMElement();
  });
});
