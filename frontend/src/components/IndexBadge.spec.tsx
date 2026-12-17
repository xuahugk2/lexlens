import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IndexBadge } from './IndexBadge';

describe('IndexBadge', () => {
  it('labels each state a user can see', () => {
    const { rerender } = render(<IndexBadge status="pending" />);
    expect(screen.getByText('Indexing...')).toBeInTheDocument();
    rerender(<IndexBadge status="need_ocr" />);
    expect(screen.getByText('Not searchable yet')).toBeInTheDocument();
    rerender(<IndexBadge status="failed" indexError="The PDF is corrupt and cannot be read." />);
    expect(screen.getByText('Failed')).toHaveAttribute(
      'title',
      'The PDF is corrupt and cannot be read.',
    );
  });
  it('renders nothing for a finished document', () => {
    const { container } = render(<IndexBadge status="done" />);
    expect(container).toBeEmptyDOMElement();
  });
});
