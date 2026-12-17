import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { facets } from '../test-support/fixtures';
import { TypeFilter } from './TypeFilter';

const types = facets().types;

describe('TypeFilter', () => {
  it('lists All types and each type with its document count', async () => {
    render(<TypeFilter types={types} selectedId={undefined} onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    expect(screen.getByRole('button', { name: 'All types' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Luật\s*2/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nghị định\s*1/ })).toBeInTheDocument();
  });

  it('reports the chosen type and closes the menu', async () => {
    const onChange = vi.fn();
    render(<TypeFilter types={types} selectedId={undefined} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    await userEvent.click(screen.getByRole('button', { name: /Nghị định/ }));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('group', { name: 'Document type' })).not.toBeInTheDocument();
  });

  it('shows the active type and clears it', async () => {
    const onChange = vi.fn();
    render(<TypeFilter types={types} selectedId={2} onChange={onChange} />);
    expect(screen.getByRole('button', { name: /Nghị định/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear type filter' }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('closes on Escape', async () => {
    render(<TypeFilter types={types} selectedId={undefined} onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Document type' })).not.toBeInTheDocument();
  });

  it('ignores a selected id that is not in the list', () => {
    render(<TypeFilter types={types} selectedId={99} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Type' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear type filter' })).not.toBeInTheDocument();
  });

  it('returns focus to the chip on Escape', async () => {
    render(<TypeFilter types={types} selectedId={undefined} onChange={() => {}} />);
    const chip = screen.getByRole('button', { name: 'Type' });
    await userEvent.click(chip);
    await userEvent.keyboard('{Escape}');
    expect(chip).toHaveFocus();
  });

  it('closes when keyboard focus leaves it', async () => {
    render(
      <>
        <TypeFilter types={types} selectedId={undefined} onChange={() => {}} />
        <button>after</button>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    await userEvent.tab(); // All types
    await userEvent.tab(); // Luật
    await userEvent.tab(); // Nghị định
    await userEvent.tab(); // leaves the filter
    expect(screen.getByRole('button', { name: 'after' })).toHaveFocus();
    expect(screen.queryByRole('group', { name: 'Document type' })).not.toBeInTheDocument();
  });

  it('marks the chosen type as pressed in the list', async () => {
    render(<TypeFilter types={types} selectedId={2} onChange={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /Nghị định/ }));
    expect(screen.getByRole('button', { name: /Nghị định\s*1/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'All types' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});
