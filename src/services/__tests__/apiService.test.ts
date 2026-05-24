import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ApiServiceModule = typeof import('@/services/apiService');

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function minimalSystemStatusViewPayload(checkedAt = '2026-05-23T20:00:00.000Z') {
  return {
    version: 1,
    generatedAt: checkedAt,
    systemHealth: {
      overall: 'healthy',
      dataLayers: [],
      recentJobs: [],
      alerts: [],
      resources: []
    },
    deploymentProvenance: {
      checkedAt,
      status: 'available',
      result: 'consistent',
      summary: {
        totalResources: 1,
        consistent: 1,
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
    metadataSnapshot: {
      version: 1,
      updatedAt: null,
      entries: {},
      warnings: []
    },
    sources: {
      systemHealth: 'live-refresh',
      deploymentProvenance: 'live-refresh',
      metadataSnapshot: 'persisted-snapshot'
    }
  };
}

describe('apiService cookie auth transport', () => {
  const fetchMock = vi.fn();
  const windowWithConfig = window as typeof window & {
    __API_UI_CONFIG__?: {
      apiBaseUrl?: string;
      authProvider?: string;
      authSessionMode?: string;
    };
  };

  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockReset();
    windowWithConfig.__API_UI_CONFIG__ = {
      apiBaseUrl: '/api',
      authProvider: 'oidc',
      authSessionMode: 'cookie'
    };
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete windowWithConfig.__API_UI_CONFIG__;
  });

  async function importApiService(): Promise<ApiServiceModule> {
    return import('@/services/apiService');
  }

  it('warms up once and does not repeat warm-up calls on later requests', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response('warming', { status: 503, statusText: 'Service Unavailable' })
      )
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(jsonResponse({ data: 1 }))
      .mockResolvedValueOnce(jsonResponse({ data: 2 }));

    const { request } = await importApiService();

    const first = await request<{ data: number }>('/system/health');
    const second = await request<{ data: number }>('/system/health');

    expect(first.data).toBe(1);
    expect(second.data).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/healthz');
    expect(fetchMock.mock.calls[2]?.[0]).toContain('/api/system/health');
    expect(fetchMock.mock.calls[3]?.[0]).toContain('/api/system/health');
  });

  it('retries transient response failures for primary requests', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(
        new Response('temporary failure', { status: 503, statusText: 'Service Unavailable' })
      )
      .mockResolvedValueOnce(jsonResponse({ data: 7 }));

    const { request } = await importApiService();

    const response = await request<{ data: number }>('/system/health');

    expect(response.data).toBe(7);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry backend 500 responses for primary requests by default', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(
        new Response('server bug', { status: 500, statusText: 'Server Error' })
      );

    const { request } = await importApiService();

    await expect(request('/system/status-view')).rejects.toThrow(/API Error: 500 Server Error/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const primaryCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/system/status-view')
    );
    expect(primaryCalls).toHaveLength(1);
  });

  it('waits long enough for slow unified status view responses without retrying', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockImplementationOnce((_url: string, init?: RequestInit) => {
        return new Promise<Response>((resolve, reject) => {
          const timeout = setTimeout(
            () => resolve(jsonResponse(minimalSystemStatusViewPayload())),
            6_000
          );
          init?.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timeout);
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true }
          );
        });
      });

    const { apiService } = await importApiService();
    let completed = false;
    const requestExpectation = apiService.getSystemStatusView().finally(() => {
      completed = true;
    });

    await vi.advanceTimersByTimeAsync(5_000);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(requestExpectation).resolves.toMatchObject({
      deploymentProvenance: {
        result: 'consistent'
      }
    });
    const primaryCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/system/status-view')
    );
    expect(primaryCalls).toHaveLength(1);
  });

  it('still times out a stalled unified status view after the bounded window', async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockImplementationOnce((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true }
          );
        });
      });

    const { apiService } = await importApiService();

    const requestExpectation = expect(apiService.getSystemStatusView()).rejects.toThrow(
      /API timeout after 20000ms/
    );
    await vi.advanceTimersByTimeAsync(20_000);

    await requestExpectation;
    const primaryCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/system/status-view')
    );
    expect(primaryCalls).toHaveLength(1);
  });

  it('sends cookie credentials without Authorization or browser bearer headers', async () => {
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      value: 'aa_csrf_dev=csrf-token'
    });
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const { request } = await importApiService();

    await expect(
      request('/auth/session', {
        method: 'DELETE',
        retryOnStatusCodes: false
      })
    ).resolves.toEqual({});

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = init.headers as Headers;
    expect(init.credentials).toBe('include');
    expect(headers.get('Authorization')).toBeNull();
    expect(headers.get('X-CSRF-Token')).toBeNull();
  });

  it('retires the password session bootstrap public API without sending a request', async () => {
    const { apiService } = await importApiService();

    await expect(apiService.createPasswordAuthSession('shared-password')).rejects.toThrow(
      /oauth2-proxy edge cookie session/
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retires the browser OIDC bearer bootstrap public API without sending Authorization', async () => {
    const { apiService } = await importApiService();

    await expect(apiService.createOidcAuthSession('oidc-access-token')).rejects.toThrow(
      /oauth2-proxy edge cookie session/
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('retires browser API session deletion in favor of oauth2-proxy sign-out', async () => {
    const { apiService } = await importApiService();

    await expect(apiService.deleteAuthSession()).rejects.toThrow(/oauth2-proxy sign-out/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('encodes job log names and normalizes missing log arrays', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' })).mockResolvedValueOnce(
      jsonResponse({
        jobName: 'job/name with spaces',
        runsRequested: 2,
        runsReturned: 1,
        tailLines: 10,
        runs: [
          {
            executionName: 'exec-1'
          }
        ]
      })
    );
    const controller = new AbortController();

    const { apiService } = await importApiService();
    const response = await apiService.getJobLogs(
      'job/name with spaces',
      { runs: 2 },
      controller.signal
    );

    const logCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/system/jobs/'));
    expect(String(logCall?.[0])).toContain('/api/system/jobs/job%2Fname%20with%20spaces/logs');
    expect(String(logCall?.[0])).toContain('runs=2');
    expect((logCall?.[1] as RequestInit).signal).toBe(controller.signal);
    expect(response.runs).toEqual([
      expect.objectContaining({
        executionName: 'exec-1',
        consoleLogs: [],
        tail: []
      })
    ]);
  });

  it('clears job locks with encoded job names and force payloads', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' })).mockResolvedValueOnce(
      jsonResponse({
        jobName: 'job/name with spaces',
        path: 'locks/job-name.lock',
        existed: true,
        cleared: true,
        forced: true,
        updatedAt: '2026-05-14T12:00:00Z'
      })
    );
    const controller = new AbortController();

    const { apiService } = await importApiService();
    const response = await apiService.clearJobLock(
      'job/name with spaces',
      { confirm: true, force: true },
      controller.signal
    );

    const clearCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/system/jobs/'));
    expect(String(clearCall?.[0])).toContain(
      '/api/system/jobs/job%2Fname%20with%20spaces/lock/clear'
    );
    const init = clearCall?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ confirm: true, force: true }));
    expect(init.signal).toBe(controller.signal);
    expect(response).toMatchObject({
      jobName: 'job/name with spaces',
      existed: true,
      cleared: true,
      forced: true
    });
  });

  it('posts pull request approval and retry actions to the system-status endpoints', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(
        jsonResponse({
          repositoryId: 'repo-ui',
          pullRequestId: 280,
          action: 'approve',
          status: 'completed',
          message: 'Approved pull request #280.',
          reviewerUniqueName: 'rdprokes@example.com',
          links: null,
          warnings: null
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          repositoryId: 'repo-ui',
          pullRequestId: 280,
          action: 'retry-stage',
          status: 'accepted',
          message: 'Queued retry for validation run.',
          runId: 1958,
          runName: 'ui-ci-20260517.1',
          links: null,
          warnings: null
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          repositoryId: 'repo-ui',
          pullRequestId: 280,
          action: 'approve-check',
          status: 'completed',
          message: 'Approved the pull request pipeline gate.',
          runId: 1960,
          runName: 'ui-deploy-20260517.3',
          approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2',
          approvalStatus: 'approved',
          links: null,
          warnings: null
        })
      );

    const { apiService } = await importApiService();
    const approval = await apiService.approvePullRequest('repo-ui', 280, {
      reviewerUniqueName: 'rdprokes@example.com'
    });
    const retry = await apiService.retryPullRequestValidation('repo-ui', 280, { runId: 1958 });
    const pipelineApproval = await apiService.approvePullRequestPipelineCheck('repo-ui', 280, {
      runId: 1960,
      approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2'
    });

    const approvalCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/system/pull-request-sync/repo-ui/280/approve')
    );
    const retryCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/system/pull-request-sync/repo-ui/280/retry')
    );
    const pipelineApprovalCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/system/pull-request-sync/repo-ui/280/approve-check')
    );
    expect((approvalCall?.[1] as RequestInit).method).toBe('POST');
    expect((approvalCall?.[1] as RequestInit).body).toBe(
      JSON.stringify({ reviewerUniqueName: 'rdprokes@example.com' })
    );
    expect((retryCall?.[1] as RequestInit).method).toBe('POST');
    expect((retryCall?.[1] as RequestInit).body).toBe(JSON.stringify({ runId: 1958 }));
    expect((pipelineApprovalCall?.[1] as RequestInit).method).toBe('POST');
    expect((pipelineApprovalCall?.[1] as RequestInit).body).toBe(
      JSON.stringify({
        runId: 1960,
        approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2'
      })
    );
    expect(approval.links).toEqual([]);
    expect(approval.warnings).toEqual([]);
    expect(retry.links).toEqual([]);
    expect(retry.warnings).toEqual([]);
    expect(pipelineApproval.links).toEqual([]);
    expect(pipelineApproval.warnings).toEqual([]);
    expect(pipelineApproval.approvalStatus).toBe('approved');
  });

  it('serializes stock screener filters with the contract query names', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(
        jsonResponse({ asOf: '2025-01-02', total: 0, limit: 25, offset: 0, rows: [] })
      );

    const { apiService } = await importApiService();

    await apiService.getStockScreener({
      q: ' AAPL ',
      asOf: '2025-01-02',
      limit: 25,
      offset: 0,
      sort: 'return_5d',
      direction: 'desc',
      sectors: ['Technology', 'Healthcare'],
      industries: 'Software',
      countries: ['US', 'CA'],
      is_optionable: true,
      above_sma_50: false,
      has_silver: true,
      has_gold: true,
      min_return_1d: -0.03,
      max_return_1d: 0.01,
      min_return_5d: 0.02,
      max_return_5d: 0.08,
      min_volume: 1000000,
      max_volume: 5000000,
      min_atr_14d: 1.25,
      max_atr_14d: 4.75,
      min_gap_atr: 0.4,
      max_gap_atr: 1.2,
      min_volume_pct_rank_252d: 0.6,
      max_volume_pct_rank_252d: 0.95
    });

    const screenerUrl = new URL(String(fetchMock.mock.calls[1]?.[0]), 'http://test.local');
    expect(screenerUrl.pathname).toBe('/api/data/screener');
    expect(screenerUrl.searchParams.get('q')).toBe('AAPL');
    expect(screenerUrl.searchParams.get('as_of')).toBe('2025-01-02');
    expect(screenerUrl.searchParams.has('asOf')).toBe(false);
    expect(screenerUrl.searchParams.get('sectors')).toBe('Technology,Healthcare');
    expect(screenerUrl.searchParams.get('industries')).toBe('Software');
    expect(screenerUrl.searchParams.get('countries')).toBe('US,CA');
    expect(screenerUrl.searchParams.get('is_optionable')).toBe('true');
    expect(screenerUrl.searchParams.get('above_sma_50')).toBe('false');
    expect(screenerUrl.searchParams.get('has_silver')).toBe('true');
    expect(screenerUrl.searchParams.get('has_gold')).toBe('true');
    expect(screenerUrl.searchParams.get('min_return_1d')).toBe('-0.03');
    expect(screenerUrl.searchParams.get('max_return_1d')).toBe('0.01');
    expect(screenerUrl.searchParams.get('min_return_5d')).toBe('0.02');
    expect(screenerUrl.searchParams.get('max_return_5d')).toBe('0.08');
    expect(screenerUrl.searchParams.get('min_volume')).toBe('1000000');
    expect(screenerUrl.searchParams.get('max_volume')).toBe('5000000');
    expect(screenerUrl.searchParams.get('min_atr_14d')).toBe('1.25');
    expect(screenerUrl.searchParams.get('max_atr_14d')).toBe('4.75');
    expect(screenerUrl.searchParams.get('min_gap_atr')).toBe('0.4');
    expect(screenerUrl.searchParams.get('max_gap_atr')).toBe('1.2');
    expect(screenerUrl.searchParams.get('min_volume_pct_rank_252d')).toBe('0.6');
    expect(screenerUrl.searchParams.get('max_volume_pct_rank_252d')).toBe('0.95');
  });

  it('throws an ApiError directly when the backend returns 401', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' }));
    fetchMock.mockResolvedValueOnce(
      new Response('Unauthorized', { status: 401, statusText: 'Unauthorized' })
    );

    const { request } = await importApiService();

    await expect(request('/system/status-view')).rejects.toThrow(/API Error: 401 Unauthorized/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('forces cookie-session API traffic back onto the same-origin /api mount', async () => {
    windowWithConfig.__API_UI_CONFIG__ = {
      apiBaseUrl: 'https://asset-allocation-api.example.com/api',
      authProvider: 'oidc',
      authSessionMode: 'cookie'
    };
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const { request } = await importApiService();

    await expect(request('/system/status-view')).resolves.toMatchObject({ ok: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/healthz');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/system/status-view');
  });

  it('normalizes missing operations sync arrays from status-view responses', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ status: 'ok' })).mockResolvedValueOnce(
      jsonResponse({
        version: 1,
        generatedAt: '2026-05-15T12:00:00.000Z',
        systemHealth: {
          overall: 'healthy',
          dataLayers: null,
          recentJobs: null,
          alerts: null,
          resources: null
        },
        deploymentProvenance: {
          checkedAt: '2026-05-15T12:00:00.000Z',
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
          latestPackages: null,
          resources: null,
          links: null,
          warnings: null,
          errors: null
        },
        pullRequestSync: {
          checkedAt: '2026-05-15T12:00:00.000Z',
          status: 'available',
          result: 'synced',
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
            error: 0
          },
          pullRequests: [
            {
              repo: 'asset-allocation-ui',
              pullRequestId: 280,
              title: 'AB#863 Add PR sync tab',
              status: 'active',
              isDraft: false,
              sourceRefName: 'refs/heads/codex/pr-sync',
              targetRefName: 'refs/heads/main',
              mergeStatus: 'succeeded',
              result: 'synced',
              workItems: null,
              commits: [
                {
                  commitId: 'abcdef1234567890abcdef1234567890abcdef12',
                  links: null,
                  warnings: null
                }
              ],
              approval: {
                requiresUserApproval: true,
                reviewerDisplayName: 'Rudy Prokes',
                reviewerUniqueName: 'rdprokes@example.com',
                vote: 'not-voted',
                action: {
                  kind: 'approve',
                  label: 'Approve',
                  href: 'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280',
                  links: null
                },
                links: null
              },
              stages: [
                {
                  name: 'ci / Typecheck',
                  status: 'failed',
                  result: 'failed',
                  runId: 1958,
                  action: {
                    kind: 'retry-stage',
                    label: 'Retry ci / Typecheck',
                    href: 'https://dev.azure.com/example/_build/results?buildId=1958',
                    links: null
                  },
                  links: null,
                  warnings: null
                },
                {
                  name: 'Deploy approval',
                  status: 'pending',
                  result: 'pending',
                  runId: 1960,
                  approval: {
                    approvalId: 'b2d2ab90-b959-4cc1-a63b-663965c445d2',
                    status: 'pending',
                    action: {
                      kind: 'approve-check',
                      label: 'Approve pipeline gate',
                      links: null
                    },
                    links: null
                  },
                  action: {
                    kind: 'approve-check',
                    label: 'Approve pipeline gate',
                    links: null
                  },
                  links: null,
                  warnings: null
                }
              ],
              links: null,
              warnings: null,
              errors: null
            }
          ],
          links: null,
          warnings: null,
          errors: null
        },
        pipelineSync: {
          checkedAt: '2026-05-15T12:00:00.000Z',
          status: 'available',
          result: 'blocked',
          summary: {
            totalPipelines: 1,
            healthy: 0,
            running: 0,
            failed: 0,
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
              latestRun: {
                pipelineId: 44,
                pipelineName: 'asset-allocation-ui-deploy',
                runId: 1960,
                runNumber: 'ui-deploy-20260515.1',
                status: 'completed',
                result: 'failed',
                links: null,
                warnings: null
              },
              activeRuns: null,
              failedStages: [
                {
                  name: 'Deploy prod',
                  status: 'failed',
                  result: 'failed',
                  runId: 1960,
                  action: {
                    kind: 'retry-stage',
                    label: 'Retry stage',
                    pipelineId: 44,
                    runId: 1960,
                    stageName: 'Deploy prod',
                    links: null
                  },
                  links: null,
                  warnings: null
                }
              ],
              pendingApprovals: [
                {
                  approvalId: 'approval-1',
                  status: 'pending',
                  action: {
                    kind: 'approve-check',
                    label: 'Approve check',
                    pipelineId: 44,
                    runId: 1960,
                    approvalId: 'approval-1',
                    links: null
                  },
                  links: null
                }
              ],
              actions: [
                {
                  kind: 'queue',
                  label: 'Queue pipeline',
                  pipelineId: 44,
                  links: null
                }
              ],
              links: null,
              warnings: null,
              errors: null
            }
          ],
          links: null,
          warnings: null,
          errors: null
        },
        metadataSnapshot: {
          version: 1,
          updatedAt: null,
          entries: {},
          warnings: null
        },
        sources: {
          systemHealth: 'live-refresh',
          deploymentProvenance: 'live-refresh',
          pullRequestSync: 'live-refresh',
          metadataSnapshot: 'persisted-snapshot'
        }
      })
    );

    const { apiService } = await importApiService();
    const response = await apiService.getSystemStatusView();

    expect(response.systemHealth.dataLayers).toEqual([]);
    expect(response.deploymentProvenance.latestPackages).toEqual([]);
    expect(response.deploymentProvenance.resources).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.workItems).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.commits[0]?.links).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.commits[0]?.warnings).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.approval?.links).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.approval?.action?.links).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.stages?.[0]?.links).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.stages?.[0]?.warnings).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.stages?.[0]?.action?.links).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.stages?.[1]?.approval?.links).toEqual([]);
    expect(
      response.pullRequestSync.pullRequests[0]?.stages?.[1]?.approval?.action?.links
    ).toEqual([]);
    expect(response.pullRequestSync.pullRequests[0]?.stages?.[1]?.action?.links).toEqual([]);
    expect(response.pullRequestSync.links).toEqual([]);
    expect(response.pullRequestSync.warnings).toEqual([]);
    expect(response.pullRequestSync.errors).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.latestRun?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.latestRun?.warnings).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.activeRuns).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.failedStages[0]?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.failedStages[0]?.warnings).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.failedStages[0]?.action?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.pendingApprovals[0]?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.pendingApprovals[0]?.action?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.actions[0]?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.links).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.warnings).toEqual([]);
    expect(response.pipelineSync.pipelines[0]?.errors).toEqual([]);
    expect(response.pipelineSync.links).toEqual([]);
    expect(response.pipelineSync.warnings).toEqual([]);
    expect(response.pipelineSync.errors).toEqual([]);
    expect(response.sources.pullRequestSync).toBe('live-refresh');
    expect(response.sources.pipelineSync).toBe('live-refresh');
  });
});
