import type { Page, Route } from '@playwright/test';

const NOW = '2026-04-18T14:30:00Z';

const authenticatedSessionPayload = {
  authMode: 'oidc',
  subject: 'playwright-operator',
  displayName: 'Playwright Operator',
  username: 'playwright@example.test',
  requiredRoles: ['AssetAllocation.Access'],
  grantedRoles: ['AssetAllocation.Access', 'AssetAllocation.AccountPolicy.Write']
};

const optionStrategyLadderPayload = {
  templates: [
    {
      strategyId: 'covered_call',
      displayName: 'Covered Call',
      payoffFamily: 'stock_overlay_income',
      stage: 'core_research',
      approvalLevel: 1,
      minLegs: 1,
      maxLegs: 1,
      usesStockOverlay: true,
      requiresStockPosition: true,
      definedRisk: true,
      netPremiumDirection: 'credit',
      lifecycleModelRequired: false,
      support: {
        researchBacktestSupported: true,
        brokerPreviewSupported: true,
        liveSubmitSupported: false,
        blockedReason: null
      },
      summary: 'Long stock plus a short call for stock-overlay income.'
    },
    {
      strategyId: 'calendar_spread',
      displayName: 'Calendar Spread',
      payoffFamily: 'time_spread',
      stage: 'specified_blocked',
      approvalLevel: 3,
      minLegs: 2,
      maxLegs: 2,
      definedRisk: true,
      netPremiumDirection: 'debit',
      lifecycleModelRequired: true,
      support: {
        researchBacktestSupported: false,
        brokerPreviewSupported: false,
        liveSubmitSupported: false,
        blockedReason:
          'Blocked until assignment, expiry, and path-dependent lifecycle modeling is trustworthy.'
      },
      summary: 'Near-term short option plus farther-dated long option at the same strike.'
    }
  ],
  exclusions: [{ strategyId: 'live_option_submission', reason: 'Explicitly out of v1.' }]
};

