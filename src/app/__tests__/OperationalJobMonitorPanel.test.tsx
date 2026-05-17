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
const BROKER_MAINTAINER_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/containerApps/asset-allocation-broker-connection-maintainer';
const BROKER_MAINTAINER_AZURE_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/containerApps/asset-allocation-broker-connection-maintainer';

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
    jobUrl: BACKTEST_JOB_AZURE_ID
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

  it('renders the operational job table without summary tiles or category filter controls', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    expect(
      screen.getByRole('heading', { name: /Operational Workflows and Control Jobs/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-backtest-runner/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-ranking-materialize/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /aca-job-regime-refresh/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /intraday-monitor-job/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /results-reconcile-job/i })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /symbol-cleanup-job/i })).toBeInTheDocument();
    expect(screen.queryByText('Backtest Run Queue')).not.toBeInTheDocument();
    expect(screen.queryByText('Operational Console Stream')).not.toBeInTheDocument();
    expect(screen.queryByText('Tracked Jobs')).not.toBeInTheDocument();
    expect(screen.queryByText('Failure Risk')).not.toBeInTheDocument();
    expect(screen.queryByText('Classifier')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rankings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Intraday Monitoring/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View logs for/i })).not.toBeInTheDocument();
  });

  it('shows explanatory help tooltips for workflow jobs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    for (const job of JOBS) {
      expect(screen.getByRole('button', { name: `${job.name} help` })).toBeInTheDocument();
    }

    await user.hover(screen.getByRole('button', { name: 'aca-job-backtest-runner help' }));
    expect(await screen.findAllByText(/Executes strategy backtest workloads/i)).not.toHaveLength(0);
  });

  it('links Azure actions to the concrete Container App Job overview blade', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    expect(
      screen.getByRole('link', { name: 'Open aca-job-backtest-runner in Azure' })
    ).toHaveAttribute('href', BACKTEST_JOB_AZURE_URL);
    expect(
      screen.getByRole('button', { name: 'No Azure job link for aca-job-ranking-materialize' })
    ).toBeDisabled();
  });

  it('uses browser-native Azure anchor navigation', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    fireEvent.click(screen.getByRole('link', { name: 'Open aca-job-backtest-runner in Azure' }));

    expect(openSpy).not.toHaveBeenCalled();
  });

  it('runs stopped jobs and stops running managed jobs', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={JOBS} />);

    fireEvent.click(screen.getByRole('button', { name: 'Run aca-job-ranking-materialize' }));
    expect(triggerJobSpy).toHaveBeenCalledWith('aca-job-ranking-materialize');

    fireEvent.click(screen.getByRole('button', { name: 'Stop aca-job-backtest-runner' }));
    expect(setJobSuspendedSpy).toHaveBeenCalledWith('aca-job-backtest-runner', true);
  });

  it('shows the broker maintainer as a long-running Container App without job controls', () => {
    renderWithProviders(
      <OperationalJobMonitorPanel
        jobs={[
          {
            name: 'asset-allocation-broker-connection-maintainer',
            label: 'asset-allocation-broker-connection-maintainer',
            category: 'broker-connectivity',
            categoryLabel: 'Broker Connectivity',
            runningState: 'Running',
            recentStatus: null,
            jobUrl: BROKER_MAINTAINER_AZURE_ID,
            controlKind: 'container-app'
          }
        ]}
      />
    );

    const row = screen.getByRole('row', {
      name: /asset-allocation-broker-connection-maintainer/i
    });
    expect(within(row).getByText('Broker Connectivity')).toBeInTheDocument();
    expect(within(row).getByText('Managed Container App')).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'Open asset-allocation-broker-connection-maintainer in Azure'
      })
    ).toHaveAttribute('href', BROKER_MAINTAINER_AZURE_URL);

    const control = screen.getByRole('button', {
      name: 'No run control for asset-allocation-broker-connection-maintainer'
    });
    expect(control).toBeDisabled();
    fireEvent.click(control);

    expect(triggerJobSpy).not.toHaveBeenCalled();
    expect(setJobSuspendedSpy).not.toHaveBeenCalled();
  });

  it('stops a live running managed job even when the latest execution is failed', () => {
    renderWithProviders(
      <OperationalJobMonitorPanel
        jobs={[
          {
            ...JOBS[0],
            recentStatus: 'failed',
            runningState: 'Running'
          }
        ]}
      />
    );

    expect(
      within(screen.getByRole('row', { name: /aca-job-backtest-runner/i })).getByText('RUNNING')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stop aca-job-backtest-runner' }));

    expect(setJobSuspendedSpy).toHaveBeenCalledWith('aca-job-backtest-runner', true);
    expect(triggerJobSpy).not.toHaveBeenCalled();
  });

  it('renders a precise empty state when no operational telemetry is visible', () => {
    renderWithProviders(<OperationalJobMonitorPanel jobs={[]} />);

    expect(screen.getByText(/No operational jobs are currently visible/i)).toBeInTheDocument();
    expect(screen.getByText(/Domain ingestion jobs remain available/i)).toBeInTheDocument();
  });
});
