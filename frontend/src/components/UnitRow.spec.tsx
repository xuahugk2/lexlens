import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { doc, unitItem } from '../test-support/fixtures';
import { UnitRow } from './UnitRow';

describe('UnitRow', () => {
  it('shows the Article label, heading, highlighted snippet and where it sits', () => {
    render(<UnitRow item={unitItem(105)} onOpen={() => {}} />);
    const row = screen.getByRole('button', { name: /Điều 105/ });
    expect(within(row).getByText('Điều 105')).toBeInTheDocument();
    expect(within(row).getByText('Tội giết người')).toBeInTheDocument();
    const marks = row.querySelectorAll('mark');
    expect([...marks].map((m) => m.textContent)).toEqual(['giết', 'người']);
    expect(within(row).getByText('Luật')).toBeInTheDocument();
    expect(within(row).getByText('Bộ luật Hình sự')).toBeInTheDocument();
    expect(within(row).getByText('100/2015/QH13')).toBeInTheDocument();
    expect(within(row).getByText('Page 135')).toBeInTheDocument();
  });

  it('renders a hostile snippet as text, never as elements', () => {
    const item = unitItem(1);
    item.unit!.snippet = '<img src=x onerror=alert(1)> <script>boom()</script> <mark>ok</mark>';
    const { container } = render(<UnitRow item={item} onOpen={() => {}} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelectorAll('mark')).toHaveLength(1);
    expect(container).toHaveTextContent('<img src=x onerror=alert(1)>');
  });

  it('labels page and preamble units', () => {
    const page = unitItem(3);
    page.unit = { ...page.unit!, kind: 'page', label: undefined, heading: undefined, pageNo: 12 };
    const { rerender } = render(<UnitRow item={page} onOpen={() => {}} />);
    expect(screen.getAllByText('Page 12').length).toBeGreaterThan(0);
    const pre = unitItem(4);
    pre.unit = { ...pre.unit!, kind: 'preamble', label: undefined, heading: undefined, pageNo: 1 };
    rerender(<UnitRow item={pre} onOpen={() => {}} />);
    expect(screen.getByText('Preamble')).toBeInTheDocument();
  });

  it('shows the badges and the matched-words note', () => {
    const item = unitItem(2, {
      document: doc({ effectiveStatus: 'upcoming', needsMetadata: true }),
      termMatch: { matched: 3, total: 4 },
    });
    render(<UnitRow item={item} onOpen={() => {}} />);
    expect(screen.getByText('Not yet effective')).toBeInTheDocument();
    expect(screen.getByText('Needs metadata')).toBeInTheDocument();
    expect(screen.getByText('3 of 4 words')).toBeInTheDocument();
  });

  it('opens the document at the unit page when the row is clicked', async () => {
    const onOpen = vi.fn();
    render(<UnitRow item={unitItem(7)} onOpen={onOpen} />);
    await userEvent.click(screen.getByRole('button', { name: /Điều 7/ }));
    expect(onOpen).toHaveBeenCalledWith(1, 37);
  });

  it('has a separate Copy button that does not open the document', async () => {
    const onOpen = vi.fn();
    render(<UnitRow item={unitItem(7)} onOpen={onOpen} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(onOpen).not.toHaveBeenCalled();
  });
});
