import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchBox } from './SearchBox';

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const box = () => screen.getByRole('searchbox', { name: 'Search documents' });

describe('SearchBox', () => {
  it('is focused on mount', () => {
    render(<SearchBox value="" onCommit={() => {}} />);
    expect(box()).toHaveFocus();
  });

  it('commits once, 250 ms after the last keystroke', async () => {
    const onCommit = vi.fn();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<SearchBox value="" onCommit={onCommit} />);
    await user.type(box(), 'giet');
    await act(() => vi.advanceTimersByTimeAsync(100));
    await user.type(box(), ' nguoi');
    expect(onCommit).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(260));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('giet nguoi');
  });

  it('does not commit in the middle of an IME composition', async () => {
    const onCommit = vi.fn();
    render(<SearchBox value="" onCommit={onCommit} />);
    fireEvent.compositionStart(box());
    fireEvent.change(box(), { target: { value: 'gie' } });
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.change(box(), { target: { value: 'giế' } });
    fireEvent.compositionEnd(box());
    await act(() => vi.advanceTimersByTimeAsync(260));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('giế');
  });

  it('shows a new value coming from the URL', () => {
    const { rerender } = render(<SearchBox value="a" onCommit={() => {}} />);
    rerender(<SearchBox value="b" onCommit={() => {}} />);
    expect(box()).toHaveValue('b');
  });

  it('does not commit a value that was not changed by typing', async () => {
    const onCommit = vi.fn();
    render(<SearchBox value="abc" onCommit={onCommit} />);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('lists the shortcuts in its tooltip', () => {
    render(<SearchBox value="" onCommit={() => {}} />);
    expect(screen.getByRole('searchbox')).toHaveAttribute(
      'title',
      'Shortcuts: / search, j k results, n N matches, Esc close',
    );
  });
});
