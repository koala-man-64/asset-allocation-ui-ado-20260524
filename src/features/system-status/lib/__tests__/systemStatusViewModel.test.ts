import { describe, expect, it } from 'vitest';

import {
  buildAugmentedDataLayers,
  buildDisplayDataLayers,
  buildDomainJobLogStreamJobs,
  buildDomainManagedContainerJobs,
  buildJobResourceMap,
  buildJobStates,
  buildLatestJobRunsIndex,
  buildManagedContainerJobs,
  buildOperationalJobConsoleTargets,
  type JobResourceExpectations,
  type JobResourceSummary
} from '@/features/system-status/lib/systemStatusViewModel';
import type { ManagedContainerJob } from '@/features/system-status/types';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
import type { JobStatusEntry } from '@/hooks/useJobStatuses';
import type { DataLayer, JobRun, ResourceHealth, SystemHealth } from '@/types/strategy';

const SUBSCRIPTION_BASE = '/subscriptions/sub-id/resourceGroups/rg/providers/Microsoft.App/jobs';

function jobResource(overrides: Partial<ResourceHealth>): ResourceHealth {
  return {
    name: 'job-default',
    resourceType: 'Microsoft.App/jobs',
    status: 'healthy',
    lastChecked: '2026-05-16T00:00:00Z',
    ...overrides
  };
}

function statusEntry(overrides: Partial<JobStatusEntry>): JobStatusEntry {
  return {
    jobKey: overrides.jobKey ?? 'job-key',
    jobName: overrides.jobName ?? 'job-name',
    status: overrides.status ?? 'success',
    source: overrides.source ?? 'run',
    latestRun: overrides.latestRun ?? null,
    resource: overrides.resource ?? null,
    runningState: overrides.runningState ?? null,
    startTime: overrides.startTime ?? null,
    isOverridden: overrides.isOverridden ?? false,
    override: overrides.override ?? null
  };
}

function jobRun(overrides: Partial<JobRun>): JobRun {
  return {
    jobName: 'job-name',
    jobType: 'data-pipeline',
    status: 'success',
    startTime: '2026-05-15T12:00:00Z',
    triggeredBy: 'schedule',
    ...overrides
  };
}

const EXPECTATIONS: JobResourceExpectations = {
  isExpectedOperationalJobName: (name) =>
    name === 'gold-regime-job' || name === 'platinum-rankings-job',
  isBrokerConnectionMaintainerName: (name) =>
    name.toLowerCase().includes('broker-connection-maintainer')
};

describe('buildJobResourceMap', () => {
  it('returns an empty map when systemHealth is undefined', () => {
    expect(buildJobResourceMap(undefined, EXPECTATIONS).size).toBe(0);
  });

  it('returns an empty map when resources is missing or empty', () => {
    const empty: SystemHealth = {
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: []
    };
    expect(buildJobResourceMap(empty, EXPECTATIONS).size).toBe(0);
  });

  it('includes Microsoft.App/jobs resources keyed by normalized job name', () => {
    const health: SystemHealth = {
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: [
        jobResource({
          name: 'gold-regime-job',
          azureId: `${SUBSCRIPTION_BASE}/gold-regime-job`,
          runningState: 'Running'
        })
      ]
    };
    const map = buildJobResourceMap(health, EXPECTATIONS);
    expect(map.size).toBe(1);
    const entry = map.get('gold-regime-job');
    expect(entry?.name).toBe('gold-regime-job');
    expect(entry?.runningState).toBe('Running');
  });

  it('includes the broker maintainer as a Microsoft.App/jobs resource', () => {
    const health: SystemHealth = {
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: [
        jobResource({
          name: 'asset-allocation-broker-connection-maintainer',
          resourceType: 'Microsoft.App/jobs',
          runningState: 'Running'
        }),
        // The retired Container App shape should not keep the maintainer on
        // container-app controls if old telemetry is still present.
        jobResource({
          name: 'asset-allocation-broker-connection-maintainer',
          resourceType: 'Microsoft.App/containerApps',
          runningState: 'Running'
        }),
        jobResource({
          name: 'gold-regime-job',
          resourceType: 'Microsoft.App/jobs'
        }),
        // A regular container app that is NOT an expected operational workload
        // must be filtered out.
        jobResource({
          name: 'unrelated-web-app',
          resourceType: 'Microsoft.App/containerApps'
        })
      ]
    };
    const map = buildJobResourceMap(health, EXPECTATIONS);
    expect([...map.keys()].sort()).toEqual(
      ['asset-allocation-broker-connection-maintainer', 'gold-regime-job'].sort()
    );
    expect(map.get('asset-allocation-broker-connection-maintainer')?.resourceType).toBe(
      'Microsoft.App/jobs'
    );
  });

  it('keeps the first occurrence when a job key collides', () => {
    const health: SystemHealth = {
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: [
        jobResource({ name: 'gold-regime-job', runningState: 'Running' }),
        jobResource({ name: 'gold-regime-job', runningState: 'Stopped' })
      ]
    };
    const map = buildJobResourceMap(health, EXPECTATIONS);
    expect(map.size).toBe(1);
    expect(map.get('gold-regime-job')?.runningState).toBe('Running');
  });
});