const systemStatusViewPayload = {
  version: 3,
  generatedAt: NOW,
  systemHealth: {
    overall: 'healthy',
    lastUpdated: NOW,
    alerts: [],
    resources: [
      {
        name: 'aca-job-market-bronze',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        jobCategory: 'data-pipeline',
        jobKey: 'market',
        jobRole: 'load',
        triggerOwner: 'schedule',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'gold-regime-job',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        jobCategory: 'strategy-compute',
        jobKey: 'regime',
        jobRole: 'publish',
        triggerOwner: 'schedule',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'results-reconcile-job',
        resourceType: 'Microsoft.App/jobs',
        status: 'warning',
        jobCategory: 'operational-support',
        jobKey: 'results-reconcile',
        jobRole: 'reconcile',
        triggerOwner: 'reconciler',
        metadataSource: 'legacy-catalog',
        metadataStatus: 'fallback',
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'failed-job-recovery-job',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        jobCategory: 'operational-support',
        jobKey: 'failed-job-recovery',
        jobRole: 'recover',
        triggerOwner: 'reconciler',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        lastChecked: NOW,
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'symbol-cleanup-job',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        jobCategory: 'operational-support',
        jobKey: 'symbol-cleanup',
        jobRole: 'cleanup',
        triggerOwner: 'schedule',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        lastChecked: NOW,
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'intraday-currency-refresh-job',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        jobCategory: 'operational-support',
        jobKey: 'intraday-currency-refresh',
        jobRole: 'refresh',
        triggerOwner: 'queue',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        lastChecked: NOW,
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'aca-job-backtest-runner',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        azureId:
          '/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner',
        runningState: 'Running',
        lastModifiedAt: NOW,
        signals: []
      },
      {
        name: 'aca-job-ranking-materialize',
        resourceType: 'Microsoft.App/jobs',
        status: 'healthy',
        runningState: 'Succeeded',
        lastModifiedAt: NOW,
        signals: []
      }
    ],
    recentJobs: [
      {
        jobName: 'aca-job-market-bronze',
        jobType: 'data-ingest',
        jobCategory: 'data-pipeline',
        jobKey: 'market',
        jobRole: 'load',
        triggerOwner: 'schedule',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        status: 'success',
        startTime: NOW,
        duration: 180,
        triggeredBy: 'playwright'
      },
      {
        jobName: 'aca-job-backtest-runner',
        jobType: 'backtest',
        status: 'running',
        startTime: NOW,
        duration: 240,
        triggeredBy: 'playwright'
      },
      {
        jobName: 'aca-job-ranking-materialize',
        jobType: 'data-ingest',
        status: 'success',
        startTime: NOW,
        duration: 120,
        triggeredBy: 'playwright'
      },
      {
        jobName: 'failed-job-recovery-job',
        jobType: 'workflow',
        jobCategory: 'operational-support',
        jobKey: 'failed-job-recovery',
        jobRole: 'recover',
        triggerOwner: 'reconciler',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        status: 'success',
        startTime: NOW,
        duration: 90,
        triggeredBy: 'schedule'
      },
      {
        jobName: 'symbol-cleanup-job',
        jobType: 'workflow',
        jobCategory: 'operational-support',
        jobKey: 'symbol-cleanup',
        jobRole: 'cleanup',
        triggerOwner: 'schedule',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        status: 'success',
        startTime: NOW,
        duration: 28,
        triggeredBy: 'azure'
      },
      {
        jobName: 'intraday-currency-refresh-job',
        jobType: 'workflow',
        jobCategory: 'operational-support',
        jobKey: 'intraday-currency-refresh',
        jobRole: 'refresh',
        triggerOwner: 'queue',
        metadataSource: 'tags',
        metadataStatus: 'valid',
        status: 'success',
        startTime: NOW,
        duration: 31,
        triggeredBy: 'azure'
      }
    ],
    dataLayers: [
      {
        name: 'Bronze',
        description: 'Raw ingestion',
        status: 'healthy',
        lastUpdated: NOW,
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'market',
            type: 'delta',
            path: 'market-data',
            lastUpdated: NOW,
            status: 'healthy',
            jobName: 'aca-job-market-bronze',
            portalUrl: 'https://example.test/storage/market',
            jobUrl: 'https://example.test/jobs/market'
          }
        ]
      },
      {
        name: 'Silver',
        description: 'Normalized dataset',
        status: 'healthy',
        lastUpdated: NOW,
        refreshFrequency: 'Daily',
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
      },
      {
        name: 'Gold',
        description: 'Feature outputs',
        status: 'healthy',
        lastUpdated: NOW,
        refreshFrequency: 'Daily',
        domains: [
          {
            name: 'finance',
            type: 'delta',
            path: 'finance-data',
            lastUpdated: NOW,
            status: 'healthy',
            jobName: 'aca-job-finance-gold'
          }
        ]
      }
    ]
  },
  metadataSnapshot: {
    version: 2,
    updatedAt: NOW,
    entries: {
      'bronze/market': {
        layer: 'bronze',
        domain: 'market',
        container: 'bronze',
        type: 'delta',
        computedAt: NOW,
        metadataSource: 'artifact',
        symbolCount: 501,
        columnCount: 12,
        totalBytes: 10485760,
        warnings: [],
        dateRange: {
          min: '2026-01-02T00:00:00Z',
          max: '2026-04-18T00:00:00Z',
          column: 'date',
          source: 'stats'
        }
      },
      'silver/market': {
        layer: 'silver',
        domain: 'market',
        container: 'silver',
        type: 'delta',
        computedAt: NOW,
        metadataSource: 'artifact',
        symbolCount: 501,
        columnCount: 18,
        totalBytes: 9437184,
        warnings: []
      },
      'gold/finance': {
        layer: 'gold',
        domain: 'finance',
        container: 'gold',
        type: 'delta',
        computedAt: NOW,
        metadataSource: 'artifact',
        symbolCount: 501,
        columnCount: 24,
        totalBytes: 6291456,
        warnings: []
      }
    },
    warnings: []
  },
  deploymentProvenance: {
    checkedAt: NOW,
    status: 'available',
    result: 'stale',
    summary: {
      totalResources: 3,
      consistent: 2,
      stale: 1,
      mismatch: 0,
      running: 0,
      unknown: 0,
      unavailable: 0,
      error: 0,
      approvalRequired: 1,
      failedStages: 1,
      pendingApprovals: 1
    },
    resources: [
      {
        resourceName: 'asset-allocation-ui',
        resourceType: 'Microsoft.App/containerApps',
        environment: 'prod',
        repo: 'asset-allocation-ui',
        artifactDigest: 'mcr.example.test/ui@sha256:1111222233334444',
        sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
        releaseRun: {
          pipelineId: 17,
          pipelineName: 'asset-allocation-ui-release',
          runId: 1701,
          runNumber: '20260514.1',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'release', href: 'https://dev.azure.com/example/_build/results?buildId=1701' }
          ],
          warnings: []
        },
        deployRun: {
          pipelineId: 18,
          pipelineName: 'asset-allocation-ui-deploy-prod',
          runId: 1801,
          runNumber: '20260514.2',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'deploy', href: 'https://dev.azure.com/example/_build/results?buildId=1801' }
          ],
          warnings: []
        },
        latestSuccessfulRun: {
          pipelineId: 18,
          pipelineName: 'asset-allocation-ui-deploy-prod',
          runId: 1801,
          runNumber: '20260514.2',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'latest', href: 'https://dev.azure.com/example/_build/results?buildId=1801' }
          ],
          warnings: []
        },
        status: 'available',
        result: 'consistent',
        checkedAt: NOW,
        links: [
          {
            label: 'Azure resource',
            href: 'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/containerApps/asset-allocation-ui/overview'
          }
        ],
        warnings: []
      },
      {
        resourceName: 'asset-allocation-control-plane-prod-with-long-resource-name',
        resourceType: 'Microsoft.App/containerApps',
        environment: 'prod',
        repo: 'asset-allocation-control-plane',
        artifactDigest: 'mcr.example.test/control-plane@sha256:abcdefabcdefabcdefabcdefabcdef',
        sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
        releaseRun: {
          pipelineId: 27,
          pipelineName: 'asset-allocation-control-plane-release',
          runId: 2701,
          runNumber: '20260514.3',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'release', href: 'https://dev.azure.com/example/_build/results?buildId=2701' }
          ],
          warnings: []
        },
        deployRun: {
          pipelineId: 28,
          pipelineName: 'asset-allocation-control-plane-deploy-prod',
          runId: 2801,
          runNumber: '20260514.4',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'deploy', href: 'https://dev.azure.com/example/_build/results?buildId=2801' }
          ],
          warnings: []
        },
        latestSuccessfulRun: {
          pipelineId: 28,
          pipelineName: 'asset-allocation-control-plane-deploy-prod',
          runId: 2801,
          runNumber: '20260514.4',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            { label: 'latest', href: 'https://dev.azure.com/example/_build/results?buildId=2801' }
          ],
          warnings: []
        },
        status: 'available',
        result: 'stale',
        checkedAt: NOW,
        links: [
          {
            label: 'Azure resource',
            href: 'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/containerApps/asset-allocation-control-plane/overview'
          }
        ],
        warnings: ['Live source SHA differs from latest successful deploy run.']
      },
      {
        resourceName: 'aca-job-backtest-runner',
        resourceType: 'Microsoft.App/jobs',
        environment: 'prod',
        repo: 'asset-allocation-jobs',
        artifactDigest: 'mcr.example.test/jobs@sha256:9999888877776666',
        sourceSha: '1234567890abcdef1234567890abcdef12345678',
        releaseRun: null,
        deployRun: null,
        latestSuccessfulRun: null,
        status: 'available',
        result: 'consistent',
        checkedAt: NOW,
        links: [
          {
            label: 'Azure resource',
            href: 'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/overview'
          }
        ],
        warnings: []
      }
    ],
    links: [],
    warnings: [],
    errors: []
  },
  pipelineSync: {
    checkedAt: NOW,
    status: 'partial',
    result: 'blocked',
    summary: {
      totalPipelines: 4,
      healthy: 1,
      running: 1,
      failed: 1,
      pendingApprovals: 1,
      blocked: 1,
      unknown: 0,
      unavailable: 0,
      error: 0
    },
    pipelines: [
      {
        repo: 'asset-allocation-ui',
        pipelineId: 44,
        pipelineName: 'asset-allocation-ui-deploy',
        pipelineType: 'deploy',
        definitionPath: '\\asset-allocation',
        defaultBranch: 'refs/heads/main',
        latestRun: {
          pipelineId: 44,
          pipelineName: 'asset-allocation-ui-deploy',
          runId: 1960,
          runNumber: 'ui-deploy-20260521.1',
          status: 'completed',
          result: 'failed',
          reason: 'manual',
          sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            {
              label: 'Pipeline run',
              href: 'https://dev.azure.com/example/_build/results?buildId=1960'
            }
          ],
          warnings: []
        },
        activeRuns: [],
        failedStages: [
          {
            name: 'Deploy prod',
            status: 'failed',
            result: 'failed',
            runId: 1960,
            runName: 'ui-deploy-20260521.1',
            pipelineName: 'asset-allocation-ui-deploy',
            action: {
              kind: 'retry-stage',
              label: 'Retry stage',
              pipelineId: 44,
              runId: 1960,
              stageName: 'Deploy prod',
              href: 'https://dev.azure.com/example/_build/results?buildId=1960',
              links: []
            },
            links: [
              {
                label: 'Pipeline run',
                href: 'https://dev.azure.com/example/_build/results?buildId=1960'
              }
            ],
            warnings: ['Deployment stage failed.']
          }
        ],
        pendingApprovals: [
          {
            approvalId: 'approval-1',
            status: 'pending',
            approverDisplayName: 'Rudy Prokes',
            approverUniqueName: 'rdprokes@example.com',
            instructions: 'Approve production deploy.',
            reason: 'Pipeline gate is waiting for approval.',
            action: {
              kind: 'approve-check',
              label: 'Approve check',
              pipelineId: 44,
              runId: 1960,
              approvalId: 'approval-1',
              href: 'https://dev.azure.com/example/_build/results?buildId=1960',
              links: []
            },
            links: []
          }
        ],
        actions: [
          {
            kind: 'open',
            label: 'Open pipeline',
            pipelineId: 44,
            href: 'https://dev.azure.com/example/_build?definitionId=44',
            links: []
          },
          {
            kind: 'queue',
            label: 'Queue pipeline',
            pipelineId: 44,
            href: 'https://dev.azure.com/example/_build?definitionId=44',
            links: []
          },
          {
            kind: 'retry-stage',
            label: 'Retry stage',
            pipelineId: 44,
            runId: 1960,
            stageName: 'Deploy prod',
            href: 'https://dev.azure.com/example/_build/results?buildId=1960',
            links: []
          },
          {
            kind: 'approve-check',
            label: 'Approve check',
            pipelineId: 44,
            runId: 1960,
            approvalId: 'approval-1',
            href: 'https://dev.azure.com/example/_build/results?buildId=1960',
            links: []
          }
        ],
        links: [
          { label: 'Pipeline', href: 'https://dev.azure.com/example/_build?definitionId=44' }
        ],
        warnings: [],
        errors: []
      },
      {
        repo: 'asset-allocation-control-plane',
        pipelineId: 45,
        pipelineName: 'asset-allocation-control-plane-ci',
        pipelineType: 'ci',
        definitionPath: '\\asset-allocation',
        defaultBranch: 'refs/heads/main',
        latestRun: {
          pipelineId: 45,
          pipelineName: 'asset-allocation-control-plane-ci',
          runId: 1961,
          runNumber: 'control-plane-ci-20260521.2',
          status: 'inProgress',
          result: 'unknown',
          reason: 'individualCI',
          sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: null,
          links: [
            {
              label: 'Pipeline run',
              href: 'https://dev.azure.com/example/_build/results?buildId=1961'
            }
          ],
          warnings: []
        },
        activeRuns: [
          {
            pipelineId: 45,
            pipelineName: 'asset-allocation-control-plane-ci',
            runId: 1961,
            runNumber: 'control-plane-ci-20260521.2',
            status: 'inProgress',
            result: 'unknown',
            sourceSha: 'bbbbccccddddeeeeffff00001111222233334444',
            sourceBranch: 'refs/heads/main',
            queuedAt: NOW,
            startedAt: NOW,
            finishedAt: null,
            links: [
              {
                label: 'Pipeline run',
                href: 'https://dev.azure.com/example/_build/results?buildId=1961'
              }
            ],
            warnings: []
          }
        ],
        failedStages: [],
        pendingApprovals: [],
        actions: [
          {
            kind: 'queue',
            label: 'Queue pipeline',
            pipelineId: 45,
            href: 'https://dev.azure.com/example/_build?definitionId=45',
            links: []
          },
          {
            kind: 'cancel',
            label: 'Cancel run',
            pipelineId: 45,
            runId: 1961,
            href: 'https://dev.azure.com/example/_build/results?buildId=1961',
            links: []
          }
        ],
        links: [
          { label: 'Pipeline', href: 'https://dev.azure.com/example/_build?definitionId=45' }
        ],
        warnings: [],
        errors: []
      },
      {
        repo: 'asset-allocation-jobs',
        pipelineId: 46,
        pipelineName: 'asset-allocation-jobs-security',
        pipelineType: 'security',
        definitionPath: '\\asset-allocation',
        defaultBranch: 'refs/heads/main',
        latestRun: {
          pipelineId: 46,
          pipelineName: 'asset-allocation-jobs-security',
          runId: 1962,
          runNumber: 'jobs-security-20260521.1',
          status: 'completed',
          result: 'succeeded',
          sourceSha: 'ccccddddeeeeffff000011112222333344445555',
          sourceBranch: 'refs/heads/main',
          queuedAt: NOW,
          startedAt: NOW,
          finishedAt: NOW,
          links: [
            {
              label: 'Pipeline run',
              href: 'https://dev.azure.com/example/_build/results?buildId=1962'
            }
          ],
          warnings: []
        },
        activeRuns: [],
        failedStages: [],
        pendingApprovals: [],
        actions: [
          {
            kind: 'queue',
            label: 'Queue pipeline',
            pipelineId: 46,
            href: 'https://dev.azure.com/example/_build?definitionId=46',
            links: []
          }
        ],
        links: [
          { label: 'Pipeline', href: 'https://dev.azure.com/example/_build?definitionId=46' }
        ],
        warnings: [],
        errors: []
      },
      {
        repo: 'asset-allocation-contracts',
        pipelineId: 47,
        pipelineName: 'asset-allocation-contracts-release',
        pipelineType: 'release',
        definitionPath: '\\asset-allocation',
        defaultBranch: 'refs/heads/main',
        latestRun: null,
        activeRuns: [],
        failedStages: [],
        pendingApprovals: [],
        actions: [
          {
            kind: 'queue',
            label: 'Queue pipeline',
            pipelineId: 47,
            href: 'https://dev.azure.com/example/_build?definitionId=47',
            links: []
          }
        ],
        links: [
          { label: 'Pipeline', href: 'https://dev.azure.com/example/_build?definitionId=47' }
        ],
        warnings: ['No recent run evidence was available.'],
        errors: []
      }
    ],
    links: [],
    warnings: [],
    errors: []
  },
  pullRequestSync: {
    checkedAt: NOW,
    status: 'partial',
    result: 'target-stale',
    summary: {
      totalPullRequests: 3,
      drafts: 1,
      ready: 2,
      synced: 1,
      targetStale: 1,
      sourceStale: 0,
      conflicts: 0,
      unknown: 0,
      unavailable: 0,
      error: 0
    },
    pullRequests: [
      {
        repo: 'asset-allocation-ui',
        repositoryId: 'repo-ui',
        pullRequestId: 280,
        title: 'AB#178 Add system status deployment provenance',
        status: 'active',
        isDraft: false,
        createdByDisplayName: 'Rudy Prokes',
        sourceRefName: 'refs/heads/codex/deployment-provenance',
        targetRefName: 'refs/heads/main',
        sourceHeadSha: 'abcdef1234567890abcdef1234567890abcdef12',
        targetHeadSha: '1111222233334444555566667777888899990000',
        lastMergeSourceCommit: 'abcdef1234567890abcdef1234567890abcdef12',
        lastMergeTargetCommit: '1111222233334444555566667777888899990000',
        lastMergeCommit: '2222333344445555666677778888999900001111',
        mergeStatus: 'succeeded',
        result: 'synced',
        createdAt: NOW,
        updatedAt: NOW,
        workItems: [
          {
            id: 178,
            title: 'Show deployment provenance in System Operations',
            workItemType: 'User Story',
            state: 'Active',
            links: [
              { label: 'Work item', href: 'https://dev.azure.com/example/_workitems/edit/178' }
            ]
          }
        ],
        commits: [
          {
            commitId: 'abcdef1234567890abcdef1234567890abcdef12',
            comment: 'Add deployment provenance panel',
            authorName: 'Rudy Prokes',
            authorEmail: 'rdpro@example.com',
            authoredAt: NOW,
            links: [
              {
                label: 'Commit',
                href: 'https://dev.azure.com/example/_git/asset-allocation-ui/commit/abcdef1234567890abcdef1234567890abcdef12'
              }
            ],
            warnings: []
          }
        ],
        approval: {
          requiresUserApproval: true,
          reviewerDisplayName: 'Rudy Prokes',
          reviewerUniqueName: 'rdprokes@example.com',
          vote: 'not-voted',
          reason: 'Minimum reviewer policy is waiting on your vote.',
          action: {
            kind: 'approve',
            label: 'Approve',
            href: 'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280',
            links: []
          },
          links: []
        },
        stages: [
          {
            name: 'deploy / approval',
            status: 'pending',
            result: 'pending',
            runId: 1960,
            runName: 'ui-deploy-20260517.3',
            pipelineName: 'asset-allocation-ui-deploy',
            approval: {
              approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2',
              status: 'pending',
              approverDisplayName: 'Rudy Prokes',
              approverUniqueName: 'rdprokes@example.com',
              instructions: 'Approve the deploy gate.',
              reason: 'Pipeline gate is waiting for approval.',
              action: {
                kind: 'approve-check',
                label: 'Approve pipeline gate',
                href: 'https://dev.azure.com/example/_build/results?buildId=1960',
                links: []
              },
              links: []
            },
            action: {
              kind: 'approve-check',
              label: 'Approve pipeline gate',
              href: 'https://dev.azure.com/example/_build/results?buildId=1960',
              links: []
            },
            links: [],
            warnings: []
          }
        ],
        links: [
          {
            label: 'Pull request',
            href: 'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280'
          }
        ],
        warnings: [],
        errors: []
      },
      {
        repo: 'asset-allocation-control-plane',
        repositoryId: 'repo-control-plane',
        pullRequestId: 281,
        title: 'AB#179 Draft pull request sync collector',
        status: 'active',
        isDraft: true,
        createdByDisplayName: 'Rudy Prokes',
        sourceRefName: 'refs/heads/codex/pr-sync-collector',
        targetRefName: 'refs/heads/main',
        sourceHeadSha: 'bbbbccccddddeeeeffff00001111222233334444',
        targetHeadSha: '1111222233334444555566667777888899990000',
        lastMergeSourceCommit: 'bbbbccccddddeeeeffff00001111222233334444',
        lastMergeTargetCommit: '1111222233334444555566667777888899990000',
        lastMergeCommit: '3333444455556666777788889999000011112222',
        mergeStatus: 'queued',
        result: 'unknown',
        createdAt: NOW,
        updatedAt: NOW,
        workItems: [
          {
            id: 179,
            title: 'Collect Azure DevOps pull request lineage',
            workItemType: 'Task',
            state: 'Active',
            links: [
              { label: 'Work item', href: 'https://dev.azure.com/example/_workitems/edit/179' }
            ]
          }
        ],
        commits: [
          {
            commitId: 'bbbbccccddddeeeeffff00001111222233334444',
            comment: 'Collect pull request commits and work items',
            authorName: 'Rudy Prokes',
            authorEmail: 'rdpro@example.com',
            authoredAt: NOW,
            links: [],
            warnings: []
          }
        ],
        links: [
          {
            label: 'Pull request',
            href: 'https://dev.azure.com/example/_git/asset-allocation-control-plane/pullrequest/281'
          }
        ],
        warnings: ['Pull request head or merge-basis evidence is incomplete.'],
        errors: []
      },
      {
        repo: 'asset-allocation-jobs',
        repositoryId: 'repo-jobs',
        pullRequestId: 282,
        title: 'AB#180 Reconcile Bronze job release gate',
        status: 'active',
        isDraft: false,
        createdByDisplayName: 'Rudy Prokes',
        sourceRefName: 'refs/heads/codex/bronze-release-gate',
        targetRefName: 'refs/heads/main',
        sourceHeadSha: 'ccccddddeeeeffff000011112222333344445555',
        targetHeadSha: '9999000011112222333344445555666677778888',
        lastMergeSourceCommit: 'ccccddddeeeeffff000011112222333344445555',
        lastMergeTargetCommit: '1111222233334444555566667777888899990000',
        lastMergeCommit: '4444555566667777888899990000111122223333',
        mergeStatus: 'succeeded',
        result: 'target-stale',
        createdAt: NOW,
        updatedAt: NOW,
        workItems: [
          {
            id: 180,
            title: 'Reconcile Bronze release gate',
            workItemType: 'Task',
            state: 'Active',
            links: [
              { label: 'Work item', href: 'https://dev.azure.com/example/_workitems/edit/180' }
            ]
          }
        ],
        commits: [
          {
            commitId: 'ccccddddeeeeffff000011112222333344445555',
            comment: 'Reconcile bronze release gate',
            authorName: 'Rudy Prokes',
            authorEmail: 'rdpro@example.com',
            authoredAt: NOW,
            links: [],
            warnings: []
          }
        ],
        approval: {
          requiresUserApproval: false,
          reviewerDisplayName: 'Rudy Prokes',
          reviewerUniqueName: 'rdprokes@example.com',
          vote: 'approved',
          links: []
        },
        stages: [
          {
            name: 'release / policy validation',
            status: 'failed',
            result: 'failed',
            runId: 1958,
            runName: 'jobs-release-20260517.1',
            pipelineName: 'asset-allocation-jobs-release',
            action: {
              kind: 'retry-stage',
              label: 'Retry release / policy validation',
              href: 'https://dev.azure.com/example/_build/results?buildId=1958',
              links: []
            },
            links: [],
            warnings: ['Policy validation failed.']
          }
        ],
        links: [
          {
            label: 'Pull request',
            href: 'https://dev.azure.com/example/_git/asset-allocation-jobs/pullrequest/282'
          }
        ],
        warnings: ['Target branch moved after the last merge evaluation.'],
        errors: []
      }
    ],
    links: [],
    warnings: [],
    errors: []
  },
  sources: {
    systemHealth: 'live-refresh',
    deploymentProvenance: 'live-refresh',
    pullRequestSync: 'live-refresh',
    pipelineSync: 'live-refresh',
    metadataSnapshot: 'persisted-snapshot'
  }
};

