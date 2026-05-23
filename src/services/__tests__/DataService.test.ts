import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  DeploymentProvenanceView,
  DomainMetadataSnapshotResponse,
  PipelineSyncView,
  PullRequestSyncView
} from '@/services/apiService';
import type { SystemHealth } from '@/types/strategy';

const { MockApiError, mockApiService, mockLogUiDiagnostic } = vi.hoisted(() => {
  class MockApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }

  return {
    MockApiError,
    mockApiService: {
      getSystemStatusView: vi.fn(),
      getSystemHealth: vi.fn(),
      getDomainMetadataSnapshot: vi.fn(),
      getAuthSessionStatusWithMeta: vi.fn(),
      clearJobLock: vi.fn(),
      approvePullRequest: vi.fn(),
      approvePullRequestPipelineCheck: vi.fn(),
      retryPullRequestValidation: vi.fn(),
      queuePipeline: vi.fn(),
      cancelPipelineRun: vi.fn(),
      retryPipelineRun: vi.fn(),
      retryPipelineStage: vi.fn(),
      approvePipelineCheck: vi.fn()
    },
    mockLogUiDiagnostic: vi.fn()
  };
});

vi.mock('@/services/apiService', () => ({
  ApiError: MockApiError,
  apiService: mockApiService
}));

vi.mock('@/services/uiDiagnostics', () => ({
  logUiDiagnostic: mockLogUiDiagnostic
}));

import { DataService } from '@/services/DataService';

const systemHealth: SystemHealth = {
  overall: 'healthy',
  dataLayers: [],
  recentJobs: [],
  alerts: [],
  resources: []
};

const metadataSnapshot: DomainMetadataSnapshotResponse = {
  version: 2,
  updatedAt: '2026-04-18T14:30:00Z',
  entries: {},
  warnings: []
};

const deploymentProvenance: DeploymentProvenanceView = {
  checkedAt: '2026-04-30T14:02:35.000Z',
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
};

const pullRequestSync: PullRequestSyncView = {
  checkedAt: '2026-04-30T14:02:35.000Z',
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
};

const pipelineSync: PipelineSyncView = {
  checkedAt: '2026-04-30T14:02:35.000Z',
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
};

const systemStatusView = {
  version: 1,
  generatedAt: '2026-04-30T14:02:35.000Z',
  systemHealth,
  deploymentProvenance,
  pullRequestSync,
  pipelineSync,
  metadataSnapshot,
  sources: {
    systemHealth: 'cache',
    deploymentProvenance: 'live-refresh',
    pullRequestSync: 'live-refresh',
    pipelineSync: 'live-refresh',
    metadataSnapshot: 'persisted-snapshot'
  }
};

