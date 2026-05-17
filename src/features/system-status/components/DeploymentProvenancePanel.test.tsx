import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';

import { renderWithProviders } from '@/test/utils';
import { DeploymentProvenancePanel } from '@/features/system-status/components/DeploymentProvenancePanel';
import type { DeploymentProvenanceView, ResourceDeploymentVersion } from '@/services/apiService';

const CHECKED_AT = '2026-05-13T18:30:00.000Z';

function buildResource(
  overrides: Partial<ResourceDeploymentVersion> = {}
): ResourceDeploymentVersion {
  return {
    resourceName: 'vg-aa-prod-ui',
    resourceType: 'Microsoft.App/containerApps',
    environment: 'prod',
    repo: 'asset-allocation-ui',
    artifactDigest: 'mcr.io/asset-allocation/ui@sha256:1234567890abcdef1234567890abcdef',
    sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
    releaseRun: {
      pipelineId: 17,
      pipelineName: 'asset-allocation-ui-release',
      runId: 5131,
      runNumber: '20260513.1',
      status: 'completed',
      result: 'succeeded',
      sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
      sourceBranch: 'refs/heads/main',
      queuedAt: '2026-05-13T18:00:00.000Z',
      startedAt: '2026-05-13T18:01:00.000Z',
      finishedAt: '2026-05-13T18:06:00.000Z',
      links: [
        { label: 'release', href: 'https://dev.azure.com/org/project/_build/results?buildId=5131' }
      ],
      warnings: []
    },
    deployRun: {
      pipelineId: 18,
      pipelineName: 'asset-allocation-ui-deploy',
      runId: 5132,
      runNumber: '20260513.2',
      status: 'completed',
      result: 'succeeded',
      sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
      sourceBranch: 'refs/heads/main',
      queuedAt: '2026-05-13T18:07:00.000Z',
      startedAt: '2026-05-13T18:08:00.000Z',
      finishedAt: '2026-05-13T18:12:00.000Z',
      links: [
        { label: 'deploy', href: 'https://dev.azure.com/org/project/_build/results?buildId=5132' }
      ],
      warnings: []
    },
    latestSuccessfulRun: {
      pipelineId: 18,
      pipelineName: 'asset-allocation-ui-deploy',
      runId: 5132,
      runNumber: '20260513.2',
      status: 'completed',
      result: 'succeeded',
      sourceSha: 'abcdef1234567890abcdef1234567890abcdef12',
      sourceBranch: 'refs/heads/main',
      queuedAt: '2026-05-13T18:07:00.000Z',
      startedAt: '2026-05-13T18:08:00.000Z',
      finishedAt: '2026-05-13T18:12:00.000Z',
      links: [
        { label: 'latest', href: 'https://dev.azure.com/org/project/_build/results?buildId=5132' }
      ],
      warnings: []
    },
    status: 'available',
    result: 'consistent',
    checkedAt: CHECKED_AT,
    links: [{ label: 'portal', href: 'https://portal.azure.com/#resource/ui' }],
    warnings: [],
    ...overrides
  };
}

function buildView(overrides: Partial<DeploymentProvenanceView> = {}): DeploymentProvenanceView {
  const resources = overrides.resources ?? [buildResource()];
  const summary = {
    totalResources: resources.length,
    consistent: resources.filter((resource) => resource.result === 'consistent').length,
    stale: resources.filter((resource) => resource.result === 'stale').length,
    mismatch: resources.filter((resource) => resource.result === 'mismatch').length,
    running: resources.filter((resource) => resource.result === 'running').length,
    unknown: resources.filter((resource) => resource.result === 'unknown').length,
    unavailable: resources.filter((resource) => resource.result === 'unavailable').length,
    error: resources.filter((resource) => resource.result === 'error').length
  };
  return {
    checkedAt: CHECKED_AT,
    status: 'available',
    result: resources.some((resource) => resource.result !== 'consistent')
      ? resources[0]?.result || 'unknown'
      : 'consistent',
    summary,
    resources,
    links: [],
    warnings: [],
    errors: [],
    ...overrides
  };
}