const containerAppsPayload = {
  probed: true,
  apps: [
    {
      name: 'ui-api',
      resourceType: 'Microsoft.App/containerApps',
      status: 'healthy',
      details: 'Serving traffic',
      provisioningState: 'Succeeded',
      runningState: 'Running',
      latestReadyRevisionName: 'ui-api--000001',
      ingressFqdn: 'ui-api.example.test',
      checkedAt: NOW,
      health: {
        status: 'healthy',
        url: 'https://ui-api.example.test/healthz',
        httpStatus: 200,
        checkedAt: NOW
      }
    }
  ]
};

const dataProfilingRows = [
  {
    close: 182.31,
    symbol: 'AAPL',
    sector: 'Technology',
    trade_date: '2026-04-18',
    volume: 1300000
  },
  {
    close: 421.03,
    symbol: 'MSFT',
    sector: 'Technology',
    trade_date: '2026-04-18',
    volume: 990000
  }
];

const stockScreenerRows = [
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    sector: 'Technology',
    industry: 'Consumer Electronics',
    country: 'US',
    isOptionable: true,
    close: 182.31,
    volume: 1300000,
    return1d: 0.011,
    return5d: 0.028,
    vol20d: 0.24,
    drawdown1y: -0.08,
    atr14d: 4.2,
    trend50_200: 0.12,
    aboveSma50: 1,
    compressionScore: 0.22,
    volumePctRank252d: 0.88,
    hasSilver: 1,
    hasGold: 1,
    rankingRank: 2,
    rankingOverallScore: 0.82,
    rankingComponents: [
      { name: 'Quality', score: 0.74 },
      { name: 'Momentum', score: 0.9 }
    ]
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    sector: 'Technology',
    industry: 'Software',
    country: 'US',
    isOptionable: true,
    close: 421.03,
    volume: 990000,
    return1d: -0.004,
    return5d: 0.012,
    vol20d: 0.18,
    drawdown1y: -0.05,
    atr14d: 5.3,
    trend50_200: 0.06,
    aboveSma50: 0,
    compressionScore: 0.35,
    volumePctRank252d: 0.63,
    hasSilver: 1,
    hasGold: 1,
    rankingRank: 1,
    rankingOverallScore: 0.91,
    rankingComponents: [
      { name: 'Quality', score: 0.88 },
      { name: 'Momentum', score: 0.94 }
    ]
  }
];

function stockScreenerPayload(includeRanking: boolean) {
  const rows = includeRanking
    ? stockScreenerRows
    : stockScreenerRows.map(
        ({ rankingRank, rankingOverallScore, rankingComponents, ...row }) => row
      );
  return {
    asOf: '2026-04-18',
    total: rows.length,
    limit: 250,
    offset: 0,
    rows,
    summary: {
      universeCount: rows.length,
      totalResultCount: rows.length,
      returnedCount: rows.length,
      coverage: {
        total: rows.length,
        withSilver: rows.length,
        withGold: rows.length,
        missingSilver: 0,
        missingGold: 0
      }
    },
    facets: {
      sectors: [{ value: 'Technology', count: rows.length }],
      industries: [{ value: 'Software', count: 1 }],
      countries: [{ value: 'US', count: rows.length }]
    },
    ranking: includeRanking
      ? {
          schemaName: 'quality-momentum',
          schemaVersion: 1,
          componentNames: ['Quality', 'Momentum']
        }
      : null
  };
}

const postgresSchemasPayload = ['public', 'information_schema', 'core', 'gold'];

const postgresTablesBySchema = {
  core: ['backtest_closed_positions', 'symbols', 'runtime_config'],
  gold: ['market_features']
};

const postgresMetadataByTable = {
  'core.backtest_closed_positions': {
    schema_name: 'core',
    table_name: 'backtest_closed_positions',
    primary_key: ['run_id', 'position_id'],
    can_edit: true,
    edit_reason: null,
    columns: [
      {
        name: 'run_id',
        data_type: 'TEXT',
        nullable: false,
        primary_key: true,
        editable: true,
        edit_reason: null
      },
      {
        name: 'position_id',
        data_type: 'TEXT',
        nullable: false,
        primary_key: true,
        editable: true,
        edit_reason: null
      },
      {
        name: 'symbol',
        data_type: 'TEXT',
        nullable: false,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'entry_date',
        data_type: 'DATE',
        nullable: false,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'exit_date',
        data_type: 'DATE',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'quantity',
        data_type: 'NUMERIC',
        nullable: false,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'entry_price',
        data_type: 'NUMERIC',
        nullable: false,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'exit_price',
        data_type: 'NUMERIC',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'realized_pnl',
        data_type: 'NUMERIC',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'holding_period_days',
        data_type: 'INTEGER',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      },
      {
        name: 'exit_reason',
        data_type: 'TEXT',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      }
    ]
  },
  'core.symbols': {
    schema_name: 'core',
    table_name: 'symbols',
    primary_key: ['symbol'],
    can_edit: true,
    edit_reason: null,
    columns: [
      {
        name: 'symbol',
        data_type: 'TEXT',
        nullable: false,
        primary_key: true,
        editable: true,
        edit_reason: null
      },
      {
        name: 'company_name',
        data_type: 'TEXT',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      }
    ]
  },
  'core.runtime_config': {
    schema_name: 'core',
    table_name: 'runtime_config',
    primary_key: ['key'],
    can_edit: false,
    edit_reason: 'Runtime configuration is read-only in browser mode.',
    columns: [
      {
        name: 'key',
        data_type: 'TEXT',
        nullable: false,
        primary_key: true,
        editable: false,
        edit_reason: 'Read only'
      },
      {
        name: 'value',
        data_type: 'JSONB',
        nullable: true,
        primary_key: false,
        editable: false,
        edit_reason: 'Read only'
      }
    ]
  },
  'gold.market_features': {
    schema_name: 'gold',
    table_name: 'market_features',
    primary_key: ['symbol', 'as_of_date'],
    can_edit: true,
    edit_reason: null,
    columns: [
      {
        name: 'symbol',
        data_type: 'TEXT',
        nullable: false,
        primary_key: true,
        editable: true,
        edit_reason: null
      },
      {
        name: 'as_of_date',
        data_type: 'DATE',
        nullable: false,
        primary_key: true,
        editable: true,
        edit_reason: null
      },
      {
        name: 'return_20d',
        data_type: 'NUMERIC',
        nullable: true,
        primary_key: false,
        editable: true,
        edit_reason: null
      }
    ]
  }
};

const postgresRowsByTable = {
  'core.backtest_closed_positions': [
    {
      run_id: 'run-playwright-completed',
      position_id: 'pos-001',
      symbol: 'SPY',
      entry_date: '2026-01-08',
      exit_date: '2026-02-14',
      quantity: 125,
      entry_price: 527.12,
      exit_price: 548.79,
      realized_pnl: 2708.75,
      holding_period_days: 37,
      exit_reason: 'rebalance'
    },
    {
      run_id: 'run-playwright-completed',
      position_id: 'pos-002',
      symbol: 'QQQ',
      entry_date: '2026-02-17',
      exit_date: '2026-04-18',
      quantity: 80,
      entry_price: 451.25,
      exit_price: 469.89,
      realized_pnl: 1491.2,
      holding_period_days: 61,
      exit_reason: 'signal_exit'
    }
  ],
  'core.symbols': [
    {
      symbol: 'AAPL',
      company_name: 'Apple'
    }
  ],
  'core.runtime_config': [
    {
      key: 'postgres_editor',
      value: { enabled: false }
    }
  ],
  'gold.market_features': [
    {
      symbol: 'SPY',
      as_of_date: '2026-04-18',
      return_20d: 0.032
    }
  ]
};

const marketSignalsActivityPayload = {
  plots: [
    {
      source: 'congressional_trading',
      label: 'Congressional Trading',
      size_unit: 'usd_midpoint_proxy',
      quality_flags: [],
      points: [
        {
          source: 'congressional_trading',
          activity_date: '2026-04-18',
          date_basis: 'filed_at',
          activity_count: 1,
          size_value: 8000.5,
          size_unit: 'usd_midpoint_proxy',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 1,
          sell_count: 0,
          mention_count: 0,
          quality_flags: ['amount_range_midpoint_proxy']
        }
      ]
    },
    {
      source: 'insider_trading',
      label: 'Insider Trading',
      size_unit: 'usd_notional_proxy',
      quality_flags: [],
      points: [
        {
          source: 'insider_trading',
          activity_date: '2026-04-18',
          date_basis: 'as_of_date',
          activity_count: 2,
          size_value: 50000,
          size_unit: 'usd_notional_proxy',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 2,
          sell_count: 0,
          mention_count: 0,
          notional_proxy_usd: 50000,
          quality_flags: ['notional_proxy']
        }
      ]
    },
    {
      source: 'wall_street_bets',
      label: 'WallStreetBets',
      size_unit: 'mentions',
      quality_flags: [],
      points: [
        {
          source: 'wall_street_bets',
          activity_date: '2026-04-19',
          date_basis: 'event_time',
          activity_count: 12,
          size_value: 12,
          size_unit: 'mentions',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 0,
          sell_count: 0,
          mention_count: 12,
          quality_flags: ['mentions_not_dollars']
        }
      ]
    }
  ],
  events: [
    {
      event_id: 'congress-1',
      source: 'congressional_trading',
      activity_date: '2026-04-18',
      date_basis: 'filed_at',
      symbol: 'AAPL',
      issuer_name: 'Apple Inc.',
      activity_type: 'purchase',
      activity_label: 'Purchase',
      size_value: 8000.5,
      size_unit: 'usd_midpoint_proxy',
      amount_lower_usd: 1001,
      amount_upper_usd: 15000,
      mapping_status: 'mapped',
      quality_flags: ['amount_range_midpoint_proxy']
    },
    {
      event_id: 'wsb-1',
      source: 'wall_street_bets',
      activity_date: '2026-04-19',
      date_basis: 'event_time',
      symbol: 'TSLA',
      activity_type: 'mention',
      activity_label: '12 mentions',
      size_value: 12,
      size_unit: 'mentions',
      mapping_status: 'mapped',
      quality_flags: ['mentions_not_dollars']
    }
  ],
  freshness: [
    { source: 'congressional_trading', latest_activity_date: '2026-04-18', stale: false },
    { source: 'insider_trading', latest_activity_date: '2026-04-18', stale: false },
    { source: 'wall_street_bets', latest_activity_date: '2026-04-19', stale: false }
  ],
  data_quality: [
    {
      source: 'congressional_trading',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: ['quiver_congress_holdings_daily'],
      quality_flags: []
    },
    {
      source: 'insider_trading',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: [],
      quality_flags: []
    },
    {
      source: 'wall_street_bets',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: [],
      quality_flags: ['mentions_not_dollars']
    }
  ],
  total_events: 2,
  limit: 250,
  offset: 0
};

const dataProfilePayload = {
  layer: 'gold',
  domain: 'market',
  column: 'close',
  kind: 'numeric',
  totalRows: 4000,
  nonNullCount: 3980,
  nullCount: 20,
  sampleRows: 1200,
  uniqueCount: 875,
  duplicateCount: 325,
  bins: [
    { label: '0-100', count: 140, start: 0, end: 100 },
    { label: '100-200', count: 420, start: 100, end: 200 },
    { label: '200-300', count: 300, start: 200, end: 300 },
    { label: '300-500', count: 340, start: 300, end: 500 }
  ],
  topValues: []
};

const backtestRunsPayload = {
  runs: [
    {
      run_id: 'run-playwright-completed',
      run_name: 'playwright completed backtest',
      status: 'completed',
      submitted_at: NOW,
      start_date: '2026-01-01',
      end_date: '2026-04-18'
    }
  ],
  limit: 8,
  offset: 0
};

const strategySummaries = [
  {
    name: 'quality-trend',
    type: 'configured',
    description: 'Quality trend desk note',
    updated_at: NOW
  },
  {
    name: 'defensive-value',
    type: 'configured',
    description: 'Defensive value desk note',
    updated_at: '2026-04-17T14:30:00Z'
  }
];

