import { describe, expect, it } from 'vitest';

import {
  buildDomainJobKeySet,
  effectiveOperationalJobStatus,
  buildOperationalJobTargets,
  classifyJobCategory,
  BROKER_CONNECTION_MAINTAINER_JOB_NAME,
  EXPECTED_OPERATIONAL_JOBS,
  isBrokerConnectionMaintainerName,
  isExpectedOperationalJobName
} from '@/features/system-status/lib/operationalJobs';
import type { ManagedContainerJob } from '@/features/system-status/types';
import type { DataLayer, JobRun } from '@/types/strategy';

const BACKTEST_JOB_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner';
const GOLD_REGIME_JOB_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/gold-regime-job';
const GOLD_REGIME_JOB_PORTAL_URL =
  'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/gold-regime-job/overview';
const BROKER_MAINTAINER_AZURE_ID =
  '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/asset-allocation-broker-connection-maintainer';
const DEFAULT_OPERATIONAL_JOB_RESOURCE_BASE =
  '/subscriptions/eabd0bb1-8f36-4f27-ad86-8b33e02aaeb9/resourceGroups/AssetAllocationRG/providers/Microsoft.App/jobs';

const DATA_LAYERS: DataLayer[] = [
  {
    name: 'Bronze',
    description: 'Raw ingestion',
    status: 'healthy',
    lastUpdated: '2026-04-18T14:30:00Z',
    refreshFrequency: 'Daily',
    domains: [
      {
        name: 'market',
        type: 'delta',
        path: 'market',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'aca-job-market-bronze'
      }
    ]
  }
];

const DATA_LAYERS_WITH_OPERATIONAL_WORKFLOWS: DataLayer[] = [
  {
    ...DATA_LAYERS[0],
    domains: [
      ...(DATA_LAYERS[0].domains || []),
      {
        name: 'backtests',
        type: 'delta',
        path: 'backtests',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'aca-job-backtests-bronze'
      },
      {
        name: 'ranking',
        type: 'delta',
        path: 'ranking',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'aca-job-ranking-bronze'
      },
      {
        name: 'regime',
        type: 'delta',
        path: 'regime',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'aca-job-regime-bronze'
      }
    ]
  }
];

const DATA_LAYERS_WITH_CATALYST_AND_QUIVER: DataLayer[] = [
  {
    name: 'Bronze',
    description: 'Raw ingestion',
    status: 'healthy',
    lastUpdated: '2026-04-18T14:30:00Z',
    refreshFrequency: 'Multiple schedules',
    domains: [
      {
        name: 'currency-intraday',
        type: 'blob',
        path: 'currency-intraday/runs',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'intraday-currency-refresh-job'
      },
      {
        name: 'economic-catalyst',
        type: 'blob',
        path: 'economic-catalyst/runs',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'bronze-economic-catalyst-job'
      },
      {
        name: 'quiver-data',
        type: 'blob',
        path: 'quiver-data/runs',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'bronze-quiver-job'
      }
    ]
  },
  {
    name: 'Silver',
    description: 'Standardized data',
    status: 'healthy',
    lastUpdated: '2026-04-18T14:30:00Z',
    refreshFrequency: 'Manual trigger',
    domains: [
      {
        name: 'currency-intraday',
        type: 'blob',
        path: 'currency-intraday',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'intraday-currency-refresh-job'
      },
      {
        name: 'economic-catalyst',
        type: 'blob',
        path: 'economic-catalyst',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'silver-economic-catalyst-job'
      },
      {
        name: 'quiver-data',
        type: 'blob',
        path: 'quiver-data',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'silver-quiver-data-job'
      }
    ]
  },
  {
    name: 'Gold',
    description: 'Feature store',
    status: 'healthy',
    lastUpdated: '2026-04-18T14:30:00Z',
    refreshFrequency: 'Manual trigger',
    domains: [
      {
        name: 'currency-intraday',
        type: 'blob',
        path: 'currency-intraday/features',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'intraday-currency-refresh-job'
      },
      {
        name: 'economic-catalyst',
        type: 'blob',
        path: 'economic-catalyst',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'gold-economic-catalyst-job'
      },
      {
        name: 'quiver-data',
        type: 'blob',
        path: 'quiver',
        lastUpdated: '2026-04-18T14:30:00Z',
        status: 'healthy',
        jobName: 'gold-quiver-data-job'
      }
    ]
  }
];

