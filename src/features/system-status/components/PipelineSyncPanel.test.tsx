import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const { mockDataService, mockToast } = vi.hoisted(() => ({
  mockDataService: {
    queuePipeline: vi.fn(),
    cancelPipelineRun: vi.fn(),
    retryPipelineRun: vi.fn(),
    retryPipelineStage: vi.fn(),
    approvePipelineCheck: vi.fn()
  },
  mockToast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

vi.mock('@/services/DataService', () => ({
  DataService: mockDataService
}));

vi.mock('sonner', () => ({
  toast: mockToast
}));

import { renderWithProviders } from '@/test/utils';
import { PipelineSyncPanel } from '@/features/system-status/components/PipelineSyncPanel';
import type { PipelineSyncRow, PipelineSyncView } from '@/services/apiService';

const CHECKED_AT = '2026-05-21T12:00:00.000Z';

function buildRun(overrides: Partial<NonNullable<PipelineSyncRow['latestRun']>> = {}) {
  return {
    pipelineId: 44,
    pipelineName: 'asset-allocation-ui-deploy',
    runId: 1960,
    runNumber: 'ui-deploy-20260521.1',
    status: 'completed' as const,
    result: 'succeeded' as const,
    sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
    sourceBranch: 'refs/heads/main',
    queuedAt: CHECKED_AT,
    startedAt: CHECKED_AT,
    finishedAt: CHECKED_AT,
    links: [
      {
        label: 'Pipeline run',
        href: 'https://dev.azure.com/example/_build/results?buildId=1960'
      }
    ],
    warnings: [],
    ...overrides
  };
}

function buildPipeline(overrides: Partial<PipelineSyncRow> = {}): PipelineSyncRow {
  return {
    repo: 'asset-allocation-ui',
    pipelineId: 44,
    pipelineName: 'asset-allocation-ui-deploy',
    pipelineType: 'deploy',
    definitionPath: '\\asset-allocation',
    defaultBranch: 'refs/heads/main',
    latestRun: buildRun(),
    activeRuns: [],
    failedStages: [],
    pendingApprovals: [],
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
      }
    ],
    links: [
      {
        label: 'Pipeline',
        href: 'https://dev.azure.com/example/_build?definitionId=44'
      }
    ],
    warnings: [],
    errors: [],
    ...overrides
  };
}

function buildActionablePipeline(): PipelineSyncRow {
  return buildPipeline({
    latestRun: buildRun({ result: 'failed' }),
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
        warnings: ['Deployment failed.']
      }
    ],
    pendingApprovals: [
      {
        approvalId: 'approval-1',
        status: 'pending',
        approverDisplayName: 'Rudy Prokes',
        approverUniqueName: 'rdprokes@example.com',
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
    ]
  });
}

function buildView(overrides: Partial<PipelineSyncView> = {}): PipelineSyncView {
  const pipelines = overrides.pipelines ?? [buildPipeline()];
  return {
    checkedAt: CHECKED_AT,
    status: 'available',
    result: 'healthy',
    summary: {
      totalPipelines: pipelines.length,
      healthy: pipelines.filter((row) => row.latestRun?.result === 'succeeded').length,
      running: pipelines.filter((row) => row.activeRuns.length).length,
      failed: pipelines.filter((row) => row.failedStages.length).length,
      pendingApprovals: pipelines.reduce((count, row) => count + row.pendingApprovals.length, 0),
      blocked: pipelines.filter((row) => row.pendingApprovals.length).length,
      unknown: pipelines.filter((row) => !row.latestRun).length,
      unavailable: 0,
      error: 0
    },
    pipelines,
    links: [],
    warnings: [],
    errors: [],
    ...overrides
  };
}

