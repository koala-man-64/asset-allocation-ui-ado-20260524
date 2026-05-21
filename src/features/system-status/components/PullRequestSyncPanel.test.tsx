import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const { mockDataService, mockToast } = vi.hoisted(() => ({
  mockDataService: {
    approvePullRequest: vi.fn(),
    approvePullRequestPipelineCheck: vi.fn(),
    retryPullRequestValidation: vi.fn()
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
import { PullRequestSyncPanel } from '@/features/system-status/components/PullRequestSyncPanel';
import type { PullRequestSyncRow, PullRequestSyncView } from '@/services/apiService';

const CHECKED_AT = '2026-05-15T18:30:00.000Z';

function buildPullRequest(overrides: Partial<PullRequestSyncRow> = {}): PullRequestSyncRow {
  return {
    repo: 'asset-allocation-ui',
    repositoryId: 'repo-ui',
    pullRequestId: 280,
    title: 'AB#863 Add System Operations pull request sync tab',
    status: 'active',
    isDraft: false,
    createdByDisplayName: 'Rudy Prokes',
    sourceRefName: 'refs/heads/codex/AB863-pull-request-sync',
    targetRefName: 'refs/heads/main',
    sourceHeadSha: 'abcdef1234567890abcdef1234567890abcdef12',
    targetHeadSha: '1111222233334444555566667777888899990000',
    lastMergeSourceCommit: 'abcdef1234567890abcdef1234567890abcdef12',
    lastMergeTargetCommit: '1111222233334444555566667777888899990000',
    lastMergeCommit: '2222333344445555666677778888999900001111',
    mergeStatus: 'succeeded',
    result: 'synced',
    createdAt: CHECKED_AT,
    updatedAt: CHECKED_AT,
    workItems: [
      {
        id: 863,
        title: 'System Operations pull request sync visibility',
        workItemType: 'User Story',
        state: 'Active',
        links: [{ label: 'Work item', href: 'https://dev.azure.com/example/_workitems/edit/863' }]
      }
    ],
    commits: [
      {
        commitId: 'abcdef1234567890abcdef1234567890abcdef12',
        comment: 'Add pull request sync panel',
        authorName: 'Rudy Prokes',
        authorEmail: 'rdpro@example.com',
        authoredAt: CHECKED_AT,
        links: [
          {
            label: 'Commit',
            href: 'https://dev.azure.com/example/_git/asset-allocation-ui/commit/abcdef1234567890abcdef1234567890abcdef12'
          }
        ],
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
    errors: [],
    ...overrides
  };
}

function buildView(overrides: Partial<PullRequestSyncView> = {}): PullRequestSyncView {
  const pullRequests = overrides.pullRequests ?? [buildPullRequest()];
  return {
    checkedAt: CHECKED_AT,
    status: 'available',
    result: pullRequests.some((row) => row.result !== 'synced')
      ? pullRequests[0]?.result || 'unknown'
      : 'synced',
    summary: {
      totalPullRequests: pullRequests.length,
      drafts: pullRequests.filter((row) => row.isDraft).length,
      ready: pullRequests.filter((row) => !row.isDraft).length,
      synced: pullRequests.filter((row) => row.result === 'synced').length,
      targetStale: pullRequests.filter((row) => row.result === 'target-stale').length,
      sourceStale: pullRequests.filter((row) => row.result === 'source-stale').length,
      conflicts: pullRequests.filter((row) => row.result === 'conflict').length,
      unknown: pullRequests.filter((row) => row.result === 'unknown').length,
      unavailable: pullRequests.filter((row) => row.result === 'unavailable').length,
      error: pullRequests.filter((row) => row.result === 'error').length
    },
    pullRequests,
    links: [],
    warnings: [],
    errors: [],
    ...overrides
  };
}

describe('PullRequestSyncPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDataService.approvePullRequest.mockResolvedValue({
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'approve',
      status: 'completed',
      message: 'Approved pull request #280.',
      reviewerUniqueName: 'rdprokes@example.com',
      links: [],
      warnings: []
    });
    mockDataService.retryPullRequestValidation.mockResolvedValue({
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'retry-stage',
      status: 'accepted',
      message: 'Queued retry for validation run.',
      runId: 1958,
      runName: 'ui-ci-20260517.1',
      links: [],
      warnings: []
    });
    mockDataService.approvePullRequestPipelineCheck.mockResolvedValue({
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'approve-check',
      status: 'completed',
      message: 'Approved the pull request pipeline gate.',
      runId: 1960,
      runName: 'ui-deploy-20260517.3',
      approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2',
      approvalStatus: 'approved',
      links: [],
      warnings: []
    });
  });

  it('renders active pull requests as compact rows with expandable evidence', () => {
    renderWithProviders(<PullRequestSyncPanel pullRequestSync={buildView()} />);

    expect(screen.getByRole('heading', { name: 'Open Pull Requests' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open pull request #280' })[0]).toHaveAttribute(
      'href',
      expect.stringContaining('/pullrequest/280')
    );
    expect(screen.getAllByText('asset-allocation-ui').length).toBeGreaterThan(0);
    expect(screen.getAllByText('codex/AB863-pull-request-sync -> main').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Synced').length).toBeGreaterThan(0);
    expect(
      screen.getByRole('button', { name: 'No pull requests ready for approval' })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'No failed validation jobs to requeue' })
    ).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Approve pull request #280' })[0]).toBeDisabled();
    expect(
      screen.getAllByRole('button', { name: 'Requeue failed job for pull request #280' })[0]
    ).toBeDisabled();
    expect(
      screen.getAllByText((content) => content.includes('source abcdef123456')).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Add pull request sync panel')).not.toBeInTheDocument();

    const expandButton = screen.getAllByRole('button', {
      name: 'Show evidence for pull request #280'
    })[0];
    expect(expandButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandButton);
    expect(expandButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText('Commit Lineage').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Add pull request sync panel').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Open AB#863' })[0]).toHaveAttribute(
      'href',
      expect.stringContaining('/_workitems/edit/863')
    );
  });

  it('renders warnings for stale pull requests', () => {
    renderWithProviders(
      <PullRequestSyncPanel
        pullRequestSync={buildView({
          result: 'target-stale',
          pullRequests: [
            buildPullRequest({
              result: 'target-stale',
              targetHeadSha: '9999000011112222333344445555666677778888',
              warnings: ['Target branch moved after the last merge evaluation.']
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('Target stale').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Target moved').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Target branch moved after the last merge evaluation.').length
    ).toBeGreaterThan(0);
  });

  it('sorts pull requests by operator exception priority', () => {
    renderWithProviders(
      <PullRequestSyncPanel
        pullRequestSync={buildView({
          pullRequests: [
            buildPullRequest({ pullRequestId: 1, result: 'synced', title: 'Synced PR' }),
            buildPullRequest({
              pullRequestId: 2,
              result: 'target-stale',
              title: 'Target stale PR'
            }),
            buildPullRequest({
              pullRequestId: 3,
              result: 'conflict',
              mergeStatus: 'conflicts',
              title: 'Conflict PR'
            }),
            buildPullRequest({
              pullRequestId: 4,
              result: 'synced',
              title: 'Missing work item PR',
              workItems: []
            })
          ]
        })}
      />
    );

    const rowIds = screen
      .getAllByTestId('pull-request-row')
      .map((row) => row.getAttribute('data-pr-id'));
    expect(rowIds.slice(0, 4)).toEqual(['3', '2', '4', '1']);
    expect(screen.getAllByText('No WI').length).toBeGreaterThan(0);
  });

  it('sorts pull request table rows when column headers are clicked', () => {
    renderWithProviders(
      <PullRequestSyncPanel
        pullRequestSync={buildView({
          pullRequests: [
            buildPullRequest({
              pullRequestId: 12,
              title: 'Synced UI PR',
              result: 'synced',
              repo: 'asset-allocation-ui'
            }),
            buildPullRequest({
              pullRequestId: 8,
              title: 'Conflict jobs PR',
              result: 'conflict',
              mergeStatus: 'conflicts',
              repo: 'asset-allocation-jobs'
            }),
            buildPullRequest({
              pullRequestId: 15,
              title: 'Target stale control-plane PR',
              result: 'target-stale',
              repo: 'asset-allocation-control-plane'
            })
          ]
        })}
      />
    );

    const visibleRowIds = () =>
      screen
        .getAllByTestId('pull-request-row')
        .slice(0, 3)
        .map((row) => row.getAttribute('data-pr-id'));

    expect(visibleRowIds()).toEqual(['8', '15', '12']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort pull requests by PR ascending' }));
    expect(visibleRowIds()).toEqual(['8', '12', '15']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort pull requests by PR descending' }));
    expect(visibleRowIds()).toEqual(['15', '12', '8']);

    fireEvent.click(
      screen.getByRole('button', { name: 'Sort pull requests by Evidence ascending' })
    );
    expect(visibleRowIds()).toEqual(['15', '8', '12']);
  });

  it('does not treat an unavailable collector as a healthy empty state', () => {
    renderWithProviders(
      <PullRequestSyncPanel
        pullRequestSync={buildView({
          status: 'unavailable',
          result: 'unavailable',
          summary: {
            totalPullRequests: 0,
            drafts: 0,
            ready: 0,
            synced: 0,
            targetStale: 0,
            sourceStale: 0,
            conflicts: 0,
            unknown: 0,
            unavailable: 1,
            error: 0
          },
          pullRequests: [
            buildPullRequest({
              result: 'unavailable',
              errors: ['Azure DevOps pull request sync is unavailable.']
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('Collector unavailable').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Azure DevOps pull request sync is unavailable.').length
    ).toBeGreaterThan(0);
  });

  it('approves a pull request inline when the payload says user approval is required', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <PullRequestSyncPanel
        onRefresh={onRefresh}
        pullRequestSync={buildView({
          pullRequests: [
            buildPullRequest({
              approval: {
                requiresUserApproval: true,
                reviewerDisplayName: 'Rudy Prokes',
                reviewerUniqueName: 'rdprokes@example.com',
                vote: 'not-voted',
                reason: 'Minimum reviewer policy is waiting on your vote.',
                action: {
                  kind: 'approve',
                  label: 'Approve',
                  href: 'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280?_a=overview',
                  links: []
                },
                links: []
              }
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('Approval needed').length).toBeGreaterThan(0);
    const expandButton = screen.getAllByRole('button', {
      name: 'Show evidence for pull request #280'
    })[0];
    fireEvent.click(expandButton);
    expect(screen.getAllByText('Your approval required').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve pull request #280' })[0]);

    await waitFor(() => {
      expect(mockDataService.approvePullRequest).toHaveBeenCalledWith('repo-ui', 280, {
        reviewerUniqueName: 'rdprokes@example.com'
      });
    });
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
    expect(mockToast.success).toHaveBeenCalledWith('Approved pull request #280.');
  });

  it('approves a pending pipeline gate inline with a distinct row action', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <PullRequestSyncPanel
        onRefresh={onRefresh}
        pullRequestSync={buildView({
          summary: {
            totalPullRequests: 1,
            drafts: 0,
            ready: 1,
            synced: 1,
            targetStale: 0,
            sourceStale: 0,
            conflicts: 0,
            unknown: 0,
            unavailable: 0,
            error: 0,
            pendingApprovals: 1
          },
          pullRequests: [
            buildPullRequest({
              stages: [
                {
                  name: 'Deploy approval',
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
                    instructions: 'Approve production deploy.',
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
              ]
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('Pipeline approval').length).toBeGreaterThan(0);
    expect(screen.getAllByText('pipeline gates').length).toBeGreaterThan(0);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Approve pipeline gate for pull request #280' })[0]
    );

    await waitFor(() => {
      expect(mockDataService.approvePullRequestPipelineCheck).toHaveBeenCalledWith(
        'repo-ui',
        280,
        {
          runId: 1960,
          approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2'
        }
      );
    });
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
    expect(mockToast.success).toHaveBeenCalledWith('Approved the pull request pipeline gate.');
    expect(screen.getByRole('button', { name: 'No pull requests ready for approval' })).toBeDisabled();
  });

  it('runs bulk approval and retry actions from the pull request header', async () => {
    const approvalUrl =
      'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280?_a=overview';
    const retryUrl = 'https://dev.azure.com/example/_build/results?buildId=1958';
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <PullRequestSyncPanel
        onRefresh={onRefresh}
        pullRequestSync={buildView({
          pullRequests: [
            buildPullRequest({
              pullRequestId: 280,
              approval: {
                requiresUserApproval: true,
                reviewerDisplayName: 'Rudy Prokes',
                reviewerUniqueName: 'rdprokes@example.com',
                vote: 'not-voted',
                reason: 'Minimum reviewer policy is waiting on your vote.',
                action: {
                  kind: 'approve',
                  label: 'Approve',
                  href: approvalUrl,
                  links: []
                },
                links: []
              }
            }),
            buildPullRequest({
              pullRequestId: 281,
              result: 'error',
              title: 'Failed validation PR',
              stages: [
                {
                  name: 'ci / Typecheck',
                  status: 'failed',
                  result: 'failed',
                  runId: 1958,
                  runName: 'ui-ci-20260517.1',
                  pipelineName: 'asset-allocation-ui-ci',
                  action: {
                    kind: 'retry-stage',
                    label: 'Retry ci / Typecheck',
                    href: retryUrl,
                    links: []
                  },
                  links: [],
                  warnings: []
                }
              ]
            })
          ]
        })}
      />
    );

    const approvalButton = screen.getByRole('button', {
      name: 'Approve 1 pull request'
    });
    const retryButton = screen.getByRole('button', {
      name: 'Requeue 1 failed job'
    });

    expect(approvalButton).not.toBeDisabled();
    expect(retryButton).not.toBeDisabled();

    fireEvent.click(approvalButton);
    await waitFor(() => {
      expect(mockDataService.approvePullRequest).toHaveBeenCalledWith('repo-ui', 280, {
        reviewerUniqueName: 'rdprokes@example.com'
      });
    });
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(mockDataService.retryPullRequestValidation).toHaveBeenCalledWith('repo-ui', 281, {
        runId: 1958
      });
    });

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(2);
    });
  });

  it('retries failed pipeline stages inline and keeps detail links available', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <PullRequestSyncPanel
        onRefresh={onRefresh}
        pullRequestSync={buildView({
          result: 'error',
          pullRequests: [
            buildPullRequest({
              result: 'error',
              stages: [
                {
                  name: 'ci / Typecheck',
                  status: 'failed',
                  result: 'failed',
                  runId: 1958,
                  runName: 'ui-ci-20260517.1',
                  pipelineName: 'asset-allocation-ui-ci',
                  action: {
                    kind: 'retry-stage',
                    label: 'Retry ci / Typecheck',
                    href: 'https://dev.azure.com/example/_build/results?buildId=1958',
                    links: []
                  },
                  links: [],
                  warnings: ['Typecheck failed.']
                },
                {
                  name: 'e2e / System status',
                  status: 'failed',
                  result: 'failed',
                  runId: 1959,
                  runName: 'ui-ci-20260517.2',
                  pipelineName: 'asset-allocation-ui-ci',
                  action: {
                    kind: 'retry-stage',
                    label: 'Retry e2e / System status',
                    href: 'https://dev.azure.com/example/_build/results?buildId=1959',
                    links: []
                  },
                  links: [],
                  warnings: []
                }
              ]
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('2 failed stages').length).toBeGreaterThan(0);
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Requeue failed job for pull request #280' })[0]
    );
    await waitFor(() => {
      expect(mockDataService.retryPullRequestValidation).toHaveBeenCalledWith('repo-ui', 280, {
        runId: 1958
      });
    });
    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    const expandButton = screen.getAllByRole('button', {
      name: 'Show evidence for pull request #280'
    })[0];
    fireEvent.click(expandButton);
    expect(screen.getAllByText('2 failed stages').length).toBeGreaterThan(0);
    expect(screen.getAllByText('ci / Typecheck').length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('link', {
        name: 'Open failed stage ci / Typecheck for pull request #280'
      })[0]
    ).toHaveAttribute('href', expect.stringContaining('buildId=1958'));
    expect(
      screen.getAllByRole('link', {
        name: 'Open failed stage e2e / System status for pull request #280'
      })[0]
    ).toHaveAttribute('href', expect.stringContaining('buildId=1959'));
  });

  it('renders unavailable and empty states explicitly', () => {
    renderWithProviders(
      <PullRequestSyncPanel
        pullRequestSync={buildView({
          status: 'unavailable',
          result: 'unavailable',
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
          errors: ['SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.']
        })}
      />
    );

    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.')
    ).toBeInTheDocument();
    expect(screen.getByText('Pull request sync state unavailable.')).toBeInTheDocument();
  });
});
