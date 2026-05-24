import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { OperationalJobMonitorPanel } from '@/features/system-status/components/OperationalJobMonitorPanel';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';

const { triggerJobSpy, setJobSuspendedSpy } = vi.hoisted(() => ({
  triggerJobSpy: vi.fn(),
  setJobSuspendedSpy: vi.fn()
}));

const BACKTEST_JOB_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner';
const BACKTEST_JOB_AZURE_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/overview';
const BACKTEST_JOB_EXECUTIONS_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/executions';
const BROKER_MAINTAINER_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/asset-allocation-broker-connection-maintainer';
const BROKER_MAINTAINER_AZURE_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/asset-allocation-broker-connection-maintainer/overview';
const BROKER_MAINTAINER_EXECUTIONS_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/asset-allocation-broker-connection-maintainer/executions';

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
    jobUrl: BACKTEST_JOB_AZURE_ID,
    signals: [
      {
        name: 'cpuPercent',
        value: 22.4,
        unit: 'percent',
        timestamp: '2026-04-18T14:32:00Z',
        status: 'healthy'
      },
      {
        name: 'memoryWorkingSetBytes',
        value: 1610612736,
        unit: 'bytes',
        timestamp: '2026-04-18T14:32:00Z',
        status: 'healthy'
      }
    ]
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
  },
  {
    name: 'intraday-market-refresh-job',
    label: 'intraday-market-refresh-job',
    category: 'intraday-monitoring',
    categoryLabel: 'Intraday Monitoring',
    recentStatus: 'success',
    startTime: '2026-04-18T14:05:00Z',
    triggeredBy: 'schedule'
  },
  {
    name: 'results-reconcile-job',
    label: 'results-reconcile-job',
    category: 'results-reconciliation',
    categoryLabel: 'Results Reconciliation',
    recentStatus: null
  },
  {
    name: 'symbol-cleanup-job',
    label: 'symbol-cleanup-job',
    category: 'symbol-cleanup',
    categoryLabel: 'Symbol Cleanup',
    recentStatus: null
  }
];

