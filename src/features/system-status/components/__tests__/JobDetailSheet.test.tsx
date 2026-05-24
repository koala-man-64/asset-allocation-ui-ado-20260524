import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import {
  JobDetailSheet,
  type JobDetailSheetTarget
} from '@/features/system-status/components/JobDetailSheet';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
import type { JobRun } from '@/types/strategy';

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

const TARGET: JobDetailSheetTarget = {
  kind: 'operational',
  jobName: 'aca-job-backtest-runner'
};

const SELECTED_JOB: OperationalJobTarget = {
  name: 'aca-job-backtest-runner',
  label: 'Backtests / backtest / aca-job-backtest-runner',
  category: 'backtest',
  categoryLabel: 'Backtests',
  jobType: 'backtest',
  runningState: 'Running',
  recentStatus: 'running',
  startTime: '2026-05-15T14:31:00Z',
  duration: 180,
  recordsProcessed: 12480,
  triggeredBy: 'manual',
  jobUrl:
    '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner',
  controlKind: 'container-app-job'
};

const RECENT_JOBS: JobRun[] = [
  {
    jobName: 'aca-job-backtest-runner',
    jobType: 'backtest',
    status: 'running',
    startTime: '2026-05-15T14:31:00Z',
    duration: 180,
    triggeredBy: 'manual'
  },
  {
    jobName: 'aca-job-backtest-runner',
    jobType: 'backtest',
    status: 'success',
    startTime: '2026-05-15T13:00:00Z',
    duration: 120,
    triggeredBy: 'schedule'
  },
  {
    jobName: 'aca-job-ranking-materialize',
    jobType: 'data-ingest',
    status: 'success',
    startTime: '2026-05-15T13:30:00Z',
    duration: 60,
    triggeredBy: 'api'
  }
];