describe('buildJobStates', () => {
  it('produces an empty record when the resource map is empty', () => {
    expect(buildJobStates(new Map())).toEqual({});
  });

  it('preserves running and stopped states but omits empty values', () => {
    const map = new Map<string, JobResourceSummary>([
      ['running-job', { name: 'running-job', runningState: 'Running' }],
      ['stopped-job', { name: 'stopped-job', runningState: 'Stopped' }],
      ['no-state-job', { name: 'no-state-job', runningState: '' }],
      ['null-state-job', { name: 'null-state-job', runningState: null }]
    ]);
    expect(buildJobStates(map)).toEqual({
      'running-job': 'Running',
      'stopped-job': 'Stopped'
    });
  });
});

describe('buildManagedContainerJobs', () => {
  it('mirrors the resource map values in iteration order', () => {
    const map = new Map<string, JobResourceSummary>([
      ['job-a', { name: 'job-a', resourceType: 'Microsoft.App/jobs' }],
      [
        'broker',
        {
          name: 'broker',
          resourceType: 'Microsoft.App/containerApps',
          runningState: 'Running'
        }
      ]
    ]);
    const result = buildManagedContainerJobs(map);
    expect(result.map((j) => j.name)).toEqual(['job-a', 'broker']);
    expect(result[1].resourceType).toBe('Microsoft.App/containerApps');
  });
});

describe('buildAugmentedDataLayers + buildDisplayDataLayers', () => {
  it('augments catalog jobs and then filters out platinum / hidden domains', () => {
    const systemHealth: SystemHealth = {
      overall: 'healthy',
      dataLayers: [
        {
          name: 'Bronze',
          description: 'Raw ingestion',
          status: 'healthy',
          lastUpdated: '2026-05-15T00:00:00Z',
          refreshFrequency: 'Daily',
          domains: []
        },
        {
          name: 'Platinum',
          description: 'Hidden',
          status: 'healthy',
          lastUpdated: '2026-05-15T00:00:00Z',
          refreshFrequency: 'Daily',
          domains: [
            {
              name: 'platinum',
              type: 'delta',
              path: 'p',
              lastUpdated: '2026-05-15T00:00:00Z',
              status: 'healthy'
            }
          ]
        }
      ],
      recentJobs: [],
      alerts: [],
      resources: []
    };

    const augmented = buildAugmentedDataLayers({
      systemHealth,
      managedContainerJobs: [],
      jobStatusesByKey: new Map()
    });
    expect(augmented).toHaveLength(2);
    // Bronze catalog augmentation should add at least one domain.
    expect((augmented[0].domains || []).length).toBeGreaterThan(0);

    const display = buildDisplayDataLayers(augmented);
    const platinumLayer = display.find((layer) => layer.name === 'Platinum');
    expect(platinumLayer?.domains).toEqual([]);
  });
});

describe('buildDomainManagedContainerJobs', () => {
  it('filters managed jobs to those that back a visible domain layer', () => {
    const layers: DataLayer[] = [
      {
        name: 'Bronze',
        description: '',
        status: 'healthy',
        lastUpdated: '2026-05-15T00:00:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'market',
            type: 'delta',
            path: 'market',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'bronze-market-job'
          }
        ]
      }
    ];
    const managed: ManagedContainerJob[] = [
      { name: 'bronze-market-job' },
      { name: 'unrelated-operational-job' }
    ];
    const result = buildDomainManagedContainerJobs(layers, managed);
    expect(result.map((j) => j.name)).toEqual(['bronze-market-job']);
  });

  it('keeps operational resources when they are the backing job for coverage cells', () => {
    const layers: DataLayer[] = [
      {
        name: 'Gold',
        description: '',
        status: 'healthy',
        lastUpdated: '2026-05-15T00:00:00Z',
        refreshFrequency: 'Queue-driven',
        domains: [
          {
            name: 'currency-intraday',
            type: 'blob',
            path: 'currency-intraday/features',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'intraday-currency-refresh-job'
          }
        ]
      }
    ];
    const managed: ManagedContainerJob[] = [
      { name: 'intraday-currency-refresh-job', runningState: 'Running' },
      { name: 'unrelated-operational-job' }
    ];

    const result = buildDomainManagedContainerJobs(layers, managed);

    expect(result.map((j) => j.name)).toEqual(['intraday-currency-refresh-job']);
  });
});

describe('buildLatestJobRunsIndex', () => {
  it('skips entries without a latest run', () => {
    const statuses = new Map<string, JobStatusEntry>([
      ['a', statusEntry({ jobKey: 'a', latestRun: jobRun({ jobName: 'a' }) })],
      ['b', statusEntry({ jobKey: 'b', latestRun: null })]
    ]);
    const result = buildLatestJobRunsIndex(statuses);
    expect([...result.keys()]).toEqual(['a']);
  });
});