describe('OperationalJobMonitorPanel', () => {
  beforeEach(() => {
    triggerJobSpy.mockReset();
    setJobSuspendedSpy.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the compact header and operator job table', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    expect(
      screen.getByRole('heading', { name: /Operational Workflows and Control Jobs/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh operational jobs/i })).toBeInTheDocument();
    expect(screen.queryByText('Operational Jobs')).not.toBeInTheDocument();
    expect(screen.queryByText('Visible Jobs')).not.toBeInTheDocument();
    expect(screen.queryByText('Running Now')).not.toBeInTheDocument();
    expect(screen.queryByText('Completed OK')).not.toBeInTheDocument();
    expect(screen.queryByText('Need Attention')).not.toBeInTheDocument();
    expect(screen.queryByText('No Recent Run')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refresh Ops/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rankings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Intraday Monitoring/i })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-backtest-runner/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-ranking-materialize/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-regime-refresh/i })).toBeInTheDocument();
    expect(screen.queryByText('Backtest Run Queue')).not.toBeInTheDocument();
    expect(screen.queryByText('Operational Console Stream')).not.toBeInTheDocument();
  });

  it('expands a row to show runtime telemetry and richer actions', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    await user.click(
      screen.getByRole('button', { name: 'Toggle details for aca-job-backtest-runner' })
    );

    expect(screen.getByText('Job state')).toBeInTheDocument();
    expect(screen.getByText('cpu usage:')).toBeInTheDocument();
    expect(screen.getByText('22%')).toBeInTheDocument();
    expect(screen.getByText('1.5 GiB')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Execution History/i })).toHaveAttribute(
      'href',
      BACKTEST_JOB_EXECUTIONS_URL
    );
  });

  it('shows explanatory help tooltips for workflow jobs', async () => {
    const user = userEvent.setup();
    const jobs: OperationalJobTarget[] = [
      ...JOBS,
      {
        name: 'failed-job-recovery-job',
        label: 'failed-job-recovery-job',
        category: 'other-operational',
        categoryLabel: 'Other Ops',
        recentStatus: 'success'
      }
    ];
    renderWithProviders(<OperationalJobMonitorPanel jobs={jobs} />);

    for (const job of jobs) {
      expect(screen.getByRole('button', { name: `${job.name} help` })).toBeInTheDocument();
    }

    await user.hover(screen.getByRole('button', { name: 'aca-job-backtest-runner help' }));
    expect(await screen.findAllByText(/Executes strategy backtest workloads/i)).not.toHaveLength(0);
    await user.hover(screen.getByRole('button', { name: 'failed-job-recovery-job help' }));
    expect(
      await screen.findAllByText(/Monitors failed Container Apps Job executions/i)
    ).not.toHaveLength(0);
  });

  it('links Azure actions to the concrete Container App Job overview blade and exposes execution history', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    expect(
      screen.getByRole('link', { name: 'Open aca-job-backtest-runner in Azure' })
    ).toHaveAttribute('href', BACKTEST_JOB_AZURE_URL);

    await user.click(
      screen.getByRole('button', { name: 'More actions for aca-job-backtest-runner' })
    );

    expect(screen.getByRole('menuitem', { name: 'Open in Azure' })).toHaveAttribute(
      'href',
      BACKTEST_JOB_AZURE_URL
    );
    expect(screen.getByRole('menuitem', { name: 'Execution history' })).toHaveAttribute(
      'href',
      BACKTEST_JOB_EXECUTIONS_URL
    );
  });

  it('uses browser-native Azure anchor navigation', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    fireEvent.click(screen.getByRole('link', { name: 'Open aca-job-backtest-runner in Azure' }));

    expect(openSpy).not.toHaveBeenCalled();
  });

  it('runs stopped jobs, stops running managed jobs, and resumes suspended jobs', () => {
    renderWithProviders(
      <OperationalJobMonitorPanel
        jobs={[
          ...JOBS,
          {
            name: 'aca-job-replay-suspended',
            label: 'aca-job-replay-suspended',
            category: 'backtest',
            categoryLabel: 'Backtests',
            recentStatus: null,
            runningState: 'Suspended'
          }
        ]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Run aca-job-ranking-materialize' }));
    expect(triggerJobSpy).toHaveBeenCalledWith('aca-job-ranking-materialize');

    fireEvent.click(screen.getByRole('button', { name: 'Stop aca-job-backtest-runner' }));
    expect(setJobSuspendedSpy).toHaveBeenCalledWith('aca-job-backtest-runner', true);

    fireEvent.click(screen.getByRole('button', { name: 'Resume aca-job-replay-suspended' }));
    expect(setJobSuspendedSpy).toHaveBeenCalledWith('aca-job-replay-suspended', false);
  });

  it('treats a completed Container App Job execution as terminal even when the resource still says Running', () => {
    renderWithProviders(
      <OperationalJobMonitorPanel
        jobs={[
          {
            name: 'symbol-cleanup-job',
            label: 'symbol-cleanup-job',
            category: 'symbol-cleanup',
            categoryLabel: 'Symbol Cleanup',
            recentStatus: 'success',
            runningState: 'Running',
            startTime: '2026-05-23T15:13:01Z',
            triggeredBy: 'manual',
            controlKind: 'container-app-job'
          }
        ]}
      />
    );

    const row = screen.getByRole('row', { name: /symbol-cleanup-job/i });
    expect(within(row).getByText('SUCCESS')).toBeInTheDocument();
    expect(within(row).getByText('Latest execution completed successfully')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run symbol-cleanup-job' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Stop symbol-cleanup-job' })
    ).not.toBeInTheDocument();
  });

  it('shows the broker maintainer as a Container Apps Job with run controls', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <OperationalJobMonitorPanel
        jobs={[
          {
            name: 'asset-allocation-broker-connection-maintainer',
            label: 'asset-allocation-broker-connection-maintainer',
            category: 'broker-connectivity',
            categoryLabel: 'Broker Connectivity',
            runningState: null,
            recentStatus: 'success',
            jobUrl: BROKER_MAINTAINER_AZURE_ID,
            controlKind: 'container-app-job'
          }
        ]}
      />
    );

    const row = screen.getByRole('row', {
      name: /asset-allocation-broker-connection-maintainer/i
    });
    expect(within(row).getByText('Broker Connectivity')).toBeInTheDocument();
    expect(within(row).getByText('Managed job')).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'Open asset-allocation-broker-connection-maintainer in Azure'
      })
    ).toHaveAttribute('href', BROKER_MAINTAINER_AZURE_URL);

    const control = screen.getByRole('button', {
      name: 'Run asset-allocation-broker-connection-maintainer'
    });
    fireEvent.click(control);
    expect(triggerJobSpy).toHaveBeenCalledWith('asset-allocation-broker-connection-maintainer');

    await user.click(
      screen.getByRole('button', {
        name: 'More actions for asset-allocation-broker-connection-maintainer'
      })
    );
    expect(screen.getByRole('menuitem', { name: 'Execution history' })).toHaveAttribute(
      'href',
      BROKER_MAINTAINER_EXECUTIONS_URL
    );

    expect(setJobSuspendedSpy).not.toHaveBeenCalled();
  });

  it('renders a precise empty state when no operational telemetry is visible', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={[]} />);

    expect(screen.getByText(/No operational jobs are currently visible/i)).toBeInTheDocument();
    expect(screen.getByText(/Domain ingestion jobs remain available/i)).toBeInTheDocument();
  });
});
