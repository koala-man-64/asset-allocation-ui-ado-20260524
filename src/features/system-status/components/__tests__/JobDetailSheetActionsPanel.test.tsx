import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useQueryClient } from '@tanstack/react-query';

import { renderWithProviders } from '@/test/utils';
import { JobDetailSheetActionsPanel } from '@/features/system-status/components/JobDetailSheetActionsPanel';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';

const { triggerJobSpy, stopJobSpy, setJobSuspendedSpy } = vi.hoisted(() => ({
  triggerJobSpy: vi.fn(),
  stopJobSpy: vi.fn(),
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
    setJobSuspended: setJobSuspendedSpy,
    stopJob: stopJobSpy
  })
}));

const JOB: OperationalJobTarget = {
  name: 'aca-job-backtest-runner',
  label: 'Backtests / backtest / aca-job-backtest-runner',
  category: 'backtest',
  categoryLabel: 'Backtests',
  jobType: 'backtest',
  runningState: 'Running',
  recentStatus: 'running',
  startTime: '2026-05-15T14:31:00Z',
  jobUrl:
    '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner',
  controlKind: 'container-app-job'
};

describe('JobDetailSheetActionsPanel', () => {
  beforeEach(() => {
    triggerJobSpy.mockReset();
    stopJobSpy.mockReset();
    setJobSuspendedSpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the panel with trigger / stop / suspend buttons + external links', () => {
    renderWithProviders(
      <JobDetailSheetActionsPanel jobName={JOB.name} selectedJob={JOB} />
    );

    expect(screen.getByTestId('job-sheet-actions-panel')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-stop')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-suspend-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-refresh')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-execution-link')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-portal-link')).toBeInTheDocument();
  });

  it('disables Trigger when the job is running and enables Stop', () => {
    renderWithProviders(
      <JobDetailSheetActionsPanel jobName={JOB.name} selectedJob={JOB} />
    );

    expect(screen.getByTestId('job-sheet-actions-trigger')).toBeDisabled();
    expect(screen.getByTestId('job-sheet-actions-stop')).not.toBeDisabled();
  });

  it('disables Stop when the job is not running and enables Trigger', () => {
    renderWithProviders(
      <JobDetailSheetActionsPanel
        jobName={JOB.name}
        selectedJob={{ ...JOB, runningState: 'Succeeded', recentStatus: 'success' }}
      />
    );

    expect(screen.getByTestId('job-sheet-actions-trigger')).not.toBeDisabled();
    expect(screen.getByTestId('job-sheet-actions-stop')).toBeDisabled();
  });

  it('calls triggerJob with the resolved job name + system status invalidation key', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheetActionsPanel
        jobName={JOB.name}
        selectedJob={{ ...JOB, runningState: 'Succeeded', recentStatus: 'success' }}
      />
    );

    await user.click(screen.getByTestId('job-sheet-actions-trigger'));
    expect(triggerJobSpy).toHaveBeenCalledTimes(1);
    expect(triggerJobSpy).toHaveBeenCalledWith(JOB.name, expect.any(Array));
  });

  it('calls stopJob when Stop is clicked', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheetActionsPanel jobName={JOB.name} selectedJob={JOB} />
    );

    await user.click(screen.getByTestId('job-sheet-actions-stop'));
    expect(stopJobSpy).toHaveBeenCalledWith(JOB.name, expect.any(Array));
  });

  it('toggles between Suspend and Resume labels based on running state', async () => {
    const user = userEvent.setup();

    const { rerender } = renderWithProviders(
      <JobDetailSheetActionsPanel jobName={JOB.name} selectedJob={JOB} />
    );

    const toggle = screen.getByTestId('job-sheet-actions-suspend-toggle');
    expect(toggle).toHaveTextContent(/Suspend job/i);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(setJobSuspendedSpy).toHaveBeenCalledWith(JOB.name, true, expect.any(Array));

    rerender(
      <JobDetailSheetActionsPanel
        jobName={JOB.name}
        selectedJob={{ ...JOB, runningState: 'Suspended' }}
      />
    );

    const toggleAfter = screen.getByTestId('job-sheet-actions-suspend-toggle');
    expect(toggleAfter).toHaveTextContent(/Resume job/i);
    expect(toggleAfter).toHaveAttribute('aria-pressed', 'true');

    await user.click(toggleAfter);
    expect(setJobSuspendedSpy).toHaveBeenLastCalledWith(JOB.name, false, expect.any(Array));
  });

  it('invalidates the system-status view when Refresh is clicked', async () => {
    const user = userEvent.setup();
    const invalidationSpy = vi.fn();

    function Spy() {
      const qc = useQueryClient();
      qc.invalidateQueries = invalidationSpy as typeof qc.invalidateQueries;
      return <JobDetailSheetActionsPanel jobName={JOB.name} selectedJob={JOB} />;
    }

    renderWithProviders(<Spy />);

    await user.click(screen.getByTestId('job-sheet-actions-refresh'));
    expect(invalidationSpy).toHaveBeenCalledTimes(1);
  });

  it('hides the Trigger button for container-app control kind', () => {
    renderWithProviders(
      <JobDetailSheetActionsPanel
        jobName={JOB.name}
        selectedJob={{ ...JOB, controlKind: 'container-app' }}
      />
    );

    expect(screen.queryByTestId('job-sheet-actions-trigger')).not.toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-stop')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-suspend-toggle')).toBeInTheDocument();
  });
});