const strategyDetails = {
  'quality-trend': {
    name: 'quality-trend',
    type: 'configured',
    description: 'Quality trend desk note',
    output_table_name: 'quality_trend_daily',
    updated_at: NOW,
    config: {
      componentRefs: {
        universe: { name: 'large-cap-quality', version: 1 },
        ranking: { name: 'quality-momentum', version: 1 },
        rebalance: { name: 'monthly_last_trading_day', version: 1 },
        regimePolicy: { name: 'observe_only_default', version: 1 },
        riskPolicy: { name: 'balanced_long_only', version: 1 },
        exitPolicy: { name: 'standard-exits', version: 2 }
      },
      universeConfigName: 'large-cap-quality',
      universeConfigVersion: 1,
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 1,
      riskProfileName: 'balanced-sizing',
      riskProfileVersion: 2,
      positionPolicy: {
        regimeGate: { blockedRegimes: ['high_volatility'] },
        targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
        maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
        maxOpenPositions: 20,
        allowedAssetClasses: ['equity'],
        requireOrderConfirmation: true
      },
      rebalance: 'weekly',
      longOnly: true,
      topN: 25,
      lookbackWindow: 90,
      holdingPeriod: 30,
      costModel: 'default',
      regimePolicy: {
        modelName: 'default-regime',
        mode: 'observe_only'
      },
      riskPolicy: {
        grossExposureLimit: 1,
        singleNameMaxWeight: 0.08,
        turnoverBudget: 0.35,
        maxTradeNotionalBaseCcy: 250000,
        notes: 'Desk risk envelope'
      },
      intrabarConflictPolicy: 'stop_first',
      exits: [
        {
          id: 'stop-loss-8pct',
          type: 'stop_loss_fixed',
          description:
            'Limit single-name downside when low price breaches the fixed stop from entry.',
          visualKey: 'stop_loss_fixed',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'low',
          reference: 'entry_price',
          value: 0.08,
          priority: 0
        },
        {
          id: 'rank-decay-40',
          type: 'rank_decay',
          description: 'Exit names whose current rank falls below the retained universe cutoff.',
          visualKey: 'rank_decay',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          rankThreshold: 40,
          priority: 1
        }
      ]
    }
  },
  'defensive-value': {
    name: 'defensive-value',
    type: 'configured',
    description: 'Defensive value desk note',
    output_table_name: 'defensive_value_daily',
    updated_at: '2026-04-17T14:30:00Z',
    config: {
      componentRefs: {
        universe: { name: 'large-cap-quality', version: 1 },
        ranking: { name: 'quality-momentum', version: 1 },
        rebalance: { name: 'monthly_last_trading_day', version: 1 },
        exitPolicy: { name: 'rank_decay_exit', version: 1 }
      },
      universeConfigName: 'large-cap-quality',
      universeConfigVersion: 1,
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 1,
      riskProfileName: 'conservative-sizing',
      riskProfileVersion: 1,
      rebalance: 'monthly',
      longOnly: true,
      topN: 20,
      lookbackWindow: 63,
      holdingPeriod: 21,
      costModel: 'default',
      intrabarConflictPolicy: 'stop_first',
      exits: []
    }
  }
};

const universeCatalogPayload = {
  source: 'postgres_gold',
  fields: [
    {
      id: 'market.close',
      label: 'Market Close',
      valueKind: 'number',
      operators: ['gt', 'gte', 'lt', 'lte', 'eq']
    }
  ]
};

const universeDraftGenerationPayload = {
  draft: {
    identity: {
      name: 'generated-liquid-quality',
      version: 1,
      status: 'draft',
      description: 'Generated liquid quality universe',
      intendedUse: 'research',
      thesis: 'Favor liquid symbols with positive medium-term returns.',
      whatToMonitor: []
    },
    config: {
      source: 'postgres_gold',
      root: {
        kind: 'group',
        operator: 'and',
        clauses: [{ kind: 'condition', field: 'market.close', operator: 'gt', value: 10 }]
      }
    }
  },
  explanation: 'Generated a draft universe from the plaintext description.',
  assumptions: ['Used close above 10 as a liquidity-oriented eligibility floor.'],
  warnings: ['Review thresholds before publishing.'],
  fieldsUsed: ['market.close'],
  preview: {
    source: 'postgres_gold',
    symbolCount: 2,
    sampleSymbols: ['AAPL', 'MSFT'],
    fieldsUsed: ['market.close'],
    warnings: [],
    rows: stockScreenerRows.slice(0, 2).map((row) => ({
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      industry: row.industry,
      country: row.country,
      close: row.close,
      volume: row.volume
    })),
    rowCount: 2,
    previewLimit: 25,
    truncated: false,
    asOf: NOW
  }
};

const universePreviewPayload = {
  source: 'postgres_gold',
  symbolCount: 2,
  sampleSymbols: ['AAPL', 'MSFT'],
  fieldsUsed: ['market.close'],
  warnings: [],
  rows: stockScreenerRows.slice(0, 2).map((row) => ({
    symbol: row.symbol,
    name: row.name,
    sector: row.sector,
    industry: row.industry,
    country: row.country,
    close: row.close,
    volume: row.volume
  })),
  rowCount: 2,
  previewLimit: 12,
  truncated: false,
  asOf: NOW
};

const universeDetailPayload = {
  name: 'large-cap-quality',
  description: 'Large cap quality universe',
  version: 1,
  updated_at: NOW,
  config: {
    source: 'postgres_gold',
    root: {
      kind: 'group',
      operator: 'and',
      clauses: [{ kind: 'condition', field: 'market.close', operator: 'gt', value: 0 }]
    }
  }
};

const rankingCatalogPayload = {
  source: 'postgres_gold',
  tables: [
    {
      name: 'market_data',
      asOfColumn: 'date',
      columns: [
        { name: 'return_20d', label: '20 day return', dataType: 'float', valueKind: 'number' }
      ]
    }
  ]
};

const rankingDetailPayload = {
  rankingSchema: {
    name: 'quality-momentum',
    description: 'Quality and momentum factors',
    version: 2,
    updated_at: NOW
  },
  activeRevision: {
    name: 'quality-momentum',
    description: 'Quality and momentum factors',
    version: 2,
    config: {
      universeConfigName: 'large-cap-quality',
      groups: [
        {
          name: 'Quality',
          weight: 1,
          transforms: [{ type: 'percentile_rank', params: {} }],
          factors: [
            {
              name: 'return-20d',
              table: 'market_data',
              column: 'return_20d',
              weight: 1,
              direction: 'desc',
              missingValuePolicy: 'exclude',
              transforms: [{ type: 'zscore', params: {} }]
            }
          ]
        }
      ],
      overallTransforms: []
    }
  },
  revisions: []
};

const rankingRevisionPayload = {
  name: 'quality-momentum',
  description: 'Quality and momentum factors v1',
  version: 1,
  updated_at: NOW,
  config: {
    universeConfigName: 'large-cap-quality',
    groups: [
      {
        name: 'Quality',
        weight: 1,
        transforms: [{ type: 'percentile_rank', params: {} }],
        factors: [
          {
            name: 'legacy-return-20d',
            table: 'market_data',
            column: 'return_20d',
            weight: 1,
            direction: 'desc',
            missingValuePolicy: 'exclude',
            transforms: [{ type: 'zscore', params: {} }]
          }
        ]
      }
    ],
    overallTransforms: []
  }
};

const rankingPreviewPayload = {
  strategyName: 'quality-trend',
  asOfDate: '2026-05-16',
  rowCount: 2,
  rows: [
    { symbol: 'AAPL', rank: 1, score: 0.91 },
    { symbol: 'MSFT', rank: 2, score: 0.87 }
  ],
  warnings: []
};

const rankingDraftGenerationPayload = {
  draft: {
    identity: {
      name: 'quality-momentum',
      version: 2,
      status: 'draft',
      description: 'Generated quality and momentum factors',
      intendedUse: 'research',
      thesis: 'Blend quality with medium-term momentum.',
      whatToMonitor: []
    },
    config: {
      universeConfigName: 'large-cap-quality',
      groups: [
        {
          name: 'Momentum',
          weight: 1,
          transforms: [{ type: 'percentile_rank', params: {} }],
          factors: [
            {
              name: 'twenty-day-return',
              table: 'market_data',
              column: 'return_20d',
              weight: 1,
              direction: 'desc',
              missingValuePolicy: 'exclude',
              transforms: [{ type: 'zscore', params: {} }]
            }
          ]
        }
      ],
      overallTransforms: []
    }
  },
  explanation: 'Mapped momentum intent to return_20d and kept the draft unsaved.',
  assumptions: ['Used the current ranking universe.'],
  warnings: ['Quality was not explicitly mapped from the prompt.'],
  fieldsUsed: [
    {
      table: 'market_data',
      column: 'return_20d',
      label: '20 day return',
      valueKind: 'number'
    }
  ],
  unmappedSignals: ['quality'],
  preview: rankingPreviewPayload
};

const rankingMaterializationPayload = {
  runId: 'run-playwright-ranking-materialize',
  strategyName: 'quality-trend',
  rankingSchemaName: 'quality-momentum',
  rankingSchemaVersion: 2,
  outputTableName: 'rankings_quality_momentum',
  startDate: '2026-05-01',
  endDate: '2026-05-16',
  rowCount: 20,
  dateCount: 4
};

const regimePolicySummaries = [
  {
    name: 'observe_only_default',
    description: 'Default observe-only regime policy',
    version: 1,
    updatedAt: NOW,
    mode: 'observe_only',
    modelName: 'default-regime'
  }
];

const rebalancePolicySummaries = [
  {
    name: 'monthly_last_trading_day',
    description: 'Monthly rebalance on the last trading day',
    version: 1,
    updatedAt: NOW,
    cadence: 'monthly',
    dayRule: 'last_trading_day',
    anchor: 'calendar'
  }
];

const riskPolicySummaries = [
  {
    name: 'balanced_long_only',
    description: 'Balanced long-only risk envelope',
    version: 1,
    updatedAt: NOW
  }
];

const strategyRiskProfileSummaries = [
  {
    name: 'balanced-sizing',
    description: 'Balanced position sizing profile for core long-only strategies.',
    presetClass: 'balanced',
    version: 2,
    usageCount: 3,
    updatedAt: NOW,
    regimeGate: { blockedRegimes: ['high_volatility'] }
  },
  {
    name: 'conservative-sizing',
    description: 'Conservative sizing profile for defensive sleeves.',
    presetClass: 'conservative',
    version: 1,
    usageCount: 1,
    updatedAt: NOW
  }
];

const strategyRiskProfileDetails = {
  'balanced-sizing': {
    ...strategyRiskProfileSummaries[0],
    config: {
      presetClass: 'balanced',
      positionPolicy: {
        regimeGate: { blockedRegimes: ['high_volatility'] },
        targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
        maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
        maxOpenPositions: 20,
        allowedAssetClasses: ['equity'],
        requireOrderConfirmation: true
      }
    }
  },
  'conservative-sizing': {
    ...strategyRiskProfileSummaries[1],
    config: {
      presetClass: 'conservative',
      positionPolicy: {
        targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 3 },
        maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
        maxOpenPositions: 15,
        allowedAssetClasses: ['equity'],
        requireOrderConfirmation: true
      }
    }
  }
};

const exitRuleSetSummaries = [
  {
    name: 'standard-exits',
    description: 'Six-rule exit stack with operator descriptions and visual templates',
    version: 2,
    updatedAt: NOW,
    ruleCount: 6
  },
  {
    name: 'rebalance_only',
    description: 'Exit positions only through rebalance decisions',
    version: 1,
    updatedAt: NOW,
    ruleCount: 0
  }
];

const exitRuleSetDetailPayload = {
  ruleSet: exitRuleSetSummaries[0],
  activeRevision: {
    name: 'standard-exits',
    version: 2,
    description: 'Six-rule exit stack with operator descriptions and visual templates',
    config: {
      intrabarConflictPolicy: 'priority_order',
      exits: [
        {
          id: 'stop-loss-8pct',
          type: 'stop_loss_fixed',
          description:
            'Limit single-name downside when low price breaches the fixed stop from entry.',
          visualKey: 'stop_loss_fixed',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'low',
          reference: 'entry_price',
          value: 0.08,
          priority: 0
        },
        {
          id: 'take-profit-15pct',
          type: 'take_profit_fixed',
          description:
            'Crystallize gains when high price reaches the fixed profit target from entry.',
          visualKey: 'take_profit_fixed',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'high',
          reference: 'entry_price',
          value: 0.15,
          priority: 1
        },
        {
          id: 'trail-10pct',
          type: 'trailing_stop_pct',
          description:
            'Trail below the high-water mark to reduce late giveback after favorable movement.',
          visualKey: 'trailing_stop_pct',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'low',
          reference: 'highest_since_entry',
          value: 0.1,
          priority: 2
        },
        {
          id: 'trail-2atr',
          type: 'trailing_stop_atr',
          description:
            'Scale the trailing buffer with ATR so volatile names get a wider stop band.',
          visualKey: 'trailing_stop_atr',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'low',
          reference: 'highest_since_entry',
          value: 2,
          atrColumn: 'atr_14d',
          priority: 3
        },
        {
          id: 'time-stop-10-bars',
          type: 'time_stop',
          description: 'Release stale capital after ten bars when no price or rank exit has fired.',
          visualKey: 'time_stop',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'close',
          value: 10,
          priority: 4
        },
        {
          id: 'rank-decay-40',
          type: 'rank_decay',
          description: 'Exit names whose current rank falls below the retained universe cutoff.',
          visualKey: 'rank_decay',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          rankThreshold: 40,
          priority: 5
        }
      ]
    }
  },
  revisions: []
};

const strategyComparisonPayload = {
  asOf: NOW,
  benchmarkSymbol: 'SPY',
  costModel: 'default',
  barSize: '1d',
  strategies: [
    { strategyName: 'quality-trend', role: 'baseline' },
    { strategyName: 'defensive-value', role: 'challenger' }
  ],
  metrics: [
    {
      metric: 'sharpe_ratio',
      label: 'Sharpe',
      unit: 'score',
      values: {
        'quality-trend': 1.2,
        'defensive-value': 0.9
      },
      winnerStrategyName: 'quality-trend',
      notes: ''
    }
  ],
  runEvidence: [],
  warnings: [],
  blockedReasons: []
};

