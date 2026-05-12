import { request } from '@/services/apiService';
import type {
  AcknowledgeBrokerAlertRequest,
  BrokerAccountActionResponse,
  BrokerAccountAllocationUpdateRequest,
  BrokerAccountConfiguration,
  BrokerAccountDetail,
  BrokerAccountListResponse,
  BrokerAccountOnboardingCandidateListResponse,
  BrokerAccountOnboardingEnvironment,
  BrokerAccountOnboardingRequest,
  BrokerAccountOnboardingResponse,
  BrokerVendor,
  BrokerTradingPolicyUpdateRequest,
  PauseBrokerSyncRequest,
  ReconnectBrokerAccountRequest,
  RefreshBrokerAccountRequest
} from '@/types/brokerAccounts';

type ETradeConnectionEnvironment = Extract<BrokerAccountOnboardingEnvironment, 'sandbox' | 'live'>;
export type BrokerOAuthProvider = 'etrade' | 'schwab';
export type BrokerOAuthEnvironment = 'sandbox' | 'live';

export interface BrokerOAuthSessionStatus {
  provider: BrokerOAuthProvider;
  environment: BrokerOAuthEnvironment;
  configured: boolean;
  connected: boolean;
  pendingConnect: boolean;
  pendingConnectExpiresAt?: string | null;
  tokenExpiresAt?: string | null;
  connectedAt?: string | null;
  lastActivityAt?: string | null;
  renewedAt?: string | null;
  refreshedAt?: string | null;
  idleRenewDue?: boolean;
  nearExpiry?: boolean;
  timeToExpirySeconds?: number | null;
  hasAccessToken?: boolean;
  hasRefreshToken?: boolean;
}

export interface ETradeConnectStartResponse {
  environment: ETradeConnectionEnvironment;
  authorize_url: string;
  callback_confirmed: boolean;
  callback_url?: string;
  request_token_expires_at?: string | null;
}

export interface ETradeConnectCompleteResponse {
  environment: ETradeConnectionEnvironment;
  connected: boolean;
  expires_at?: string | null;
  last_activity_at?: string | null;
}

export interface SchwabConnectStartResponse {
  authorize_url: string;
  state?: string;
  state_expires_at?: string | null;
  callback_url?: string | null;
}

export interface RemoveBrokerAccountRequest {
  reason: string;
}

export interface RemoveBrokerAccountResponse {
  accountId?: string;
  removed?: boolean;
  message?: string | null;
  generatedAt?: string | null;
}

export const accountOperationsKeys = {
  all: () => ['account-operations'] as const,
  list: () => [...accountOperationsKeys.all(), 'list'] as const,
  detail: (accountId: string | null) =>
    [...accountOperationsKeys.all(), 'detail', accountId ?? 'none'] as const,
  configuration: (accountId: string | null) =>
    [...accountOperationsKeys.all(), 'configuration', accountId ?? 'none'] as const,
  oauthSession: (provider: BrokerOAuthProvider, environment: BrokerOAuthEnvironment) =>
    [...accountOperationsKeys.all(), 'oauth-session', provider, environment] as const,
  onboardingCandidates: (
    provider: BrokerVendor | null,
    environment: BrokerAccountOnboardingEnvironment | null
  ) =>
    [
      ...accountOperationsKeys.all(),
      'onboarding-candidates',
      provider ?? 'none',
      environment ?? 'none'
    ] as const
};

function stringOrNull(value: unknown): string | null {
  const text = String(value ?? '').trim();
  return text || null;
}

function optionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function optionalNumber(value: unknown): number | null | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : value === null
      ? null
      : undefined;
}

function sanitizeOAuthSessionStatus(
  provider: BrokerOAuthProvider,
  environment: BrokerOAuthEnvironment,
  payload: Record<string, unknown>
): BrokerOAuthSessionStatus {
  return {
    provider,
    environment,
    configured: Boolean(payload.configured),
    connected: Boolean(payload.connected),
    pendingConnect: Boolean(payload.pending_connect),
    pendingConnectExpiresAt: stringOrNull(payload.pending_connect_expires_at),
    tokenExpiresAt: stringOrNull(payload.token_expires_at),
    connectedAt: stringOrNull(payload.connected_at),
    lastActivityAt: stringOrNull(payload.last_activity_at),
    renewedAt: stringOrNull(payload.renewed_at),
    refreshedAt: stringOrNull(payload.refreshed_at),
    idleRenewDue: optionalBoolean(payload.idle_renew_due),
    nearExpiry: optionalBoolean(payload.near_expiry),
    timeToExpirySeconds: optionalNumber(payload.time_to_expiry_seconds),
    hasAccessToken: optionalBoolean(payload.has_access_token),
    hasRefreshToken: optionalBoolean(payload.has_refresh_token)
  };
}