describe('DataService.getSystemStatusView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('falls back to health and metadata endpoints when the unified status view has the known session-suppressed 401', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new MockApiError(
        401,
        'API Error: 401 Unauthorized [requestId=req-1] - {"detail":"Unauthorized."} Interactive sign-in was suppressed because /auth/session succeeded recently; check API authorization or upstream auth configuration.'
      )
    );
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockResolvedValueOnce(metadataSnapshot);

    const result = await DataService.getSystemStatusView({ refresh: true });

    expect(result).toMatchObject({
      version: 1,
      systemHealth,
      metadataSnapshot,
      sources: {
        systemHealth: 'live-refresh',
        metadataSnapshot: 'persisted-snapshot'
      }
    });
    expect(result.generatedAt).toEqual(expect.any(String));
    expect(mockApiService.getSystemHealth).toHaveBeenCalledWith({ refresh: true }, undefined);
    expect(mockApiService.getDomainMetadataSnapshot).toHaveBeenCalledWith(
      { refresh: true },
      undefined
    );
    expect(mockLogUiDiagnostic).toHaveBeenCalledWith(
      'DataService',
      'system-status-view-fallback-start',
      expect.objectContaining({
        error: expect.stringContaining('Interactive sign-in was suppressed')
      }),
      'warn'
    );
  });

  it('falls back for a missing unified status view endpoint', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new MockApiError(404, 'API Error: 404 Not Found')
    );
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockResolvedValueOnce(metadataSnapshot);

    await expect(DataService.getSystemStatusView()).resolves.toMatchObject({
      systemHealth,
      metadataSnapshot,
      sources: {
        systemHealth: 'cache',
        metadataSnapshot: 'persisted-snapshot'
      }
    });
  });

  it('falls back when the unified status view times out', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new Error('API timeout after 5000ms [requestId=req-1] - /system/status-view')
    );
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockResolvedValueOnce(metadataSnapshot);

    const result = await DataService.getSystemStatusViewResult();

    expect(result.data).toMatchObject({
      systemHealth,
      metadataSnapshot,
      sources: {
        systemHealth: 'cache',
        metadataSnapshot: 'persisted-snapshot'
      }
    });
    expect(result.meta).toMatchObject({
      status: 'fallback',
      message: expect.stringContaining('API timeout after 5000ms')
    });
    expect(mockApiService.getSystemHealth).toHaveBeenCalledWith({}, undefined);
    expect(mockApiService.getDomainMetadataSnapshot).toHaveBeenCalledWith({}, undefined);
  });

  it('returns local fetch metadata when unified status view falls back', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new MockApiError(404, 'API Error: 404 Not Found')
    );
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockResolvedValueOnce(metadataSnapshot);

    const result = await DataService.getSystemStatusViewResult();

    expect(result.data).toMatchObject({
      systemHealth,
      metadataSnapshot
    });
    expect(result.meta).toMatchObject({
      status: 'fallback',
      message: expect.stringContaining('API Error: 404')
    });
    expect(result.meta.receivedAt).toEqual(expect.any(String));
  });

  it('retries the unified status view after an ordinary 401 when the cookie session is valid', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new MockApiError(401, 'API Error: 401 Unauthorized')
    );
    mockApiService.getSystemStatusView.mockResolvedValueOnce(systemStatusView);
    mockApiService.getAuthSessionStatusWithMeta.mockResolvedValueOnce({
      data: {
        authMode: 'oidc',
        subject: 'user-123',
        requiredRoles: [],
        grantedRoles: ['AssetAllocation.System.Read']
      },
      meta: {
        requestId: 'session-1',
        status: 200,
        durationMs: 5,
        url: '/api/auth/session'
      }
    });

    await expect(DataService.getSystemStatusView()).resolves.toMatchObject(systemStatusView);
    expect(mockApiService.getAuthSessionStatusWithMeta).toHaveBeenCalledTimes(1);
    expect(mockApiService.getSystemStatusView).toHaveBeenCalledTimes(2);
    expect(mockApiService.getSystemHealth).not.toHaveBeenCalled();
    expect(mockApiService.getDomainMetadataSnapshot).not.toHaveBeenCalled();
    expect(mockLogUiDiagnostic).toHaveBeenCalledWith(
      'DataService',
      'system-status-view-401-retry-succeeded',
      expect.objectContaining({
        sessionRequestId: 'session-1',
        authMode: 'oidc',
        grantedRoles: ['AssetAllocation.System.Read']
      }),
      'warn'
    );
  });

  it('falls back for an ordinary status-view 401 when the retry also returns 401', async () => {
    mockApiService.getSystemStatusView
      .mockRejectedValueOnce(new MockApiError(401, 'API Error: 401 Unauthorized'))
      .mockRejectedValueOnce(new MockApiError(401, 'API Error: 401 Unauthorized'));
    mockApiService.getAuthSessionStatusWithMeta.mockResolvedValueOnce({
      data: {
        authMode: 'oidc',
        subject: 'user-123',
        requiredRoles: [],
        grantedRoles: ['AssetAllocation.System.Read']
      },
      meta: {
        requestId: 'session-1',
        status: 200,
        durationMs: 5,
        url: '/api/auth/session'
      }
    });
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockResolvedValueOnce(metadataSnapshot);

    await expect(DataService.getSystemStatusView()).resolves.toMatchObject({
      systemHealth,
      metadataSnapshot,
      sources: {
        systemHealth: 'cache',
        metadataSnapshot: 'persisted-snapshot'
      }
    });
    expect(mockApiService.getAuthSessionStatusWithMeta).toHaveBeenCalledTimes(1);
    expect(mockApiService.getSystemStatusView).toHaveBeenCalledTimes(2);
    expect(mockLogUiDiagnostic).toHaveBeenCalledWith(
      'DataService',
      'system-status-view-401-session-still-valid',
      expect.objectContaining({
        requestId: 'session-1',
        authMode: 'oidc',
        grantedRoles: ['AssetAllocation.System.Read']
      }),
      'warn'
    );
  });

  it('keeps the page usable when fallback metadata is unavailable', async () => {
    mockApiService.getSystemStatusView.mockRejectedValueOnce(
      new MockApiError(404, 'API Error: 404 Not Found')
    );
    mockApiService.getSystemHealth.mockResolvedValueOnce(systemHealth);
    mockApiService.getDomainMetadataSnapshot.mockRejectedValueOnce(
      new MockApiError(401, 'API Error: 401 Unauthorized')
    );

    await expect(DataService.getSystemStatusView()).resolves.toMatchObject({
      systemHealth,
      metadataSnapshot: {
        version: 1,
        updatedAt: null,
        entries: {},
        warnings: [
          'Metadata snapshot is unavailable; showing system health without cached cell counts.'
        ]
      }
    });
    expect(mockLogUiDiagnostic).toHaveBeenCalledWith(
      'DataService',
      'system-status-fallback-metadata-unavailable',
      expect.objectContaining({ error: expect.stringContaining('API Error: 401') }),
      'warn'
    );
  });

  it('does not mask ordinary unauthorized failures when the session is invalid', async () => {
    const error = new MockApiError(401, 'API Error: 401 Unauthorized');
    mockApiService.getSystemStatusView.mockRejectedValueOnce(error);
    mockApiService.getAuthSessionStatusWithMeta.mockRejectedValueOnce(
      new MockApiError(401, 'API Error: 401 Unauthorized')
    );

    await expect(DataService.getSystemStatusView()).rejects.toBe(error);
    expect(mockApiService.getAuthSessionStatusWithMeta).toHaveBeenCalledTimes(1);
    expect(mockApiService.getSystemHealth).not.toHaveBeenCalled();
    expect(mockApiService.getDomainMetadataSnapshot).not.toHaveBeenCalled();
  });
});

