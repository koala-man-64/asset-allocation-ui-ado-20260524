import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import { DomainLayerComparisonPanel } from '@/features/system-status/domain-layer-comparison/DomainLayerComparisonPanel';
import { DataService } from '@/services/DataService';
import { renderWithProviders } from '@/test/utils';
import type { DataLayer, DomainMetadata, JobRun } from '@/types/strategy';
import { toast } from 'sonner';

const setJobSuspendedMock = vi.fn().mockResolvedValue(undefined);
const stopJobMock = vi.fn().mockResolvedValue(undefined);
const triggerJobMock = vi.fn().mockResolvedValue(undefined);

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn()
  }
}));

vi.mock('@/hooks/useJobSuspend', () => ({
  useJobSuspend: () => ({
    jobControl: null,
    setJobSuspended: setJobSuspendedMock,
    stopJob: stopJobMock
  })
}));

vi.mock('@/hooks/useJobTrigger', () => ({
  useJobTrigger: () => ({
    triggeringJob: null,
    triggerJob: triggerJobMock
  })
}));

vi.mock('@/features/system-status/components/DomainListViewerSheet', () => ({
  DomainListViewerSheet: () => null
}));

vi.mock('@/features/system-status/components/JobKillSwitchPanel', () => ({
  JobKillSwitchInline: () => null
}));

vi.mock('@/services/DataService', () => ({
  DataService: {
    getDomainMetadata: vi.fn(),
    invalidateSystemHealth: vi.fn(),
    clearJobLock: vi.fn()
  }
}));

const NOW = '2026-03-03T12:00:00Z';
const PROD_JOB_RESOURCE_BASE =
  '/subscriptions/eabd0bb1-8f36-4f27-ad86-8b33e02aaeb9/resourceGroups/AssetAllocationRG/providers/Microsoft.App/jobs';
const BRONZE_ECONOMIC_CATALYST_JOB_RESOURCE_ID = `${PROD_JOB_RESOURCE_BASE}/bronze-economic-catalyst-job`;
const BRONZE_ECONOMIC_CATALYST_JOB_PORTAL_URL = `https://portal.azure.com/#resource${BRONZE_ECONOMIC_CATALYST_JOB_RESOURCE_ID}/overview`;
const BRONZE_ECONOMIC_CATALYST_EXECUTIONS_URL = `https://portal.azure.com/#resource${BRONZE_ECONOMIC_CATALYST_JOB_RESOURCE_ID}/executions`;

function makeSnapshot(entry: {
  layer: 'bronze' | 'silver' | 'gold' | 'platinum';
  domain: string;
  container: string;
  type: 'delta' | 'blob';
  computedAt: string;
  symbolCount: number;
  columnCount?: number;
  totalBytes?: number;
  dateRange?: {
    min?: string;
    max?: string;
    source?: 'artifact' | 'partition' | 'stats';
    column?: string;
  };
  warnings: string[];
}) {
  const key = `${entry.layer}/${entry.domain}`;
  return {
    version: 1,
    updatedAt: NOW,
    entries: {
      [key]: entry
    },
    warnings: []
  };
}

function makeLayers(): DataLayer[] {
  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: [
        {
          name: 'market',
          type: 'delta',
          path: 'market-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-market'
        }
      ]
    }
  ];
}

function makeLayersWithEmptyPlatinum(): DataLayer[] {
  return [
    ...makeLayers(),
    {
      name: 'Platinum',
      description: 'Serving layer',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: []
    }
  ];
}

function makeLayerTriggerLayers(): DataLayer[] {
  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: [
        {
          name: 'market',
          type: 'delta',
          path: 'market-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-market-bronze'
        },
        {
          name: 'earnings',
          type: 'delta',
          path: 'earnings-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-earnings-bronze'
        }
      ]
    },
    {
      name: 'Silver',
      description: 'Normalized data',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: [
        {
          name: 'market',
          type: 'delta',
          path: 'market-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-market-silver'
        }
      ]
    }
  ];
}

function makeQuiverDataLayers(): DataLayer[] {
  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'hourly',
      domains: [
        {
          name: 'quiver-data',
          type: 'blob',
          path: 'quiver-data/runs',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'bronze-quiver-job'
        }
      ]
    },
    {
      name: 'Silver',
      description: 'Standardized data',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'manual',
      domains: [
        {
          name: 'quiver-data',
          type: 'blob',
          path: 'quiver-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'silver-quiver-data-job'
        }
      ]
    },
    {
      name: 'Gold',
      description: 'Feature store',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'manual',
      domains: [
        {
          name: 'quiver-data',
          type: 'blob',
          path: 'quiver',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'gold-quiver-data-job'
        }
      ]
    }
  ];
}