describe('JobDetailSheet', () => {
  beforeEach(() => {
    triggerJobSpy.mockReset();
    setJobSuspendedSpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing when target is null', () => {
    renderWithProviders(<JobDetailSheet target={null} onOpenChange={vi.fn()} />);

    expect(screen.queryByTestId('job-sheet')).not.toBeInTheDocument();
  });

  it('renders five tab triggers with stable test ids when a target is supplied', () => {
    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    const tablist = screen.getByTestId('job-sheet-tablist');
    expect(tablist).toBeInTheDocument();

    for (const key of ['overview', 'executions', 'logs', 'signals', 'actions']) {
      expect(screen.getByTestId(`job-sheet-tab-trigger-${key}`)).toBeInTheDocument();
    }

    const sheet = screen.getByTestId('job-sheet');
    expect(sheet).toHaveAttribute('role', 'dialog');
    expect(sheet).toHaveAttribute('aria-label', 'Job details for aca-job-backtest-runner');
  });

  it('shows the job name and a status chip on the Overview tab', () => {
    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    expect(screen.getByTestId('job-sheet-overview-name')).toHaveTextContent(
      'aca-job-backtest-runner'
    );
    const header = screen.getByTestId('job-sheet-overview-header');
    const chip = header.querySelector('[data-slot="status-chip"]');
    expect(chip).not.toBeNull();
    expect(chip?.getAttribute('data-tone')).toBe('info');
    expect(screen.getByTestId('job-sheet-latest-run')).toBeInTheDocument();
  });

  it('renders the Hosted On block only for container-app control kind', () => {
    const { rerender } = renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    expect(screen.queryByTestId('job-sheet-hosted-on')).not.toBeInTheDocument();

    rerender(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={{ ...SELECTED_JOB, controlKind: 'container-app' }}
        recentJobs={RECENT_JOBS}
      />
    );

    expect(screen.getByTestId('job-sheet-hosted-on')).toBeInTheDocument();
  });

  it('filters executions to the active job on the Executions tab', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    await user.click(screen.getByTestId('job-sheet-tab-trigger-executions'));

    const list = await screen.findByTestId('job-sheet-executions-list');
    const cells = list.querySelectorAll('td .font-medium');
    const names = Array.from(cells).map((node) => node.textContent?.trim());
    expect(names).toEqual(['aca-job-backtest-runner', 'aca-job-backtest-runner']);
    expect(names).not.toContain('aca-job-ranking-materialize');
  });

  it('shows an empty state on Executions when no runs match', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={{ ...TARGET, jobName: 'phantom-job' }}
        onOpenChange={vi.fn()}
        selectedJob={null}
        recentJobs={RECENT_JOBS}
      />
    );

    await user.click(screen.getByTestId('job-sheet-tab-trigger-executions'));

    expect(await screen.findByText(/No executions recorded for this job/i)).toBeInTheDocument();
  });

  it('lazy-mounts inactive tab panels (executions panel is empty until activated)', () => {
    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    const executionsPanel = screen.getByTestId('job-sheet-tab-executions');
    expect(executionsPanel).toBeInTheDocument();
    expect(executionsPanel.children.length).toBe(0);

    expect(screen.queryByTestId('job-sheet-executions-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-logs-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-tab-signals-stub')).not.toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-actions-panel')).not.toBeInTheDocument();
  });

  it('renders the Actions panel with control buttons when the tab is activated', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    await user.click(screen.getByTestId('job-sheet-tab-trigger-actions'));
    expect(await screen.findByTestId('job-sheet-actions-panel')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-stop')).toBeInTheDocument();
    expect(screen.getByTestId('job-sheet-actions-suspend-toggle')).toBeInTheDocument();
  });

  it('renders the Signals tab empty state when no signals are provided', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    await user.click(screen.getByTestId('job-sheet-tab-trigger-signals'));
    expect(await screen.findByText(/No CPU, memory, or replica signals/i)).toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-signals-table')).not.toBeInTheDocument();
  });

  it('renders the Signals tab table with formatted CPU and memory rows', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
        signals={[
          {
            name: 'cpuPercent',
            value: 42.7,
            unit: 'percent',
            timestamp: '2026-05-18T15:30:00Z',
            status: 'healthy'
          },
          {
            name: 'usageBytes',
            value: 524288000,
            unit: 'bytes',
            timestamp: '2026-05-18T15:30:00Z',
            status: 'warning'
          }
        ]}
      />
    );

    await user.click(screen.getByTestId('job-sheet-tab-trigger-signals'));
    const table = await screen.findByTestId('job-sheet-signals-table');
    expect(table).toBeInTheDocument();

    const cpuRow = screen.getByTestId('job-sheet-signals-row-cpu');
    expect(cpuRow).toHaveTextContent('43%');
    expect(cpuRow).toHaveTextContent(/HEALTHY/i);

    const memoryRow = screen.getByTestId('job-sheet-signals-row-memory');
    expect(memoryRow).toHaveTextContent(/MiB/);
    expect(memoryRow).toHaveTextContent(/WARNING/i);
  });

  it('moves focus between tab triggers with ArrowRight (Radix keyboard nav)', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    const overviewTrigger = screen.getByTestId('job-sheet-tab-trigger-overview');
    const executionsTrigger = screen.getByTestId('job-sheet-tab-trigger-executions');

    overviewTrigger.focus();
    expect(overviewTrigger).toHaveFocus();

    await user.keyboard('{ArrowRight}');

    expect(executionsTrigger).toHaveFocus();
  });

  it('calls onOpenChange(false) when Escape is pressed', () => {
    const onOpenChange = vi.fn();

    renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={onOpenChange}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
      />
    );

    fireEvent.keyDown(document.activeElement || document.body, { key: 'Escape' });

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('honours a controlled activeTab prop and calls onActiveTabChange on user clicks', async () => {
    const onActiveTabChange = vi.fn();
    const user = userEvent.setup();

    const { rerender } = renderWithProviders(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
        activeTab="logs"
        onActiveTabChange={onActiveTabChange}
      />
    );

    // Controlled tab is honoured: the Logs tab content is what's rendered.
    expect(screen.getByTestId('job-sheet-logs-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('job-sheet-overview-header')).not.toBeInTheDocument();

    // User clicks a different tab — callback fires with the new key.
    await user.click(screen.getByTestId('job-sheet-tab-trigger-signals'));
    expect(onActiveTabChange).toHaveBeenCalledWith('signals');

    // Parent rerenders with the new controlled value to reflect the change.
    rerender(
      <JobDetailSheet
        target={TARGET}
        onOpenChange={vi.fn()}
        selectedJob={SELECTED_JOB}
        recentJobs={RECENT_JOBS}
        activeTab="signals"
        onActiveTabChange={onActiveTabChange}
      />
    );
    // Signals empty-state (no signals passed) confirms the Signals tab rendered.
    expect(await screen.findByText(/No CPU, memory, or replica signals/i)).toBeInTheDocument();
  });
});