describe('DeploymentProvenancePanel', () => {
  it('renders healthy deployed resource provenance with pipeline links', () => {
    renderWithProviders(<DeploymentProvenancePanel deploymentProvenance={buildView()} />);

    const repoRegion = screen.getByRole('region', { name: 'asset-allocation-ui deployment flow' });

    expect(screen.getByText('Deployments by Repo')).toBeInTheDocument();
    expect(screen.getByText(/Development originates in the repos\./)).toBeInTheDocument();
    expect(within(repoRegion).getByText('vg-aa-prod-ui')).toBeInTheDocument();
    expect(screen.getByText('sha abcdef123456')).toBeInTheDocument();
    expect(screen.getAllByText('Consistent').length).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('link', { name: 'Open asset-allocation-ui-deploy 20260513.2' })[0]
    ).toHaveAttribute('href', expect.stringContaining('buildId=5132'));
  });

  it('groups deployment provenance under repos before listing Azure resources', () => {
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          resources: [
            buildResource({
              resourceName: 'aca-ui-prod',
              resourceType: 'Microsoft.App/containerApps',
              repo: 'asset-allocation-ui'
            }),
            buildResource({
              resourceName: 'aca-ui-staging',
              resourceType: 'Microsoft.App/containerApps',
              repo: 'asset-allocation-ui',
              environment: 'staging'
            }),
            buildResource({
              resourceName: 'aca-job-backtest-runner',
              resourceType: 'Microsoft.App/jobs',
              repo: 'asset-allocation-jobs',
              artifactDigest: 'mcr.io/asset-allocation/jobs@sha256:abcdef1234567890abcdef1234567890',
              releaseRun: null,
              deployRun: null,
              latestSuccessfulRun: null
            })
          ]
        })}
      />
    );

    const uiRegion = screen.getByRole('region', { name: 'asset-allocation-ui deployment flow' });
    const jobsRegion = screen.getByRole('region', {
      name: 'asset-allocation-jobs deployment flow'
    });

    expect(within(uiRegion).getByText('aca-ui-prod')).toBeInTheDocument();
    expect(within(uiRegion).getByText('aca-ui-staging')).toBeInTheDocument();
    expect(within(uiRegion).getByText('2 resources')).toBeInTheDocument();
    expect(within(jobsRegion).getByText('aca-job-backtest-runner')).toBeInTheDocument();
    expect(within(jobsRegion).getAllByText('jobs').length).toBeGreaterThan(0);
  });

  it('renders stale resources with operator warnings', () => {
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          result: 'stale',
          resources: [
            buildResource({
              result: 'stale',
              warnings: ['Live source SHA differs from latest successful deploy run.']
            })
          ]
        })}
      />
    );

    expect(screen.getAllByText('Stale').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Live source SHA differs from latest successful deploy run.').length
    ).toBeGreaterThan(0);
  });

  it('renders mismatches and unavailable collector failures', () => {
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          result: 'mismatch',
          status: 'partial',
          resources: [
            buildResource({
              resourceName: 'aca-job-bronze-market',
              resourceType: 'Microsoft.App/jobs',
              repo: 'asset-allocation-jobs',
              result: 'mismatch',
              warnings: ['Live release SHA tag does not match stamped source SHA.']
            })
          ],
          errors: ['Azure DevOps pipeline runs are unavailable.']
        })}
      />
    );

    expect(screen.getByText('aca-job-bronze-market')).toBeInTheDocument();
    expect(screen.getAllByText('Mismatch').length).toBeGreaterThan(0);
    expect(screen.getByText('Azure DevOps pipeline runs are unavailable.')).toBeInTheDocument();
  });

  it('renders unavailable and empty states explicitly', () => {
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          status: 'unavailable',
          result: 'unavailable',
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
          resources: [],
          errors: ['SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.']
        })}
      />
    );

    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(
      screen.getByText('SYSTEM_STATUS_AZURE_DEVOPS_PAT is not configured.')
    ).toBeInTheDocument();
    expect(screen.getByText('No deployed resource provenance available.')).toBeInTheDocument();
  });
});