describe('DataService.clearJobLock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delegates job lock clear requests to apiService', async () => {
    const response = {
      jobName: 'bronze-quiver-job',
      path: 'locks/bronze-quiver-job.lock',
      existed: true,
      cleared: true,
      forced: false,
      updatedAt: '2026-05-14T12:00:00Z'
    };
    const signal = new AbortController().signal;
    mockApiService.clearJobLock.mockResolvedValueOnce(response);

    await expect(
      DataService.clearJobLock('bronze-quiver-job', { confirm: true }, signal)
    ).resolves.toBe(response);
    expect(mockApiService.clearJobLock).toHaveBeenCalledWith(
      'bronze-quiver-job',
      { confirm: true },
      signal
    );
  });
});

describe('DataService pull request actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delegates pull request approvals to apiService', async () => {
    const response = {
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'approve' as const,
      status: 'completed' as const,
      message: 'Approved pull request #280.',
      reviewerUniqueName: 'rdprokes@example.com',
      links: [],
      warnings: []
    };
    const signal = new AbortController().signal;
    mockApiService.approvePullRequest.mockResolvedValueOnce(response);

    await expect(
      DataService.approvePullRequest(
        'repo-ui',
        280,
        { reviewerUniqueName: 'rdprokes@example.com' },
        signal
      )
    ).resolves.toBe(response);
    expect(mockApiService.approvePullRequest).toHaveBeenCalledWith(
      'repo-ui',
      280,
      { reviewerUniqueName: 'rdprokes@example.com' },
      signal
    );
  });

  it('delegates pull request retry requests to apiService', async () => {
    const response = {
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'retry-stage' as const,
      status: 'accepted' as const,
      message: 'Queued retry for validation run.',
      runId: 1958,
      runName: 'ui-ci-20260517.1',
      links: [],
      warnings: []
    };
    const signal = new AbortController().signal;
    mockApiService.retryPullRequestValidation.mockResolvedValueOnce(response);

    await expect(
      DataService.retryPullRequestValidation('repo-ui', 280, { runId: 1958 }, signal)
    ).resolves.toBe(response);
    expect(mockApiService.retryPullRequestValidation).toHaveBeenCalledWith(
      'repo-ui',
      280,
      { runId: 1958 },
      signal
    );
  });

  it('delegates pull request pipeline approval requests to apiService', async () => {
    const response = {
      repositoryId: 'repo-ui',
      pullRequestId: 280,
      action: 'approve-check' as const,
      status: 'completed' as const,
      message: 'Approved the pull request pipeline gate.',
      runId: 1960,
      approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2',
      approvalStatus: 'approved' as const,
      links: [],
      warnings: []
    };
    const signal = new AbortController().signal;
    mockApiService.approvePullRequestPipelineCheck.mockResolvedValueOnce(response);

    await expect(
      DataService.approvePullRequestPipelineCheck(
        'repo-ui',
        280,
        {
          runId: 1960,
          approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2'
        },
        signal
      )
    ).resolves.toBe(response);
    expect(mockApiService.approvePullRequestPipelineCheck).toHaveBeenCalledWith(
      'repo-ui',
      280,
      {
        runId: 1960,
        approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2'
      },
      signal
    );
  });
});