describe('buildDomainJobLogStreamJobs', () => {
  it('returns an empty list when no inputs are provided', () => {
    const result = buildDomainJobLogStreamJobs({
      displayDataLayers: [],
      jobResourcesByKey: new Map(),
      latestJobRuns: new Map(),
      jobStates: {},
      expectations: EXPECTATIONS
    });
    expect(result).toEqual([]);
  });

  it('orders running jobs first, then by start time desc, then layer name, then label', () => {
    const layers: DataLayer[] = [
      {
        name: 'Alpha',
        description: '',
        status: 'healthy',
        lastUpdated: '2026-05-15T00:00:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'd1',
            type: 'delta',
            path: 'p1',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'job-running'
          },
          {
            name: 'd2',
            type: 'delta',
            path: 'p2',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'job-old'
          }
        ]
      },
      {
        name: 'Beta',
        description: '',
        status: 'healthy',
        lastUpdated: '2026-05-15T00:00:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'd3',
            type: 'delta',
            path: 'p3',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'job-recent'
          }
        ]
      }
    ];

    const jobResourcesByKey = new Map<string, JobResourceSummary>();
    const latestJobRuns = new Map<string, JobRun>([
      [
        'job-running',
        jobRun({ jobName: 'job-running', status: 'running', startTime: '2026-05-10T00:00:00Z' })
      ],
      [
        'job-old',
        jobRun({ jobName: 'job-old', status: 'success', startTime: '2026-05-01T00:00:00Z' })
      ],
      [
        'job-recent',
        jobRun({ jobName: 'job-recent', status: 'success', startTime: '2026-05-15T00:00:00Z' })
      ]
    ]);

    const result = buildDomainJobLogStreamJobs({
      displayDataLayers: layers,
      jobResourcesByKey,
      latestJobRuns,
      jobStates: { 'job-running': 'Running' },
      expectations: EXPECTATIONS
    });

    expect(result.map((item) => item.name)).toEqual(['job-running', 'job-recent', 'job-old']);
  });

  it('omits jobs registered as expected operational workloads', () => {
    const layers: DataLayer[] = [
      {
        name: 'Gold',
        description: '',
        status: 'healthy',
        lastUpdated: '2026-05-15T00:00:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'regime',
            type: 'delta',
            path: 'regime',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'gold-regime-job'
          },
          {
            name: 'domain-d',
            type: 'delta',
            path: 'd',
            lastUpdated: '2026-05-15T00:00:00Z',
            status: 'healthy',
            jobName: 'gold-domain-job'
          }
        ]
      }
    ];

    const result = buildDomainJobLogStreamJobs({
      displayDataLayers: layers,
      jobResourcesByKey: new Map(),
      latestJobRuns: new Map(),
      jobStates: {},
      expectations: EXPECTATIONS
    });
    expect(result.map((item) => item.name)).toEqual(['gold-domain-job']);
  });

  it('uses a metadata label when only resource metadata supplies the source', () => {
    const result = buildDomainJobLogStreamJobs({
      displayDataLayers: [],
      jobResourcesByKey: new Map([
        [
          'metadata-job',
          {
            name: 'metadata-job',
            jobCategory: 'data-pipeline',
            jobKey: 'metadata-job',
            jobRole: 'producer'
          }
        ]
      ]),
      latestJobRuns: new Map(),
      jobStates: {},
      expectations: EXPECTATIONS
    });
    expect(result).toHaveLength(1);
    expect(result[0].label).toContain('metadata-job');
    expect(result[0].label).toContain('Data Pipelines');
  });
});

describe('buildOperationalJobConsoleTargets', () => {
  it('filters out container-app entries and maps the rest into log-stream shape', () => {
    const jobs: OperationalJobTarget[] = [
      {
        name: 'gold-regime-job',
        label: 'Regime / gold-regime-job',
        category: 'regime',
        categoryLabel: 'Regime',
        controlKind: 'container-app-job',
        runningState: 'Running'
      },
      {
        name: 'failed-job-recovery-job',
        label: 'Other Ops / failed-job-recovery-job',
        category: 'other-operational',
        categoryLabel: 'Other Ops',
        controlKind: 'container-app-job',
        recentStatus: 'success'
      },
      {
        name: 'broker-maintainer',
        label: 'Broker',
        category: 'broker-connectivity',
        categoryLabel: 'Broker Connectivity',
        controlKind: 'container-app-job',
        recentStatus: 'success'
      },
      {
        name: 'legacy-container-app',
        label: 'Legacy',
        category: 'other-operational',
        categoryLabel: 'Other Ops',
        controlKind: 'container-app'
      }
    ];
    const result = buildOperationalJobConsoleTargets(jobs);
    expect(result).toHaveLength(3);
    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gold-regime-job',
          domainName: 'Regime',
          controlKind: 'container-app-job',
          runningState: 'Running'
        }),
        expect.objectContaining({
          name: 'failed-job-recovery-job',
          controlKind: 'container-app-job',
          domainName: 'Other Ops',
          recentStatus: 'success'
        }),
        expect.objectContaining({
          name: 'broker-maintainer',
          controlKind: 'container-app-job',
          domainName: 'Broker Connectivity',
          recentStatus: 'success'
        })
      ])
    );
  });
});