function makeCatalogBackedDataLayers(): DataLayer[] {
  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'stale',
      lastUpdated: '2026-05-12T01:00:00Z',
      refreshFrequency: 'Multiple schedules',
      domains: [
        {
          name: 'currency-intraday',
          type: 'blob',
          path: 'currency-intraday/runs',
          lastUpdated: null,
          status: 'stale',
          jobName: 'intraday-currency-refresh-job'
        },
        {
          name: 'economic-catalyst',
          type: 'blob',
          path: 'economic-catalyst/runs',
          lastUpdated: null,
          status: 'stale',
          jobName: 'bronze-economic-catalyst-job'
        },
        {
          name: 'quiver-data',
          type: 'blob',
          path: 'quiver-data/runs',
          lastUpdated: null,
          status: 'stale',
          jobName: 'bronze-quiver-job'
        }
      ]
    }
  ];
}

function makeSharedCurrencyDataLayers(): DataLayer[] {
  const currencyJobName = 'intraday-currency-refresh-job';

  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'stale',
      lastUpdated: '2026-05-12T01:00:00Z',
      refreshFrequency: 'Queue-driven intraday refresh',
      domains: [
        {
          name: 'currency-intraday',
          type: 'blob',
          path: 'currency-intraday/runs',
          lastUpdated: null,
          status: 'stale',
          jobName: currencyJobName
        }
      ]
    },
    {
      name: 'Silver',
      description: 'Standardized data',
      status: 'stale',
      lastUpdated: '2026-05-12T01:00:00Z',
      refreshFrequency: 'Queue-driven intraday refresh',
      domains: [
        {
          name: 'currency-intraday',
          type: 'blob',
          path: 'currency-intraday',
          lastUpdated: null,
          status: 'stale',
          jobName: currencyJobName
        }
      ]
    },
    {
      name: 'Gold',
      description: 'Feature store',
      status: 'stale',
      lastUpdated: '2026-05-12T01:00:00Z',
      refreshFrequency: 'Queue-driven intraday refresh',
      domains: [
        {
          name: 'currency-intraday',
          type: 'blob',
          path: 'currency-intraday/features',
          lastUpdated: null,
          status: 'stale',
          jobName: currencyJobName
        }
      ]
    }
  ];
}

function makeLayersWithHiddenCoverageDomains(): DataLayer[] {
  return [
    {
      name: 'Bronze',
      description: 'Raw ingestion',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: [
        {
          name: 'market',
          type: 'delta',
          path: 'market-data',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-market-bronze'
        },
        {
          name: 'backtests',
          type: 'delta',
          path: 'backtests',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-backtests-bronze'
        },
        {
          name: 'ranking',
          type: 'delta',
          path: 'ranking',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-ranking-bronze'
        },
        {
          name: 'regime',
          type: 'delta',
          path: 'regime',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'aca-job-regime-bronze'
        },
        {
          name: 'government-signals',
          type: 'blob',
          path: 'government-signals/runs',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'bronze-government-signals-job'
        }
      ]
    },
    {
      name: 'Gold',
      description: 'Feature store',
      status: 'healthy',
      lastUpdated: NOW,
      refreshFrequency: 'daily',
      domains: [
        {
          name: 'regime',
          type: 'delta',
          path: 'regime',
          lastUpdated: NOW,
          status: 'healthy',
          jobName: 'gold-regime-job'
        }
      ]
    }
  ];
}

function makeJobs(status: JobRun['status'] = 'success', statusCode?: string): JobRun[] {
  return [
    {
      jobName: 'aca-job-market',
      jobType: 'data-ingest',
      status,
      statusCode,
      startTime: NOW,
      triggeredBy: 'test'
    }
  ];
}

function makeCatalogBackedJobs(): JobRun[] {
  return [
    {
      jobName: 'intraday-currency-refresh-job',
      jobType: 'workflow',
      status: 'success',
      statusCode: 'Succeeded',
      executionName: 'intraday-currency-refresh-job-14t7d3k',
      startTime: '2026-05-12T05:00:00Z',
      duration: 31,
      triggeredBy: 'azure'
    },
    {
      jobName: 'bronze-economic-catalyst-job',
      jobType: 'data-ingest',
      status: 'success',
      statusCode: 'Succeeded',
      executionName: 'bronze-economic-catalyst-job-58oh0u9',
      startTime: '2026-05-12T04:59:52Z',
      duration: 44,
      triggeredBy: 'azure'
    },
    {
      jobName: 'bronze-quiver-job',
      jobType: 'data-ingest',
      status: 'failed',
      statusCode: 'Failed',
      executionName: 'bronze-quiver-job-z6bbas6',
      startTime: '2026-05-12T05:00:00Z',
      duration: 72,
      triggeredBy: 'azure'
    }
  ];
}

