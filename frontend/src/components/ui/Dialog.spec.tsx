import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

describe('Dialog', () => {
  it('is named by its title and shows its content', () => {
    render(
      <Dialog title="Delete document" onClose={() => {}}>
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Delete document' })).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('calls onClose when the dialog is cancelled with Escape', async () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Edit" onClose={onClose}>
        <button>Inside</button>
      </Dialog>,
    );
    screen
      .getByRole('dialog', { name: 'Edit' })
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Dialog (docked)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const screenWidth = (wide: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: wide && query === '(min-width: 1024px)',
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));

  it('sits beside the page, not over it, on a wide screen', () => {
    screenWidth(true);
    const modal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const plain = vi.spyOn(HTMLDialogElement.prototype, 'show');
    render(
      <Dialog title="Edit" docked onClose={() => {}}>
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Edit' })).toHaveClass('is-docked');
    expect(plain).toHaveBeenCalledTimes(1);
    expect(modal).not.toHaveBeenCalled();
  });

  it('stays a centred modal on a narrow screen', () => {
    screenWidth(false);
    const modal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    render(
      <Dialog title="Edit" docked onClose={() => {}}>
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Edit' })).not.toHaveClass('is-docked');
    expect(modal).toHaveBeenCalledTimes(1);
  });

  it('stays a modal when not asked to dock, even on a wide screen', () => {
    screenWidth(true);
    render(
      <Dialog title="Upload" onClose={() => {}}>
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Upload' })).not.toHaveClass('is-docked');
  });

  it('closes on Escape when docked, unless a request is running', async () => {
    screenWidth(true);
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog title="Edit" docked onClose={onClose}>
        <button>Inside</button>
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Inside' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(
      <Dialog title="Edit" docked closable={false} onClose={onClose}>
        <button>Inside</button>
      </Dialog>,
    );
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