const strategyForecastPayload = {
  asOf: NOW,
  horizon: '3M',
  regimeAssumption: 'current',
  source: 'control_plane',
  forecasts: [
    {
      strategyName: 'quality-trend',
      expectedReturn: 0.03,
      expectedActiveReturn: 0.01,
      downside: -0.04,
      upside: 0.08,
      confidence: 'medium',
      sampleSize: 12,
      sampleMode: 'regime_conditioned',
      appliedRegimeCode: 'current',
      source: 'backtest',
      notes: ['Matched historical regime windows.']
    }
  ],
  warnings: []
};

const strategyAllocationPayload = {
  strategyName: 'quality-trend',
  asOf: NOW,
  totalMarketValue: 100000,
  aggregateTargetWeight: 0.6,
  aggregateActualWeight: 0.58,
  exposures: [
    {
      accountId: 'acct-paper',
      accountName: 'Core Paper',
      portfolioName: 'Core Paper Portfolio',
      portfolioVersion: 1,
      sleeveId: 'core',
      sleeveName: 'Core',
      strategyName: 'quality-trend',
      strategyVersion: 4,
      asOf: '2026-04-18',
      targetWeight: 0.6,
      actualWeight: 0.58,
      drift: -0.02,
      marketValue: 58000,
      status: 'active'
    }
  ],
  positions: [],
  warnings: []
};

const strategyTradeHistoryPayload = {
  strategyName: 'quality-trend',
  trades: [
    {
      source: 'portfolio_ledger',
      timestamp: NOW,
      symbol: 'MSFT',
      side: 'buy',
      quantity: 10,
      price: 420,
      notional: 4200,
      commission: 1,
      slippageCost: 0.5,
      accountId: 'acct-paper',
      portfolioName: 'Core Paper Portfolio',
      eventId: 'evt-001'
    }
  ],
  total: 1,
  limit: 100,
  offset: 0,
  warnings: []
};

const tradeFreshnessPayload = {
  balancesState: 'fresh',
  positionsState: 'fresh',
  ordersState: 'fresh',
  balancesAsOf: NOW,
  positionsAsOf: NOW,
  ordersAsOf: NOW,
  maxAgeSeconds: 300,
  staleReason: null
};

const tradeAccounts = [
  {
    accountId: 'acct-paper',
    name: 'Core Paper',
    provider: 'alpaca',
    environment: 'paper',
    accountNumberMasked: '****1234',
    baseCurrency: 'USD',
    readiness: 'ready',
    readinessReason: null,
    capabilities: {
      canReadAccount: true,
      canReadPositions: true,
      canReadOrders: true,
      canReadHistory: true,
      canPreview: true,
      canSubmitPaper: true,
      canSubmitSandbox: false,
      canSubmitLive: false,
      canCancel: true,
      supportsMarketOrders: true,
      supportsLimitOrders: true,
      supportsStopOrders: false,
      supportsFractionalQuantity: false,
      supportsNotionalOrders: true,
      supportsEquities: true,
      supportsEtfs: true,
      supportsOptions: false,
      supportsOptionChains: false,
      supportsOptionGreeks: false,
      supportsOptionMultiLegOrders: false,
      supportsOptionExercise: false,
      readOnly: false,
      unsupportedReason: null
    },
    cash: 100000,
    buyingPower: 100000,
    equity: 125000,
    openOrderCount: 1,
    positionCount: 1,
    unresolvedAlertCount: 0,
    killSwitchActive: false,
    confirmationRequired: false,
    lastSyncedAt: NOW,
    snapshotAsOf: NOW,
    freshness: tradeFreshnessPayload,
    pnl: {
      realizedPnl: 1200,
      unrealizedPnl: 100,
      dayPnl: 45,
      grossExposure: 21000,
      netExposure: 18000,
      asOf: NOW
    },
    lastTradeAt: NOW
  },
  {
    accountId: 'acct-live',
    name: 'Live Alpha',
    provider: 'schwab',
    environment: 'live',
    accountNumberMasked: '****9876',
    baseCurrency: 'USD',
    readiness: 'review',
    readinessReason: 'Supervisor acknowledgement required before live execution.',
    capabilities: {
      canReadAccount: true,
      canReadPositions: true,
      canReadOrders: true,
      canReadHistory: true,
      canPreview: true,
      canSubmitPaper: false,
      canSubmitSandbox: false,
      canSubmitLive: true,
      canCancel: true,
      supportsMarketOrders: true,
      supportsLimitOrders: true,
      supportsStopOrders: true,
      supportsFractionalQuantity: false,
      supportsNotionalOrders: false,
      supportsEquities: true,
      supportsEtfs: true,
      supportsOptions: false,
      supportsOptionChains: false,
      supportsOptionGreeks: false,
      supportsOptionMultiLegOrders: false,
      supportsOptionExercise: false,
      readOnly: false,
      unsupportedReason: null
    },
    cash: 250000,
    buyingPower: 250000,
    equity: 300000,
    openOrderCount: 2,
    positionCount: 1,
    unresolvedAlertCount: 1,
    killSwitchActive: false,
    confirmationRequired: true,
    lastSyncedAt: NOW,
    snapshotAsOf: NOW,
    freshness: {
      ...tradeFreshnessPayload,
      ordersState: 'stale',
      staleReason: 'Order feed lag is under review.'
    },
    pnl: {
      realizedPnl: 3200,
      unrealizedPnl: -240,
      dayPnl: -60,
      grossExposure: 61000,
      netExposure: 45000,
      asOf: NOW
    },
    lastTradeAt: NOW
  }
];

const tradeAccountById = Object.fromEntries(
  tradeAccounts.map((account) => [account.accountId, account])
);

const tradeMetricFeed = {
  scope: 'global',
  generatedAt: NOW,
  coverage: {
    accountCount: 2,
    includedAccountCount: 2,
    environments: ['paper', 'live'],
    currencies: ['USD'],
    mixedEnvironment: true,
    mixedCurrency: false
  },
  metrics: [
    {
      metricId: 'open_positions',
      label: 'Open Positions',
      value: 2,
      valueType: 'count',
      currency: null,
      status: 'available',
      asOf: NOW,
      segments: [
        {
          segmentId: 'paper',
          environment: 'paper',
          accountCount: 1,
          value: 1,
          status: 'available',
          asOf: NOW,
          currency: null
        },
        {
          segmentId: 'live',
          environment: 'live',
          accountCount: 1,
          value: 1,
          status: 'available',
          asOf: NOW,
          currency: null
        }
      ],
      warnings: []
    },
    {
      metricId: 'buying_power',
      label: 'Buying Power',
      value: 350000,
      valueType: 'currency',
      currency: 'USD',
      status: 'available',
      asOf: NOW,
      segments: [
        {
          segmentId: 'paper',
          environment: 'paper',
          accountCount: 1,
          value: 100000,
          status: 'available',
          asOf: NOW,
          currency: 'USD'
        },
        {
          segmentId: 'live',
          environment: 'live',
          accountCount: 1,
          value: 250000,
          status: 'available',
          asOf: NOW,
          currency: 'USD'
        }
      ],
      warnings: []
    },
    {
      metricId: 'total_pnl',
      label: 'Total P/L',
      value: 4260,
      valueType: 'currency',
      currency: 'USD',
      status: 'available',
      asOf: NOW,
      segments: [],
      warnings: []
    },
    {
      metricId: 'day_pnl',
      label: 'Daily P/L',
      value: -15,
      valueType: 'currency',
      currency: 'USD',
      status: 'available',
      asOf: NOW,
      segments: [],
      warnings: []
    },
    {
      metricId: 'realized_pnl',
      label: 'Realized P/L',
      value: 4400,
      valueType: 'currency',
      currency: 'USD',
      status: 'available',
      asOf: NOW,
      segments: [],
      warnings: []
    },
    {
      metricId: 'unrealized_pnl',
      label: 'Unrealized P/L',
      value: -140,
      valueType: 'currency',
      currency: 'USD',
      status: 'available',
      asOf: NOW,
      segments: [],
      warnings: []
    }
  ],
  warnings: ['Global metrics cover multiple execution environments.']
};

type TradeAccountMock = (typeof tradeAccounts)[number];

function brokerCapabilitiesFromTrade(account: TradeAccountMock) {
  return {
    canReadBalances: account.capabilities.canReadAccount,
    canReadPositions: account.capabilities.canReadPositions,
    canReadOrders: account.capabilities.canReadOrders,
    canTrade:
      account.capabilities.canSubmitPaper ||
      account.capabilities.canSubmitSandbox ||
      account.capabilities.canSubmitLive,
    canReconnect: account.accountId === 'acct-live',
    canPauseSync: account.capabilities.canReadAccount,
    canRefresh: account.capabilities.canReadAccount,
    canAcknowledgeAlerts: account.unresolvedAlertCount > 0,
    canReadTradingPolicy: account.capabilities.canReadAccount,
    canWriteTradingPolicy: !account.capabilities.readOnly,
    canReadAllocation: account.capabilities.canReadAccount,
    canWriteAllocation: !account.capabilities.readOnly,
    canReleaseTradeConfirmation: !account.capabilities.readOnly,
    readOnlyReason: account.capabilities.readOnly ? account.capabilities.unsupportedReason : null
  };
}

function brokerSyncStatusFromTrade(account: TradeAccountMock) {
  const states = [
    account.freshness.balancesState,
    account.freshness.positionsState,
    account.freshness.ordersState
  ];
  if (states.every((state) => state === 'fresh')) {
    return 'fresh';
  }
  if (states.some((state) => state === 'stale')) {
    return 'stale';
  }
  return 'never_synced';
}

function brokerOverallStatusFromTrade(account: TradeAccountMock) {
  const syncStatus = brokerSyncStatusFromTrade(account);
  if (
    account.readiness === 'blocked' ||
    account.killSwitchActive ||
    !account.capabilities.canReadAccount
  ) {
    return 'critical';
  }
  if (
    account.readiness === 'review' ||
    syncStatus !== 'fresh' ||
    account.unresolvedAlertCount > 0
  ) {
    return 'warning';
  }
  return 'healthy';
}

function brokerConnectionHealthFromTrade(account: TradeAccountMock) {
  const syncStatus = brokerSyncStatusFromTrade(account);
  const overallStatus = brokerOverallStatusFromTrade(account);
  const reconnectRequired = account.accountId === 'acct-live';
  return {
    overallStatus,
    authStatus: reconnectRequired
      ? 'reauth_required'
      : account.capabilities.canReadAccount
        ? 'authenticated'
        : 'not_connected',
    connectionState: reconnectRequired
      ? 'reconnect_required'
      : !account.capabilities.canReadAccount
        ? 'disconnected'
        : syncStatus === 'fresh'
          ? 'connected'
          : 'degraded',
    syncStatus,
    lastCheckedAt: account.snapshotAsOf,
    lastSuccessfulSyncAt:
      syncStatus === 'fresh' || syncStatus === 'stale' ? account.lastSyncedAt : null,
    lastFailedSyncAt: reconnectRequired ? account.snapshotAsOf : null,
    authExpiresAt: null,
    staleReason: syncStatus === 'stale' ? account.freshness.staleReason : null,
    failureMessage: reconnectRequired
      ? 'Schwab OAuth session is not connected. Reconnect required.'
      : account.readiness === 'blocked'
        ? account.readinessReason
        : null,
    syncPaused: false
  };
}

function brokerAllocationForTradeAccount(account: TradeAccountMock) {
  return {
    portfolioName:
      account.accountId === 'acct-live' ? 'Live Alpha Portfolio' : 'Core Paper Portfolio',
    portfolioVersion: 1,
    allocationMode: 'percent',
    allocatableCapital: account.buyingPower,
    allocatedPercent: 100,
    allocatedNotionalBaseCcy: account.buyingPower,
    remainingPercent: 0,
    remainingNotionalBaseCcy: 0,
    sharedActivePortfolio: false,
    effectiveFrom: '2026-04-18',
    items: [
      {
        sleeveId: 'core',
        sleeveName: 'Core',
        strategy: {
          strategyName: 'quality-trend',
          strategyVersion: 4
        },
        allocationMode: 'percent',
        targetWeightPct: 100,
        targetNotionalBaseCcy: null,
        derivedWeightPct: 100,
        enabled: true,
        notes: ''
      }
    ]
  };
}

function brokerAccountFromTradeAccount(account: TradeAccountMock) {
  const allocationSummary = brokerAllocationForTradeAccount(account);
  return {
    accountId: account.accountId,
    broker: account.provider,
    name: account.name,
    accountNumberMasked: account.accountNumberMasked,
    baseCurrency: account.baseCurrency,
    overallStatus: brokerOverallStatusFromTrade(account),
    tradeReadiness: account.readiness,
    tradeReadinessReason: account.readinessReason,
    highestAlertSeverity: account.unresolvedAlertCount > 0 ? 'warning' : null,
    connectionHealth: brokerConnectionHealthFromTrade(account),
    equity: account.equity,
    cash: account.cash,
    buyingPower: account.buyingPower,
    openPositionCount: account.positionCount,
    openOrderCount: account.openOrderCount,
    lastSyncedAt: account.lastSyncedAt,
    snapshotAsOf: account.snapshotAsOf,
    activePortfolioName: allocationSummary.portfolioName,
    strategyLabel: null,
    configurationVersion: 1,
    allocationSummary,
    alertCount: account.unresolvedAlertCount
  };
}