describe('DomainLayerComparisonPanel refresh menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.mocked(DataService.getDomainMetadata).mockResolvedValue({
      layer: 'bronze',
      domain: 'market',
      container: 'bronze',
      type: 'delta',
      computedAt: NOW,
      metadataSource: 'artifact',
      symbolCount: 123,
      columnCount: 9,
      warnings: []
    });
  });

  const panelElement = (
    overrides: Partial<ComponentProps<typeof DomainLayerComparisonPanel>> = {}
  ) => (
    <DomainLayerComparisonPanel
      overall="healthy"
      dataLayers={makeLayers()}
      recentJobs={makeJobs()}
      metadataSnapshot={{
        version: 1,
        updatedAt: NOW,
        entries: {},
        warnings: []
      }}
      metadataUpdatedAt={NOW}
      metadataSource="persisted-snapshot"
      onRefresh={vi.fn().mockResolvedValue(undefined)}
      isRefreshing={false}
      isFetching={false}
      {...overrides}
    />
  );

  const renderPanel = (
    overrides: Partial<ComponentProps<typeof DomainLayerComparisonPanel>> = {}
  ) => renderWithProviders(panelElement(overrides));

  async function openMarketActions(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Expand market details' }));
    await user.click(await screen.findByRole('button', { name: 'More Bronze actions for market' }));
  }

  it('refreshes both status and metadata from the layer header action', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderPanel({ onRefresh });

    const refreshLayerButton = await screen.findByRole('button', { name: 'Refresh Bronze layer' });
    await user.click(refreshLayerButton);

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(DataService.getDomainMetadata).toHaveBeenCalledWith('bronze', 'market', {
        refresh: true
      });
    });
    expect((await screen.findAllByText(/updated Mar 3,?\s+06:00 CST/)).length).toBeGreaterThan(0);
  });

  it('renders clear job lock beside the existing cell actions', async () => {
    const user = userEvent.setup();

    renderPanel();
    await openMarketActions(user);

    expect(screen.getByRole('menuitem', { name: 'Refresh' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Suspend job' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Clear job lock' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Reset lists' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Purge data' })).toBeInTheDocument();
  });

  it('clears a stale job lock from the cell action dialog', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    vi.mocked(DataService.clearJobLock).mockResolvedValueOnce({
      jobName: 'aca-job-market',
      path: 'locks/aca-job-market.lock',
      existed: true,
      cleared: true,
      forced: false,
      updatedAt: NOW
    });

    renderPanel({ onRefresh });
    await openMarketActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Clear job lock' }));
    await user.click(await screen.findByRole('button', { name: 'Clear lock' }));

    await waitFor(() => {
      expect(DataService.clearJobLock).toHaveBeenCalledWith('aca-job-market', { confirm: true });
    });
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
    expect(toast.success).toHaveBeenCalledWith('Cleared lock for aca-job-market.');
  });

  it('sends force when the clear job lock acknowledgement is checked', async () => {
    const user = userEvent.setup();
    vi.mocked(DataService.clearJobLock).mockResolvedValueOnce({
      jobName: 'aca-job-market',
      path: 'locks/aca-job-market.lock',
      existed: true,
      cleared: true,
      forced: true,
      updatedAt: NOW
    });

    renderPanel();
    await openMarketActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Clear job lock' }));
    await user.click(
      await screen.findByRole('checkbox', {
        name: /Force clear the lock if the backend reports an active or leased lock/
      })
    );
    await user.click(screen.getByRole('button', { name: 'Force clear lock' }));

    await waitFor(() => {
      expect(DataService.clearJobLock).toHaveBeenCalledWith('aca-job-market', {
        confirm: true,
        force: true
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Force cleared lock for aca-job-market.');
  });

  it('surfaces missing job lock responses as non-error warnings', async () => {
    const user = userEvent.setup();
    vi.mocked(DataService.clearJobLock).mockResolvedValueOnce({
      jobName: 'aca-job-market',
      path: 'locks/aca-job-market.lock',
      existed: false,
      cleared: false,
      forced: false,
      updatedAt: NOW,
      note: 'No lock file found.'
    });

    renderPanel();
    await openMarketActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Clear job lock' }));
    await user.click(await screen.findByRole('button', { name: 'Clear lock' }));

    await waitFor(() => {
      expect(toast.warning).toHaveBeenCalledWith('No lock file found.');
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('surfaces backend clear job lock failures without pretending success', async () => {
    const user = userEvent.setup();
    vi.mocked(DataService.clearJobLock).mockRejectedValueOnce(
      new Error('API Error: 409 Conflict - lock is active')
    );

    renderPanel();
    await openMarketActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Clear job lock' }));
    await user.click(await screen.findByRole('button', { name: 'Clear lock' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Job lock clear failed (API Error: 409 Conflict - lock is active)'
      );
    });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('disables clear job lock when the cell has no runnable job', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: [
        {
          name: 'Bronze',
          description: 'Raw ingestion',
          status: 'healthy',
          lastUpdated: NOW,
          refreshFrequency: 'daily',
          domains: [
            {
              name: 'market',
              type: 'delta',
              path: 'market-data',
              lastUpdated: NOW,
              status: 'healthy'
            }
          ]
        }
      ]
    });
    await openMarketActions(user);

    expect(screen.getByRole('menuitem', { name: 'Job lock unavailable' })).toHaveAttribute(
      'data-disabled'
    );
  });

  it('auto-refreshes stale cached metadata when enabled', async () => {
    const staleLayers = makeLayers().map((layer) => ({
      ...layer,
      domains: (layer.domains || []).map((domain) => ({
        ...domain,
        status: 'stale' as const,
        lastUpdated: NOW
      }))
    }));

    renderPanel({
      autoRefreshStaleMetadata: true,
      dataLayers: staleLayers,
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: '2026-03-03T10:00:00Z',
        symbolCount: 1,
        warnings: []
      })
    });

    await waitFor(() => {
      expect(DataService.getDomainMetadata).toHaveBeenCalledWith('bronze', 'market', {
        refresh: true
      });
    });
    await waitFor(() => {
      expect(screen.getAllByText('123 symbols').length).toBeGreaterThan(0);
    });
  });

  it('does not auto-refresh stale cached metadata while hidden', async () => {
    const staleLayers = makeLayers().map((layer) => ({
      ...layer,
      domains: (layer.domains || []).map((domain) => ({
        ...domain,
        status: 'stale' as const,
        lastUpdated: NOW
      }))
    }));

    renderPanel({
      active: false,
      autoRefreshStaleMetadata: true,
      dataLayers: staleLayers,
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: '2026-03-03T10:00:00Z',
        symbolCount: 1,
        warnings: []
      })
    });

    await waitFor(() => {
      expect(DataService.getDomainMetadata).not.toHaveBeenCalled();
    });
  });

  it('shows the metadata timestamp when cached entries only have computedAt', async () => {
    renderPanel({
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: NOW,
        symbolCount: 123,
        warnings: []
      })
    });

    expect((await screen.findAllByText(/updated Mar 3,?\s+06:00 CST/)).length).toBeGreaterThan(0);
  });

  it('shows explanatory help tooltips for coverage jobs', async () => {
    const user = userEvent.setup();
    renderPanel({ dataLayers: makeLayerTriggerLayers() });

    const helpButtons = await screen.findAllByRole('button', { name: /coverage job help/i });

    expect(helpButtons).toHaveLength(3);
    for (const helpButton of helpButtons) {
      expect(helpButton).toHaveClass('absolute');
      expect(helpButton).toHaveClass('right-3');
      expect(helpButton).toHaveClass('top-3');
    }

    const helpButton = helpButtons.find((button) =>
      /Bronze .* coverage job help/i.test(button.getAttribute('aria-label') || '')
    );
    if (!helpButton) {
      throw new Error('Expected Bronze coverage job help button');
    }
    await user.hover(helpButton);

    expect(
      await screen.findAllByText(/Bronze coverage proves raw provider payloads/i)
    ).not.toHaveLength(0);
    expect(
      await screen.findAllByText(/Use the coverage controls to refresh metadata/i)
    ).not.toHaveLength(0);
  });

  it('shows WARN for medallion-domain jobs with warning status codes', async () => {
    renderPanel({
      recentJobs: makeJobs('warning', 'SucceededWithWarnings')
    });

    expect(await screen.findAllByText('WARN')).not.toHaveLength(0);
    expect(screen.getAllByTitle('SucceededWithWarnings').length).toBeGreaterThan(0);
  });

  it('keeps the panel header focused on the title without status badges', async () => {
    renderPanel({
      overall: 'critical'
    });

    expect(await screen.findByText('Domain Layer Coverage')).toBeInTheDocument();
    expect(screen.queryByText('Release')).not.toBeInTheDocument();
    expect(screen.queryByText('System status')).not.toBeInTheDocument();
    expect(screen.queryByText(/Uptime clock/i)).not.toBeInTheDocument();
  });

  it('shows the column count in the medallion-domain coverage panel', async () => {
    renderPanel({
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: NOW,
        symbolCount: 123,
        columnCount: 9,
        warnings: []
      })
    });

    expect((await screen.findAllByText('9 cols')).length).toBeGreaterThan(0);
  });

  it('shows the storage size in the medallion-domain coverage panel', async () => {
    renderPanel({
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: NOW,
        symbolCount: 123,
        columnCount: 9,
        totalBytes: 2048,
        warnings: []
      })
    });

    expect((await screen.findAllByText('9 cols • 2.0 KB')).length).toBeGreaterThan(0);
  });

  it('shows the latest runtime for the mapped job in coverage metadata', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: [
        {
          jobName: 'aca-job-market',
          jobType: 'data-ingest',
          status: 'success',
          startTime: NOW,
          duration: 120,
          triggeredBy: 'test'
        },
        {
          jobName: 'aca-job-market',
          jobType: 'data-ingest',
          status: 'success',
          startTime: '2026-03-03T11:00:00Z',
          duration: 240,
          triggeredBy: 'test'
        }
      ]
    });

    expect(await screen.findByText('Latest runtime 2m')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));

    expect(screen.getByText('Latest runtime:')).toBeInTheDocument();
    expect(screen.getByText('2m')).toBeInTheDocument();
  });

  it('shows live cpu and memory percentages for running jobs in the coverage panel', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: makeJobs('running'),
      managedContainerJobs: [
        {
          name: 'aca-job-market',
          runningState: 'Running',
          lastModifiedAt: NOW,
          signals: [
            {
              name: 'CpuPercent',
              value: 52.3,
              unit: 'Percent',
              timestamp: NOW,
              status: 'unknown',
              source: 'metrics'
            },
            {
              name: 'MemoryPercent',
              value: 61.2,
              unit: 'Percent',
              timestamp: NOW,
              status: 'unknown',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    expect(await screen.findByText('cpu 52% | mem 61%')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));

    expect(screen.getByText('cpu usage:')).toBeInTheDocument();
    expect(screen.getByText('52%')).toBeInTheDocument();
    expect(screen.getByText('memory usage:')).toBeInTheDocument();
    expect(screen.getByText('61%')).toBeInTheDocument();
  });

  it('shows the latest failed execution instead of a running resource state', async () => {
    renderPanel({
      recentJobs: makeJobs('failed'),
      managedContainerJobs: [
        {
          name: 'aca-job-market',
          runningState: 'Running',
          lastModifiedAt: NOW
        }
      ]
    });

    expect(await screen.findByText('FAIL')).toBeInTheDocument();
    expect(screen.queryByText('RUN')).not.toBeInTheDocument();
  });

  it('renders catalog-backed currency intraday, economic catalyst, and quiver job telemetry from recent jobs', async () => {
    renderPanel({
      dataLayers: makeCatalogBackedDataLayers(),
      recentJobs: makeCatalogBackedJobs()
    });

    expect((await screen.findAllByText('currency-intraday')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('economic-catalyst')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('quiver-data').length).toBeGreaterThan(0);
    expect(screen.getByText('FAIL')).toBeInTheDocument();
    expect(screen.getAllByText('OK').length).toBeGreaterThan(0);
    expect(screen.queryByText('NO RUN')).not.toBeInTheDocument();
  });

  it('anchors shared currency intraday job controls to the primary medallion layer', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: makeSharedCurrencyDataLayers(),
      recentJobs: [
        {
          jobName: 'intraday-currency-refresh-job',
          jobType: 'workflow',
          status: 'running',
          startTime: NOW,
          triggeredBy: 'manual'
        }
      ],
      managedContainerJobs: [
        {
          name: 'intraday-currency-refresh-job',
          runningState: 'Running',
          lastModifiedAt: NOW
        }
      ]
    });

    expect((await screen.findAllByText('SHARED')).length).toBe(2);
    expect(screen.getAllByText('RUN')).toHaveLength(1);
    expect(screen.getByText('shared job x3')).toBeInTheDocument();
    expect(screen.getAllByText('controlled by Bronze')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Trigger Bronze layer jobs' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Trigger Silver layer jobs' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trigger Gold layer jobs' })).toBeDisabled();

    await user.click(
      await screen.findByRole('button', { name: 'Expand currency-intraday details' })
    );

    const sharedJobButtons = screen.getAllByRole('button', { name: 'Shared job' });
    expect(sharedJobButtons).toHaveLength(2);
    for (const button of sharedJobButtons) {
      expect(button).toBeDisabled();
    }
  });

  it('links catalog-backed jobs from managed Container App resources', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: makeCatalogBackedDataLayers(),
      recentJobs: makeCatalogBackedJobs(),
      managedContainerJobs: [
        {
          name: 'bronze-economic-catalyst-job',
          azureId: BRONZE_ECONOMIC_CATALYST_JOB_RESOURCE_ID,
          runningState: 'Succeeded',
          lastModifiedAt: NOW
        }
      ]
    });

    await user.click(
      await screen.findByRole('button', { name: 'Expand economic-catalyst details' })
    );
    await user.click(
      await screen.findByRole('button', {
        name: 'More Bronze actions for economic-catalyst'
      })
    );

    expect(
      screen.getByRole('menuitem', {
        name: 'Open Bronze economic-catalyst in Data Explorer'
      })
    ).toHaveAttribute('href', '/data-explorer?layer=bronze&domain=economic-catalyst');
    expect(screen.getByRole('menuitem', { name: 'Open job in Azure' })).toHaveAttribute(
      'href',
      BRONZE_ECONOMIC_CATALYST_JOB_PORTAL_URL
    );
    expect(screen.getByRole('menuitem', { name: 'Execution history' })).toHaveAttribute(
      'href',
      BRONZE_ECONOMIC_CATALYST_EXECUTIONS_URL
    );
  });

  it('renders row and file metadata for catalog-backed event domains without symbol counts', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: makeCatalogBackedDataLayers(),
      recentJobs: makeCatalogBackedJobs(),
      metadataSnapshot: {
        version: 1,
        updatedAt: NOW,
        entries: {
          'bronze/economic-catalyst': {
            layer: 'bronze',
            domain: 'economic-catalyst',
            container: 'bronze',
            type: 'blob',
            computedAt: NOW,
            metadataSource: 'scan',
            symbolCount: 0,
            totalRows: 12800,
            fileCount: 6,
            totalBytes: 1048576,
            warnings: []
          },
          'bronze/currency-intraday': {
            layer: 'bronze',
            domain: 'currency-intraday',
            container: 'bronze',
            type: 'blob',
            computedAt: NOW,
            metadataSource: 'scan',
            symbolCount: 0,
            totalRows: 18240,
            fileCount: 18,
            totalBytes: 3145728,
            warnings: []
          },
          'bronze/quiver-data': {
            layer: 'bronze',
            domain: 'quiver-data',
            container: 'bronze',
            type: 'blob',
            computedAt: NOW,
            metadataSource: 'scan',
            symbolCount: 0,
            totalRows: 8140,
            fileCount: 24,
            totalBytes: 2097152,
            warnings: []
          }
        },
        warnings: []
      }
    });

    expect(await screen.findByText('18,240 rows')).toBeInTheDocument();
    expect(await screen.findByText('12,800 rows')).toBeInTheDocument();
    expect(screen.getByText('8,140 rows')).toBeInTheDocument();
    expect(screen.getByText(/18 files/)).toBeInTheDocument();
    expect(screen.getByText(/6 files/)).toBeInTheDocument();
    expect(screen.getByText(/24 files/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand economic-catalyst details' }));
    expect(screen.getByText('rows:')).toBeInTheDocument();
    expect(screen.getByText('12,800')).toBeInTheDocument();
    expect(screen.getByText('files:')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('keeps the last run status visible while a refresh has no run telemetry yet', async () => {
    const view = renderPanel({
      recentJobs: makeJobs('failed')
    });

    expect(await screen.findByText('FAIL')).toBeInTheDocument();

    view.rerender(
      panelElement({
        recentJobs: [],
        isFetching: true
      })
    );

    expect(screen.getByText('FAIL')).toBeInTheDocument();
    expect(screen.queryByText('NO RUN')).not.toBeInTheDocument();

    view.rerender(
      panelElement({
        recentJobs: [],
        isFetching: false
      })
    );

    expect(await screen.findByText('NO RUN')).toBeInTheDocument();
  });

  it('shows live raw cpu and memory usage for running jobs when percent signals are unavailable', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: makeJobs('running'),
      managedContainerJobs: [
        {
          name: 'aca-job-market',
          runningState: 'Running',
          lastModifiedAt: NOW,
          signals: [
            {
              name: 'UsageNanoCores',
              value: 750000000,
              unit: 'NanoCores',
              timestamp: NOW,
              status: 'healthy',
              source: 'metrics'
            },
            {
              name: 'UsageBytes',
              value: 2147483648,
              unit: 'Bytes',
              timestamp: NOW,
              status: 'healthy',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    expect(await screen.findByText('cpu 0.75 cores | mem 2 GiB')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));

    expect(screen.getByText('cpu usage:')).toBeInTheDocument();
    expect(screen.getByText('0.75 cores')).toBeInTheDocument();
    expect(screen.getByText('memory usage:')).toBeInTheDocument();
    expect(screen.getByText('2 GiB')).toBeInTheDocument();
  });

  it('prefers live raw cpu and memory usage when raw and percent signals both exist', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: makeJobs('running'),
      managedContainerJobs: [
        {
          name: 'aca-job-market',
          runningState: 'Running',
          lastModifiedAt: NOW,
          signals: [
            {
              name: 'UsageNanoCores',
              value: 750000000,
              unit: 'NanoCores',
              timestamp: NOW,
              status: 'healthy',
              source: 'metrics'
            },
            {
              name: 'UsageBytes',
              value: 2147483648,
              unit: 'Bytes',
              timestamp: NOW,
              status: 'healthy',
              source: 'metrics'
            },
            {
              name: 'CpuPercent',
              value: 52.3,
              unit: 'Percent',
              timestamp: NOW,
              status: 'unknown',
              source: 'metrics'
            },
            {
              name: 'MemoryPercent',
              value: 61.2,
              unit: 'Percent',
              timestamp: NOW,
              status: 'unknown',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    expect(await screen.findByText('cpu 0.75 cores | mem 2 GiB')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));

    expect(screen.getByText('cpu usage:')).toBeInTheDocument();
    expect(screen.getByText('0.75 cores')).toBeInTheDocument();
    expect(screen.getByText('memory usage:')).toBeInTheDocument();
    expect(screen.getByText('2 GiB')).toBeInTheDocument();
    expect(screen.queryByText('52%')).not.toBeInTheDocument();
    expect(screen.queryByText('61%')).not.toBeInTheDocument();
  });

  it('shows symbols to retry in the expanded job metadata subpanel', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: [
        {
          jobName: 'aca-job-market',
          jobType: 'data-ingest',
          status: 'failed',
          startTime: NOW,
          triggeredBy: 'test',
          metadata: {
            retrySymbols: ['AAPL', 'MSFT'],
            retrySymbolCount: 3
          }
        }
      ]
    });

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));

    expect(screen.getByText('symbols to retry:')).toBeInTheDocument();
    expect(screen.getByText(/3 total/)).toBeInTheDocument();
    expect(screen.getByText(/AAPL, MSFT/)).toBeInTheDocument();
  });

  it('stops a running medallion-domain job from the selected subpanel', async () => {
    const user = userEvent.setup();

    renderPanel({
      recentJobs: makeJobs('running')
    });

    await user.click(screen.getByRole('button', { name: 'Expand market details' }));
    await user.click(screen.getByRole('button', { name: /Stop all running .* runs/i }));

    await waitFor(() => {
      expect(stopJobMock).toHaveBeenCalledWith('aca-job-market', [['systemStatusView']]);
    });
  });

  it('uses an explicit disclosure button for inline domain details', async () => {
    const user = userEvent.setup();

    renderPanel();

    const disclosureButton = await screen.findByRole('button', { name: 'Expand market details' });

    expect(disclosureButton).toHaveAttribute('aria-expanded', 'false');
    expect(disclosureButton).toHaveAttribute('aria-controls');
    expect(screen.queryByText('date range:')).not.toBeInTheDocument();

    await user.click(disclosureButton);

    expect(disclosureButton).toHaveAttribute('aria-expanded', 'true');
    expect(disclosureButton).toHaveAttribute('aria-label', 'Collapse market details');
    expect(screen.getByText('date range:')).toBeInTheDocument();
  });

  it('shows the date range in medallion-domain metadata and detail subpanels', async () => {
    const user = userEvent.setup();

    renderPanel({
      metadataSnapshot: makeSnapshot({
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: NOW,
        symbolCount: 123,
        dateRange: {
          min: '2026-01-02T00:00:00Z',
          max: '2026-03-03T00:00:00Z',
          source: 'stats',
          column: 'Date'
        },
        warnings: []
      })
    });

    expect(await screen.findByText('range 2026-01-02 → 2026-03-03')).toBeInTheDocument();
    expect(screen.queryByText('date range:')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand market details' }));
    expect(screen.getByText('date range:')).toBeInTheDocument();
    expect(screen.getAllByTitle('column=Date • source=stats').length).toBeGreaterThan(0);
  });

  it('omits the timestamp line when metadata has no computedAt', async () => {
    renderPanel({
      metadataSnapshot: makeSnapshot({
        layer: 'bronze' as const,
        domain: 'market',
        container: 'bronze',
        type: 'delta' as const,
        computedAt: '',
        symbolCount: 123,
        warnings: []
      })
    });

    expect((await screen.findAllByText('market')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^updated /i)).not.toBeInTheDocument();
  });

  it('shows a row-level refreshing indicator in the medallion-domain view during refresh', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    let resolveMetadata!: (value: DomainMetadata) => void;
    const metadataPromise = new Promise<DomainMetadata>((resolve) => {
      resolveMetadata = resolve;
    });
    vi.mocked(DataService.getDomainMetadata).mockReturnValue(metadataPromise);

    renderPanel({ onRefresh });

    const refreshLayerButton = await screen.findByRole('button', { name: 'Refresh Bronze layer' });
    await user.click(refreshLayerButton);

    expect(await screen.findByTestId('domain-refresh-indicator-market')).toBeInTheDocument();
    expect(screen.getByTestId('cell-refresh-icon-summary-market-bronze')).toBeInTheDocument();
    expect(screen.queryByTestId('cell-refresh-icon-detail-market-bronze')).not.toBeInTheDocument();

    resolveMetadata({
      layer: 'bronze',
      domain: 'market',
      container: 'bronze',
      type: 'delta',
      computedAt: NOW,
      metadataSource: 'artifact',
      symbolCount: 123,
      warnings: []
    });

    await waitFor(() => {
      expect(screen.queryByTestId('domain-refresh-indicator-market')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('cell-refresh-icon-summary-market-bronze')
      ).not.toBeInTheDocument();
    });
  });

  it('refreshes merged header coverage action with live metadata and updates zero counts', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    let resolveMetadata!: (value: DomainMetadata) => void;
    const metadataPromise = new Promise<DomainMetadata>((resolve) => {
      resolveMetadata = resolve;
    });
    vi.mocked(DataService.getDomainMetadata).mockReturnValue(metadataPromise);

    renderPanel({ onRefresh });

    const refreshButton = await screen.findByRole('button', {
      name: 'Refresh domain layer coverage'
    });
    await user.click(refreshButton);

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(DataService.getDomainMetadata).toHaveBeenCalledWith('bronze', 'market', {
        refresh: true
      });
    });

    expect(await screen.findByTestId('domain-refresh-indicator-market')).toBeInTheDocument();

    resolveMetadata({
      layer: 'bronze',
      domain: 'market',
      container: 'bronze',
      type: 'delta',
      computedAt: NOW,
      metadataSource: 'artifact',
      symbolCount: 0,
      warnings: []
    });

    await waitFor(() => {
      expect(screen.queryByTestId('domain-refresh-indicator-market')).not.toBeInTheDocument();
      expect(screen.getAllByText('0 symbols').length).toBeGreaterThan(0);
    });
  });

  it('omits empty medallion layer columns', async () => {
    renderPanel({
      dataLayers: makeLayersWithEmptyPlatinum()
    });

    expect(await screen.findAllByText('Bronze')).not.toHaveLength(0);
    expect(screen.queryByText('Platinum')).not.toBeInTheDocument();
  });

  it('keeps unconfigured cells quiet while configured cells carry the row', async () => {
    renderPanel({
      dataLayers: makeLayerTriggerLayers()
    });

    const emptyCell = await screen.findByLabelText('Silver earnings not configured');

    expect(emptyCell).toHaveTextContent('not configured');
    expect(emptyCell).toHaveClass('opacity-70');
    expect(screen.getByText('2 configured')).toBeInTheDocument();
    expect(screen.getByText('1 empty')).toBeInTheDocument();
  });

  it('triggers all configured jobs for a layer from the medallion header', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: makeLayerTriggerLayers()
    });

    const layerTriggerButton = await screen.findByRole('button', {
      name: 'Trigger Bronze layer jobs'
    });
    await waitFor(() => {
      expect(layerTriggerButton).toBeEnabled();
    });
    await user.click(layerTriggerButton);

    await waitFor(() => {
      expect(triggerJobMock).toHaveBeenCalledTimes(2);
    });
    expect(triggerJobMock).toHaveBeenNthCalledWith(1, 'aca-job-market-bronze', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).toHaveBeenNthCalledWith(2, 'aca-job-earnings-bronze', [
      ['systemStatusView']
    ]);
  });

  it('triggers exactly one quiver data job per medallion layer', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: makeQuiverDataLayers()
    });

    await user.click(await screen.findByRole('button', { name: 'Trigger Bronze layer jobs' }));
    await user.click(await screen.findByRole('button', { name: 'Trigger Silver layer jobs' }));
    await user.click(await screen.findByRole('button', { name: 'Trigger Gold layer jobs' }));

    await waitFor(() => {
      expect(triggerJobMock).toHaveBeenCalledTimes(3);
    });
    expect(triggerJobMock).toHaveBeenNthCalledWith(1, 'bronze-quiver-job', [['systemStatusView']]);
    expect(triggerJobMock).toHaveBeenNthCalledWith(2, 'silver-quiver-data-job', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).toHaveBeenNthCalledWith(3, 'gold-quiver-data-job', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).not.toHaveBeenCalledWith('bronze-quiver-backfill-job', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).not.toHaveBeenCalledWith('bronze-quiver-data-job', [
      ['systemStatusView']
    ]);
    expect(
      await screen.findByRole('button', { name: 'Expand quiver-data details' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Expand quiver details' })).not.toBeInTheDocument();
  });

  it('queues bronze currency intraday, economic catalyst, and quiver layer jobs without waiting on the first trigger', async () => {
    const user = userEvent.setup();
    let resolveFirstTrigger: (() => void) | undefined;
    triggerJobMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveFirstTrigger = resolve;
        })
    );

    renderPanel({
      dataLayers: makeCatalogBackedDataLayers()
    });

    const layerTriggerButton = await screen.findByRole('button', {
      name: 'Trigger Bronze layer jobs'
    });
    await user.click(layerTriggerButton);

    await waitFor(() => {
      expect(triggerJobMock).toHaveBeenCalledTimes(3);
    });
    expect(triggerJobMock).toHaveBeenNthCalledWith(1, 'intraday-currency-refresh-job', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).toHaveBeenNthCalledWith(2, 'bronze-economic-catalyst-job', [
      ['systemStatusView']
    ]);
    expect(triggerJobMock).toHaveBeenNthCalledWith(3, 'bronze-quiver-job', [['systemStatusView']]);

    resolveFirstTrigger?.();
    await waitFor(() => {
      expect(layerTriggerButton).toBeEnabled();
    });
  });

  it('does not trigger inferred layer jobs when runnable metadata is absent', async () => {
    const user = userEvent.setup();

    renderPanel({
      dataLayers: [
        {
          name: 'Bronze',
          description: 'Raw ingestion',
          status: 'healthy',
          lastUpdated: NOW,
          refreshFrequency: 'daily',
          domains: [
            {
              name: 'market',
              type: 'delta',
              path: 'market-data',
              lastUpdated: NOW,
              status: 'healthy',
              jobName: 'aca-job-market-bronze'
            },
            {
              name: 'government-signals',
              type: 'blob',
              path: 'government-signals/runs',
              lastUpdated: NOW,
              status: 'healthy',
              jobName: null,
              jobUrl: null
            }
          ]
        }
      ]
    });

    const layerTriggerButton = await screen.findByRole('button', {
      name: 'Trigger Bronze layer jobs'
    });
    await user.click(layerTriggerButton);

    await waitFor(() => {
      expect(triggerJobMock).toHaveBeenCalledTimes(1);
    });
    expect(triggerJobMock).toHaveBeenCalledWith('aca-job-market-bronze', [['systemStatusView']]);
    expect(triggerJobMock).not.toHaveBeenCalledWith('bronze-government-signals-job', [
      ['systemStatusView']
    ]);
  });

  it('omits workflow and government signals domains from coverage rows', async () => {
    renderPanel({
      dataLayers: makeLayersWithHiddenCoverageDomains(),
      recentJobs: []
    });

    expect(
      await screen.findByRole('button', { name: 'Expand market details' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Expand backtests details' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Expand ranking details' })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Expand regime details' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Expand government-signals details' })
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Gold')).not.toBeInTheDocument();
  });
});