describe('operational job classification', () => {
  it('seeds the expected operational job catalog without live telemetry', () => {
    const targets = buildOperationalJobTargets({});

    expect(targets.map((job) => job.name)).toEqual(
      expect.arrayContaining(EXPECTED_OPERATIONAL_JOBS.map((job) => job.name))
    );
    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gold-regime-job',
          category: 'regime',
          recentStatus: null
        }),
        expect.objectContaining({
          name: 'intraday-monitor-job',
          category: 'intraday-monitoring',
          runningState: null
        }),
        expect.objectContaining({
          name: 'intraday-on-demand-refresh-job',
          category: 'intraday-monitoring'
        }),
        expect.objectContaining({
          name: 'intraday-currency-refresh-job',
          category: 'intraday-monitoring'
        }),
        expect.objectContaining({
          name: 'intraday-market-refresh-job',
          category: 'intraday-monitoring'
        }),
        expect.objectContaining({
          name: BROKER_CONNECTION_MAINTAINER_JOB_NAME,
          category: 'broker-connectivity',
          controlKind: 'container-app-job'
        }),
        expect.objectContaining({
          name: 'platinum-rankings-job',
          category: 'ranking'
        }),
        expect.objectContaining({
          name: 'results-reconcile-job',
          category: 'results-reconciliation'
        }),
        expect.objectContaining({
          name: 'failed-job-recovery-job',
          category: 'other-operational',
          controlKind: 'container-app-job',
          recentStatus: null
        }),
        expect.objectContaining({
          name: 'symbol-cleanup-job',
          category: 'symbol-cleanup'
        })
      ])
    );
  });

  it('seeds expected operational rows with Azure resource links', () => {
    const targets = buildOperationalJobTargets({});

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gold-regime-job',
          jobUrl: `${DEFAULT_OPERATIONAL_JOB_RESOURCE_BASE}/gold-regime-job`
        }),
        expect.objectContaining({
          name: 'results-reconcile-job',
          jobUrl: `${DEFAULT_OPERATIONAL_JOB_RESOURCE_BASE}/results-reconcile-job`
        }),
        expect.objectContaining({
          name: 'failed-job-recovery-job',
          jobUrl: `${DEFAULT_OPERATIONAL_JOB_RESOURCE_BASE}/failed-job-recovery-job`
        }),
        expect.objectContaining({
          name: BROKER_CONNECTION_MAINTAINER_JOB_NAME,
          jobUrl: `${DEFAULT_OPERATIONAL_JOB_RESOURCE_BASE}/${BROKER_CONNECTION_MAINTAINER_JOB_NAME}`
        })
      ])
    );
  });

  it('marks jobs mapped from data layers as domain data', () => {
    const domainJobKeys = buildDomainJobKeySet(DATA_LAYERS);

    expect(
      classifyJobCategory({
        jobName: 'aca-job-market-bronze',
        jobType: 'data-ingest',
        domainJobKeys
      })
    ).toBe('domain-data');
  });

  it('does not reserve operational workflow domains for domain coverage', () => {
    const domainJobKeys = buildDomainJobKeySet(DATA_LAYERS_WITH_OPERATIONAL_WORKFLOWS);

    expect(domainJobKeys.has('aca-job-market-bronze')).toBe(true);
    expect(domainJobKeys.has('aca-job-backtests-bronze')).toBe(false);
    expect(domainJobKeys.has('aca-job-ranking-bronze')).toBe(false);
    expect(domainJobKeys.has('aca-job-regime-bronze')).toBe(false);
  });

  it('does not reserve government signals jobs for domain coverage', () => {
    const domainJobKeys = buildDomainJobKeySet([
      {
        name: 'Bronze',
        description: 'Raw ingestion',
        status: 'healthy',
        lastUpdated: '2026-04-18T14:30:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'government-signals',
            type: 'blob',
            path: 'government-signals/runs',
            lastUpdated: '2026-04-18T14:30:00Z',
            status: 'healthy',
            jobName: 'bronze-government-signals-job',
            jobUrl: null
          }
        ]
      }
    ]);

    expect(domainJobKeys.has('bronze-government-signals-job')).toBe(false);
    expect(domainJobKeys.size).toBe(0);
  });

  it('reserves medallion-only coverage jobs while keeping currency refresh operational', () => {
    const domainJobKeys = buildDomainJobKeySet(DATA_LAYERS_WITH_CATALYST_AND_QUIVER);

    expect(domainJobKeys).toEqual(
      new Set([
        'bronze-economic-catalyst-job',
        'bronze-quiver-job',
        'silver-economic-catalyst-job',
        'silver-quiver-data-job',
        'gold-economic-catalyst-job',
        'gold-quiver-data-job'
      ])
    );
    expect(domainJobKeys.has('intraday-currency-refresh-job')).toBe(false);
    expect(domainJobKeys.has('bronze-quiver-data-job')).toBe(false);
    expect(domainJobKeys.has('bronze-quiver-backfill-job')).toBe(false);
  });

  it('classifies backtest, ranking, regime, and unknown non-domain jobs', () => {
    const domainJobKeys = buildDomainJobKeySet(DATA_LAYERS);

    expect(
      classifyJobCategory({
        jobName: 'strategy-secondary-runner',
        jobType: 'backtest',
        domainJobKeys
      })
    ).toBe('backtest');
    expect(classifyJobCategory({ jobName: 'aca-job-ranking-materialize', domainJobKeys })).toBe(
      'ranking'
    );
    expect(classifyJobCategory({ jobName: 'aca-job-regime-refresh', domainJobKeys })).toBe(
      'regime'
    );
    expect(classifyJobCategory({ jobName: 'intraday-monitor-job', domainJobKeys })).toBe(
      'intraday-monitoring'
    );
    expect(classifyJobCategory({ jobName: 'intraday-on-demand-refresh-job', domainJobKeys })).toBe(
      'intraday-monitoring'
    );
    expect(classifyJobCategory({ jobName: 'intraday-currency-refresh-job', domainJobKeys })).toBe(
      'intraday-monitoring'
    );
    expect(
      classifyJobCategory({
        jobName: 'intraday-currency-refresh-job',
        domainJobKeys: buildDomainJobKeySet(DATA_LAYERS_WITH_CATALYST_AND_QUIVER)
      })
    ).toBe('intraday-monitoring');
    expect(classifyJobCategory({ jobName: 'aca-job-results-reconciliation', domainJobKeys })).toBe(
      'results-reconciliation'
    );
    expect(classifyJobCategory({ jobName: 'aca-job-symbol-cleanup', domainJobKeys })).toBe(
      'symbol-cleanup'
    );
    expect(classifyJobCategory({ jobName: BROKER_CONNECTION_MAINTAINER_JOB_NAME })).toBe(
      'broker-connectivity'
    );
    expect(classifyJobCategory({ jobName: 'prod-broker-connection-maintainer' })).toBe(
      'broker-connectivity'
    );
    expect(isBrokerConnectionMaintainerName('prod-broker-connection-maintainer')).toBe(true);
    expect(classifyJobCategory({ jobName: 'aca-job-cache-maintenance', domainJobKeys })).toBe(
      'other-operational'
    );
  });

  it('does not suppress exact expected jobs when they also appear in domain metadata', () => {
    const domainJobKeys = buildDomainJobKeySet([
      {
        name: 'Gold',
        description: 'Curated data',
        status: 'healthy',
        lastUpdated: '2026-04-18T14:30:00Z',
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'intraday',
            type: 'delta',
            path: 'gold/intraday',
            lastUpdated: '2026-04-18T14:30:00Z',
            status: 'healthy',
            jobName: 'intraday-market-refresh-job'
          },
          {
            name: 'symbol',
            type: 'delta',
            path: 'gold/symbol',
            lastUpdated: '2026-04-18T14:30:00Z',
            status: 'healthy',
            jobName: 'custom-symbol-domain-job'
          }
        ]
      }
    ]);

    expect(isExpectedOperationalJobName('intraday-market-refresh-job')).toBe(true);
    expect(domainJobKeys.has('intraday-market-refresh-job')).toBe(false);
    expect(domainJobKeys.has('custom-symbol-domain-job')).toBe(true);
    expect(
      classifyJobCategory({
        jobName: 'intraday-market-refresh-job',
        domainJobKeys
      })
    ).toBe('intraday-monitoring');
    expect(
      classifyJobCategory({
        jobName: 'custom-symbol-domain-job',
        domainJobKeys
      })
    ).toBe('domain-data');
  });

  it('carries domain-layer Azure URLs onto expected operational rows', () => {
    const targets = buildOperationalJobTargets({
      dataLayers: [
        {
          name: 'Gold',
          description: 'Curated data',
          status: 'healthy',
          lastUpdated: '2026-04-18T14:30:00Z',
          refreshFrequency: 'Daily',
          domains: [
            {
              name: 'regime',
              type: 'delta',
              path: 'gold/regime',
              lastUpdated: '2026-04-18T14:30:00Z',
              status: 'healthy',
              jobName: 'gold-regime-job',
              jobUrl: GOLD_REGIME_JOB_PORTAL_URL
            }
          ]
        }
      ],
      managedContainerJobs: [
        {
          name: 'gold-regime-job',
          runningState: 'Succeeded',
          lastModifiedAt: '2026-04-18T14:31:00Z'
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gold-regime-job',
          category: 'regime',
          jobUrl: GOLD_REGIME_JOB_PORTAL_URL,
          runningState: 'Succeeded'
        })
      ])
    );
  });

  it('uses the live Azure resource base when a sibling operational job omits azureId', () => {
    const targets = buildOperationalJobTargets({
      managedContainerJobs: [
        {
          name: 'aca-job-backtest-runner',
          resourceType: 'Microsoft.App/jobs',
          azureId: BACKTEST_JOB_AZURE_ID,
          runningState: 'Running',
          lastModifiedAt: '2026-04-18T14:31:00Z'
        },
        {
          name: 'results-reconcile-job',
          resourceType: 'Microsoft.App/jobs',
          jobKey: 'results-reconcile',
          runningState: 'Succeeded',
          lastModifiedAt: '2026-04-18T14:32:00Z'
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'results-reconcile-job',
          category: 'results-reconciliation',
          jobUrl:
            '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/results-reconcile-job'
        })
      ])
    );
  });

  it('merges live telemetry over seeded expected job rows', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'Gold_Regime_Job',
          jobType: 'data-ingest',
          status: 'failed',
          startTime: '2026-04-18T14:31:00Z',
          duration: 97,
          recordsProcessed: 42,
          triggeredBy: 'schedule'
        }
      ],
      managedContainerJobs: [
        {
          name: 'gold-regime-job',
          azureId: GOLD_REGIME_JOB_AZURE_ID,
          runningState: 'Succeeded',
          lastModifiedAt: '2026-04-18T14:32:00Z',
          signals: [
            {
              name: 'CpuUsage',
              value: 52,
              unit: 'Percent',
              timestamp: '2026-04-18T14:32:00Z',
              status: 'healthy',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'gold-regime-job',
          category: 'regime',
          recentStatus: 'failed',
          startTime: '2026-04-18T14:31:00Z',
          duration: 97,
          recordsProcessed: 42,
          triggeredBy: 'schedule',
          jobUrl: GOLD_REGIME_JOB_AZURE_ID,
          signals: expect.arrayContaining([
            expect.objectContaining({
              name: 'CpuUsage',
              value: 52
            })
          ])
        })
      ])
    );
  });

  it('preserves the latest execution status when a job resource still reports Running', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'symbol-cleanup-job',
          jobType: 'data-ingest',
          status: 'success',
          startTime: '2026-05-23T15:13:01Z',
          duration: 27,
          triggeredBy: 'manual'
        }
      ],
      managedContainerJobs: [
        {
          name: 'symbol-cleanup-job',
          resourceType: 'Microsoft.App/jobs',
          runningState: 'Running',
          lastModifiedAt: '2026-05-23T15:13:28Z'
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'symbol-cleanup-job',
          category: 'symbol-cleanup',
          runningState: 'Running',
          recentStatus: 'success',
          startTime: '2026-05-23T15:13:01Z',
          duration: 27,
          triggeredBy: 'manual'
        })
      ])
    );
  });

  it('uses a terminal Azure statusCode over a stale running execution status', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'failed-job-recovery-job',
          jobType: 'workflow',
          status: 'running',
          statusCode: 'Succeeded',
          startTime: '2026-05-24T02:50:00Z',
          duration: 41,
          triggeredBy: 'azure'
        }
      ],
      managedContainerJobs: [
        {
          name: 'failed-job-recovery-job',
          resourceType: 'Microsoft.App/jobs',
          runningState: 'Running',
          lastModifiedAt: '2026-05-24T02:50:41Z'
        }
      ]
    });

    const recoveryJob = targets.find((job) => job.name === 'failed-job-recovery-job');

    expect(recoveryJob).toEqual(
      expect.objectContaining({
        name: 'failed-job-recovery-job',
        category: 'other-operational',
        recentStatus: 'success',
        runningState: 'Running',
        startTime: '2026-05-24T02:50:00Z',
        duration: 41,
        triggeredBy: 'azure'
      })
    );
    expect(effectiveOperationalJobStatus(recoveryJob!)).toBe('success');
  });

  it('hydrates the broker maintainer from Container Apps Job telemetry as runnable', () => {
    const targets = buildOperationalJobTargets({
      managedContainerJobs: [
        {
          name: BROKER_CONNECTION_MAINTAINER_JOB_NAME,
          resourceType: 'Microsoft.App/jobs',
          azureId: BROKER_MAINTAINER_AZURE_ID,
          runningState: 'Running',
          lastModifiedAt: '2026-04-18T14:35:00Z',
          signals: [
            {
              name: 'ReplicaCount',
              value: 1,
              unit: 'Count',
              timestamp: '2026-04-18T14:35:00Z',
              status: 'healthy',
              source: 'metrics'
            }
          ]
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: BROKER_CONNECTION_MAINTAINER_JOB_NAME,
          category: 'broker-connectivity',
          controlKind: 'container-app-job',
          runningState: 'Running',
          jobUrl: BROKER_MAINTAINER_AZURE_ID,
          signals: expect.arrayContaining([
            expect.objectContaining({
              name: 'ReplicaCount',
              value: 1
            })
          ])
        })
      ])
    );
  });

  it('routes workflow domains from data layers into operational targets', () => {
    const recentJobs: JobRun[] = [
      {
        jobName: 'aca-job-backtests-bronze',
        jobType: 'data-ingest',
        status: 'success',
        startTime: '2026-04-18T14:32:00Z',
        triggeredBy: 'schedule'
      },
      {
        jobName: 'aca-job-ranking-bronze',
        jobType: 'data-ingest',
        status: 'success',
        startTime: '2026-04-18T14:31:00Z',
        triggeredBy: 'schedule'
      },
      {
        jobName: 'aca-job-regime-bronze',
        jobType: 'data-ingest',
        status: 'success',
        startTime: '2026-04-18T14:30:00Z',
        triggeredBy: 'schedule'
      }
    ];

    const targets = buildOperationalJobTargets({
      dataLayers: DATA_LAYERS_WITH_OPERATIONAL_WORKFLOWS,
      recentJobs
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'aca-job-backtests-bronze',
          category: 'backtest'
        }),
        expect.objectContaining({
          name: 'aca-job-ranking-bronze',
          category: 'ranking'
        }),
        expect.objectContaining({
          name: 'aca-job-regime-bronze',
          category: 'regime'
        })
      ])
    );
  });

  it('builds operational targets without domain ingestion jobs', () => {
    const recentJobs: JobRun[] = [
      {
        jobName: 'aca-job-market-bronze',
        jobType: 'data-ingest',
        status: 'success',
        startTime: '2026-04-18T14:30:00Z',
        triggeredBy: 'schedule'
      },
      {
        jobName: 'aca-job-backtest-runner',
        jobType: 'backtest',
        status: 'running',
        startTime: '2026-04-18T14:31:00Z',
        duration: 42,
        recordsProcessed: 1200,
        triggeredBy: 'manual'
      },
      {
        jobName: 'aca-job-ranking-materialize',
        jobType: 'data-ingest',
        status: 'success',
        startTime: '2026-04-18T14:28:00Z',
        triggeredBy: 'api'
      }
    ];
    const managedContainerJobs: ManagedContainerJob[] = [
      {
        name: 'aca-job-market-bronze',
        runningState: 'Succeeded',
        lastModifiedAt: '2026-04-18T14:30:00Z'
      },
      {
        name: 'aca-job-backtest-runner',
        azureId: BACKTEST_JOB_AZURE_ID,
        runningState: 'Running',
        lastModifiedAt: '2026-04-18T14:31:00Z'
      },
      {
        name: 'aca-job-regime-refresh',
        runningState: 'Succeeded',
        lastModifiedAt: '2026-04-18T14:20:00Z'
      }
    ];

    const targets = buildOperationalJobTargets({
      dataLayers: DATA_LAYERS,
      recentJobs,
      managedContainerJobs,
      jobStates: {
        'aca-job-backtest-runner': 'Running'
      }
    });

    expect(targets.map((job) => job.name)).not.toContain('aca-job-market-bronze');
    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'aca-job-backtest-runner',
          category: 'backtest',
          runningState: 'Running',
          recentStatus: 'running',
          recordsProcessed: 1200,
          jobUrl: BACKTEST_JOB_AZURE_ID
        }),
        expect.objectContaining({
          name: 'aca-job-ranking-materialize',
          category: 'ranking'
        }),
        expect.objectContaining({
          name: 'aca-job-regime-refresh',
          category: 'regime'
        })
      ])
    );
  });

  it('preserves terminal execution status alongside a stale running resource state', () => {
    const recentJobs: JobRun[] = [
      {
        jobName: 'aca-job-ranking-materialize',
        jobType: 'data-ingest',
        status: 'running',
        startTime: '2026-04-18T14:20:00Z',
        triggeredBy: 'manual'
      },
      {
        jobName: 'aca-job-ranking-materialize',
        jobType: 'data-ingest',
        status: 'failed',
        startTime: '2026-04-18T14:25:00Z',
        triggeredBy: 'manual'
      }
    ];
    const managedContainerJobs: ManagedContainerJob[] = [
      {
        name: 'aca-job-ranking-materialize',
        runningState: 'Running',
        lastModifiedAt: '2026-04-18T14:25:00Z'
      }
    ];

    const targets = buildOperationalJobTargets({
      dataLayers: DATA_LAYERS,
      recentJobs,
      managedContainerJobs,
      jobStates: {
        'aca-job-ranking-materialize': 'Running'
      }
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'aca-job-ranking-materialize',
          recentStatus: 'failed',
          runningState: 'Running',
          startTime: '2026-04-18T14:25:00Z'
        })
      ])
    );
  });

  it('prefers explicit execution results for operational Container App Jobs', () => {
    expect(
      effectiveOperationalJobStatus({
        controlKind: 'container-app-job',
        recentStatus: 'success',
        runningState: 'Running'
      })
    ).toBe('success');
    expect(
      effectiveOperationalJobStatus({
        controlKind: 'container-app-job',
        recentStatus: 'failed',
        runningState: 'Running'
      })
    ).toBe('failed');
    expect(
      effectiveOperationalJobStatus({
        controlKind: 'container-app',
        recentStatus: 'success',
        runningState: 'Running'
      })
    ).toBe('running');
  });

  it('applies the same precedence across the expected operational job catalog', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: EXPECTED_OPERATIONAL_JOBS.map((job, index) => ({
        jobName: job.name,
        jobType: 'data-ingest',
        status: 'success' as const,
        startTime: `2026-05-23T15:${String(index).padStart(2, '0')}:00Z`,
        triggeredBy: 'manual'
      })),
      managedContainerJobs: EXPECTED_OPERATIONAL_JOBS.map((job, index) => ({
        name: job.name,
        resourceType: 'Microsoft.App/jobs',
        runningState: 'Running',
        lastModifiedAt: `2026-05-23T15:${String(index).padStart(2, '0')}:30Z`
      }))
    });

    for (const job of EXPECTED_OPERATIONAL_JOBS) {
      const target = targets.find((candidate) => candidate.name === job.name);
      expect(target).toBeDefined();
      expect(target?.recentStatus).toBe('success');
      expect(effectiveOperationalJobStatus(target!)).toBe('success');
    }
  });

  it('keeps a successful terminal run visible when the resource is suspended', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'symbol-cleanup-job',
          jobType: 'workflow',
          status: 'success',
          startTime: '2026-04-18T14:25:00Z',
          triggeredBy: 'schedule'
        }
      ],
      managedContainerJobs: [
        {
          name: 'symbol-cleanup-job',
          runningState: 'Suspended',
          lastModifiedAt: '2026-04-18T14:30:00Z'
        }
      ]
    });

    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'symbol-cleanup-job',
          category: 'symbol-cleanup',
          recentStatus: 'success',
          runningState: 'Suspended'
        })
      ])
    );
  });

  it('merges symbol cleanup telemetry onto the expected row by metadata key', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'custom-symbol-cleanup-runner',
          jobType: 'workflow',
          jobKey: 'symbol-cleanup',
          status: 'success',
          startTime: '2026-04-18T14:25:00Z',
          triggeredBy: 'schedule'
        }
      ],
      managedContainerJobs: [
        {
          name: 'custom-symbol-cleanup-runner',
          jobKey: 'symbol-cleanup',
          runningState: 'Succeeded',
          lastModifiedAt: '2026-04-18T14:30:00Z'
        }
      ]
    });

    const symbolCleanupRows = targets.filter((job) => job.category === 'symbol-cleanup');

    expect(symbolCleanupRows).toHaveLength(1);
    expect(symbolCleanupRows[0]).toEqual(
      expect.objectContaining({
        name: 'custom-symbol-cleanup-runner',
        category: 'symbol-cleanup',
        recentStatus: 'success',
        runningState: 'Succeeded'
      })
    );
  });

  it('merges failed job recovery telemetry onto the expected row by metadata key', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'custom-failed-job-recovery-runner',
          jobType: 'workflow',
          jobKey: 'failed-job-recovery',
          status: 'success',
          startTime: '2026-04-18T14:25:00Z',
          triggeredBy: 'schedule'
        }
      ],
      managedContainerJobs: [
        {
          name: 'custom-failed-job-recovery-runner',
          jobKey: 'failed-job-recovery',
          runningState: 'Succeeded',
          lastModifiedAt: '2026-04-18T14:30:00Z'
        }
      ]
    });

    const recoveryRows = targets.filter(
      (job) =>
        job.category === 'other-operational' &&
        ['custom-failed-job-recovery-runner', 'failed-job-recovery-job'].includes(job.name)
    );

    expect(recoveryRows).toHaveLength(1);
    expect(recoveryRows[0]).toEqual(
      expect.objectContaining({
        name: 'custom-failed-job-recovery-runner',
        category: 'other-operational',
        recentStatus: 'success',
        runningState: 'Succeeded'
      })
    );
  });

  it('folds successful execution rows onto stale running base operational jobs', () => {
    const startTime = '2026-05-23T19:00:00Z';
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'backtests-reconcile-job',
          jobType: 'workflow',
          status: 'running',
          startTime,
          triggeredBy: 'azure'
        },
        {
          jobName: 'backtests-reconcile-job-29659380',
          jobType: 'workflow',
          status: 'success',
          startTime,
          duration: 30,
          triggeredBy: 'azure'
        },
        {
          jobName: 'failed-job-recovery-job',
          jobType: 'workflow',
          status: 'running',
          startTime,
          triggeredBy: 'azure'
        },
        {
          jobName: 'failed-job-recovery-job-29659380',
          jobType: 'workflow',
          status: 'success',
          startTime,
          duration: 47,
          triggeredBy: 'azure'
        }
      ],
      managedContainerJobs: [
        {
          name: 'backtests-reconcile-job',
          resourceType: 'Microsoft.App/jobs',
          runningState: 'Running',
          lastModifiedAt: '2026-05-23T19:00:30Z'
        },
        {
          name: 'failed-job-recovery-job',
          resourceType: 'Microsoft.App/jobs',
          runningState: 'Running',
          lastModifiedAt: '2026-05-23T19:00:47Z'
        }
      ]
    });

    expect(
      targets.filter((job) =>
        ['backtests-reconcile-job', 'failed-job-recovery-job'].includes(job.name)
      )
    ).toHaveLength(2);
    expect(targets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'backtests-reconcile-job',
          category: 'backtest',
          recentStatus: 'success',
          runningState: 'Running',
          duration: 30
        }),
        expect.objectContaining({
          name: 'failed-job-recovery-job',
          category: 'other-operational',
          recentStatus: 'success',
          runningState: 'Running',
          duration: 47
        })
      ])
    );
    expect(
      targets
        .filter((job) => ['backtests-reconcile-job', 'failed-job-recovery-job'].includes(job.name))
        .map((job) => effectiveOperationalJobStatus(job))
    ).toEqual(['success', 'success']);
  });

  it('folds execution-style failed job recovery names back onto the expected row', () => {
    const targets = buildOperationalJobTargets({
      recentJobs: [
        {
          jobName: 'failed-job-recovery-job-29659160',
          jobType: 'workflow',
          status: 'running',
          startTime: '2026-04-18T14:25:00Z',
          triggeredBy: 'schedule'
        }
      ],
      managedContainerJobs: [
        {
          name: 'failed-job-recovery-job-29659160',
          runningState: 'Running',
          lastModifiedAt: '2026-04-18T14:30:00Z'
        }
      ]
    });

    const recoveryRows = targets.filter(
      (job) => job.category === 'other-operational' && job.name.includes('failed-job-recovery')
    );

    expect(recoveryRows).toHaveLength(1);
    expect(recoveryRows[0]).toEqual(
      expect.objectContaining({
        name: 'failed-job-recovery-job',
        category: 'other-operational',
        recentStatus: 'running',
        runningState: 'Running',
        startTime: '2026-04-18T14:25:00Z'
      })
    );
  });
});
