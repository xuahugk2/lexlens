import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MatchControls } from './MatchControls';

describe('MatchControls', () => {
  it('shows the position and calls previous and next', async () => {
    const prev = vi.fn();
    const next = vi.fn();
    render(
      <MatchControls
        state={{ kind: 'ready', current: 2, total: 7 }}
        onPrevious={prev}
        onNext={next}
      />,
    );
    expect(screen.getByText('Match 2 of 7')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous match' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(prev).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('disables the buttons without matches and says why', () => {
    render(<MatchControls state={{ kind: 'empty' }} onPrevious={() => {}} onNext={() => {}} />);
    expect(screen.getByText('No matches in this document')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next match' })).toBeDisabled();
  });

  it('renders nothing when there are no search words', () => {
    const { container } = render(
      <MatchControls state={{ kind: 'none' }} onPrevious={() => {}} onNext={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