function brokerConfigurationFromTradeAccount(account: TradeAccountMock) {
  return {
    accountId: account.accountId,
    accountName: account.name,
    baseCurrency: account.baseCurrency,
    configurationVersion: 1,
    requestedPolicy: {
      maxOpenPositions: 20,
      maxSinglePositionExposure: {
        mode: 'pct_of_allocatable_capital',
        value: 10
      },
      allowedSides: ['long'],
      allowedAssetClasses: ['equity'],
      requireOrderConfirmation: account.confirmationRequired
    },
    effectivePolicy: {
      maxOpenPositions: 20,
      maxSinglePositionExposure: {
        mode: 'pct_of_allocatable_capital',
        value: 10
      },
      allowedSides: ['long'],
      allowedAssetClasses: ['equity'],
      requireOrderConfirmation: account.confirmationRequired
    },
    capabilities: brokerCapabilitiesFromTrade(account),
    allocation: brokerAllocationForTradeAccount(account),
    warnings: [],
    updatedAt: NOW,
    updatedBy: 'playwright',
    audit: []
  };
}

function effectivePolicyFromRequestedPolicy(
  account: TradeAccountMock,
  requestedPolicy: ReturnType<typeof brokerConfigurationFromTradeAccount>['requestedPolicy']
) {
  const allowedSides = requestedPolicy.allowedSides.filter(
    (side) => side === 'long' || side === 'short'
  );
  const allowedAssetClasses = requestedPolicy.allowedAssetClasses.filter((assetClass) => {
    if (assetClass === 'option') {
      return account.capabilities.supportsOptions;
    }
    return account.capabilities.supportsEquities || account.capabilities.supportsEtfs;
  });

  return {
    ...requestedPolicy,
    allowedSides: allowedSides.length ? allowedSides : ['long'],
    allowedAssetClasses: allowedAssetClasses.length ? allowedAssetClasses : ['equity']
  };
}

function brokerAccountDetailFromTradeAccount(account: TradeAccountMock) {
  return {
    account: brokerAccountFromTradeAccount(account),
    capabilities: brokerCapabilitiesFromTrade(account),
    accountType: account.environment === 'paper' ? 'paper' : 'other',
    tradingBlocked: account.readiness === 'blocked' || account.killSwitchActive,
    tradingBlockedReason:
      account.readiness === 'blocked'
        ? account.readinessReason || 'Account is blocked from trading.'
        : null,
    unsettledFunds: null,
    dayTradeBuyingPower: null,
    maintenanceExcess: null,
    alerts: [],
    syncRuns: [],
    recentActivity: [],
    configuration: brokerConfigurationFromTradeAccount(account)
  };
}

const brokerAccounts = tradeAccounts.map((account) => brokerAccountFromTradeAccount(account));
const brokerAccountById = Object.fromEntries(
  brokerAccounts.map((account) => [account.accountId, account])
);
const brokerConfigurationByAccountId = Object.fromEntries(
  tradeAccounts.map((account) => [account.accountId, brokerConfigurationFromTradeAccount(account)])
);
const brokerAccountDetailsById = Object.fromEntries(
  tradeAccounts.map((account) => [account.accountId, brokerAccountDetailFromTradeAccount(account)])
);

function syncBrokerConfiguration(
  accountId: string,
  configuration: ReturnType<typeof brokerConfigurationFromTradeAccount>
) {
  brokerConfigurationByAccountId[accountId] = configuration;

  const currentAccount = brokerAccountById[accountId];
  if (currentAccount) {
    const nextAccount = {
      ...currentAccount,
      configurationVersion: configuration.configurationVersion,
      allocationSummary: configuration.allocation
    };
    brokerAccountById[accountId] = nextAccount;
    const accountIndex = brokerAccounts.findIndex((account) => account.accountId === accountId);
    if (accountIndex >= 0) {
      brokerAccounts[accountIndex] = nextAccount;
    }
  }

  const currentDetail = brokerAccountDetailsById[accountId];
  if (currentDetail) {
    brokerAccountDetailsById[accountId] = {
      ...currentDetail,
      account: brokerAccountById[accountId] ?? currentDetail.account,
      capabilities: configuration.capabilities,
      configuration
    };
  }
}

function resetBrokerMocks() {
  for (const key of Object.keys(brokerAccountById)) {
    delete brokerAccountById[key];
  }
  for (const key of Object.keys(brokerConfigurationByAccountId)) {
    delete brokerConfigurationByAccountId[key];
  }
  for (const key of Object.keys(brokerAccountDetailsById)) {
    delete brokerAccountDetailsById[key];
  }

  brokerAccounts.splice(
    0,
    brokerAccounts.length,
    ...tradeAccounts.map((account) => brokerAccountFromTradeAccount(account))
  );
  for (const account of tradeAccounts) {
    brokerAccountById[account.accountId] = brokerAccountFromTradeAccount(account);
    brokerConfigurationByAccountId[account.accountId] =
      brokerConfigurationFromTradeAccount(account);
    brokerAccountDetailsById[account.accountId] = brokerAccountDetailFromTradeAccount(account);
  }
}

function removeBrokerAccount(route: Route, accountId: string) {
  const payload = requestJson(route);
  const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';

  if (reason.length < 5) {
    return json(route, { detail: 'Removal reason is required.' }, 400);
  }

  const accountIndex = brokerAccounts.findIndex((account) => account.accountId === accountId);
  if (accountIndex >= 0) {
    brokerAccounts.splice(accountIndex, 1);
  }
  delete brokerAccountById[accountId];
  delete brokerConfigurationByAccountId[accountId];
  delete brokerAccountDetailsById[accountId];

  return json(route, {
    accountId,
    removed: true,
    message: 'Broker account removed.',
    generatedAt: NOW
  });
}

async function handleBrokerAccountAction(route: Route, accountId: string, apiPath: string) {
  const request = route.request();
  const body = request.postDataJSON() as {
    reason?: string;
    note?: string;
    paused?: boolean;
  } | null;
  const alertMatch = apiPath.match(/^\/broker-accounts\/([^/]+)\/alerts\/([^/]+)\/acknowledge$/);
  const detail = brokerAccountDetailsById[accountId];
  const account = brokerAccountById[accountId];
  const note = body?.reason ?? body?.note ?? null;
  let action: 'reconnect' | 'pause_sync' | 'resume_sync' | 'refresh' | 'acknowledge_alert' =
    'refresh';
  let summary = 'Account action accepted from Account Operations.';
  let syncPaused = account?.connectionHealth.syncPaused ?? false;

  if (apiPath === `/broker-accounts/${accountId}/reconnect`) {
    action = 'reconnect';
    summary = 'Reconnect request accepted from Account Operations.';
  } else if (apiPath === `/broker-accounts/${accountId}/sync/pause`) {
    action = 'pause_sync';
    summary = 'Sync pause accepted from Account Operations.';
    syncPaused = true;
  } else if (apiPath === `/broker-accounts/${accountId}/sync/resume`) {
    action = 'resume_sync';
    summary = 'Sync resume accepted from Account Operations.';
    syncPaused = false;
  } else if (alertMatch) {
    action = 'acknowledge_alert';
    summary = 'Alert acknowledgement accepted from Account Operations.';
  }

  if (account) {
    const nextAccount = {
      ...account,
      connectionHealth: {
        ...account.connectionHealth,
        syncPaused,
        syncStatus: syncPaused ? 'paused' : account.connectionHealth.syncStatus
      }
    };
    brokerAccountById[accountId] = nextAccount;
    const accountIndex = brokerAccounts.findIndex((candidate) => candidate.accountId === accountId);
    if (accountIndex >= 0) {
      brokerAccounts[accountIndex] = nextAccount;
    }
  }

  if (detail) {
    brokerAccountDetailsById[accountId] = {
      ...detail,
      account: brokerAccountById[accountId] ?? detail.account,
      recentActivity: [
        {
          activityId: `activity-${action}-${Date.now()}`,
          accountId,
          activityType: action,
          status: 'accepted',
          requestedAt: NOW,
          completedAt: null,
          actor: 'playwright',
          summary,
          note,
          relatedAlertId: alertMatch ? decodeURIComponent(alertMatch[2] || '') : null
        },
        ...detail.recentActivity
      ]
    };
  }

  return json(route, {
    actionId: `action-${action}-${Date.now()}`,
    accountId,
    action,
    status: 'accepted',
    requestedAt: NOW,
    message: summary,
    resultingConnectionHealth: brokerAccountById[accountId]?.connectionHealth ?? null,
    tradeReadiness: brokerAccountById[accountId]?.tradeReadiness ?? null,
    syncPaused
  });
}

const tradeOrdersByAccountId = {
  'acct-paper': [
    {
      orderId: 'order-paper-1',
      accountId: 'acct-paper',
      provider: 'alpaca',
      environment: 'paper',
      status: 'accepted',
      symbol: 'MSFT',
      optionLegs: [],
      side: 'buy',
      orderType: 'market',
      timeInForce: 'day',
      assetClass: 'equity',
      clientRequestId: 'client-paper-1',
      idempotencyKey: 'idem-paper-1',
      correlationId: null,
      providerOrderId: 'alpaca-paper-1',
      providerCorrelationId: null,
      quantity: 1,
      notional: null,
      limitPrice: null,
      stopPrice: null,
      estimatedPrice: null,
      estimatedNotional: null,
      filledQuantity: 0,
      averageFillPrice: null,
      submittedAt: NOW,
      acceptedAt: NOW,
      filledAt: null,
      cancelledAt: null,
      expiresAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      statusReason: null,
      riskChecks: [],
      reconciliationRequired: false
    }
  ],
  'acct-live': [
    {
      orderId: 'order-live-1',
      accountId: 'acct-live',
      provider: 'schwab',
      environment: 'live',
      status: 'accepted',
      symbol: 'TSLA',
      optionLegs: [],
      side: 'sell',
      orderType: 'limit',
      timeInForce: 'day',
      assetClass: 'equity',
      clientRequestId: 'client-live-1',
      idempotencyKey: 'idem-live-1',
      correlationId: null,
      providerOrderId: 'schwab-live-1',
      providerCorrelationId: null,
      quantity: 5,
      notional: null,
      limitPrice: 215,
      stopPrice: null,
      estimatedPrice: null,
      estimatedNotional: 1075,
      filledQuantity: 0,
      averageFillPrice: null,
      submittedAt: NOW,
      acceptedAt: NOW,
      filledAt: null,
      cancelledAt: null,
      expiresAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      statusReason: null,
      riskChecks: [],
      reconciliationRequired: false
    }
  ]
};

const tradeHistoryByAccountId = {
  'acct-paper': [
    ...tradeOrdersByAccountId['acct-paper'],
    {
      orderId: 'order-paper-filled-1',
      accountId: 'acct-paper',
      provider: 'alpaca',
      environment: 'paper',
      status: 'filled',
      symbol: 'AAPL',
      optionLegs: [],
      side: 'buy',
      orderType: 'market',
      timeInForce: 'day',
      assetClass: 'equity',
      clientRequestId: 'client-paper-filled-1',
      idempotencyKey: 'idem-paper-filled-1',
      correlationId: null,
      providerOrderId: 'alpaca-paper-filled-1',
      providerCorrelationId: null,
      quantity: 2,
      notional: null,
      limitPrice: null,
      stopPrice: null,
      estimatedPrice: null,
      estimatedNotional: null,
      filledQuantity: 2,
      averageFillPrice: 180,
      submittedAt: NOW,
      acceptedAt: NOW,
      filledAt: NOW,
      cancelledAt: null,
      expiresAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      statusReason: null,
      riskChecks: [],
      reconciliationRequired: false
    }
  ],
  'acct-live': [
    ...tradeOrdersByAccountId['acct-live'],
    {
      orderId: 'order-live-filled-1',
      accountId: 'acct-live',
      provider: 'schwab',
      environment: 'live',
      status: 'filled',
      symbol: 'TSLA',
      optionLegs: [],
      side: 'sell',
      orderType: 'limit',
      timeInForce: 'day',
      assetClass: 'equity',
      clientRequestId: 'client-live-filled-1',
      idempotencyKey: 'idem-live-filled-1',
      correlationId: null,
      providerOrderId: 'schwab-live-filled-1',
      providerCorrelationId: null,
      quantity: 3,
      notional: null,
      limitPrice: 212,
      stopPrice: null,
      estimatedPrice: null,
      estimatedNotional: null,
      filledQuantity: 3,
      averageFillPrice: 212,
      submittedAt: NOW,
      acceptedAt: NOW,
      filledAt: NOW,
      cancelledAt: null,
      expiresAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      statusReason: null,
      riskChecks: [],
      reconciliationRequired: false
    }
  ]
};

const tradePositionsByAccountId = {
  'acct-paper': [
    {
      accountId: 'acct-paper',
      symbol: 'MSFT',
      assetClass: 'equity',
      quantity: 10,
      marketValue: 1000,
      averageEntryPrice: 90,
      lastPrice: 100,
      costBasis: 900,
      unrealizedPnl: 100,
      unrealizedPnlPercent: 0.11,
      dayPnl: 5,
      weight: 0.01,
      asOf: NOW
    }
  ],
  'acct-live': [
    {
      accountId: 'acct-live',
      symbol: 'TSLA',
      assetClass: 'equity',
      quantity: 20,
      marketValue: 4200,
      averageEntryPrice: 205,
      lastPrice: 210,
      costBasis: 4100,
      unrealizedPnl: 100,
      unrealizedPnlPercent: 0.02,
      dayPnl: -35,
      weight: 0.04,
      asOf: NOW
    }
  ]
};

