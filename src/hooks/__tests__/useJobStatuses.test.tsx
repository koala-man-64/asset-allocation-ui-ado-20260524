import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { queryKeys } from '@/hooks/useDataQueries';
import { useJobStatuses } from '@/hooks/useJobStatuses';
import type {
  SystemHealthJobOverride,
  SystemHealthJobOverrideMap
} from '@/hooks/useSystemHealthJobOverrides';
import type { JobRun, ResourceHealth, SystemHealth } from '@/types/strategy';

const { mockDataService } = vi.hoisted(() => ({
  mockDataService: {
    getSystemStatusView: vi.fn()
  }
}));

vi.mock('@/services/DataService', () => ({
  DataService: mockDataService
}));

const buildHealth = (
  recentJobs: JobRun[] = [],
  resources: ResourceHealth[] = []
): SystemHealth => ({
  overall: 'healthy',
  dataLayers: [],
  recentJobs,
  alerts: [],
  resources
});

const buildRun = (overrides: Partial<JobRun> = {}): JobRun => ({
  jobName: 'bronze-market-job',
  jobType: 'data-ingest',
  status: 'success',
  startTime: '2026-05-01T12:00:00Z',
  triggeredBy: 'schedule',
  ...overrides
});

const buildResource = (overrides: Partial<ResourceHealth> = {}): ResourceHealth => ({
  name: 'resource-job',
  resourceType: 'Microsoft.App/jobs',
  status: 'healthy',
  lastChecked: '2026-05-01T12:00:00Z',
  ...overrides
});

const buildOverride = (
  overrides: Partial<SystemHealthJobOverride> = {}
): SystemHealthJobOverride => ({
  jobName: 'manual-job',
  jobKey: 'manual-job',
  status: 'running',
  runningState: 'Running',
  startTime: '2026-05-01T12:00:00Z',
  firstSeenAt: '2026-05-01T12:00:00Z',
  triggeredBy: 'manual',
  executionId: 'exec-1',
  executionName: null,
  expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  ...overrides
});

function mockStatusView(systemHealth: SystemHealth): void {
  mockDataService.getSystemStatusView.mockResolvedValue({
    version: 1,
    generatedAt: '2026-05-01T12:00:00Z',
    systemHealth,
    deploymentProvenance: {
      checkedAt: '2026-05-01T12:00:00Z',
      status: 'available',
      result: 'consistent',
      summary: {
        totalResources: 0,
        consistent: 0,
        stale: 0,
        mismatch: 0,
        running: 0,
        unknown: 0,
        unavailable: 0,
        error: 0
      },
      latestPackages: [],
      resources: [],
      links: [],
      warnings: [],
      errors: []
    },
    pullRequestSync: {
      checkedAt: '2026-05-01T12:00:00Z',
      status: 'available',
      result: 'synced',
      summary: {
        totalPullRequests: 0,
        drafts: 0,
        ready: 0,
        synced: 0,
        targetStale: 0,
        sourceStale: 0,
        conflicts: 0,
        unknown: 0,
        unavailable: 0,
        error: 0
      },
      pullRequests: [],
      links: [],
      warnings: [],
      errors: []
    },
    pipelineSync: {
      checkedAt: '2026-05-01T12:00:00Z',
      status: 'available',
      result: 'healthy',
      summary: {
        totalPipelines: 0,
        healthy: 0,
        running: 0,
        failed: 0,
        pendingApprovals: 0,
        blocked: 0,
        unknown: 0,
        unavailable: 0,
        error: 0
      },
      pipelines: [],
      links: [],
      warnings: [],
      errors: []
    },
    metadataSnapshot: {
      version: 1,
      updatedAt: null,
      entries: {},
      warnings: []
    },
    sources: {
      systemHealth: 'cache',
      deploymentProvenance: 'live-refresh',
      pullRequestSync: 'live-refresh',
      pipelineSync: 'live-refresh',
      metadataSnapshot: 'persisted-snapshot'
    }
  });
}

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0
      }
    }
  });
}

describe('useJobStatuses', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('reports override source for a pending manual trigger', async () => {
    const queryClient = createQueryClient();
    const override = buildOverride();
    const overrides: SystemHealthJobOverrideMap = {
      [override.jobKey]: override
    };
    queryClient.setQueryData(queryKeys.systemHealthJobOverrides(), overrides);
    mockStatusView(buildHealth());

    const { result } = renderHook(() => useJobStatuses(), {
      wrapper: createWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.byKey.get('manual-job')?.source).toBe('override');
    });
    expect(result.current.byKey.get('manual-job')?.status).toBe('running');
    expect(result.current.byKey.get('manual-job')?.latestRun?.executionId).toBe('exec-1');
  });

  it('distinguishes run and resource status sources', async () => {
    const queryClient = createQueryClient();
    mockStatusView(
      buildHealth(
        [buildRun({ jobName: 'run-job', status: 'failed' })],
        [buildResource({ name: 'resource-job', runningState: 'Running' })]
      )
    );

    const { result } = renderHook(() => useJobStatuses(), {
      wrapper: createWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.byKey.get('run-job')?.source).toBe('run');
    });
    expect(result.current.byKey.get('run-job')?.status).toBe('failed');
    expect(result.current.byKey.get('resource-job')?.source).toBe('resource');
    expect(result.current.byKey.get('resource-job')?.status).toBe('running');
  });

  it('keeps one entry per normalized job name despite duplicate runs and resources', async () => {
    const queryClient = createQueryClient();
    mockStatusView(
      buildHealth(
        [
          buildRun({ jobName: 'Bronze_Market_Job', startTime: '2026-05-01T12:00:00Z' }),
          buildRun({
            jobName: 'bronze-market-job',
            status: 'failed',
            startTime: '2026-05-01T12:05:00Z'
          })
        ],
        [buildResource({ name: 'bronze-market-job' }), buildResource({ name: 'Bronze_Market_Job' })]
      )
    );

    const { result } = renderHook(() => useJobStatuses(), {
      wrapper: createWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.byKey.get('bronze-market-job')?.status).toBe('failed');
    });
    expect(
      result.current.list.filter((entry) => entry.jobKey === 'bronze-market-job')
    ).toHaveLength(1);
  });
});
