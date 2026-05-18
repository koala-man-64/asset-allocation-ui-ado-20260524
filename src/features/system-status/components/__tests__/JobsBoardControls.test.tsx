import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import {
  JobsBoardControls,
  type JobsBoardCategoryFilter,
  type JobsBoardStatusFilter
} from '@/features/system-status/components/JobsBoardControls';

function setup(overrides?: {
  search?: string;
  category?: JobsBoardCategoryFilter;
  status?: JobsBoardStatusFilter;
}) {
  const onSearchChange = vi.fn();
  const onCategoryChange = vi.fn();
  const onStatusChange = vi.fn();

  renderWithProviders(
    <JobsBoardControls
      search={overrides?.search ?? ''}
      category={overrides?.category ?? 'all'}
      status={overrides?.status ?? 'all'}
      onSearchChange={onSearchChange}
      onCategoryChange={onCategoryChange}
      onStatusChange={onStatusChange}
    />
  );

  return { onSearchChange, onCategoryChange, onStatusChange };
}

describe('JobsBoardControls', () => {
  it('renders the three filter primitives with accessible labels', () => {
    setup();

    expect(screen.getByLabelText('Job search')).toBeInTheDocument();
    expect(screen.getByLabelText('Job category')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Job status' })).toBeInTheDocument();
  });

  it('debounces the search onSearchChange call by ~250ms', () => {
    vi.useFakeTimers();
    try {
      const { onSearchChange } = setup();

      const input = screen.getByTestId('jobs-board-search') as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'b' } });
      fireEvent.change(input, { target: { value: 'ba' } });
      fireEvent.change(input, { target: { value: 'bac' } });
      fireEvent.change(input, { target: { value: 'back' } });

      // Within the debounce window — no calls yet.
      vi.advanceTimersByTime(200);
      expect(onSearchChange).not.toHaveBeenCalled();

      // Cross the threshold — final value only.
      vi.advanceTimersByTime(60);
      expect(onSearchChange).toHaveBeenCalledTimes(1);
      expect(onSearchChange).toHaveBeenCalledWith('back');
    } finally {
      vi.useRealTimers();
    }
  });

  it('fires onCategoryChange when a category is picked', async () => {
    const user = userEvent.setup();
    const { onCategoryChange } = setup();

    await user.click(screen.getByLabelText('Job category'));
    await user.click(await screen.findByRole('option', { name: 'Backtests' }));

    expect(onCategoryChange).toHaveBeenCalledWith('backtest');
  });

  it('fires onStatusChange when a status toggle is selected', async () => {
    const user = userEvent.setup();
    const { onStatusChange } = setup();

    await user.click(screen.getByRole('radio', { name: 'Filter by Failed' }));
    expect(onStatusChange).toHaveBeenCalledWith('failed');

    await user.click(screen.getByRole('radio', { name: 'Filter by Running' }));
    expect(onStatusChange).toHaveBeenLastCalledWith('running');
  });

  it('keeps the local search value in sync when the parent overrides it', () => {
    const onSearchChange = vi.fn();
    const onCategoryChange = vi.fn();
    const onStatusChange = vi.fn();

    const { rerender } = renderWithProviders(
      <JobsBoardControls
        search="initial"
        category="all"
        status="all"
        onSearchChange={onSearchChange}
        onCategoryChange={onCategoryChange}
        onStatusChange={onStatusChange}
      />
    );

    expect((screen.getByTestId('jobs-board-search') as HTMLInputElement).value).toBe('initial');

    rerender(
      <JobsBoardControls
        search="overridden"
        category="all"
        status="all"
        onSearchChange={onSearchChange}
        onCategoryChange={onCategoryChange}
        onStatusChange={onStatusChange}
      />
    );

    expect((screen.getByTestId('jobs-board-search') as HTMLInputElement).value).toBe('overridden');
  });
});
