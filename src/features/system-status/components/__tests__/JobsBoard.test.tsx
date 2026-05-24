import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { JobsBoard } from '@/features/system-status/components/JobsBoard';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';

const { triggerJobSpy, setJobSuspendedSpy } = vi.hoisted(() => ({
  triggerJobSpy: vi.fn(),
  setJobSuspendedSpy: vi.fn()
}));

vi.mock('@/hooks/useJobTrigger', () => ({
  useJobTrigger: () => ({
    triggeringJob: null,
    triggerJob: triggerJobSpy
  })
}));

vi.mock('@/hooks/useJobSuspend', () => ({
  useJobSuspend: () => ({
    jobControl: null,
    setJobSuspended: setJobSuspendedSpy
  })
}));

const BACKTEST_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner';

const JOBS: OperationalJobTarget[] = [
  {
    name: 'aca-job-backtest-runner',
    label: 'Backtests / backtest / aca-job-backtest-runner',
    category: 'backtest',
    categoryLabel: 'Backtests',
    jobType: 'backtest',
    runningState: 'Running',
    recentStatus: 'running',
    startTime: '2026-04-18T14:31:00Z',
    duration: 120,
    recordsProcessed: 2400,
    triggeredBy: 'manual',
    jobUrl: BACKTEST_AZURE_ID
  },
  {
    name: 'aca-job-ranking-materialize',
    label: 'Rankings / data ingest / aca-job-ranking-materialize',
    category: 'ranking',
    categoryLabel: 'Rankings',
    jobType: 'data-ingest',
    recentStatus: 'success',
    startTime: '2026-04-18T14:20:00Z',
    triggeredBy: 'api'
  },
  {
    name: 'aca-job-regime-refresh',
    label: 'Regime / data ingest / aca-job-regime-refresh',
    category: 'regime',
    categoryLabel: 'Regime',
    jobType: 'data-ingest',
    recentStatus: 'failed',
    startTime: '2026-04-18T14:10:00Z',
    triggeredBy: 'schedule'
  },
  {
    name: 'intraday-monitor-job',
    label: 'intraday-monitor-job',
    category: 'intraday-monitoring',
    categoryLabel: 'Intraday Monitoring',
    recentStatus: null,
    runningState: null
  }
];