export const accountOperationsApi = {
  async listAccounts(signal?: AbortSignal): Promise<BrokerAccountListResponse> {
    return request<BrokerAccountListResponse>('/broker-accounts', { signal });
  },

  async getAccountDetail(accountId: string, signal?: AbortSignal): Promise<BrokerAccountDetail> {
    return request<BrokerAccountDetail>(`/broker-accounts/${encodeURIComponent(accountId)}`, {
      signal
    });
  },

  async getConfiguration(
    accountId: string,
    signal?: AbortSignal
  ): Promise<BrokerAccountConfiguration> {
    return request<BrokerAccountConfiguration>(
      `/broker-accounts/${encodeURIComponent(accountId)}/configuration`,
      { signal }
    );
  },

  async listOnboardingCandidates(
    provider: BrokerVendor,
    environment: BrokerAccountOnboardingEnvironment,
    signal?: AbortSignal
  ): Promise<BrokerAccountOnboardingCandidateListResponse> {
    return request<BrokerAccountOnboardingCandidateListResponse>(
      '/broker-accounts/onboarding/candidates',
      {
        params: { provider, environment },
        signal
      }
    );
  },

  async onboardAccount(
    payload: BrokerAccountOnboardingRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountOnboardingResponse> {
    return request<BrokerAccountOnboardingResponse>('/broker-accounts/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  async getETradeSession(
    environment: ETradeConnectionEnvironment,
    signal?: AbortSignal
  ): Promise<BrokerOAuthSessionStatus> {
    const response = await request<Record<string, unknown>>('/providers/etrade/session', {
      params: { environment },
      signal
    });
    return sanitizeOAuthSessionStatus('etrade', environment, response);
  },

  async startETradeConnect(
    environment: ETradeConnectionEnvironment,
    signal?: AbortSignal
  ): Promise<ETradeConnectStartResponse> {
    return request<ETradeConnectStartResponse>('/providers/etrade/connect/start', {
      method: 'POST',
      body: JSON.stringify({ environment }),
      signal
    });
  },

  async completeETradeConnect(
    environment: ETradeConnectionEnvironment,
    verifier: string,
    signal?: AbortSignal
  ): Promise<ETradeConnectCompleteResponse> {
    return request<ETradeConnectCompleteResponse>('/providers/etrade/connect/complete', {
      method: 'POST',
      body: JSON.stringify({ environment, verifier }),
      signal
    });
  },

  async getSchwabSession(signal?: AbortSignal): Promise<BrokerOAuthSessionStatus> {
    const response = await request<Record<string, unknown>>('/providers/schwab/session', {
      signal
    });
    return sanitizeOAuthSessionStatus('schwab', 'live', response);
  },

  async startSchwabConnect(signal?: AbortSignal): Promise<SchwabConnectStartResponse> {
    return request<SchwabConnectStartResponse>('/providers/schwab/connect/start', {
      method: 'POST',
      signal
    });
  },

  async reconnectAccount(
    accountId: string,
    payload: ReconnectBrokerAccountRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountActionResponse> {
    return request<BrokerAccountActionResponse>(
      `/broker-accounts/${encodeURIComponent(accountId)}/reconnect`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async setSyncPaused(
    accountId: string,
    payload: PauseBrokerSyncRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountActionResponse> {
    const verb = payload.paused ? 'pause' : 'resume';
    return request<BrokerAccountActionResponse>(
      `/broker-accounts/${encodeURIComponent(accountId)}/sync/${verb}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async refreshAccount(
    accountId: string,
    payload: RefreshBrokerAccountRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountActionResponse> {
    return request<BrokerAccountActionResponse>(
      `/broker-accounts/${encodeURIComponent(accountId)}/refresh`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async acknowledgeAlert(
    accountId: string,
    alertId: string,
    payload: AcknowledgeBrokerAlertRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountActionResponse> {
    return request<BrokerAccountActionResponse>(
      `/broker-accounts/${encodeURIComponent(accountId)}/alerts/${encodeURIComponent(alertId)}/acknowledge`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async removeAccount(
    accountId: string,
    payload: RemoveBrokerAccountRequest,
    signal?: AbortSignal
  ): Promise<RemoveBrokerAccountResponse> {
    return request<RemoveBrokerAccountResponse>(
      `/broker-accounts/${encodeURIComponent(accountId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async saveTradingPolicy(
    accountId: string,
    payload: BrokerTradingPolicyUpdateRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountConfiguration> {
    return request<BrokerAccountConfiguration>(
      `/broker-accounts/${encodeURIComponent(accountId)}/trading-policy`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
        signal
      }
    );
  },

  async saveAllocation(
    accountId: string,
    payload: BrokerAccountAllocationUpdateRequest,
    signal?: AbortSignal
  ): Promise<BrokerAccountConfiguration> {
    return request<BrokerAccountConfiguration>(
      `/broker-accounts/${encodeURIComponent(accountId)}/allocation`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
        signal
      }
    );
  }
};
