import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BodyFilter } from './BodyFilter';
import { DateFilter } from './DateFilter';
import { ScopeFilter } from './ScopeFilter';
import { SortMenu } from './SortMenu';
import { StatusFilter } from './StatusFilter';

const bodies = [
  { name: 'Chính phủ', count: 3 },
  { name: 'Quốc hội', count: 2 },
  { name: 'Bộ Công an', count: 1 },
];

describe('BodyFilter', () => {
  it('narrows the list as you type, ignoring accents', async () => {
    const onChange = vi.fn();
    render(<BodyFilter bodies={bodies} value={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Issuing body' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find an issuing body' }), 'quoc');
    expect(screen.queryByRole('button', { name: /Chính phủ/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Quốc hội/ }));
    expect(onChange).toHaveBeenCalledWith('Quốc hội');
  });
  it('shows the value and clears it', async () => {
    const onChange = vi.fn();
    render(<BodyFilter bodies={bodies} value="Chính phủ" onChange={onChange} />);
    expect(screen.getByRole('button', { name: /Chính phủ/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear issuing body filter' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
  it('says when nothing matches', async () => {
    render(<BodyFilter bodies={bodies} value={undefined} onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Issuing body' }));
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No issuing body matches.')).toBeInTheDocument();
  });
});

describe('DateFilter', () => {
  it('applies a range typed as DD-MM-YYYY', async () => {
    const onChange = vi.fn();
    render(<DateFilter from={undefined} to={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Issued' }));
    await userEvent.type(screen.getByLabelText('From'), '01-02-2020');
    await userEvent.type(screen.getByLabelText('To'), '31-12-2021');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).toHaveBeenCalledWith({ issuedFrom: '2020-02-01', issuedTo: '2021-12-31' });
  });
  it('rejects a date that does not exist and keeps the menu open', async () => {
    const onChange = vi.fn();
    render(<DateFilter from={undefined} to={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Issued' }));
    await userEvent.type(screen.getByLabelText('From'), '31-02-2020');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Use DD-MM-YYYY, for example 31-01-2020.')).toBeInTheDocument();
  });
  it('rejects a start after the end', async () => {
    const onChange = vi.fn();
    render(<DateFilter from={undefined} to={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Issued' }));
    await userEvent.type(screen.getByLabelText('From'), '01-01-2022');
    await userEvent.type(screen.getByLabelText('To'), '01-01-2021');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('The start date is after the end date.')).toBeInTheDocument();
  });
  it('shows the active range and clears both ends', async () => {
    const onChange = vi.fn();
    render(<DateFilter from="2020-02-01" to="2021-12-31" onChange={onChange} />);
    expect(screen.getByRole('button', { name: /01-02-2020 to 31-12-2021/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear issued date filter' }));
    expect(onChange).toHaveBeenCalledWith({ issuedFrom: undefined, issuedTo: undefined });
  });
  it('labels an open-ended range', () => {
    render(<DateFilter from="2020-02-01" to={undefined} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /From 01-02-2020/ })).toBeInTheDocument();
  });
});

describe('StatusFilter', () => {
  it('chooses a status and clears it', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<StatusFilter value={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Status' }));
    await userEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
    expect(onChange).toHaveBeenCalledWith('upcoming');
    rerender(<StatusFilter value="in_force" onChange={onChange} />);
    expect(screen.getByRole('button', { name: /In force/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear status filter' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});

describe('SortMenu', () => {
  it('offers relevance and newest issued', async () => {
    const onChange = vi.fn();
    render(<SortMenu value="relevance" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /Sort: Relevance/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Newest issued' }));
    expect(onChange).toHaveBeenCalledWith('issued_desc');
  });
});

describe('ScopeFilter', () => {
  it('chooses Article titles and goes back to everything', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<ScopeFilter value={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Search in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Article titles' }));
    expect(onChange).toHaveBeenCalledWith('titles');
    rerender(<ScopeFilter value="titles" onChange={onChange} />);
    expect(screen.getByRole('button', { name: /Article titles/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Search in everything' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
});
