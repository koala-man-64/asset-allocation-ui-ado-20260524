import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { DeploymentProvenancePanel } from '@/features/system-status/components/DeploymentProvenancePanel';
import type {
  DeploymentPackageVersion,
  DeploymentProvenanceView,
  ResourceDeploymentVersion
} from '@/services/apiService';

const CHECKED_AT = '2026-05-13T18:30:00.000Z';

function buildResource(
  overrides: Partial<ResourceDeploymentVersion> = {}
): ResourceDeploymentVersion {
  return {
    resourceName: 'vg-aa-prod-ui',
    resourceType: 'Microsoft.App/containerApps',
    environment: 'prod',
    repo: 'asset-allocation-ui',
    packageVersion: '0.4.0',
    versionMatrix: {
      contracts: '3.49.0',
      runtimeCommon: '2.14.0',
      ui: '0.4.0'
    },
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

function buildLatestPackage(
  overrides: Partial<DeploymentPackageVersion> = {}
): DeploymentPackageVersion {
  return {
    repo: 'asset-allocation-contracts',
    packageName: 'asset-allocation-contracts',
    version: '3.49.0',
    versionMatrix: {
      contracts: '3.49.0'
    },
    releaseRun: {
      pipelineId: 2,
      pipelineName: 'asset-allocation-contracts-release',
      runId: 2201,
      runNumber: '20260513.1',
      status: 'completed',
      result: 'succeeded',
      sourceSha: '1234567890abcdef1234567890abcdef12345678',
      sourceBranch: 'refs/heads/main',
      queuedAt: '2026-05-13T17:00:00.000Z',
      startedAt: '2026-05-13T17:01:00.000Z',
      finishedAt: '2026-05-13T17:04:00.000Z',
      links: [],
      warnings: []
    },
    checkedAt: CHECKED_AT,
    links: [],
    warnings: [],
    ...overrides
  };
}

function buildView(overrides: Partial<DeploymentProvenanceView> = {}): DeploymentProvenanceView {
  const resources = overrides.resources ?? [buildResource()];
  const latestPackages = overrides.latestPackages ?? [
    buildLatestPackage(),
    buildLatestPackage({
      repo: 'asset-allocation-runtime-common',
      packageName: 'asset-allocation-runtime-common',
      version: '2.14.0',
      versionMatrix: {
        contracts: '3.49.0',
        runtimeCommon: '2.14.0'
      },
      releaseRun: {
        pipelineId: 5,
        pipelineName: 'asset-allocation-runtime-common-release',
        runId: 5201,
        runNumber: '20260513.1',
        status: 'completed',
        result: 'succeeded',
        sourceSha: '2234567890abcdef1234567890abcdef12345678',
        sourceBranch: 'refs/heads/main',
        queuedAt: '2026-05-13T17:10:00.000Z',
        startedAt: '2026-05-13T17:11:00.000Z',
        finishedAt: '2026-05-13T17:14:00.000Z',
        links: [],
        warnings: []
      }
    })
  ];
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
      ? resources.find((resource) => resource.result !== 'consistent')?.result || 'unknown'
      : 'consistent',
    summary,
    latestPackages,
    resources,
    links: [],
    warnings: [],
    errors: [],
    ...overrides
  };
}

describe('DeploymentProvenancePanel', () => {
  it('renders the fixed five-repo flow with neutral package repo placeholders', () => {
    renderWithProviders(<DeploymentProvenancePanel deploymentProvenance={buildView()} />);

    expect(screen.getByRole('heading', { name: 'Deployments' })).toBeInTheDocument();

    const rail = screen.getByTestId('deployment-repo-rail');
    const repoButtons = within(rail).getAllByRole('button');

    expect(repoButtons).toHaveLength(5);
    expect(repoButtons[0]).toHaveTextContent('contracts');
    expect(repoButtons[0]).toHaveTextContent(/contracts\s*3\.49\.0/);
    expect(repoButtons[1]).toHaveTextContent('runtime-common');
    expect(repoButtons[1]).toHaveTextContent(/runtime-common\s*2\.14\.0/);
    expect(repoButtons[1]).toHaveTextContent(/contracts\s*3\.49\.0/);
    expect(repoButtons[2]).toHaveTextContent('control-plane');
    expect(repoButtons[3]).toHaveTextContent('jobs');
    expect(repoButtons[4]).toHaveTextContent('ui');
    expect(repoButtons[4]).toHaveTextContent(/contracts\s*3\.49\.0/);
    expect(repoButtons[4]).toHaveTextContent(/runtime-common\s*2\.14\.0/);
    expect(repoButtons[0]).toHaveTextContent('No live resource reported');
    expect(repoButtons[1]).toHaveTextContent('No live resource reported');
    expect(repoButtons[4]).toHaveAttribute('aria-pressed', 'true');

    const inspector = screen.getByRole('region', {
      name: 'asset-allocation-ui deployment evidence'
    });
    expect(within(inspector).getByText('vg-aa-prod-ui')).toBeInTheDocument();
    expect(within(inspector).getByLabelText('package version 0.4.0')).toBeInTheDocument();
    expect(within(inspector).getAllByLabelText('contracts version 3.49.0').length).toBeGreaterThan(
      0
    );
    expect(
      within(inspector).getAllByLabelText('runtime-common version 2.14.0').length
    ).toBeGreaterThan(0);
    expect(within(inspector).getByText('sha abcdef123456')).toBeInTheDocument();
    expect(within(inspector).getByText(/Last deploy/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open asset-allocation-ui-deploy 20260513.2' })
    ).toHaveAttribute('href', expect.stringContaining('buildId=5132'));
  });

  it('defaults to the first attention repo and allows repo selection', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          result: 'mismatch',
          resources: [
            buildResource({ resourceName: 'aca-ui-prod', repo: 'asset-allocation-ui' }),
            buildResource({
              resourceName: 'aca-job-bronze-market',
              resourceType: 'Microsoft.App/jobs',
              repo: 'asset-allocation-jobs',
              result: 'mismatch',
              warnings: ['Live release SHA tag does not match stamped source SHA.']
            })
          ]
        })}
      />
    );

    const jobsButton = screen.getByRole('button', {
      name: /Show asset-allocation-jobs deployment evidence/
    });
    expect(jobsButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('deployment-attention-strip')).toHaveTextContent('jobs: Mismatch');
    expect(
      within(
        screen.getByRole('region', { name: 'asset-allocation-jobs deployment evidence' })
      ).getByText('aca-job-bronze-market')
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Show asset-allocation-ui deployment evidence/ })
    );

    expect(
      screen.getByRole('region', { name: 'asset-allocation-ui deployment evidence' })
    ).toBeInTheDocument();
  });

  it('surfaces missing run evidence without treating missing repos as healthy', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          resources: [
            buildResource({
              resourceName: 'aca-job-backtest-runner',
              resourceType: 'Microsoft.App/jobs',
              repo: 'asset-allocation-jobs',
              artifactDigest:
                'mcr.io/asset-allocation/jobs@sha256:abcdef1234567890abcdef1234567890',
              releaseRun: null,
              deployRun: null,
              latestSuccessfulRun: null
            })
          ]
        })}
      />
    );

    expect(
      screen.getByRole('button', { name: /Show asset-allocation-contracts/ })
    ).toHaveTextContent('No live resource reported');
    expect(screen.getByText('no live resource').parentElement).toHaveTextContent('4');

    await user.click(
      screen.getByRole('button', { name: /Show asset-allocation-jobs deployment evidence/ })
    );

    const inspector = screen.getByRole('region', {
      name: 'asset-allocation-jobs deployment evidence'
    });
    expect(within(inspector).getByText('aca-job-backtest-runner')).toBeInTheDocument();
    expect(within(inspector).getByText('Deploy run')).toBeInTheDocument();
    expect(within(inspector).getAllByText('N/A').length).toBeGreaterThan(0);
  });

  it('renders N/A version badges when package provenance is missing', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView({
          latestPackages: [
            buildLatestPackage({
              version: null,
              versionMatrix: {
                contracts: null
              },
              releaseRun: null
            }),
            buildLatestPackage({
              repo: 'asset-allocation-runtime-common',
              packageName: 'asset-allocation-runtime-common',
              version: null,
              versionMatrix: {
                contracts: null,
                runtimeCommon: null
              },
              releaseRun: null
            })
          ],
          resources: [
            buildResource({
              packageVersion: null,
              versionMatrix: {
                contracts: null,
                runtimeCommon: null,
                ui: null
              }
            })
          ]
        })}
      />
    );

    const contractsButton = screen.getByRole('button', {
      name: /Show asset-allocation-contracts deployment evidence/
    });
    expect(contractsButton).toHaveTextContent(/contracts\s*N\/A/);

    await user.click(
      screen.getByRole('button', { name: /Show asset-allocation-ui deployment evidence/ })
    );

    const inspector = screen.getByRole('region', {
      name: 'asset-allocation-ui deployment evidence'
    });
    expect(within(inspector).getAllByLabelText('contracts version N/A').length).toBeGreaterThan(
      0
    );
    expect(
      within(inspector).getAllByLabelText('runtime-common version N/A').length
    ).toBeGreaterThan(0);
  });

  it('renders unavailable collector and empty states explicitly', () => {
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
    expect(
      screen.getAllByText('No deployed resource provenance available.').length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('No live resource reported').length).toBeGreaterThan(0);
  });

  it('keeps refresh accessible and disabled while busy', () => {
    const onRefresh = vi.fn();
    renderWithProviders(
      <DeploymentProvenancePanel
        deploymentProvenance={buildView()}
        onRefresh={onRefresh}
        isRefreshing
      />
    );

    expect(screen.getByRole('button', { name: 'Refresh deployed versions' })).toBeDisabled();
  });
});