describe('JobsBoard', () => {
  beforeEach(() => {
    triggerJobSpy.mockReset();
    setJobSuspendedSpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the panel, count badge, and one row per job', () => {
    renderWithProviders(<JobsBoard jobs={JOBS} />);

    expect(screen.getByRole('heading', { name: 'Jobs Board' })).toBeInTheDocument();
    expect(screen.getByTestId('jobs-board-panel')).toBeInTheDocument();
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('4 jobs');

    for (const job of JOBS) {
      expect(screen.getByTestId(`jobs-board-row-${job.name}`)).toBeInTheDocument();
    }
  });

  it('filters by search text against name and label', async () => {
    renderWithProviders(<JobsBoard jobs={JOBS} />);

    const search = screen.getByTestId('jobs-board-search') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'regime' } });

    await waitFor(() =>
      expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('1 jobs')
    );

    expect(screen.getByTestId('jobs-board-row-aca-job-regime-refresh')).toBeInTheDocument();
    expect(screen.queryByTestId('jobs-board-row-aca-job-backtest-runner')).not.toBeInTheDocument();
  });

  it('filters by category select', async () => {
    const user = userEvent.setup();
    renderWithProviders(<JobsBoard jobs={JOBS} />);

    await user.click(screen.getByTestId('jobs-board-category'));
    await user.click(await screen.findByRole('option', { name: 'Backtests' }));

    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('1 jobs');
    expect(screen.getByTestId('jobs-board-row-aca-job-backtest-runner')).toBeInTheDocument();
    expect(
      screen.queryByTestId('jobs-board-row-aca-job-ranking-materialize')
    ).not.toBeInTheDocument();
  });

  it('filters by status toggle', async () => {
    const user = userEvent.setup();
    renderWithProviders(<JobsBoard jobs={JOBS} />);

    await user.click(screen.getByRole('radio', { name: 'Filter by Running' }));
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('1 jobs');
    expect(screen.getByTestId('jobs-board-row-aca-job-backtest-runner')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Filter by Failed' }));
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('1 jobs');
    expect(screen.getByTestId('jobs-board-row-aca-job-regime-refresh')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Filter by Idle' }));
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('2 jobs');
    expect(screen.getByTestId('jobs-board-row-aca-job-ranking-materialize')).toBeInTheDocument();
    expect(screen.getByTestId('jobs-board-row-intraday-monitor-job')).toBeInTheDocument();
  });

  it('renders an empty StatePanel when filters strand all jobs', async () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<JobsBoard jobs={JOBS} />);
      fireEvent.change(screen.getByTestId('jobs-board-search'), {
        target: { value: 'no-match-token' }
      });
      await act(async () => {
        vi.advanceTimersByTime(260);
      });
    } finally {
      vi.useRealTimers();
    }

    await waitFor(() => expect(screen.getByText(/No jobs match/i)).toBeInTheDocument());
    expect(screen.getByText(/Relax filters/i)).toBeInTheDocument();
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('0 jobs');
  });

  it('invokes onSelectJob when a row is clicked', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    fireEvent.click(screen.getByTestId('jobs-board-row-aca-job-backtest-runner'));

    expect(onSelectJob).toHaveBeenCalledTimes(1);
    expect(onSelectJob).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'aca-job-backtest-runner' })
    );
  });

  it('activates rows with Enter and Space', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    const row = screen.getByTestId('jobs-board-row-aca-job-ranking-materialize');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onSelectJob).toHaveBeenCalledTimes(1);
    expect(onSelectJob).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'aca-job-ranking-materialize' })
    );

    fireEvent.keyDown(row, { key: ' ' });
    expect(onSelectJob).toHaveBeenCalledTimes(2);
  });

  it('does not select the row when an action button inside it is clicked', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    fireEvent.click(screen.getByRole('button', { name: 'Run aca-job-ranking-materialize' }));

    expect(triggerJobSpy).toHaveBeenCalledWith('aca-job-ranking-materialize');
    expect(onSelectJob).not.toHaveBeenCalled();
  });

  it('stops running managed jobs via the suspend hook', () => {
    renderWithProviders(<JobsBoard jobs={JOBS} />);

    fireEvent.click(screen.getByRole('button', { name: 'Stop aca-job-backtest-runner' }));
    expect(setJobSuspendedSpy).toHaveBeenCalledWith('aca-job-backtest-runner', true);
  });

  it('keeps the Azure portal link on the row and prevents it from selecting the row', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    const row = screen.getByTestId('jobs-board-row-aca-job-backtest-runner');
    const link = within(row).getByRole('link', {
      name: 'Open aca-job-backtest-runner in Azure'
    });

    expect(link).toHaveAttribute(
      'href',
      'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/overview'
    );

    fireEvent.click(link);
    expect(onSelectJob).not.toHaveBeenCalled();
  });

  it('triggers the refresh handler from the panel header button', () => {
    const onRefresh = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByTestId('jobs-board-refresh'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('opens the drilldown from an explicit row affordance and not just the whole-row click', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    const button = screen.getByTestId(
      'jobs-board-row-aca-job-backtest-runner-open-drilldown'
    );
    expect(button).toHaveAccessibleName(/Open aca-job-backtest-runner drilldown/i);

    fireEvent.click(button);
    expect(onSelectJob).toHaveBeenCalledTimes(1);
    expect(onSelectJob.mock.calls[0][0]).toMatchObject({ name: 'aca-job-backtest-runner' });
  });

  it('row drilldown button stops propagation so it does not also fire the whole-row click', () => {
    const onSelectJob = vi.fn();
    renderWithProviders(<JobsBoard jobs={JOBS} onSelectJob={onSelectJob} />);

    fireEvent.click(
      screen.getByTestId('jobs-board-row-aca-job-backtest-runner-open-drilldown')
    );

    // Should fire exactly once via the button click, not twice (button + row).
    expect(onSelectJob).toHaveBeenCalledTimes(1);
  });

  it('honours a controlled statusFilter prop and only renders matching rows', () => {
    renderWithProviders(<JobsBoard jobs={JOBS} statusFilter="failed" />);

    // Only the failed regime job should pass the controlled filter.
    expect(screen.getByTestId('jobs-board-row-aca-job-regime-refresh')).toBeInTheDocument();
    expect(
      screen.queryByTestId('jobs-board-row-aca-job-backtest-runner')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('jobs-board-row-aca-job-ranking-materialize')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('jobs-board-count')).toHaveTextContent('1 jobs');
  });

  it('fires onStatusFilterChange when the user picks a new status filter', async () => {
    const onStatusFilterChange = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(
      <JobsBoard
        jobs={JOBS}
        statusFilter="all"
        onStatusFilterChange={onStatusFilterChange}
      />
    );

    await user.click(screen.getByRole('radio', { name: /filter by failed/i }));

    expect(onStatusFilterChange).toHaveBeenCalledWith('failed');
  });
});
