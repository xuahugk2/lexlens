import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { doc, docItem } from '../test-support/fixtures';
import { DocumentRow } from './DocumentRow';

describe('DocumentRow', () => {
  it('shows the document facts with dates as DD-MM-YYYY', () => {
    render(<DocumentRow item={docItem()} onOpen={() => {}} />);
    expect(screen.getByText('Bộ luật Hình sự')).toBeInTheDocument();
    expect(screen.getByText('100/2015/QH13')).toBeInTheDocument();
    expect(screen.getByText('Quốc hội')).toBeInTheDocument();
    expect(screen.getByText('Issued 27-11-2015')).toBeInTheDocument();
    expect(screen.getByText('Effective 01-07-2016')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Sinh Hùng')).toBeInTheDocument();
  });

  it('shows the index state of the document', () => {
    const { rerender } = render(
      <DocumentRow
        item={docItem({ document: doc({ indexStatus: 'pending' }) })}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText('Indexing...')).toBeInTheDocument();
    rerender(
      <DocumentRow
        item={docItem({ document: doc({ indexStatus: 'need_ocr' }) })}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText('Not searchable yet')).toBeInTheDocument();
    rerender(
      <DocumentRow
        item={docItem({ document: doc({ indexStatus: 'failed', indexError: 'bad' }) })}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('copes with a missing effective date and signer', () => {
    render(
      <DocumentRow
        item={docItem({ document: doc({ effectiveDate: null, signer: null }) })}
        onOpen={() => {}}
      />,
    );
    expect(screen.queryByText(/Effective/)).not.toBeInTheDocument();
  });

  it('opens at page 1', async () => {
    const onOpen = vi.fn();
    render(<DocumentRow item={docItem()} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledWith(1, 1);
  });
});