describe('PipelineSyncPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDataService.queuePipeline.mockResolvedValue({
      pipelineId: 44,
      action: 'queue',
      status: 'accepted',
      message: 'Queued the pipeline run.',
      details: {},
      links: [],
      warnings: []
    });
    mockDataService.cancelPipelineRun.mockResolvedValue({
      pipelineId: 45,
      action: 'cancel',
      status: 'accepted',
      message: 'Requested cancellation for the pipeline run.',
      details: {},
      links: [],
      warnings: []
    });
    mockDataService.retryPipelineStage.mockResolvedValue({
      pipelineId: 44,
      action: 'retry-stage',
      status: 'accepted',
      message: 'Queued a replacement run for the failed pipeline stage.',
      details: {},
      links: [],
      warnings: []
    });
    mockDataService.retryPipelineRun.mockResolvedValue({
      pipelineId: 44,
      action: 'retry-run',
      status: 'accepted',
      message: 'Queued a replacement pipeline run.',
      details: {},
      links: [],
      warnings: []
    });
    mockDataService.approvePipelineCheck.mockResolvedValue({
      pipelineId: 44,
      action: 'approve-check',
      status: 'completed',
      message: 'Approved the pipeline gate.',
      approvalStatus: 'approved',
      details: {},
      links: [],
      warnings: []
    });
  });

  it('renders pipeline rows with summary chips and expandable evidence', () => {
    renderWithProviders(
      <PipelineSyncPanel
        pipelineSync={buildView({
          result: 'blocked',
          pipelines: [
            buildActionablePipeline(),
            buildPipeline({
              repo: 'asset-allocation-control-plane',
              pipelineId: 45,
              pipelineName: 'asset-allocation-control-plane-ci',
              pipelineType: 'ci',
              latestRun: buildRun({
                pipelineId: 45,
                pipelineName: 'asset-allocation-control-plane-ci',
                runId: 1961,
                status: 'inProgress',
                result: 'unknown'
              }),
              activeRuns: [
                buildRun({
                  pipelineId: 45,
                  pipelineName: 'asset-allocation-control-plane-ci',
                  runId: 1961,
                  status: 'inProgress',
                  result: 'unknown'
                })
              ],
              actions: [
                {
                  kind: 'cancel',
                  label: 'Cancel run',
                  pipelineId: 45,
                  runId: 1961,
                  links: []
                }
              ]
            })
          ]
        })}
      />
    );

    expect(screen.getByRole('heading', { name: 'Pipelines' })).toBeInTheDocument();
    expect(screen.getAllByText('needs action').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Approval waiting').length).toBeGreaterThan(0);
    expect(screen.getAllByText('asset-allocation-control-plane-ci').length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('link', { name: 'Open asset-allocation-ui-deploy in Azure Pipelines' })[0]
    ).toHaveAttribute('href', expect.stringContaining('definitionId=44'));

    const expandButton = screen.getAllByRole('button', {
      name: 'Show evidence for asset-allocation-ui-deploy'
    })[0];
    expect(expandButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandButton);
    expect(expandButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText('Failed Stages').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Deploy prod').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pending Approvals').length).toBeGreaterThan(0);
  });

  it('runs queue, cancel, retry-stage, and approve actions', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <PipelineSyncPanel
        onRefresh={onRefresh}
        pipelineSync={buildView({
          result: 'blocked',
          pipelines: [
            buildActionablePipeline(),
            buildPipeline({
              repo: 'asset-allocation-control-plane',
              pipelineId: 45,
              pipelineName: 'asset-allocation-control-plane-ci',
              pipelineType: 'ci',
              latestRun: buildRun({
                pipelineId: 45,
                pipelineName: 'asset-allocation-control-plane-ci',
                runId: 1961,
                status: 'inProgress',
                result: 'unknown'
              }),
              activeRuns: [
                buildRun({
                  pipelineId: 45,
                  pipelineName: 'asset-allocation-control-plane-ci',
                  runId: 1961,
                  status: 'inProgress',
                  result: 'unknown'
                })
              ],
              actions: [
                {
                  kind: 'cancel',
                  label: 'Cancel run',
                  pipelineId: 45,
                  runId: 1961,
                  links: []
                }
              ]
            })
          ]
        })}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Queue asset-allocation-ui-deploy' })[0]);
    await waitFor(() => {
      expect(mockDataService.queuePipeline).toHaveBeenCalledWith({ pipelineId: 44 });
    });

    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'Retry stage Deploy prod for asset-allocation-ui-deploy'
      })[0]
    );
    await waitFor(() => {
      expect(mockDataService.retryPipelineStage).toHaveBeenCalledWith({
        pipelineId: 44,
        runId: 1960,
        stageName: 'Deploy prod'
      });
    });

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Approve check for asset-allocation-ui-deploy' })[0]
    );
    await waitFor(() => {
      expect(mockDataService.approvePipelineCheck).toHaveBeenCalledWith({
        pipelineId: 44,
        runId: 1960,
        approvalId: 'approval-1'
      });
    });

    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'Cancel run 1961 for asset-allocation-control-plane-ci'
      })[0]
    );
    await waitFor(() => {
      expect(mockDataService.cancelPipelineRun).toHaveBeenCalledWith({
        pipelineId: 45,
        runId: 1961
      });
    });

    expect(onRefresh).toHaveBeenCalledTimes(4);
    expect(mockToast.success).toHaveBeenCalledWith('Queued the pipeline run.');
    expect(mockToast.success).toHaveBeenCalledWith('Approved the pipeline gate.');
  });

  it('renders unavailable and empty states explicitly', () => {
    const { rerender } = renderWithProviders(
      <PipelineSyncPanel
        pipelineSync={buildView({
          status: 'unavailable',
          result: 'unavailable',
          summary: {
            totalPipelines: 0,
            healthy: 0,
            running: 0,
            failed: 0,
            pendingApprovals: 0,
            blocked: 0,
            unknown: 0,
            unavailable: 1,
            error: 0
          },
          pipelines: [],
          errors: ['SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.']
        })}
      />
    );

    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText('SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.')).toBeInTheDocument();
    expect(screen.getByText('Pipeline sync state unavailable.')).toBeInTheDocument();

    rerender(<PipelineSyncPanel pipelineSync={buildView({ pipelines: [], result: 'unknown' })} />);
    expect(screen.getByText('No asset-allocation pipelines discovered.')).toBeInTheDocument();
  });
});