const tradeBlotterByAccountId = {
  'acct-paper': [
    {
      rowId: 'blotter-paper-1',
      accountId: 'acct-paper',
      provider: 'alpaca',
      environment: 'paper',
      eventType: 'fill',
      occurredAt: NOW,
      orderId: 'order-paper-filled-1',
      providerOrderId: 'alpaca-paper-filled-1',
      clientRequestId: 'client-paper-filled-1',
      symbol: 'AAPL',
      side: 'buy',
      status: 'filled',
      quantity: 2,
      price: 180,
      fees: 0,
      realizedPnl: null,
      cashImpact: -360,
      note: null
    }
  ],
  'acct-live': [
    {
      rowId: 'blotter-live-1',
      accountId: 'acct-live',
      provider: 'schwab',
      environment: 'live',
      eventType: 'fill',
      occurredAt: NOW,
      orderId: 'order-live-filled-1',
      providerOrderId: 'schwab-live-filled-1',
      clientRequestId: 'client-live-filled-1',
      symbol: 'TSLA',
      side: 'sell',
      status: 'filled',
      quantity: 3,
      price: 212,
      fees: 1.25,
      realizedPnl: 48,
      cashImpact: 634.75,
      note: null
    }
  ]
};

const tradeAccountDetailsById = {
  'acct-paper': {
    account: tradeAccountById['acct-paper'],
    restrictions: [],
    riskLimits: {
      maxOrderNotional: 50000,
      maxDailyNotional: 100000,
      maxShareQuantity: 1000,
      allowedAssetClasses: ['equity'],
      allowedOrderTypes: ['market', 'limit'],
      allowedOptionStrategies: [],
      liveTradingAllowed: false,
      liveOptionSubmitAllowed: false,
      liveTradingReason: null
    },
    unresolvedAlerts: [],
    recentAuditEvents: [
      {
        eventId: 'audit-paper-1',
        accountId: 'acct-paper',
        provider: 'alpaca',
        environment: 'paper',
        eventType: 'preview',
        severity: 'info',
        occurredAt: NOW,
        actor: 'playwright',
        orderId: 'order-paper-1',
        providerOrderId: null,
        clientRequestId: 'client-paper-1',
        idempotencyKey: null,
        statusBefore: null,
        statusAfter: 'previewed',
        summary: 'Manual order preview generated.',
        sanitizedError: null,
        details: {}
      }
    ],
    alerts: []
  },
  'acct-live': {
    account: tradeAccountById['acct-live'],
    restrictions: ['Heightened supervision is active for live routing.'],
    riskLimits: {
      maxOrderNotional: 75000,
      maxDailyNotional: 150000,
      maxShareQuantity: 2500,
      allowedAssetClasses: ['equity'],
      allowedOrderTypes: ['market', 'limit', 'stop'],
      allowedOptionStrategies: [],
      liveTradingAllowed: true,
      liveOptionSubmitAllowed: false,
      liveTradingReason: null
    },
    unresolvedAlerts: ['Awaiting margin review'],
    recentAuditEvents: [
      {
        eventId: 'audit-live-1',
        accountId: 'acct-live',
        provider: 'schwab',
        environment: 'live',
        eventType: 'submit',
        severity: 'warning',
        occurredAt: NOW,
        actor: 'playwright',
        orderId: 'order-live-1',
        providerOrderId: 'schwab-live-1',
        clientRequestId: 'client-live-1',
        idempotencyKey: 'idem-live-1',
        statusBefore: 'previewed',
        statusAfter: 'accepted',
        summary: 'Live trade submitted under supervisory review.',
        sanitizedError: null,
        details: {}
      }
    ],
    alerts: [
      {
        alertId: 'alert-live-1',
        accountId: 'acct-live',
        severity: 'warning',
        status: 'open',
        code: 'MARGIN_REVIEW',
        title: 'Awaiting margin review',
        message: 'Awaiting margin review before expanding live exposure.',
        blocking: false,
        observedAt: NOW
      }
    ]
  }
};

const tradePreviewByAccountId = {
  'acct-paper': {
    previewId: 'preview-paper-1',
    accountId: 'acct-paper',
    provider: 'alpaca',
    environment: 'paper',
    order: {
      ...tradeOrdersByAccountId['acct-paper'][0],
      status: 'previewed',
      providerOrderId: null
    },
    generatedAt: NOW,
    expiresAt: '2026-04-18T14:35:00Z',
    estimatedCost: null,
    estimatedFees: 0,
    cashAfter: null,
    buyingPowerAfter: null,
    riskChecks: [
      {
        checkId: 'risk-warning-1',
        label: 'Price band',
        status: 'warning',
        blocking: false,
        message: 'The price band is within tolerance but requires operator acknowledgement.',
        metadata: { headroomPct: 0.14 }
      }
    ],
    warnings: ['Review the price-band warning before submission.'],
    blocked: false,
    blockReason: null,
    freshness: tradeFreshnessPayload,
    confirmationRequired: false
  },
  'acct-live': {
    previewId: 'preview-live-1',
    accountId: 'acct-live',
    provider: 'schwab',
    environment: 'live',
    order: {
      ...tradeOrdersByAccountId['acct-live'][0],
      status: 'previewed'
    },
    generatedAt: NOW,
    expiresAt: '2026-04-18T14:35:00Z',
    estimatedCost: null,
    estimatedFees: 0,
    cashAfter: null,
    buyingPowerAfter: null,
    riskChecks: [],
    warnings: [],
    blocked: false,
    blockReason: null,
    freshness: tradeAccountById['acct-live'].freshness,
    confirmationRequired: true
  }
};

function tradeAccountIdFromPath(apiPath: string) {
  return decodeURIComponent(apiPath.split('/')[2] || '');
}

function brokerAccountIdFromPath(apiPath: string) {
  return decodeURIComponent(apiPath.split('/')[2] || '');
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body)
  });
}

function requestJson(route: Route): Record<string, unknown> {
  const body = route.request().postData();
  return body ? (JSON.parse(body) as Record<string, unknown>) : {};
}

function saveBrokerTradingPolicy(route: Route, accountId: string) {
  const current = brokerConfigurationByAccountId[accountId];
  const tradeAccount = tradeAccountById[accountId];
  const payload = requestJson(route);
  const expectedConfigurationVersion = payload.expectedConfigurationVersion;

  if (
    typeof expectedConfigurationVersion === 'number' &&
    expectedConfigurationVersion !== current.configurationVersion
  ) {
    return json(
      route,
      {
        detail: `Configuration version conflict for account '${accountId}': expected ${expectedConfigurationVersion}, found ${current.configurationVersion}.`
      },
      409
    );
  }

  const requestedPolicy = (payload.requestedPolicy ??
    current.requestedPolicy) as typeof current.requestedPolicy;
  const nextConfiguration = {
    ...current,
    configurationVersion: current.configurationVersion + 1,
    requestedPolicy,
    effectivePolicy: effectivePolicyFromRequestedPolicy(tradeAccount, requestedPolicy),
    updatedAt: NOW,
    updatedBy: 'playwright',
    audit: [
      {
        auditId: `audit-policy-${accountId}-${current.configurationVersion + 1}`,
        accountId,
        category: 'trading_policy',
        outcome: 'saved',
        requestedAt: NOW,
        actor: 'playwright',
        requestId: 'playwright-request',
        grantedRoles: ['AssetAllocation.AccountPolicy.Write'],
        summary: 'Updated trading policy from account operations.',
        before: current.requestedPolicy,
        after: requestedPolicy,
        denialReason: null
      },
      ...current.audit
    ]
  };

  syncBrokerConfiguration(accountId, nextConfiguration);
  return json(route, nextConfiguration);
}

function jobLogsPayload(jobName: string) {
  return {
    jobName,
    runsRequested: 1,
    runsReturned: 1,
    tailLines: 50,
    runs: [
      {
        executionName: `${jobName}-20260418`,
        executionId: `${jobName}-20260418`,
        status: 'Succeeded',
        startTime: NOW,
        endTime: NOW,
        tail: ['Job completed successfully.'],
        consoleLogs: [
          {
            timestamp: NOW,
            stream_s: 'stdout',
            executionName: `${jobName}-20260418`,
            message: 'Job completed successfully.'
          }
        ]
      }
    ]
  };
}

function normalizeApiPath(url: URL) {
  const apiPath = url.pathname.replace(/\/api/, '');
  return apiPath.length > 1 ? apiPath.replace(/\/+$/, '') : apiPath;
}

