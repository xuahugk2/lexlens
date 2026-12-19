import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useShortcuts, type ShortcutHandlers } from './useShortcuts';

function Probe({ handlers, children }: { handlers: ShortcutHandlers; children?: React.ReactNode }) {
  useShortcuts(handlers);
  return <div>{children}</div>;
}

function setup(extra?: React.ReactNode) {
  const h = { focusSearch: vi.fn(), step: vi.fn(), match: vi.fn() };
  const view = render(<Probe handlers={h}>{extra}</Probe>);
  return { h, ...view };
}

describe('useShortcuts', () => {
  it('maps / j k n N to their handlers', () => {
    const { h } = setup();
    fireEvent.keyDown(document.body, { key: '/' });
    fireEvent.keyDown(document.body, { key: 'j' });
    fireEvent.keyDown(document.body, { key: 'k' });
    fireEvent.keyDown(document.body, { key: 'n' });
    fireEvent.keyDown(document.body, { key: 'N', shiftKey: true });
    expect(h.focusSearch).toHaveBeenCalledTimes(1);
    expect(h.step.mock.calls).toEqual([[1], [-1]]);
    expect(h.match.mock.calls).toEqual([[1], [-1]]);
  });

  it('prevents the default of / so the slash is not typed', () => {
    setup();
    const ev = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    document.body.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('ignores keys typed into inputs, textareas, selects and editable elements', () => {
    const { h, container } = setup(
      <>
        <input aria-label="i" />
        <textarea aria-label="t" />
        <select aria-label="s" />
        <div contentEditable suppressContentEditableWarning data-testid="ce" />
      </>,
    );
    for (const el of [
      container.querySelector('input')!,
      container.querySelector('textarea')!,
      container.querySelector('select')!,
      container.querySelector('[contenteditable]')!,
    ]) {
      fireEvent.keyDown(el, { key: 'j' });
      fireEvent.keyDown(el, { key: '/' });
    }
    expect(h.step).not.toHaveBeenCalled();
    expect(h.focusSearch).not.toHaveBeenCalled();
  });

  it('ignores keys with Ctrl, Alt or Meta held', () => {
    const { h } = setup();
    fireEvent.keyDown(document.body, { key: 'j', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'k', altKey: true });
    fireEvent.keyDown(document.body, { key: 'n', metaKey: true });
    expect(h.step).not.toHaveBeenCalled();
    expect(h.match).not.toHaveBeenCalled();
  });

  it('ignores keys while a dialog or a menu is open', () => {
    const { h, container } = setup();
    const menu = document.createElement('button');
    menu.setAttribute('aria-expanded', 'true');
    container.appendChild(menu);
    fireEvent.keyDown(document.body, { key: 'j' });
    menu.remove();
    const dlg = document.createElement('dialog');
    dlg.setAttribute('open', '');
    document.body.appendChild(dlg);
    fireEvent.keyDown(document.body, { key: 'j' });
    dlg.remove();
    expect(h.step).not.toHaveBeenCalled();
  });

  it('ignores keys another handler already took, and keys with no handler', () => {
    const h = { step: vi.fn() };
    render(<Probe handlers={h} />);
    const ev = new KeyboardEvent('keydown', { key: 'j', bubbles: true, cancelable: true });
    ev.preventDefault();
    document.body.dispatchEvent(ev);
    fireEvent.keyDown(document.body, { key: '/' });
    expect(h.step).not.toHaveBeenCalled();
  });

  it('stops listening after unmount', () => {
    const { h, unmount } = setup();
    unmount();
    fireEvent.keyDown(document.body, { key: 'j' });
    expect(h.step).not.toHaveBeenCalled();
  });
});
