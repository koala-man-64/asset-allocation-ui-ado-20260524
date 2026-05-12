import { afterEach, describe, expect, it, vi } from 'vitest';

import { accountOperationsApi } from '@/services/accountOperationsApi';
import { request } from '@/services/apiService';

vi.mock('@/services/apiService', () => ({
  request: vi.fn()
}));

const mockedRequest = vi.mocked(request);

describe('accountOperationsApi', () => {
  afterEach(() => {
    mockedRequest.mockReset();
  });

  it('uses broker account endpoints for reads without trade account fallback', async () => {
    mockedRequest.mockResolvedValue({});

    await accountOperationsApi.listAccounts();
    await accountOperationsApi.getAccountDetail('acct/1');
    await accountOperationsApi.getConfiguration('acct/1');

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/broker-accounts', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/broker-accounts/acct%2F1', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/broker-accounts/acct%2F1/configuration', {
      signal: undefined
    });
    for (const [path] of mockedRequest.mock.calls) {
      expect(path).not.toContain('/trade-accounts');
    }
  });

  it('uses broker account endpoints and encoded IDs for actions', async () => {
    mockedRequest.mockResolvedValue({});
    const reconnectPayload = { reason: 'manual reconnect' };
    const pausePayload = { paused: true, reason: 'operator pause' };
    const resumePayload = { paused: false, reason: 'operator resume' };
    const refreshPayload = { scope: 'full', force: true, reason: 'manual refresh' } as const;
    const acknowledgePayload = { note: 'reviewed' };
    const removePayload = { reason: 'remove duplicate account' };

    await accountOperationsApi.reconnectAccount('acct/1', reconnectPayload);
    await accountOperationsApi.setSyncPaused('acct/1', pausePayload);
    await accountOperationsApi.setSyncPaused('acct/1', resumePayload);
    await accountOperationsApi.refreshAccount('acct/1', refreshPayload);
    await accountOperationsApi.acknowledgeAlert('acct/1', 'alert/1', acknowledgePayload);
    await accountOperationsApi.removeAccount('acct/1', removePayload);

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/broker-accounts/acct%2F1/reconnect', {
      method: 'POST',
      body: JSON.stringify(reconnectPayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/broker-accounts/acct%2F1/sync/pause', {
      method: 'POST',
      body: JSON.stringify(pausePayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/broker-accounts/acct%2F1/sync/resume', {
      method: 'POST',
      body: JSON.stringify(resumePayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(4, '/broker-accounts/acct%2F1/refresh', {
      method: 'POST',
      body: JSON.stringify(refreshPayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(
      5,
      '/broker-accounts/acct%2F1/alerts/alert%2F1/acknowledge',
      {
        method: 'POST',
        body: JSON.stringify(acknowledgePayload),
        signal: undefined
      }
    );
    expect(mockedRequest).toHaveBeenNthCalledWith(6, '/broker-accounts/acct%2F1', {
      method: 'DELETE',
      body: JSON.stringify(removePayload),
      signal: undefined
    });
    for (const [path] of mockedRequest.mock.calls) {
      expect(path).not.toContain('/trade-accounts');
    }
  });

  it('uses broker account endpoints for configuration writes', async () => {
    mockedRequest.mockResolvedValue({});
    const policyPayload: Parameters<typeof accountOperationsApi.saveTradingPolicy>[1] = {
      expectedConfigurationVersion: 3,
      requestedPolicy: {
        allowedSides: ['long'],
        allowedAssetClasses: ['equity'],
        requireOrderConfirmation: true
      }
    };
    const allocationPayload: Parameters<typeof accountOperationsApi.saveAllocation>[1] = {
      expectedConfigurationVersion: 3,
      allocationMode: 'percent',
      notes: '',
      items: [
        {
          sleeveId: 'core',
          sleeveName: 'Core',
          strategy: { strategyName: 'quality-trend', strategyVersion: 4 },
          allocationMode: 'percent',
          targetWeightPct: 100,
          enabled: true,
          notes: ''
        }
      ]
    };

    await accountOperationsApi.saveTradingPolicy('acct/1', policyPayload);
    await accountOperationsApi.saveAllocation('acct/1', allocationPayload);

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/broker-accounts/acct%2F1/trading-policy', {
      method: 'PUT',
      body: JSON.stringify(policyPayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/broker-accounts/acct%2F1/allocation', {
      method: 'PUT',
      body: JSON.stringify(allocationPayload),
      signal: undefined
    });
  });

  it('uses broker account endpoints for onboarding discovery and create', async () => {
    mockedRequest.mockResolvedValue({});
    const payload: Parameters<typeof accountOperationsApi.onboardAccount>[0] = {
      candidateId: 'alpaca:paper:123',
      provider: 'alpaca',
      environment: 'paper',
      displayName: 'Alpaca Paper',
      readiness: 'review',
      executionPosture: 'paper',
      initialRefresh: true,
      reason: 'Create monitored paper account.'
    };

    await accountOperationsApi.listOnboardingCandidates('alpaca', 'paper');
    await accountOperationsApi.onboardAccount(payload);

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/broker-accounts/onboarding/candidates', {
      params: { provider: 'alpaca', environment: 'paper' },
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/broker-accounts/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: undefined
    });
  });

  it('uses E*TRADE provider endpoints for onboarding OAuth', async () => {
    mockedRequest.mockResolvedValue({});

    await accountOperationsApi.startETradeConnect('live');
    await accountOperationsApi.completeETradeConnect('live', 'verifier-123');

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/providers/etrade/connect/start', {
      method: 'POST',
      body: JSON.stringify({ environment: 'live' }),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/providers/etrade/connect/complete', {
      method: 'POST',
      body: JSON.stringify({ environment: 'live', verifier: 'verifier-123' }),
      signal: undefined
    });
  });

  it('uses provider session endpoints for OAuth status and redacts raw token fields', async () => {
    mockedRequest
      .mockResolvedValueOnce({
        environment: 'live',
        configured: true,
        connected: true,
        pending_connect: false,
        token_expires_at: '2026-04-21T04:00:00Z',
        last_activity_at: '2026-04-20T13:50:00Z',
        idle_renew_due: false,
        access_token: 'do-not-return'
      })
      .mockResolvedValueOnce({
        configured: true,
        connected: false,
        pending_connect: true,
        pending_connect_expires_at: '2026-04-20T14:00:00Z',
        has_access_token: false,
        has_refresh_token: true,
        refresh_token: 'do-not-return'
      })
      .mockResolvedValueOnce({
        authorize_url: 'https://client.schwab.com/oauth',
        state: 'state-123',
        state_expires_at: '2026-04-20T14:00:00Z'
      });

    const etrade = await accountOperationsApi.getETradeSession('live');
    const schwab = await accountOperationsApi.getSchwabSession();
    const start = await accountOperationsApi.startSchwabConnect();

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/providers/etrade/session', {
      params: { environment: 'live' },
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/providers/schwab/session', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/providers/schwab/connect/start', {
      method: 'POST',
      signal: undefined
    });
    expect(etrade).toMatchObject({
      provider: 'etrade',
      environment: 'live',
      configured: true,
      connected: true,
      pendingConnect: false,
      tokenExpiresAt: '2026-04-21T04:00:00Z',
      lastActivityAt: '2026-04-20T13:50:00Z'
    });
    expect(schwab).toMatchObject({
      provider: 'schwab',
      environment: 'live',
      configured: true,
      connected: false,
      pendingConnect: true,
      pendingConnectExpiresAt: '2026-04-20T14:00:00Z',
      hasRefreshToken: true
    });
    expect(etrade).not.toHaveProperty('access_token');
    expect(schwab).not.toHaveProperty('refresh_token');
    expect(start.authorize_url).toBe('https://client.schwab.com/oauth');
  });
});