async function handleApiRoute(route: Route) {
  const requestUrl = new URL(route.request().url());
  const apiPath = normalizeApiPath(requestUrl);

  if (apiPath === '/system/postgres/schemas') {
    return json(route, postgresSchemasPayload);
  }

  const postgresTablesMatch = apiPath.match(/^\/system\/postgres\/schemas\/([^/]+)\/tables$/);
  if (postgresTablesMatch) {
    const schema = decodeURIComponent(postgresTablesMatch[1] || '');
    return json(route, postgresTablesBySchema[schema as keyof typeof postgresTablesBySchema] ?? []);
  }

  const postgresMetadataMatch = apiPath.match(
    /^\/system\/postgres\/schemas\/([^/]+)\/tables\/([^/]+)\/metadata$/
  );
  if (postgresMetadataMatch) {
    const schema = decodeURIComponent(postgresMetadataMatch[1] || '');
    const table = decodeURIComponent(postgresMetadataMatch[2] || '');
    const metadata =
      postgresMetadataByTable[`${schema}.${table}` as keyof typeof postgresMetadataByTable];

    return metadata ? json(route, metadata) : json(route, { detail: 'Unknown table' }, 404);
  }

  if (apiPath === '/system/postgres/query') {
    const payload = requestJson(route);
    const schema = String(payload.schema_name || '');
    const table = String(payload.table_name || '');
    const rows =
      postgresRowsByTable[`${schema}.${table}` as keyof typeof postgresRowsByTable] ?? [];
    return json(route, rows.slice(0, Number(payload.limit || rows.length)));
  }

  if (apiPath === '/system/postgres/update') {
    const payload = requestJson(route);
    return json(route, {
      schema_name: payload.schema_name,
      table_name: payload.table_name,
      row_count: 1,
      updated_columns: Object.keys((payload.values ?? {}) as Record<string, unknown>)
    });
  }

  if (apiPath === '/system/postgres/purge') {
    const payload = requestJson(route);
    return json(route, {
      schema_name: payload.schema_name,
      table_name: payload.table_name,
      row_count: 2
    });
  }

  if (apiPath === '/market-signals/activity') {
    return json(route, marketSignalsActivityPayload);
  }

  if (apiPath === '/system/status-view') {
    return json(route, systemStatusViewPayload);
  }

  const pullRequestActionMatch = apiPath.match(
    /^\/system\/pull-request-sync\/([^/]+)\/(\d+)\/(approve|retry|approve-check)$/
  );
  if (pullRequestActionMatch && route.request().method() === 'POST') {
    const repositoryId = decodeURIComponent(pullRequestActionMatch[1] || '');
    const pullRequestId = Number(pullRequestActionMatch[2] || 0);
    const action = pullRequestActionMatch[3];
    const payload = requestJson(route);
    if (action === 'approve-check') {
      return json(route, {
        repositoryId,
        pullRequestId,
        action,
        status: 'completed',
        message: 'Approved the pull request pipeline gate.',
        runId: Number(payload.runId || 1960),
        approvalId: String(payload.approvalId || 'b2d2ab90-b959-4cc1-a63b-663965c445d2'),
        approvalStatus: 'approved',
        links: [],
        warnings: []
      });
    }
    return json(route, {
      repositoryId,
      pullRequestId,
      action: action === 'retry' ? 'retry-stage' : 'approve',
      status: action === 'retry' ? 'accepted' : 'completed',
      message:
        action === 'retry'
          ? 'Queued the pull request build policy evaluation.'
          : 'Approved pull request review.',
      runId: action === 'retry' ? Number(payload.runId || 1958) : null,
      reviewerUniqueName: payload.reviewerUniqueName ?? null,
      links: [],
      warnings: []
    });
  }

  const pipelineActionMatch = apiPath.match(
    /^\/system\/pipeline-sync\/(\d+)(?:\/runs\/(\d+))?\/(queue|cancel|retry|retry-stage|approve-check)$/
  );
  if (pipelineActionMatch && route.request().method() === 'POST') {
    const pipelineId = Number(pipelineActionMatch[1] || 0);
    const runId = pipelineActionMatch[2] ? Number(pipelineActionMatch[2]) : null;
    const actionPath = pipelineActionMatch[3];
    const payload = requestJson(route);
    const action =
      actionPath === 'retry'
        ? 'retry-run'
        : actionPath === 'approve-check'
          ? 'approve-check'
          : actionPath;
    return json(route, {
      pipelineId,
      pipelineName:
        pipelineId === 45 ? 'asset-allocation-control-plane-ci' : 'asset-allocation-ui-deploy',
      action,
      status: action === 'approve-check' ? 'completed' : 'accepted',
      message:
        action === 'approve-check'
          ? 'Approved the pipeline gate.'
          : action === 'cancel'
            ? 'Requested cancellation for the pipeline run.'
            : action === 'queue'
              ? 'Queued the pipeline run.'
              : 'Queued a replacement pipeline run.',
      runId: runId ?? Number(payload.runId || 1963),
      runName: `pipeline-${runId ?? 1963}`,
      stageName: payload.stageName ?? null,
      approvalId: payload.approvalId ?? null,
      approvalStatus: action === 'approve-check' ? 'approved' : null,
      details: {},
      links: [],
      warnings: []
    });
  }

  if (apiPath === '/system/container-apps') {
    return json(route, containerAppsPayload);
  }

  if (apiPath.startsWith('/system/jobs/') && apiPath.endsWith('/logs')) {
    const jobName = decodeURIComponent(apiPath.split('/')[3] || 'job');
    return json(route, jobLogsPayload(jobName));
  }

  if (apiPath === '/system/health') {
    return json(route, systemStatusViewPayload.systemHealth);
  }

  if (apiPath === '/auth/session') {
    if (route.request().method() === 'DELETE') {
      return json(route, {});
    }
    return json(route, authenticatedSessionPayload);
  }

  if (apiPath === '/strategies' && route.request().method() === 'POST') {
    const payload = JSON.parse(route.request().postData() || '{}');
    return json(route, {
      ...payload,
      updated_at: NOW
    });
  }

  if (apiPath === '/strategies') {
    return json(route, strategySummaries);
  }

  if (apiPath.startsWith('/strategies/') && route.request().method() === 'DELETE') {
    return json(route, { status: 'success', message: 'deleted' });
  }

  if (apiPath.startsWith('/strategies/') && apiPath.endsWith('/detail')) {
    const strategyName = decodeURIComponent(apiPath.split('/')[2] || '');
    const detail = strategyDetails[strategyName as keyof typeof strategyDetails];
    return detail ? json(route, detail) : json(route, { message: 'Unknown strategy' }, 404);
  }

  if (apiPath === '/strategies/analytics/compare') {
    return json(route, strategyComparisonPayload);
  }

  if (apiPath === '/strategies/analytics/forecast') {
    return json(route, strategyForecastPayload);
  }

  if (apiPath === '/strategies/analytics/allocations') {
    return json(route, strategyAllocationPayload);
  }

  if (apiPath === '/strategies/analytics/trades') {
    return json(route, strategyTradeHistoryPayload);
  }

  if (apiPath === '/universes') {
    return json(route, [
      {
        name: 'large-cap-quality',
        description: 'Large cap quality universe',
        version: 1,
        updated_at: NOW
      }
    ]);
  }

  if (apiPath === '/universes/catalog') {
    return json(route, universeCatalogPayload);
  }

  if (apiPath === '/universes/generate-draft') {
    return json(route, universeDraftGenerationPayload);
  }

  if (apiPath === '/universes/preview') {
    return json(route, universePreviewPayload);
  }

  if (apiPath === '/universes/large-cap-quality/detail') {
    return json(route, universeDetailPayload);
  }

  if (apiPath === '/rankings') {
    if (route.request().method() === 'POST') {
      return json(route, { status: 'success', message: 'saved', version: 3 });
    }
    return json(route, [
      {
        name: 'quality-momentum',
        description: 'Quality and momentum factors',
        version: 2,
        updated_at: NOW
      }
    ]);
  }

  if (apiPath === '/rankings/catalog') {
    return json(route, rankingCatalogPayload);
  }

  if (apiPath === '/rankings/quality-momentum/detail') {
    return json(route, rankingDetailPayload);
  }

  if (apiPath === '/rankings/quality-momentum/revisions/1') {
    return json(route, rankingRevisionPayload);
  }

  if (apiPath === '/rankings/preview') {
    return json(route, rankingPreviewPayload);
  }

  if (apiPath === '/rankings/generate-draft') {
    return json(route, rankingDraftGenerationPayload);
  }

  if (apiPath === '/rankings/materialize') {
    return json(route, rankingMaterializationPayload);
  }

  if (apiPath === '/regime-policies') {
    return json(route, { policies: regimePolicySummaries });
  }

  if (apiPath === '/regimes/current') {
    return json(route, {
      model_name: 'default-regime',
      model_version: 1,
      as_of_date: '2026-05-21',
      effective_from_date: '2026-05-21',
      primary_regime_code: 'high_volatility',
      active_regimes: ['high_volatility'],
      signals: [],
      halt_flag: false,
      halt_reason: null
    });
  }

  if (apiPath === '/rebalance-policies') {
    return json(route, { policies: rebalancePolicySummaries });
  }

  if (apiPath === '/risk-policies') {
    return json(route, { policies: riskPolicySummaries });
  }

  if (apiPath === '/strategy-risk-profiles') {
    return json(route, strategyRiskProfileSummaries);
  }

  if (apiPath.startsWith('/strategy-risk-profiles/') && apiPath.endsWith('/detail')) {
    const profileName = decodeURIComponent(apiPath.split('/')[2] || '');
    const detail =
      strategyRiskProfileDetails[profileName as keyof typeof strategyRiskProfileDetails];
    return detail ? json(route, detail) : json(route, { message: 'Unknown risk profile' }, 404);
  }

  if (apiPath === '/exit-rule-sets') {
    return json(route, { ruleSets: exitRuleSetSummaries });
  }

  if (apiPath === '/exit-rule-sets/standard-exits/detail') {
    return json(route, exitRuleSetDetailPayload);
  }

  if (apiPath === '/backtests') {
    return json(route, backtestRunsPayload);
  }

  if (apiPath === '/backtests/run-playwright-completed/summary') {
    return json(route, {
      run_id: 'run-playwright-completed',
      total_return: 0.12,
      sharpe_ratio: 1.1,
      max_drawdown: -0.05,
      cost_drag_bps: 12,
      trades: 4,
      closed_positions: 2
    });
  }

  if (apiPath === '/backtests/run-playwright-completed/metrics/timeseries') {
    return json(route, {
      points: [],
      total_points: 2,
      truncated: false
    });
  }

  if (apiPath === '/backtests/run-playwright-completed/metrics/rolling') {
    return json(route, {
      points: [],
      total_points: 2,
      truncated: false
    });
  }

  if (apiPath === '/data/gold/market') {
    return json(route, dataProfilingRows);
  }

  if (apiPath === '/data/screener') {
    return json(route, stockScreenerPayload(requestUrl.searchParams.has('ranking_schema_name')));
  }

  if (apiPath === '/data/gold/profile') {
    return json(route, dataProfilePayload);
  }

  if (apiPath === '/realtime/ticket') {
    return json(route, { ticket: 'playwright-ticket-123' });
  }

  if (apiPath === '/broker-accounts') {
    return json(route, { accounts: brokerAccounts, generatedAt: NOW });
  }

  if (apiPath === '/option-strategies/ladder') {
    return json(route, optionStrategyLadderPayload);
  }

  if (apiPath.startsWith('/broker-accounts/')) {
    const accountId = brokerAccountIdFromPath(apiPath);
    if (!brokerAccountById[accountId]) {
      return json(route, { detail: 'Unknown broker account' }, 404);
    }

    if (apiPath === `/broker-accounts/${accountId}` && route.request().method() === 'DELETE') {
      return removeBrokerAccount(route, accountId);
    }

    if (apiPath === `/broker-accounts/${accountId}`) {
      return json(route, brokerAccountDetailsById[accountId]);
    }

    if (apiPath === `/broker-accounts/${accountId}/configuration`) {
      return json(route, brokerConfigurationByAccountId[accountId]);
    }

    if (apiPath === `/broker-accounts/${accountId}/trading-policy`) {
      return saveBrokerTradingPolicy(route, accountId);
    }

    if (apiPath === `/broker-accounts/${accountId}/allocation`) {
      return json(route, brokerConfigurationByAccountId[accountId]);
    }

    if (
      apiPath === `/broker-accounts/${accountId}/reconnect` ||
      apiPath === `/broker-accounts/${accountId}/sync/pause` ||
      apiPath === `/broker-accounts/${accountId}/sync/resume` ||
      apiPath === `/broker-accounts/${accountId}/refresh` ||
      apiPath.match(/^\/broker-accounts\/([^/]+)\/alerts\/([^/]+)\/acknowledge$/)
    ) {
      return handleBrokerAccountAction(route, accountId, apiPath);
    }
  }

  if (apiPath === '/trade-accounts') {
    return json(route, { accounts: tradeAccounts, generatedAt: NOW });
  }

  if (apiPath === '/trade-metrics/global') {
    return json(route, tradeMetricFeed);
  }

  if (apiPath.startsWith('/trade-accounts/')) {
    const accountId = tradeAccountIdFromPath(apiPath);
    if (!tradeAccountById[accountId]) {
      return json(route, { message: 'Unknown trade account' }, 404);
    }

    if (apiPath === `/trade-accounts/${accountId}`) {
      return json(route, tradeAccountDetailsById[accountId]);
    }

    if (apiPath === `/trade-accounts/${accountId}/positions`) {
      return json(route, {
        accountId,
        positions: tradePositionsByAccountId[accountId] ?? [],
        generatedAt: NOW,
        freshness: tradeAccountById[accountId].freshness
      });
    }

    if (apiPath === `/trade-accounts/${accountId}/orders`) {
      if (route.request().method() === 'POST') {
        return json(route, {
          order: tradeOrdersByAccountId[accountId][0],
          submitted: true,
          replayed: false,
          reconciliationRequired: false,
          auditEventId: `audit-submit-${accountId}`,
          message: 'accepted'
        });
      }
      return json(route, {
        accountId,
        orders: tradeOrdersByAccountId[accountId] ?? [],
        generatedAt: NOW
      });
    }

    if (apiPath === `/trade-accounts/${accountId}/history`) {
      return json(route, {
        accountId,
        orders: tradeHistoryByAccountId[accountId] ?? [],
        generatedAt: NOW
      });
    }

    if (apiPath === `/trade-accounts/${accountId}/blotter`) {
      return json(route, {
        accountId,
        rows: tradeBlotterByAccountId[accountId] ?? [],
        generatedAt: NOW
      });
    }

    if (apiPath === `/trade-accounts/${accountId}/orders/preview`) {
      return json(route, tradePreviewByAccountId[accountId]);
    }

    const cancelMatch = apiPath.match(/^\/trade-accounts\/([^/]+)\/orders\/([^/]+)\/cancel$/);
    if (cancelMatch) {
      const matchedAccountId = decodeURIComponent(cancelMatch[1] || '');
      const orderId = decodeURIComponent(cancelMatch[2] || '');
      const order =
        (tradeOrdersByAccountId[matchedAccountId] ?? []).find(
          (candidate) => candidate.orderId === orderId
        ) ?? tradeOrdersByAccountId[matchedAccountId]?.[0];

      return json(route, {
        order: { ...order, status: 'cancel_pending' },
        cancelAccepted: true,
        replayed: false,
        reconciliationRequired: false,
        auditEventId: `audit-cancel-${matchedAccountId}`,
        message: 'cancel accepted'
      });
    }
  }

  return json(route, {}, 404);
}

export async function registerUiApiMocks(page: Page) {
  resetBrokerMocks();

  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    const REALTIME_PATH_FRAGMENT = '/api/ws/updates';

    class MockRealtimeWebSocket extends EventTarget {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;

      binaryType: BinaryType = 'blob';
      bufferedAmount = 0;
      extensions = '';
      protocol = '';
      readyState = MockRealtimeWebSocket.CONNECTING;
      url: string;
      onclose: ((event: CloseEvent) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      onmessage: ((event: MessageEvent<string>) => void) | null = null;
      onopen: ((event: Event) => void) | null = null;

      constructor(url: string) {
        super();
        this.url = url;

        window.setTimeout(() => {
          if (this.readyState !== MockRealtimeWebSocket.CONNECTING) {
            return;
          }
          this.readyState = MockRealtimeWebSocket.OPEN;
          const event = new Event('open');
          this.dispatchEvent(event);
          this.onopen?.(event);
        }, 0);
      }

      send(data: string) {
        if (this.readyState !== MockRealtimeWebSocket.OPEN) {
          throw new DOMException('The mock realtime websocket is not open.', 'InvalidStateError');
        }

        if (data === 'ping') {
          window.setTimeout(() => {
            if (this.readyState !== MockRealtimeWebSocket.OPEN) {
              return;
            }
            const event = new MessageEvent('message', { data: 'pong' });
            this.dispatchEvent(event);
            this.onmessage?.(event);
          }, 0);
        }
      }

      close(code = 1000, reason = '') {
        if (this.readyState === MockRealtimeWebSocket.CLOSED) {
          return;
        }
        this.readyState = MockRealtimeWebSocket.CLOSING;
        window.setTimeout(() => {
          this.readyState = MockRealtimeWebSocket.CLOSED;
          const event = new CloseEvent('close', { code, reason, wasClean: true });
          this.dispatchEvent(event);
          this.onclose?.(event);
        }, 0);
      }
    }

    function PatchedWebSocket(
      this: unknown,
      url: string | URL,
      protocols?: string | string[]
    ): WebSocket {
      const resolvedUrl = String(url);
      if (resolvedUrl.includes(REALTIME_PATH_FRAGMENT)) {
        return new MockRealtimeWebSocket(resolvedUrl) as unknown as WebSocket;
      }
      return protocols === undefined
        ? new NativeWebSocket(url)
        : new NativeWebSocket(url, protocols);
    }

    PatchedWebSocket.prototype = NativeWebSocket.prototype;
    Object.defineProperties(PatchedWebSocket, {
      CONNECTING: { value: NativeWebSocket.CONNECTING ?? 0 },
      OPEN: { value: NativeWebSocket.OPEN ?? 1 },
      CLOSING: { value: NativeWebSocket.CLOSING ?? 2 },
      CLOSED: { value: NativeWebSocket.CLOSED ?? 3 }
    });

    window.WebSocket = PatchedWebSocket as typeof WebSocket;
  });

  await page.route('**/healthz', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'ok' })
    });
  });

  await page.route('**/api/**', handleApiRoute);
}