describe('DataService pipeline actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delegates pipeline queue requests to apiService', async () => {
    const response = {
      pipelineId: 44,
      pipelineName: 'asset-allocation-ui-deploy',
      action: 'queue' as const,
      status: 'accepted' as const,
      message: 'Queued the pipeline run.',
      runId: 1961,
      details: {},
      links: [],
      warnings: []
    };
    const signal = new AbortController().signal;
    mockApiService.queuePipeline.mockResolvedValueOnce(response);

    await expect(DataService.queuePipeline({ pipelineId: 44 }, signal)).resolves.toBe(response);
    expect(mockApiService.queuePipeline).toHaveBeenCalledWith({ pipelineId: 44 }, signal);
  });

  it('delegates pipeline cancel, retry, stage retry, and approval requests to apiService', async () => {
    const response = {
      pipelineId: 44,
      action: 'retry-run' as const,
      status: 'accepted' as const,
      message: 'Queued a replacement run.',
      details: {},
      links: [],
      warnings: []
    };
    const signal = new AbortController().signal;
    mockApiService.cancelPipelineRun.mockResolvedValueOnce(response);
    mockApiService.retryPipelineRun.mockResolvedValueOnce(response);
    mockApiService.retryPipelineStage.mockResolvedValueOnce(response);
    mockApiService.approvePipelineCheck.mockResolvedValueOnce({
      ...response,
      action: 'approve-check' as const,
      status: 'completed' as const,
      approvalStatus: 'approved' as const
    });

    await expect(
      DataService.cancelPipelineRun({ pipelineId: 44, runId: 1960 }, signal)
    ).resolves.toBe(response);
    await expect(
      DataService.retryPipelineRun({ pipelineId: 44, runId: 1960 }, signal)
    ).resolves.toBe(response);
    await expect(
      DataService.retryPipelineStage(
        { pipelineId: 44, runId: 1960, stageName: 'Deploy prod' },
        signal
      )
    ).resolves.toBe(response);
    await expect(
      DataService.approvePipelineCheck(
        { pipelineId: 44, runId: 1960, approvalId: 'approval-1' },
        signal
      )
    ).resolves.toMatchObject({ action: 'approve-check', approvalStatus: 'approved' });

    expect(mockApiService.cancelPipelineRun).toHaveBeenCalledWith(
      { pipelineId: 44, runId: 1960 },
      signal
    );
    expect(mockApiService.retryPipelineRun).toHaveBeenCalledWith(
      { pipelineId: 44, runId: 1960 },
      signal
    );
    expect(mockApiService.retryPipelineStage).toHaveBeenCalledWith(
      { pipelineId: 44, runId: 1960, stageName: 'Deploy prod' },
      signal
    );
    expect(mockApiService.approvePipelineCheck).toHaveBeenCalledWith(
      { pipelineId: 44, runId: 1960, approvalId: 'approval-1' },
      signal
    );
  });
});

describe('DataService.getAuthSessionStatusWithMeta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not log expected unauthenticated session checks as console errors', async () => {
    const error = new MockApiError(401, 'API Error: 401 Unauthorized');
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApiService.getAuthSessionStatusWithMeta.mockRejectedValueOnce(error);

    try {
      await expect(DataService.getAuthSessionStatusWithMeta()).rejects.toBe(error);

      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('continues logging unexpected auth session failures', async () => {
    const error = new MockApiError(500, 'API Error: 500 Internal Server Error');
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApiService.getAuthSessionStatusWithMeta.mockRejectedValueOnce(error);

    try {
      await expect(DataService.getAuthSessionStatusWithMeta()).rejects.toBe(error);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[DataService] getAuthSessionStatusWithMeta error',
        error
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
