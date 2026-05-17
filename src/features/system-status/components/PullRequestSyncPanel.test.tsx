import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';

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
  it('renders active pull requests with commit lineage and work item links', () => {
    renderWithProviders(<PullRequestSyncPanel pullRequestSync={buildView()} />);

    expect(screen.getByRole('heading', { name: 'Open Pull Requests' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open PR 280' })[0]).toHaveAttribute(
      'href',
      expect.stringContaining('/pullrequest/280')
    );
    expect(screen.getByText('asset-allocation-ui')).toBeInTheDocument();
    expect(screen.getByText('codex/AB863-pull-request-sync -> main')).toBeInTheDocument();
    expect(screen.getAllByText('Synced').length).toBeGreaterThan(0);
    expect(screen.getByText('source')).toBeInTheDocument();
    expect(screen.getAllByText('abcdef123456').length).toBeGreaterThan(0);
    expect(screen.getByText('Add pull request sync panel')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open AB#863' })).toHaveAttribute(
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
    expect(
      screen.getByText('Target branch moved after the last merge evaluation.')
    ).toBeInTheDocument();
  });

  it('renders an approve action when the payload says user approval is required', () => {
    renderWithProviders(
      <PullRequestSyncPanel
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

    expect(screen.getByText('Your approval required')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Approve PR 280' })).toHaveAttribute(
      'href',
      expect.stringContaining('/pullrequest/280')
    );
  });

  it('renders retry actions for failed pipeline stages', () => {
    renderWithProviders(
      <PullRequestSyncPanel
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
                }
              ]
            })
          ]
        })}
      />
    );

    expect(screen.getByText('1 failed stage')).toBeInTheDocument();
    expect(screen.getByText('ci / Typecheck')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retry failed stage for PR 280' })).toHaveAttribute(
      'href',
      expect.stringContaining('buildId=1958')
    );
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
    expect(screen.getByText('No open pull requests.')).toBeInTheDocument();
  });
});
