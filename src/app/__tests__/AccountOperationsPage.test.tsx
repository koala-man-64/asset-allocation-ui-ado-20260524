import { screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccountOperationsPage } from '@/features/accounts/AccountOperationsPage';
import { accountOperationsApi, accountOperationsKeys } from '@/services/accountOperationsApi';
import { DataService } from '@/services/DataService';
import { tradeDeskApi, tradeDeskKeys } from '@/services/tradeDeskApi';
import { ApiError } from '@/services/apiService';
import { renderWithProviders } from '@/test/utils';
import { toast } from 'sonner';
import type {
  TradeAccountDetailView,
  TradeAccountSummaryView,
  TradeBlotterRow
} from '@/services/tradeDeskModels';
import type {
  BrokerAccountActionResponse,
  BrokerAccountConfiguration,
  BrokerAccountDetail,
  BrokerAccountListResponse,
  BrokerAccountOnboardingCandidateListResponse,
  BrokerAccountOnboardingResponse,
  BrokerAccountSummary
} from '@/types/brokerAccounts';
import type { TradeOrder, TradePosition } from '@asset-allocation/contracts';

const ACCOUNT_POLICY_WRITE_ROLE = 'AssetAllocation.AccountPolicy.Write';

vi.mock('@/services/accountOperationsApi', () => ({
  accountOperationsApi: {
    listAccounts: vi.fn(),
    getAccountDetail: vi.fn(),
    getConfiguration: vi.fn(),
    listOnboardingCandidates: vi.fn(),
    onboardAccount: vi.fn(),
    reconnectAccount: vi.fn(),
    setSyncPaused: vi.fn(),
    refreshAccount: vi.fn(),
    acknowledgeAlert: vi.fn(),
    removeAccount: vi.fn(),
    getETradeSession: vi.fn(),
    startETradeConnect: vi.fn(),
    completeETradeConnect: vi.fn(),
    getSchwabSession: vi.fn(),
    startSchwabConnect: vi.fn(),
    saveTradingPolicy: vi.fn(),
    saveAllocation: vi.fn()
  },
  accountOperationsKeys: {
    all: () => ['account-operations'],
    list: () => ['account-operations', 'list'],
    detail: (accountId: string | null) => ['account-operations', 'detail', accountId ?? 'none'],
    configuration: (accountId: string | null) => [
      'account-operations',
      'configuration',
      accountId ?? 'none'
    ],
    oauthSession: (provider: string, environment: string) => [
      'account-operations',
      'oauth-session',
      provider,
      environment
    ],
    onboardingCandidates: (provider: string | null, environment: string | null) => [
      'account-operations',
      'onboarding-candidates',
      provider ?? 'none',
      environment ?? 'none'
    ]
  }
}));

vi.mock('@/services/DataService', () => ({
  DataService: {
    getAuthSessionStatusWithMeta: vi.fn()
  }
}));

vi.mock('@/services/tradeDeskApi', () => ({
  tradeDeskApi: {
    listAccounts: vi.fn(),
    getAccountDetail: vi.fn(),
    listPositions: vi.fn(),
    listOrders: vi.fn(),
    listHistory: vi.fn(),
    listBlotter: vi.fn()
  },
  tradeDeskKeys: {
    all: () => ['trade-desk'],
    accounts: () => ['trade-desk', 'accounts'],
    detail: (accountId: string | null) => ['trade-desk', 'detail', accountId ?? 'none'],
    positions: (accountId: string | null) => ['trade-desk', 'positions', accountId ?? 'none'],
    orders: (accountId: string | null) => ['trade-desk', 'orders', accountId ?? 'none'],
    history: (accountId: string | null) => ['trade-desk', 'history', accountId ?? 'none'],
    blotter: (accountId: string | null) => ['trade-desk', 'blotter', accountId ?? 'none']
  }
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

const disconnectedAccount: BrokerAccountSummary = {
  accountId: 'acct-schwab-1',
  broker: 'schwab',
  name: 'Schwab Core',
  accountNumberMasked: '****4421',
  baseCurrency: 'USD',
  overallStatus: 'critical',
  tradeReadiness: 'blocked',
  tradeReadinessReason: 'Broker session expired and order permissions are stale.',
  highestAlertSeverity: 'critical',
  connectionHealth: {
    overallStatus: 'critical',
    authStatus: 'expired',
    connectionState: 'reconnect_required',
    syncStatus: 'failed',
    lastCheckedAt: '2026-04-20T13:45:00Z',
    lastSuccessfulSyncAt: '2026-04-20T12:00:00Z',
    lastFailedSyncAt: '2026-04-20T13:40:00Z',
    authExpiresAt: '2026-04-20T13:30:00Z',
    staleReason: 'Broker session expired.',
    failureMessage: 'Reconnect required before trade posture can be trusted.',
    syncPaused: false
  },
  equity: 520000,
  cash: 110000,
  buyingPower: 250000,
  openPositionCount: 18,
  openOrderCount: 3,
  lastSyncedAt: '2026-04-20T12:00:00Z',
  snapshotAsOf: '2026-04-20T12:00:00Z',
  activePortfolioName: 'Macro Core',
  strategyLabel: 'Core Rotation',
  configurationVersion: 7,
  allocationSummary: {
    portfolioName: 'Macro Core',
    portfolioVersion: 4,
    allocationMode: 'percent',
    allocatableCapital: 250000,
    allocatedPercent: 100,
    allocatedNotionalBaseCcy: 250000,
    remainingPercent: 0,
    remainingNotionalBaseCcy: 0,
    sharedActivePortfolio: false,
    effectiveFrom: '2026-04-20T00:00:00Z',
    items: [
      {
        sleeveId: 'macro-core',
        sleeveName: 'Macro Core',
        strategy: {
          strategyName: 'core-rotation',
          strategyVersion: 2
        },
        allocationMode: 'percent',
        targetWeightPct: 100,
        targetNotionalBaseCcy: null,
        derivedWeightPct: 100,
        enabled: true,
        notes: 'Primary strategy allocation.'
      }
    ]
  },
  alertCount: 2
};

const warningAccount: BrokerAccountSummary = {
  accountId: 'acct-etrade-1',
  broker: 'etrade',
  name: 'E*TRADE Income',
  accountNumberMasked: '****9918',
  baseCurrency: 'USD',
  overallStatus: 'warning',
  tradeReadiness: 'review',
  tradeReadinessReason: 'Balances are stale ahead of the next rebalance window.',
  highestAlertSeverity: 'warning',
  connectionHealth: {
    overallStatus: 'warning',
    authStatus: 'expires_soon',
    connectionState: 'degraded',
    syncStatus: 'stale',
    lastCheckedAt: '2026-04-20T13:48:00Z',
    lastSuccessfulSyncAt: '2026-04-20T12:55:00Z',
    lastFailedSyncAt: null,
    authExpiresAt: '2026-04-20T18:30:00Z',
    staleReason: 'Last sync missed the freshness threshold.',
    failureMessage: null,
    syncPaused: false
  },
  equity: 310000,
  cash: 42000,
  buyingPower: 160000,
  openPositionCount: 12,
  openOrderCount: 1,
  lastSyncedAt: '2026-04-20T12:55:00Z',
  snapshotAsOf: '2026-04-20T12:55:00Z',
  activePortfolioName: 'Income Sleeve',
  strategyLabel: 'Carry Basket',
  alertCount: 1
};

const healthyAccount: BrokerAccountSummary = {
  accountId: 'acct-alpaca-1',
  broker: 'alpaca',
  name: 'Alpaca Momentum',
  accountNumberMasked: '****1104',
  baseCurrency: 'USD',
  overallStatus: 'healthy',
  tradeReadiness: 'ready',
  tradeReadinessReason: null,
  highestAlertSeverity: null,
  connectionHealth: {
    overallStatus: 'healthy',
    authStatus: 'authenticated',
    connectionState: 'connected',
    syncStatus: 'fresh',
    lastCheckedAt: '2026-04-20T13:49:00Z',
    lastSuccessfulSyncAt: '2026-04-20T13:45:00Z',
    lastFailedSyncAt: null,
    authExpiresAt: '2026-04-21T14:00:00Z',
    staleReason: null,
    failureMessage: null,
    syncPaused: false
  },
  equity: 640000,
  cash: 140000,
  buyingPower: 550000,
  openPositionCount: 25,
  openOrderCount: 4,
  lastSyncedAt: '2026-04-20T13:45:00Z',
  snapshotAsOf: '2026-04-20T13:45:00Z',
  activePortfolioName: 'Momentum Sleeve',
  strategyLabel: 'Trend Engine',
  alertCount: 0
};

const listResponse: BrokerAccountListResponse = {
  accounts: [healthyAccount, warningAccount, disconnectedAccount],
  generatedAt: '2026-04-20T13:50:00Z'
};

const onboardingCandidatesResponse: BrokerAccountOnboardingCandidateListResponse = {
  candidates: [
    {
      candidateId: 'alpaca:paper:123',
      provider: 'alpaca',
      environment: 'paper',
      suggestedAccountId: 'alpaca-paper',
      displayName: 'Alpaca Paper',
      accountNumberMasked: '***6789',
      baseCurrency: 'USD',
      state: 'available',
      stateReason: null,
      existingAccountId: null,
      allowedExecutionPostures: ['monitor_only', 'paper'],
      blockedExecutionPostureReasons: {
        live: 'Live posture requires environment=live.'
      },
      canOnboard: true
    }
  ],
  discoveryStatus: 'completed',
  message: '',
  generatedAt: '2026-04-20T13:50:00Z'
};

const kalshiOnboardingCandidatesResponse: BrokerAccountOnboardingCandidateListResponse = {
  candidates: [
    {
      candidateId: 'kalshi:paper:123',
      provider: 'kalshi',
      environment: 'paper',
      suggestedAccountId: 'kalshi-paper-subaccount-0',
      displayName: 'Kalshi Paper Subaccount 0',
      accountNumberMasked: 'GEN-0001',
      baseCurrency: 'USD',
      state: 'available',
      stateReason: null,
      existingAccountId: null,
      allowedExecutionPostures: ['monitor_only'],
      blockedExecutionPostureReasons: {
        paper:
          'Kalshi account operations v1 supports balance visibility only; paper trade execution is not supported.',
        sandbox: 'Kalshi account operations v1 supports paper and live environments.',
        live: 'Kalshi account operations v1 does not support trade execution.'
      },
      canOnboard: true
    }
  ],
  discoveryStatus: 'completed',
  message: '',
  generatedAt: '2026-04-20T13:50:00Z'
};

const etradeNotConnectedResponse: BrokerAccountOnboardingCandidateListResponse = {
  candidates: [],
  discoveryStatus: 'not_connected',
  message: 'E*TRADE live OAuth session is not connected.',
  generatedAt: '2026-04-20T13:50:00Z'
};

const etradeOnboardingCandidatesResponse: BrokerAccountOnboardingCandidateListResponse = {
  candidates: [
    {
      candidateId: 'etrade:live:123',
      provider: 'etrade',
      environment: 'live',
      suggestedAccountId: 'etrade-live-123',
      displayName: 'E*TRADE Live Account 1',
      accountNumberMasked: 'GEN-1234',
      baseCurrency: 'USD',
      state: 'available',
      stateReason: null,
      existingAccountId: null,
      allowedExecutionPostures: ['monitor_only', 'live'],
      blockedExecutionPostureReasons: {
        paper: 'Paper posture requires environment=paper.'
      },
      canOnboard: true
    }
  ],
  discoveryStatus: 'completed',
  message: '',
  generatedAt: '2026-04-20T13:51:00Z'
};

const onboardedAccount: BrokerAccountSummary = {
  accountId: 'alpaca-paper',
  broker: 'alpaca',
  name: 'Alpaca Paper',
  accountNumberMasked: '***6789',
  baseCurrency: 'USD',
  overallStatus: 'warning',
  tradeReadiness: 'review',
  tradeReadinessReason: 'Seeded through broker onboarding; refresh required.',
  highestAlertSeverity: null,
  connectionHealth: {
    overallStatus: 'warning',
    authStatus: 'authenticated',
    connectionState: 'degraded',
    syncStatus: 'never_synced',
    lastCheckedAt: '2026-04-20T13:50:00Z',
    lastSuccessfulSyncAt: null,
    lastFailedSyncAt: null,
    authExpiresAt: null,
    staleReason: 'Seeded through broker onboarding; initial refresh pending.',
    failureMessage: null,
    syncPaused: false
  },
  equity: 0,
  cash: 0,
  buyingPower: 0,
  openPositionCount: 0,
  openOrderCount: 0,
  lastSyncedAt: null,
  snapshotAsOf: '2026-04-20T13:50:00Z',
  activePortfolioName: null,
  strategyLabel: null,
  configurationVersion: null,
  allocationSummary: null,
  alertCount: 0
};

const onboardingResponse: BrokerAccountOnboardingResponse = {
  account: onboardedAccount,
  configuration: null,
  created: true,
  reenabled: false,
  refreshAction: null,
  audit: null,
  message: 'Broker account onboarded.',
  generatedAt: '2026-04-20T13:50:00Z'
};

const configurationResponse: BrokerAccountConfiguration = {
  accountId: disconnectedAccount.accountId,
  accountName: disconnectedAccount.name,
  baseCurrency: disconnectedAccount.baseCurrency,
  configurationVersion: 7,
  requestedPolicy: {
    maxOpenPositions: 20,
    maxSinglePositionExposure: {
      mode: 'pct_of_allocatable_capital',
      value: 12.5
    },
    allowedSides: ['long'],
    allowedAssetClasses: ['equity', 'option'],
    requireOrderConfirmation: true
  },
  effectivePolicy: {
    maxOpenPositions: 20,
    maxSinglePositionExposure: {
      mode: 'pct_of_allocatable_capital',
      value: 12.5
    },
    allowedSides: ['long'],
    allowedAssetClasses: ['equity'],
    requireOrderConfirmation: true
  },
  capabilities: {
    canReadBalances: true,
    canReadPositions: true,
    canReadOrders: true,
    canTrade: false,
    canReconnect: true,
    canPauseSync: true,
    canRefresh: true,
    canAcknowledgeAlerts: true,
    canReadTradingPolicy: true,
    canWriteTradingPolicy: true,
    canReadAllocation: true,
    canWriteAllocation: true,
    canReleaseTradeConfirmation: false,
    readOnlyReason: null
  },
  allocation: disconnectedAccount.allocationSummary!,
  warnings: ['Current book exceeds the tighter max-open-positions rule.'],
  updatedAt: '2026-04-20T13:58:00Z',
  updatedBy: 'desk-op',
  audit: [
    {
      auditId: 'audit-1',
      accountId: disconnectedAccount.accountId,
      category: 'trading_policy',
      outcome: 'saved',
      requestedAt: '2026-04-20T13:58:00Z',
      actor: 'desk-op',
      requestId: 'req-1',
      grantedRoles: ['AssetAllocation.AccountPolicy.Write'],
      summary: 'Updated trading policy from account operations.',
      before: {},
      after: {},
      denialReason: null
    }
  ]
};

const detailResponse: BrokerAccountDetail = {
  account: disconnectedAccount,
  capabilities: {
    canReadBalances: true,
    canReadPositions: true,
    canReadOrders: true,
    canTrade: false,
    canReconnect: true,
    canPauseSync: true,
    canRefresh: true,
    canAcknowledgeAlerts: true,
    canReadTradingPolicy: true,
    canWriteTradingPolicy: true,
    canReadAllocation: true,
    canWriteAllocation: true,
    canReleaseTradeConfirmation: false,
    readOnlyReason: null
  },
  accountType: 'margin',
  tradingBlocked: true,
  tradingBlockedReason: 'Reconnect is required before routing any orders.',
  unsettledFunds: 12000,
  dayTradeBuyingPower: 180000,
  maintenanceExcess: 45000,
  alerts: [
    {
      alertId: 'alert-1',
      accountId: disconnectedAccount.accountId,
      severity: 'critical',
      status: 'open',
      code: 'broker_session_expired',
      title: 'Broker session expired',
      message: 'Reconnect the Schwab session before the next rebalance cycle.',
      observedAt: '2026-04-20T13:40:00Z',
      acknowledgedAt: null,
      acknowledgedBy: null,
      resolvedAt: null,
      asOfDate: '2026-04-20'
    },
    {
      alertId: 'alert-2',
      accountId: disconnectedAccount.accountId,
      severity: 'warning',
      status: 'acknowledged',
      code: 'permissions_review',
      title: 'Trading permissions under review',
      message: 'Desk operator flagged the account for a quick permissions check.',
      observedAt: '2026-04-20T13:10:00Z',
      acknowledgedAt: '2026-04-20T13:20:00Z',
      acknowledgedBy: 'desk-op',
      resolvedAt: null,
      asOfDate: '2026-04-20'
    }
  ],
  syncRuns: [
    {
      runId: 'sync-1',
      accountId: disconnectedAccount.accountId,
      trigger: 'manual',
      scope: 'full',
      status: 'failed',
      requestedAt: '2026-04-20T13:35:00Z',
      startedAt: '2026-04-20T13:35:02Z',
      completedAt: '2026-04-20T13:35:15Z',
      warningCount: 0,
      rowsSynced: null,
      summary: null,
      errorMessage: 'Session refresh failed at the broker boundary.'
    }
  ],
  recentActivity: [
    {
      activityId: 'act-1',
      accountId: disconnectedAccount.accountId,
      activityType: 'reconnect',
      status: 'accepted',
      requestedAt: '2026-04-20T13:41:00Z',
      completedAt: null,
      actor: 'desk-op',
      summary: 'Reconnect request submitted from the operations board.',
      note: null,
      relatedAlertId: 'alert-1'
    }
  ],
  configuration: configurationResponse
};

const tradeCapabilities = {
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
  supportsFractionalQuantity: true,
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
};

const equityOrderDefaults = {
  optionLegs: [],
  normalizationWarnings: []
};

const equityRiskLimitDefaults = {
  allowedOptionStrategies: [],
  liveOptionSubmitAllowed: false
};

const responseNormalizationDefaults = {
  normalizationWarnings: [],
  unmappedRowCount: 0,
  quarantinedRowCount: 0
};

const withAccountNormalization = (
  account: Omit<TradeAccountSummaryView, 'normalizationWarnings' | 'quarantinedRowCount'>
): TradeAccountSummaryView =>
  ({
    ...account,
    normalizationWarnings: [],
    quarantinedRowCount: 0
  }) as TradeAccountSummaryView;

const withPositionNormalization = (
  position: Omit<TradePosition, 'normalizationWarnings' | 'quarantined'>
): TradePosition =>
  ({
    ...position,
    normalizationWarnings: [],
    quarantined: false
  }) as TradePosition;

const tradeFreshness = {
  balancesState: 'stale',
  positionsState: 'fresh',
  ordersState: 'fresh',
  balancesAsOf: '2026-04-20T12:00:00Z',
  positionsAsOf: '2026-04-20T13:45:00Z',
  ordersAsOf: '2026-04-20T13:46:00Z',
  maxAgeSeconds: 900,
  staleReason: 'Balances missed the freshness threshold.'
} as const;

const disconnectedTradeAccount: TradeAccountSummaryView = withAccountNormalization({
  accountId: disconnectedAccount.accountId,
  name: disconnectedAccount.name,
  provider: 'schwab',
  environment: 'live',
  accountNumberMasked: disconnectedAccount.accountNumberMasked,
  baseCurrency: disconnectedAccount.baseCurrency,
  readiness: 'blocked',
  readinessReason: 'Broker session expired and order permissions are stale.',
  capabilities: {
    ...tradeCapabilities,
    canSubmitLive: false,
    readOnly: true,
    unsupportedReason: 'Reconnect required before live routing.'
  },
  cash: disconnectedAccount.cash,
  buyingPower: disconnectedAccount.buyingPower,
  equity: disconnectedAccount.equity,
  openOrderCount: 3,
  positionCount: 18,
  unresolvedAlertCount: 2,
  killSwitchActive: true,
  pnl: {
    realizedPnl: 2100,
    unrealizedPnl: -5200,
    dayPnl: -1250,
    grossExposure: 410000,
    netExposure: 285000,
    asOf: '2026-04-20T13:45:00Z'
  },
  lastSyncedAt: disconnectedAccount.lastSyncedAt,
  lastTradeAt: '2026-04-20T13:15:00Z',
  snapshotAsOf: disconnectedAccount.snapshotAsOf,
  freshness: tradeFreshness,
  policyVersion: 7,
  projectedTradingPolicy: null,
  confirmationRequired: true
});

const warningTradeAccount: TradeAccountSummaryView = {
  ...disconnectedTradeAccount,
  accountId: warningAccount.accountId,
  name: warningAccount.name,
  provider: 'etrade',
  environment: 'paper',
  accountNumberMasked: warningAccount.accountNumberMasked,
  readiness: 'review',
  readinessReason: warningAccount.tradeReadinessReason,
  capabilities: tradeCapabilities,
  cash: warningAccount.cash,
  buyingPower: warningAccount.buyingPower,
  equity: warningAccount.equity,
  openOrderCount: 1,
  positionCount: 12,
  unresolvedAlertCount: 1,
  killSwitchActive: false,
  pnl: {
    realizedPnl: 800,
    unrealizedPnl: 1100,
    dayPnl: 200,
    grossExposure: 180000,
    netExposure: 92000,
    asOf: '2026-04-20T13:45:00Z'
  },
  lastSyncedAt: warningAccount.lastSyncedAt,
  lastTradeAt: '2026-04-20T12:30:00Z',
  snapshotAsOf: warningAccount.snapshotAsOf,
  freshness: {
    ...tradeFreshness,
    balancesState: 'stale',
    positionsState: 'stale',
    ordersState: 'fresh'
  },
  confirmationRequired: false
};

const healthyTradeAccount: TradeAccountSummaryView = {
  ...disconnectedTradeAccount,
  accountId: healthyAccount.accountId,
  name: healthyAccount.name,
  provider: 'alpaca',
  environment: 'paper',
  accountNumberMasked: healthyAccount.accountNumberMasked,
  readiness: 'ready',
  readinessReason: null,
  capabilities: tradeCapabilities,
  cash: healthyAccount.cash,
  buyingPower: healthyAccount.buyingPower,
  equity: healthyAccount.equity,
  openOrderCount: 4,
  positionCount: 25,
  unresolvedAlertCount: 0,
  killSwitchActive: false,
  pnl: {
    realizedPnl: 12000,
    unrealizedPnl: 6400,
    dayPnl: 750,
    grossExposure: 500000,
    netExposure: 360000,
    asOf: '2026-04-20T13:45:00Z'
  },
  lastSyncedAt: healthyAccount.lastSyncedAt,
  lastTradeAt: '2026-04-20T13:20:00Z',
  snapshotAsOf: healthyAccount.snapshotAsOf,
  freshness: {
    ...tradeFreshness,
    balancesState: 'fresh',
    positionsState: 'fresh',
    ordersState: 'fresh',
    staleReason: null
  },
  confirmationRequired: false
};

const kalshiTradeAccount: TradeAccountSummaryView = {
  ...healthyTradeAccount,
  accountId: 'acct-kalshi-1',
  name: 'Kalshi Forecasts',
  provider: 'kalshi' as TradeAccountSummaryView['provider'],
  environment: 'live',
  accountNumberMasked: 'KLSH-01',
  readiness: 'review',
  readinessReason: 'Event-contract venue is enabled for monitoring only.',
  capabilities: {
    ...tradeCapabilities,
    canPreview: false,
    canSubmitPaper: false,
    canCancel: false,
    supportsMarketOrders: false,
    supportsLimitOrders: false,
    supportsEquities: false,
    supportsEtfs: false,
    readOnly: true,
    unsupportedReason: 'Kalshi account operations are monitoring-only.'
  },
  cash: 25000,
  buyingPower: 25000,
  equity: 25000,
  openOrderCount: 1,
  positionCount: 2,
  unresolvedAlertCount: 0,
  killSwitchActive: false,
  pnl: null,
  lastTradeAt: null,
  confirmationRequired: false
};

const tradeAccountList = {
  accounts: [healthyTradeAccount, warningTradeAccount, disconnectedTradeAccount],
  generatedAt: '2026-04-20T13:50:00Z',
  ...responseNormalizationDefaults
};

const positionRows: TradePosition[] = [
  withPositionNormalization({
    accountId: disconnectedAccount.accountId,
    symbol: 'MSFT',
    assetClass: 'equity',
    quantity: 10,
    marketValue: 4200,
    averageEntryPrice: 380,
    lastPrice: 420,
    costBasis: 3800,
    unrealizedPnl: 400,
    unrealizedPnlPercent: 10.53,
    dayPnl: 125,
    weight: 0.01,
    asOf: '2026-04-20T13:45:00Z'
  })
];

const openOrderRows: TradeOrder[] = [
  {
    ...equityOrderDefaults,
    orderId: 'order-open-1',
    accountId: disconnectedAccount.accountId,
    provider: 'schwab',
    environment: 'live',
    status: 'accepted',
    symbol: 'AAPL',
    side: 'buy',
    orderType: 'limit',
    timeInForce: 'day',
    assetClass: 'equity',
    optionLegs: [],
    clientRequestId: 'client-open-1',
    idempotencyKey: 'idem-open-1',
    correlationId: null,
    providerOrderId: 'provider-open-1',
    providerCorrelationId: null,
    quantity: 5,
    notional: null,
    limitPrice: 180,
    stopPrice: null,
    estimatedPrice: null,
    estimatedNotional: 900,
    filledQuantity: 0,
    averageFillPrice: null,
    submittedAt: '2026-04-20T13:30:00Z',
    acceptedAt: '2026-04-20T13:30:05Z',
    filledAt: null,
    cancelledAt: null,
    expiresAt: null,
    createdAt: '2026-04-20T13:30:00Z',
    updatedAt: '2026-04-20T13:30:05Z',
    statusReason: null,
    riskChecks: [],
    reconciliationRequired: false
  }
];

const historyRows: TradeOrder[] = [
  ...openOrderRows,
  {
    ...openOrderRows[0],
    orderId: 'order-filled-1',
    status: 'filled',
    symbol: 'NVDA',
    filledQuantity: 2,
    averageFillPrice: 900,
    filledAt: '2026-04-20T13:40:00Z',
    updatedAt: '2026-04-20T13:40:00Z'
  }
];

const blotterRows: TradeBlotterRow[] = [
  {
    rowId: 'blotter-1',
    accountId: disconnectedAccount.accountId,
    provider: 'schwab',
    environment: 'live',
    eventType: 'fill',
    occurredAt: '2026-04-20T13:40:00Z',
    orderId: 'order-filled-1',
    providerOrderId: 'provider-filled-1',
    clientRequestId: 'client-filled-1',
    symbol: 'NVDA',
    side: 'buy',
    status: 'filled',
    quantity: 2,
    price: 900,
    fees: 1.5,
    realizedPnl: 125,
    cashImpact: -1801.5,
    note: null
  }
];

const tradeDetailResponse: TradeAccountDetailView = {
  account: disconnectedTradeAccount,
  restrictions: ['Reconnect required before execution.'],
  riskLimits: {
    ...equityRiskLimitDefaults,
    maxOrderNotional: 50000,
    maxDailyNotional: 100000,
    maxShareQuantity: 1000,
    allowedAssetClasses: ['equity'],
    allowedOrderTypes: ['market', 'limit'],
    allowedOptionStrategies: [],
    liveTradingAllowed: false,
    liveOptionSubmitAllowed: false,
    liveTradingReason: 'Live routing is blocked while the broker session is expired.'
  },
  unresolvedAlerts: ['Broker session expired.'],
  alerts: [],
  recentAuditEvents: [
    {
      eventId: 'trade-audit-1',
      accountId: disconnectedAccount.accountId,
      provider: 'schwab',
      environment: 'live',
      eventType: 'submit',
      severity: 'warning',
      occurredAt: '2026-04-20T13:40:00Z',
      actor: 'desk-op',
      orderId: 'order-filled-1',
      providerOrderId: 'provider-filled-1',
      clientRequestId: 'client-filled-1',
      idempotencyKey: 'idem-filled-1',
      previewId: null,
      confirmationTokenId: null,
      requestId: 'req-trade-1',
      statusBefore: 'accepted',
      statusAfter: 'filled',
      summary: 'Live trade filled under supervisory review.',
      sanitizedError: null,
      denialReason: null,
      grantedRoles: ['AssetAllocation.Trade.Read'],
      details: {}
    }
  ]
};

const cloneJson = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function cloneConfiguration(
  overrides: Partial<BrokerAccountConfiguration> = {}
): BrokerAccountConfiguration {
  return {
    ...cloneJson(configurationResponse),
    ...overrides
  };
}

function detailWithConfiguration(configuration: BrokerAccountConfiguration): BrokerAccountDetail {
  return {
    ...cloneJson(detailResponse),
    capabilities: configuration.capabilities,
    configuration
  };
}

function mockLoadedConfiguration(configuration: BrokerAccountConfiguration): void {
  vi.mocked(accountOperationsApi.getAccountDetail).mockResolvedValue(
    detailWithConfiguration(configuration)
  );
  vi.mocked(accountOperationsApi.getConfiguration).mockResolvedValue(configuration);
}

function buildActionResponse(
  action: BrokerAccountActionResponse['action']
): BrokerAccountActionResponse {
  return {
    actionId: `${action}-1`,
    accountId: disconnectedAccount.accountId,
    action,
    status: 'accepted',
    requestedAt: '2026-04-20T13:55:00Z',
    message: null,
    resultingConnectionHealth: disconnectedAccount.connectionHealth,
    tradeReadiness: disconnectedAccount.tradeReadiness,
    syncPaused: false
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

function authSessionWithRoles(grantedRoles: string[]) {
  return {
    data: {
      authMode: 'oidc',
      subject: 'desk-op',
      displayName: 'Desk Operator',
      username: 'desk@example.com',
      requiredRoles: ['AssetAllocation.Access'],
      grantedRoles
    },
    meta: {
      requestId: 'session-req-1',
      status: 200,
      durationMs: 12,
      url: '/api/auth/session'
    }
  };
}

describe('AccountOperationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(DataService.getAuthSessionStatusWithMeta).mockResolvedValue(
      authSessionWithRoles([ACCOUNT_POLICY_WRITE_ROLE])
    );
    vi.mocked(accountOperationsApi.listAccounts).mockResolvedValue(listResponse);
    vi.mocked(accountOperationsApi.getAccountDetail).mockResolvedValue(detailResponse);
    vi.mocked(accountOperationsApi.getConfiguration).mockResolvedValue(configurationResponse);
    vi.mocked(accountOperationsApi.listOnboardingCandidates).mockResolvedValue(
      onboardingCandidatesResponse
    );
    vi.mocked(accountOperationsApi.onboardAccount).mockResolvedValue(onboardingResponse);
    vi.mocked(accountOperationsApi.refreshAccount).mockResolvedValue(
      buildActionResponse('refresh')
    );
    vi.mocked(accountOperationsApi.reconnectAccount).mockResolvedValue(
      buildActionResponse('reconnect')
    );
    vi.mocked(accountOperationsApi.setSyncPaused).mockResolvedValue(
      buildActionResponse('pause_sync')
    );
    vi.mocked(accountOperationsApi.acknowledgeAlert).mockResolvedValue(
      buildActionResponse('acknowledge_alert')
    );
    vi.mocked(accountOperationsApi.removeAccount).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      removed: true,
      message: 'Broker account removed.',
      generatedAt: '2026-04-20T13:55:00Z'
    });
    vi.mocked(accountOperationsApi.getETradeSession).mockImplementation(async (environment) => ({
      provider: 'etrade',
      environment,
      configured: true,
      connected: environment === 'live',
      pendingConnect: false,
      tokenExpiresAt: environment === 'live' ? '2026-04-21T04:00:00Z' : null,
      pendingConnectExpiresAt: null,
      lastActivityAt: environment === 'live' ? '2026-04-20T13:50:00Z' : null,
      idleRenewDue: false,
      nearExpiry: false
    }));
    vi.mocked(accountOperationsApi.startETradeConnect).mockResolvedValue({
      environment: 'live',
      authorize_url: 'https://us.etrade.com/e/t/etws/authorize?key=test-key&token=request-token',
      callback_confirmed: true,
      callback_url: 'https://api.example.com/api/providers/etrade/connect/callback',
      request_token_expires_at: '2026-04-20T13:55:00Z'
    });
    vi.mocked(accountOperationsApi.completeETradeConnect).mockResolvedValue({
      environment: 'live',
      connected: true,
      expires_at: '2026-04-21T04:00:00Z',
      last_activity_at: '2026-04-20T13:51:00Z'
    });
    vi.mocked(accountOperationsApi.getSchwabSession).mockResolvedValue({
      provider: 'schwab',
      environment: 'live',
      configured: true,
      connected: false,
      pendingConnect: false,
      pendingConnectExpiresAt: null,
      tokenExpiresAt: null,
      connectedAt: null,
      refreshedAt: null,
      hasAccessToken: false,
      hasRefreshToken: false
    });
    vi.mocked(accountOperationsApi.startSchwabConnect).mockResolvedValue({
      authorize_url: 'https://client.schwab.com/oauth/authorize?client_id=test-client',
      state: 'state-123',
      state_expires_at: '2026-04-20T14:00:00Z',
      callback_url: 'https://api.example.com/api/providers/schwab/connect/callback'
    });
    vi.mocked(accountOperationsApi.saveTradingPolicy).mockResolvedValue(configurationResponse);
    vi.mocked(accountOperationsApi.saveAllocation).mockResolvedValue(configurationResponse);
    vi.mocked(tradeDeskApi.listAccounts).mockResolvedValue(tradeAccountList);
    vi.mocked(tradeDeskApi.getAccountDetail).mockResolvedValue(tradeDetailResponse);
    vi.mocked(tradeDeskApi.listPositions).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      positions: positionRows,
      generatedAt: '2026-04-20T13:50:00Z',
      freshness: tradeFreshness,
      ...responseNormalizationDefaults
    });
    vi.mocked(tradeDeskApi.listOrders).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      orders: openOrderRows,
      generatedAt: '2026-04-20T13:50:00Z',
      ...responseNormalizationDefaults
    });
    vi.mocked(tradeDeskApi.listHistory).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      orders: historyRows,
      generatedAt: '2026-04-20T13:50:00Z',
      ...responseNormalizationDefaults
    });
    vi.mocked(tradeDeskApi.listBlotter).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      rows: blotterRows,
      generatedAt: '2026-04-20T13:50:00Z'
    });
  });

  it('renders provider-scoped OAuth status cards above the account board', async () => {
    renderWithProviders(<AccountOperationsPage />);

    const panel = await screen.findByTestId('broker-oauth-status-panel');
    expect(
      within(panel).getByRole('heading', { name: /broker oauth status/i })
    ).toBeInTheDocument();

    const etradeSandbox = await screen.findByTestId('broker-oauth-card-etrade-sandbox');
    const etradeLive = await screen.findByTestId('broker-oauth-card-etrade-live');
    const schwabLive = await screen.findByTestId('broker-oauth-card-schwab-live');

    expect(within(etradeSandbox).getByText('E*TRADE sandbox')).toBeInTheDocument();
    expect(within(etradeSandbox).getByText(/needs authorization/i)).toBeInTheDocument();
    expect(within(etradeLive).getByText('E*TRADE live')).toBeInTheDocument();
    expect(within(etradeLive).getAllByText(/connected/i).length).toBeGreaterThan(0);
    expect(within(schwabLive).getByText('Schwab live')).toBeInTheDocument();
    expect(within(schwabLive).getByText(/needs authorization/i)).toBeInTheDocument();
    expect(within(schwabLive).getByText('1')).toBeInTheDocument();

    expect(accountOperationsApi.getETradeSession).toHaveBeenCalledWith(
      'sandbox',
      expect.any(AbortSignal)
    );
    expect(accountOperationsApi.getETradeSession).toHaveBeenCalledWith(
      'live',
      expect.any(AbortSignal)
    );
    expect(accountOperationsApi.getSchwabSession).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('starts OAuth authorization from the provider status cards', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      const user = userEvent.setup();
      renderWithProviders(<AccountOperationsPage />);

      const etradeLive = await screen.findByTestId('broker-oauth-card-etrade-live');
      await user.click(within(etradeLive).getByRole('button', { name: /renew authorization/i }));

      await waitFor(() => {
        expect(accountOperationsApi.startETradeConnect).toHaveBeenCalledWith('live');
      });
      expect(openSpy).toHaveBeenCalledWith(
        'https://us.etrade.com/e/t/etws/authorize?key=test-key&token=request-token',
        '_blank',
        'noopener,noreferrer'
      );

      const schwabLive = await screen.findByTestId('broker-oauth-card-schwab-live');
      await user.click(within(schwabLive).getByRole('button', { name: /start authorization/i }));

      await waitFor(() => {
        expect(accountOperationsApi.startSchwabConnect).toHaveBeenCalled();
      });
      expect(openSpy).toHaveBeenLastCalledWith(
        'https://client.schwab.com/oauth/authorize?client_id=test-client',
        '_blank',
        'noopener,noreferrer'
      );
    } finally {
      openSpy.mockRestore();
    }
  });

  it('completes the E*TRADE verifier fallback from the provider status card', async () => {
    vi.mocked(accountOperationsApi.getETradeSession).mockImplementation(async (environment) => ({
      provider: 'etrade',
      environment,
      configured: true,
      connected: false,
      pendingConnect: environment === 'live',
      pendingConnectExpiresAt: environment === 'live' ? '2026-04-20T13:55:00Z' : null,
      tokenExpiresAt: null,
      lastActivityAt: null,
      idleRenewDue: false,
      nearExpiry: false
    }));

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    const etradeLive = await screen.findByTestId('broker-oauth-card-etrade-live');
    await user.type(within(etradeLive).getByLabelText(/E\*TRADE live verifier/i), 'verifier-456');
    await user.click(
      within(etradeLive).getByRole('button', { name: /complete E\*TRADE live OAuth/i })
    );

    await waitFor(() => {
      expect(accountOperationsApi.completeETradeConnect).toHaveBeenCalledWith(
        'live',
        'verifier-456'
      );
    });
    expect(screen.queryByText(/request-token|access-token|refresh-token/i)).not.toBeInTheDocument();
  });

  it('shows safe OAuth status errors without rendering token-like material', async () => {
    vi.mocked(accountOperationsApi.getETradeSession).mockImplementation(async (environment) => {
      if (environment === 'sandbox') {
        throw new ApiError(503, 'API Error: 503 - raw-secret-token');
      }
      throw new ApiError(403, 'API Error: 403 - raw-secret-token');
    });
    vi.mocked(accountOperationsApi.getSchwabSession).mockResolvedValue({
      provider: 'schwab',
      environment: 'live',
      configured: true,
      connected: false,
      pendingConnect: false,
      pendingConnectExpiresAt: null,
      tokenExpiresAt: null,
      connectedAt: null,
      refreshedAt: null,
      hasAccessToken: false,
      hasRefreshToken: false,
      access_token: 'raw-secret-token'
    } as never);

    renderWithProviders(<AccountOperationsPage />);

    const etradeSandbox = await screen.findByTestId('broker-oauth-card-etrade-sandbox');
    const etradeLive = await screen.findByTestId('broker-oauth-card-etrade-live');

    expect(within(etradeSandbox).getByText(/unconfigured/i)).toBeInTheDocument();
    expect(within(etradeLive).getByText(/role denied/i)).toBeInTheDocument();
    expect(screen.queryByText(/raw-secret-token/i)).not.toBeInTheDocument();
  });

  it('renders normalized board summary metrics and sorts the board by exception priority', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Account Operations' })
    ).toBeInTheDocument();
    const summary = await screen.findByTestId('account-summary-panel');
    expect(within(summary).getByText('Visible Accounts')).toBeInTheDocument();
    expect(within(summary).getByText('3/3')).toBeInTheDocument();
    expect(within(summary).getByText(/3 configured \| 0 trade-only/i)).toBeInTheDocument();
    expect(within(summary).getAllByText('Trade Ready').length).toBeGreaterThan(0);
    expect(within(summary).getAllByText('1').length).toBeGreaterThan(0);
    expect(within(summary).getByText('Needs Action')).toBeInTheDocument();
    expect(within(summary).getAllByText('2').length).toBeGreaterThan(0);
    expect(within(summary).getByText('$960,000')).toBeInTheDocument();
    expect(within(summary).getByText('Net Exposure')).toBeInTheDocument();
    expect(within(summary).getByText('$737,000')).toBeInTheDocument();
    expect(within(summary).getByText(/Gross \$1,090,000 across 3 accounts/i)).toBeInTheDocument();
    expect(within(summary).getByText('Sync Health')).toBeInTheDocument();
    expect(within(summary).getByText('1/3')).toBeInTheDocument();

    const cardIds = Array.from(
      document.querySelectorAll<HTMLElement>('[data-testid^="account-card-"]')
    ).map((element) => element.dataset.testid);

    expect(cardIds).toEqual([
      'account-card-acct-schwab-1',
      'account-card-acct-etrade-1',
      'account-card-acct-alpaca-1'
    ]);

    await user.type(screen.getByLabelText('Account search'), 'alpaca');

    await waitFor(() => {
      const filteredSummary = screen.getByTestId('account-summary-panel');
      expect(within(filteredSummary).getByText('1/3')).toBeInTheDocument();
      expect(within(filteredSummary).getByText('$550,000')).toBeInTheDocument();
      expect(within(filteredSummary).getByText('$360,000')).toBeInTheDocument();
      expect(within(filteredSummary).getByText(/Visible filtered accounts/i)).toBeInTheDocument();
    });
  });

  it('renders board-header search and scope controls that filter the account queue', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Account search')).toBeInTheDocument();
    expect(screen.getByLabelText('Broker filter')).toBeInTheDocument();
    expect(screen.getByLabelText('Status filter')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Account scope' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Account search'), 'alpaca');

    await waitFor(() => {
      expect(screen.getByTestId('account-card-acct-alpaca-1')).toBeInTheDocument();
      expect(screen.queryByTestId('account-card-acct-schwab-1')).not.toBeInTheDocument();
      expect(screen.queryByTestId('account-card-acct-etrade-1')).not.toBeInTheDocument();
    });
  });

  it('opens the account dossier and renders the detail tabs including configuration', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);

    expect(await screen.findByRole('heading', { name: /schwab core/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(accountOperationsApi.getAccountDetail).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        expect.anything()
      );
    });

    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Connectivity' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Risk' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Monitoring' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Activity' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Configuration' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Connectivity' }));
    expect(await screen.findByText(/capability flags/i)).toBeInTheDocument();
    expect(screen.getByText('Read Balances')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Risk' }));
    expect(
      await screen.findByText(/reconnect the schwab session before the next rebalance cycle/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Activity' }));
    expect(await screen.findByText(/reconnect request submitted/i)).toBeInTheDocument();
  });

  it('renders account-scoped monitoring with positions, orders, history, blotter, freshness, and links', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    expect(await screen.findByText(/positions, orders, fills, p&l/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open in trade desk/i })).toHaveAttribute(
      'href',
      '/trade-desk?accountId=acct-schwab-1'
    );
    expect(screen.getByRole('link', { name: /open in trade monitor/i })).toHaveAttribute(
      'href',
      '/trade-monitor?accountId=acct-schwab-1'
    );
    expect(screen.getByText(/balances feed/i)).toBeInTheDocument();
    expect(screen.getByText(/trade risk controls/i)).toBeInTheDocument();
    const positionsTable = screen.getByRole('table');
    expect(
      within(positionsTable).getByRole('columnheader', { name: 'Symbol' })
    ).toBeInTheDocument();
    expect(
      within(positionsTable).getByRole('columnheader', { name: 'Quantity' })
    ).toBeInTheDocument();
    expect(within(positionsTable).getByRole('columnheader', { name: 'Value' })).toBeInTheDocument();
    expect(
      within(positionsTable).getByRole('columnheader', { name: 'Exposure' })
    ).toBeInTheDocument();
    expect(
      within(positionsTable).getByRole('columnheader', { name: 'Broker Source' })
    ).toBeInTheDocument();
    expect(within(positionsTable).getByText('MSFT')).toBeInTheDocument();
    expect(within(positionsTable).getByText('10')).toBeInTheDocument();
    expect(within(positionsTable).getByText('$4,200')).toBeInTheDocument();
    expect(within(positionsTable).getByText('1.00%')).toBeInTheDocument();
    expect(within(positionsTable).getByText('Schwab / Live')).toBeInTheDocument();
    expect(within(positionsTable).getByText('Schwab Core')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Open Orders' }));
    expect(await screen.findByText('AAPL')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'History' }));
    expect(await screen.findByText('NVDA')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Blotter/Fills' }));
    expect(await screen.findByText(/cash impact/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Trade Activity' }));
    expect(
      await screen.findByText(/live trade filled under supervisory review/i)
    ).toBeInTheDocument();
  });

  it('shows a truthful loading state while account positions are pending', async () => {
    const user = userEvent.setup();
    vi.mocked(tradeDeskApi.listPositions).mockImplementation(() => new Promise(() => {}));

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    expect(await screen.findByText(/loading positions/i)).toBeInTheDocument();
  });

  it('shows a truthful empty state when account positions are empty', async () => {
    const user = userEvent.setup();
    vi.mocked(tradeDeskApi.listPositions).mockResolvedValue({
      accountId: disconnectedAccount.accountId,
      positions: [],
      generatedAt: '2026-04-20T13:50:00Z',
      freshness: tradeFreshness,
      ...responseNormalizationDefaults
    });

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    expect(await screen.findByText('No Positions')).toBeInTheDocument();
    expect(screen.getByText(/no position rows in the current trade snapshot/i)).toBeInTheDocument();
  });

  it('shows a truthful error state when account positions fail to load', async () => {
    const user = userEvent.setup();
    vi.mocked(tradeDeskApi.listPositions).mockRejectedValue(new Error('positions API offline'));

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    expect(await screen.findByText('Positions Unavailable')).toBeInTheDocument();
    expect(screen.getByText('positions API offline')).toBeInTheDocument();
  });

  it('loads and saves account configuration from the configuration tab', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(screen.getByRole('tab', { name: 'Configuration' }));

    expect(await screen.findByText(/execution guardrails/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(accountOperationsApi.getConfiguration).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        expect.anything()
      );
    });

    const maxOpenPositionsInput = screen.getByLabelText(/max open positions/i);
    await user.clear(maxOpenPositionsInput);
    await user.type(maxOpenPositionsInput, '24');

    await user.click(screen.getByRole('button', { name: /save trading policy/i }));

    await waitFor(() => {
      expect(accountOperationsApi.saveTradingPolicy).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        expect.objectContaining({
          expectedConfigurationVersion: configurationResponse.configurationVersion,
          requestedPolicy: expect.objectContaining({
            maxOpenPositions: 24
          })
        })
      );
    });
  });

  it('validates trading policy inputs before saving', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(screen.getByRole('tab', { name: 'Configuration' }));

    await user.click(await screen.findByRole('button', { name: 'long' }));
    expect(screen.getByText(/select at least one allowed side/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save trading policy/i }));

    expect(
      screen.getByText(/resolve the inline validation errors before saving/i)
    ).toBeInTheDocument();
    expect(accountOperationsApi.saveTradingPolicy).not.toHaveBeenCalled();
  });

  it('disables trading policy controls when policy writes are not allowed', async () => {
    const readOnlyConfiguration = cloneConfiguration({
      capabilities: {
        ...configurationResponse.capabilities,
        canWriteTradingPolicy: false,
        readOnlyReason: 'Broker account is read-only during permissions review.'
      }
    });
    mockLoadedConfiguration(readOnlyConfiguration);

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(screen.getByRole('tab', { name: 'Configuration' }));

    expect(await screen.findByText(/broker account is read-only/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/max open positions/i)).toBeDisabled();
    expect(screen.getByLabelText(/max single-position exposure/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'long' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'option' })).toBeDisabled();
  });

  it('blocks retry after a stale trading policy save until the draft is discarded', async () => {
    vi.mocked(accountOperationsApi.saveTradingPolicy).mockRejectedValueOnce(
      new ApiError(409, 'Configuration version conflict')
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(screen.getByRole('tab', { name: 'Configuration' }));

    const maxOpenPositionsInput = await screen.findByLabelText(/max open positions/i);
    await user.clear(maxOpenPositionsInput);
    await user.type(maxOpenPositionsInput, '24');
    await user.click(screen.getByRole('button', { name: /save trading policy/i }));

    expect(await screen.findByText(/configuration changed on the server/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save trading policy/i })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /discard changes/i }));
    expect(screen.getByRole('button', { name: /no changes/i })).toBeDisabled();
  });

  it('saves policy before allocation and passes the returned version to allocation', async () => {
    const savedPolicyConfiguration = cloneConfiguration({
      configurationVersion: 8,
      requestedPolicy: {
        ...configurationResponse.requestedPolicy,
        maxOpenPositions: 24
      },
      effectivePolicy: {
        ...configurationResponse.effectivePolicy,
        maxOpenPositions: 24
      }
    });
    const savedAllocationConfiguration = cloneConfiguration({
      configurationVersion: 9
    });
    vi.mocked(accountOperationsApi.saveTradingPolicy).mockResolvedValueOnce(
      savedPolicyConfiguration
    );
    vi.mocked(accountOperationsApi.saveAllocation).mockResolvedValueOnce(
      savedAllocationConfiguration
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(screen.getByRole('tab', { name: 'Configuration' }));

    const maxOpenPositionsInput = await screen.findByLabelText(/max open positions/i);
    await user.clear(maxOpenPositionsInput);
    await user.type(maxOpenPositionsInput, '24');
    await user.type(screen.getByLabelText(/allocation notes/i), 'rebalance review');

    await user.click(screen.getByRole('button', { name: /save configuration/i }));

    await waitFor(() => {
      expect(accountOperationsApi.saveTradingPolicy).toHaveBeenCalled();
      expect(accountOperationsApi.saveAllocation).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        expect.objectContaining({
          expectedConfigurationVersion: 8,
          notes: 'rebalance review'
        })
      );
    });
    expect(
      vi.mocked(accountOperationsApi.saveTradingPolicy).mock.invocationCallOrder[0]
    ).toBeLessThan(vi.mocked(accountOperationsApi.saveAllocation).mock.invocationCallOrder[0]);
  });

  it('requires an operator reason before queueing refresh and carries scope in the payload', async () => {
    const user = userEvent.setup();
    const deferred = createDeferred<BrokerAccountActionResponse>();
    vi.mocked(accountOperationsApi.refreshAccount).mockReturnValueOnce(deferred.promise);

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    const refreshButton = screen.getAllByRole('button', { name: /refresh now/i })[0];
    await waitFor(() => {
      expect(refreshButton).not.toBeDisabled();
    });
    await user.click(refreshButton);

    const submitButton = await screen.findByRole('button', { name: /queue refresh/i });
    expect(submitButton).toBeDisabled();

    await user.click(
      screen.getByRole('button', { name: /refresh requested before rebalance review/i })
    );
    expect(submitButton).not.toBeDisabled();
    await user.click(submitButton);

    await waitFor(() => {
      expect(accountOperationsApi.refreshAccount).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        expect.objectContaining({
          scope: 'full',
          force: true,
          reason: 'Refresh requested before rebalance review.'
        })
      );
      expect(submitButton).toBeDisabled();
    });
    const busyRemoveButton = within(
      screen.getByTestId(`account-card-${disconnectedAccount.accountId}`)
    ).getByRole('button', { name: /remove account/i, hidden: true });
    expect(busyRemoveButton).toBeDisabled();
    expect(busyRemoveButton).toHaveAttribute(
      'title',
      'Another account operation is still processing.'
    );

    deferred.resolve(buildActionResponse('refresh'));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Refresh queued.');
    });
  });

  it('disables board actions when prefetched capabilities deny the operation', async () => {
    vi.mocked(accountOperationsApi.getAccountDetail).mockResolvedValue({
      ...detailResponse,
      capabilities: {
        ...detailResponse.capabilities,
        canRefresh: false
      }
    });

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    const refreshButton = screen.getAllByRole('button', { name: /refresh now/i })[0];

    await waitFor(() => {
      expect(refreshButton).toBeDisabled();
      expect(refreshButton).toHaveAttribute('title', 'Refresh is not supported for this account.');
    });
  });

  it('shows truthful loading before rendering summary metrics', async () => {
    const deferred = createDeferred<BrokerAccountListResponse>();
    vi.mocked(accountOperationsApi.listAccounts).mockReturnValue(deferred.promise);

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/loading account operations board/i)).toBeInTheDocument();
    expect(screen.queryByTestId('account-summary-panel')).not.toBeInTheDocument();

    deferred.resolve(listResponse);

    expect(await screen.findByTestId('account-summary-panel')).toBeInTheDocument();
    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
  });

  it('removes a configured account after typed confirmation and an operator reason', async () => {
    const removeQueriesSpy = vi.spyOn(QueryClient.prototype, 'removeQueries');
    const invalidateQueriesSpy = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    vi.mocked(accountOperationsApi.listAccounts)
      .mockResolvedValueOnce(listResponse)
      .mockResolvedValue({
        accounts: [warningAccount, healthyAccount],
        generatedAt: '2026-04-20T13:56:00Z'
      });
    vi.mocked(tradeDeskApi.listAccounts)
      .mockResolvedValueOnce(tradeAccountList)
      .mockResolvedValue({
        accounts: [warningTradeAccount, healthyTradeAccount],
        generatedAt: '2026-04-20T13:56:00Z'
      });

    try {
      const user = userEvent.setup();
      renderWithProviders(<AccountOperationsPage />);

      expect(await screen.findByText(/account board/i)).toBeInTheDocument();
      const removeButton = within(
        screen.getByTestId(`account-card-${disconnectedAccount.accountId}`)
      ).getByRole('button', { name: /remove account/i });
      await waitFor(() => {
        expect(removeButton).not.toBeDisabled();
      });
      await user.click(removeButton);

      const dialog = await screen.findByRole('dialog', { name: /remove schwab core/i });
      const submitButton = within(dialog).getByRole('button', { name: /^remove account$/i });
      expect(submitButton).toBeDisabled();

      await user.click(
        within(dialog).getByRole('button', {
          name: /remove duplicate account configuration after review/i
        })
      );
      expect(submitButton).toBeDisabled();

      await user.type(
        within(dialog).getByLabelText(/type schwab core to confirm/i),
        `${disconnectedAccount.name}x`
      );
      expect(submitButton).toBeDisabled();
      await user.clear(within(dialog).getByLabelText(/type schwab core to confirm/i));

      await user.type(
        within(dialog).getByLabelText(/type schwab core to confirm/i),
        disconnectedAccount.name
      );
      await user.click(submitButton);

      await waitFor(() => {
        expect(accountOperationsApi.removeAccount).toHaveBeenCalledWith(
          disconnectedAccount.accountId,
          {
            reason: 'Remove duplicate account configuration after review.'
          }
        );
      });
      expect(toast.success).toHaveBeenCalledWith('Account removed.');

      await waitFor(() => {
        expect(screen.queryByTestId('account-card-acct-schwab-1')).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(accountOperationsApi.listAccounts).toHaveBeenCalledTimes(2);
        expect(tradeDeskApi.listAccounts).toHaveBeenCalledTimes(2);
      });

      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: accountOperationsKeys.detail(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: accountOperationsKeys.configuration(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.detail(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.positions(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.orders(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.history(disconnectedAccount.accountId),
        exact: true
      });
      expect(removeQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.blotter(disconnectedAccount.accountId),
        exact: true
      });
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: accountOperationsKeys.list()
      });
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: tradeDeskKeys.accounts()
      });
    } finally {
      removeQueriesSpy.mockRestore();
      invalidateQueriesSpy.mockRestore();
    }
  });

  it('cancels account removal from the dossier without submitting and resets dialog inputs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);

    const dossier = await screen.findByRole('dialog', { name: /schwab core/i });
    const dossierRemoveButton = within(dossier).getByRole('button', {
      name: /remove account/i
    });
    await waitFor(() => {
      expect(dossierRemoveButton).not.toBeDisabled();
    });

    await user.click(dossierRemoveButton);
    const dialog = await screen.findByRole('dialog', { name: /remove schwab core/i });
    const reasonInput = within(dialog).getByLabelText(/operator reason/i);
    const confirmationInput = within(dialog).getByLabelText(/type schwab core to confirm/i);
    const submitButton = within(dialog).getByRole('button', { name: /^remove account$/i });

    await user.type(reasonInput, 'Remove duplicate account from the dossier.');
    await user.type(confirmationInput, disconnectedAccount.name);
    expect(submitButton).not.toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /remove schwab core/i })).not.toBeInTheDocument();
    });
    expect(accountOperationsApi.removeAccount).not.toHaveBeenCalled();

    await user.click(dossierRemoveButton);
    const reopenedDialog = await screen.findByRole('dialog', { name: /remove schwab core/i });
    expect(within(reopenedDialog).getByLabelText(/operator reason/i)).toHaveValue('');
    expect(within(reopenedDialog).getByLabelText(/type schwab core to confirm/i)).toHaveValue('');
    expect(
      within(reopenedDialog).getByRole('button', { name: /^remove account$/i })
    ).toBeDisabled();
  });

  it('removes the selected account from the dossier entry point', async () => {
    vi.mocked(accountOperationsApi.listAccounts)
      .mockResolvedValueOnce(listResponse)
      .mockResolvedValue({
        accounts: [warningAccount, healthyAccount],
        generatedAt: '2026-04-20T13:56:00Z'
      });
    vi.mocked(tradeDeskApi.listAccounts)
      .mockResolvedValueOnce(tradeAccountList)
      .mockResolvedValue({
        accounts: [warningTradeAccount, healthyTradeAccount],
        generatedAt: '2026-04-20T13:56:00Z'
      });

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(
      within(screen.getByTestId(`account-card-${disconnectedAccount.accountId}`)).getByRole(
        'button',
        { name: /open dossier/i }
      )
    );

    const dossier = await screen.findByRole('dialog', { name: /schwab core/i });
    const dossierRemoveButton = within(dossier).getByRole('button', {
      name: /remove account/i
    });
    await waitFor(() => {
      expect(dossierRemoveButton).not.toBeDisabled();
    });
    await user.click(dossierRemoveButton);

    const dialog = await screen.findByRole('dialog', { name: /remove schwab core/i });
    await user.type(
      within(dialog).getByLabelText(/operator reason/i),
      'Remove duplicate account after dossier review.'
    );
    await user.type(
      within(dialog).getByLabelText(/type schwab core to confirm/i),
      disconnectedAccount.name
    );
    await user.click(within(dialog).getByRole('button', { name: /^remove account$/i }));

    await waitFor(() => {
      expect(accountOperationsApi.removeAccount).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        {
          reason: 'Remove duplicate account after dossier review.'
        }
      );
    });
    expect(toast.success).toHaveBeenCalledWith('Account removed.');

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /remove schwab core/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: /schwab core/i })).not.toBeInTheDocument();
      expect(screen.queryByTestId('account-card-acct-schwab-1')).not.toBeInTheDocument();
    });
  });

  it('keeps account removal dialog available after failed submission and blocks controls while pending', async () => {
    const deferred =
      createDeferred<Awaited<ReturnType<typeof accountOperationsApi.removeAccount>>>();
    vi.mocked(accountOperationsApi.removeAccount).mockReturnValueOnce(deferred.promise);

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    const removeButton = within(
      screen.getByTestId(`account-card-${disconnectedAccount.accountId}`)
    ).getByRole('button', { name: /remove account/i });
    await waitFor(() => {
      expect(removeButton).not.toBeDisabled();
    });
    await user.click(removeButton);

    const dialog = await screen.findByRole('dialog', { name: /remove schwab core/i });
    const reasonInput = within(dialog).getByLabelText(/operator reason/i);
    const confirmationInput = within(dialog).getByLabelText(/type schwab core to confirm/i);

    await user.type(reasonInput, ' Manual duplicate cleanup. ');
    await user.type(confirmationInput, disconnectedAccount.name);
    await user.click(within(dialog).getByRole('button', { name: /^remove account$/i }));

    await waitFor(() => {
      expect(accountOperationsApi.removeAccount).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        {
          reason: 'Manual duplicate cleanup.'
        }
      );
    });

    expect(within(dialog).getByRole('button', { name: /removing/i })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(reasonInput).toBeDisabled();
    expect(confirmationInput).toBeDisabled();
    expect(
      within(dialog).getByRole('button', {
        name: /remove duplicate account configuration after review/i
      })
    ).toBeDisabled();

    deferred.reject(
      new ApiError(
        403,
        `API Error: 403 Forbidden [requestId=req-remove-403] - {"detail":"Missing required roles: ${ACCOUNT_POLICY_WRITE_ROLE}."}`
      )
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining(
          `Failed to remove account: ApiError: API Error: 403 Forbidden [requestId=req-remove-403] - {"detail":"Missing required roles: ${ACCOUNT_POLICY_WRITE_ROLE}."}`
        )
      );
    });

    expect(screen.getByRole('dialog', { name: /remove schwab core/i })).toBeInTheDocument();
    expect(reasonInput).toHaveValue(' Manual duplicate cleanup. ');
    expect(confirmationInput).toHaveValue(disconnectedAccount.name);
    expect(within(dialog).getByRole('button', { name: /^remove account$/i })).not.toBeDisabled();
    expect(screen.getByTestId('account-card-acct-schwab-1')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalledWith('Account removed.');
  });

  it('requires an acknowledgement note before acknowledging account alerts', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);
    await user.click(await screen.findByRole('tab', { name: 'Risk' }));

    await user.click(await screen.findByRole('button', { name: 'Acknowledge' }));
    const submitButton = await screen.findByRole('button', { name: /acknowledge alert/i });
    expect(submitButton).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /acknowledged for active desk review/i }));
    await user.click(submitButton);

    await waitFor(() => {
      expect(accountOperationsApi.acknowledgeAlert).toHaveBeenCalledWith(
        disconnectedAccount.accountId,
        'alert-1',
        {
          note: 'Acknowledged for active desk review.'
        }
      );
    });
  });

  it('shows an empty state when no accounts are configured', async () => {
    vi.mocked(accountOperationsApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });
    vi.mocked(tradeDeskApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });

    renderWithProviders(<AccountOperationsPage />);

    const summary = await screen.findByTestId('account-summary-panel');
    expect(within(summary).getAllByText('0/0').length).toBeGreaterThan(0);
    expect(within(summary).getAllByText('n/a').length).toBeGreaterThan(0);
    expect(await screen.findByText(/no configured accounts/i)).toBeInTheDocument();
  });

  it('keeps broker-derived summary visible when trade monitor data is unavailable', async () => {
    vi.mocked(tradeDeskApi.listAccounts).mockRejectedValue(new Error('trade monitor failed'));

    renderWithProviders(<AccountOperationsPage />);

    const summary = await screen.findByTestId('account-summary-panel');
    expect(within(summary).getByText('$960,000')).toBeInTheDocument();
    expect(within(summary).getByText('n/a')).toBeInTheDocument();
    expect(within(summary).getByText(/trade monitor unavailable/i)).toBeInTheDocument();
    expect(await screen.findByText(/trade monitor snapshot unavailable/i)).toBeInTheDocument();
    expect(screen.getAllByText(/monitor n\/a/i).length).toBeGreaterThan(0);
    expect(screen.getByTestId('account-card-acct-schwab-1')).toBeInTheDocument();
  });

  it('populates existing trade accounts when broker account rows are missing', async () => {
    vi.mocked(accountOperationsApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByTestId('account-card-acct-alpaca-1')).toBeInTheDocument();
    expect(screen.getByTestId('account-card-acct-etrade-1')).toBeInTheDocument();
    expect(screen.getByTestId('account-card-acct-schwab-1')).toBeInTheDocument();
    expect(screen.queryByText(/no configured accounts/i)).not.toBeInTheDocument();
    expect(accountOperationsApi.onboardAccount).not.toHaveBeenCalled();
    const summary = await screen.findByTestId('account-summary-panel');
    expect(within(summary).getByText('3/3')).toBeInTheDocument();
    expect(within(summary).getByText(/0 configured \| 3 trade-only/i)).toBeInTheDocument();
    expect(within(summary).getByText('$960,000')).toBeInTheDocument();
    expect(within(summary).getByText('$737,000')).toBeInTheDocument();

    const tradeOnlyRemoveButton = within(
      screen.getByTestId('account-card-acct-schwab-1')
    ).getByRole('button', { name: /remove account/i });
    expect(tradeOnlyRemoveButton).toBeDisabled();
    expect(tradeOnlyRemoveButton).toHaveAttribute(
      'title',
      expect.stringContaining(
        'This account is only visible from trade monitoring; no configured broker account row can be removed.'
      )
    );
    expect(accountOperationsApi.removeAccount).not.toHaveBeenCalled();
  });

  it('renders and filters Kalshi trade account rows when broker account rows are missing', async () => {
    vi.mocked(accountOperationsApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });
    vi.mocked(tradeDeskApi.listAccounts).mockResolvedValue({
      accounts: [kalshiTradeAccount],
      generatedAt: '2026-04-20T13:50:00Z'
    });

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByTestId('account-card-acct-kalshi-1')).toBeInTheDocument();
    expect(screen.getAllByText('Kalshi').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('combobox', { name: /broker filter/i }));
    await user.click(await screen.findByRole('option', { name: 'Kalshi' }));

    expect(screen.getByTestId('account-card-acct-kalshi-1')).toBeInTheDocument();
  });

  it('discovers Kalshi account candidates with the paper environment by default', async () => {
    vi.mocked(accountOperationsApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });
    vi.mocked(tradeDeskApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });
    vi.mocked(accountOperationsApi.listOnboardingCandidates).mockResolvedValueOnce(
      kalshiOnboardingCandidatesResponse
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/no configured accounts/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /add account/i })[0]);

    const dialog = await screen.findByRole('dialog', { name: /add account/i });
    await user.click(within(dialog).getByRole('combobox', { name: /provider/i }));
    await user.click(await screen.findByRole('option', { name: 'Kalshi' }));

    expect(within(dialog).getByRole('combobox', { name: /environment/i })).toHaveTextContent(
      'Paper'
    );

    await user.click(within(dialog).getByRole('button', { name: /discover accounts/i }));

    expect(await screen.findByText('Kalshi Paper Subaccount 0')).toBeInTheDocument();
    await waitFor(() => {
      expect(accountOperationsApi.listOnboardingCandidates).toHaveBeenCalledWith(
        'kalshi',
        'paper',
        expect.any(AbortSignal)
      );
    });
  });

  it('onboards a discovered broker account from the empty state and renders it on the board', async () => {
    vi.mocked(accountOperationsApi.listAccounts)
      .mockResolvedValueOnce({
        accounts: [],
        generatedAt: '2026-04-20T13:50:00Z'
      })
      .mockResolvedValue({
        accounts: [onboardedAccount],
        generatedAt: '2026-04-20T13:51:00Z'
      });
    vi.mocked(accountOperationsApi.getAccountDetail).mockResolvedValue({
      ...detailResponse,
      account: onboardedAccount,
      accountType: 'paper',
      tradingBlocked: false,
      tradingBlockedReason: null,
      alerts: [],
      syncRuns: [],
      recentActivity: []
    });
    vi.mocked(tradeDeskApi.listAccounts).mockResolvedValue({
      accounts: [],
      generatedAt: '2026-04-20T13:50:00Z'
    });

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/no configured accounts/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /add account/i })[0]);
    await user.click(await screen.findByRole('button', { name: /discover accounts/i }));

    await user.click(await screen.findByText('Alpaca Paper'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: /paper paper execution posture/i }));
    await user.click(screen.getByRole('button', { name: 'Review' }));
    await user.type(screen.getByLabelText(/operator reason/i), 'Create monitored paper account.');
    await user.click(screen.getByRole('button', { name: /onboard account/i }));

    await waitFor(() => {
      expect(accountOperationsApi.onboardAccount).toHaveBeenCalledWith(
        expect.objectContaining({
          candidateId: 'alpaca:paper:123',
          provider: 'alpaca',
          environment: 'paper',
          displayName: 'Alpaca Paper',
          readiness: 'review',
          executionPosture: 'paper',
          initialRefresh: true,
          reason: 'Create monitored paper account.'
        })
      );
    });
    expect(await screen.findByTestId('account-card-alpaca-paper')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Account onboarded.');
  });

  it('blocks add account discovery when the current session lacks account policy write', async () => {
    vi.mocked(DataService.getAuthSessionStatusWithMeta).mockResolvedValue(
      authSessionWithRoles(['AssetAllocation.AccountPolicy.Read'])
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(
      await screen.findByText(/Add Account requires AssetAllocation\.AccountPolicy\.Write/i)
    ).toBeInTheDocument();
    const addAccountButton = screen.getByRole('button', { name: /add account/i });
    expect(addAccountButton).toBeDisabled();
    const removeAccountButton = within(
      await screen.findByTestId('account-card-acct-schwab-1')
    ).getByRole('button', { name: /remove account/i });
    expect(removeAccountButton).toBeDisabled();
    expect(removeAccountButton).toHaveAttribute(
      'title',
      expect.stringContaining('Remove Account requires AssetAllocation.AccountPolicy.Write')
    );
    const summary = await screen.findByTestId('account-summary-panel');
    expect(within(summary).getByText(/writes disabled/i)).toBeInTheDocument();

    await user.click(addAccountButton);

    expect(accountOperationsApi.listOnboardingCandidates).not.toHaveBeenCalled();
  });

  it('keeps add account discovery available when the current session has account policy write', async () => {
    vi.mocked(DataService.getAuthSessionStatusWithMeta).mockResolvedValue(
      authSessionWithRoles([ACCOUNT_POLICY_WRITE_ROLE])
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    const addAccountButton = await screen.findByRole('button', { name: /add account/i });
    await waitFor(() => expect(addAccountButton).not.toBeDisabled());
    await user.click(addAccountButton);
    await user.click(await screen.findByRole('button', { name: /discover accounts/i }));

    expect(await screen.findByText('Alpaca Paper')).toBeInTheDocument();
    expect(accountOperationsApi.listOnboardingCandidates).toHaveBeenCalled();
  });

  it('shows a friendly missing-role message when discovery returns a write-role 403', async () => {
    vi.mocked(accountOperationsApi.listOnboardingCandidates).mockRejectedValueOnce(
      new ApiError(
        403,
        `API Error: 403 Forbidden [requestId=req-403] - {"detail":"Missing required roles: ${ACCOUNT_POLICY_WRITE_ROLE}."}`
      )
    );

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    await user.click(await screen.findByRole('button', { name: /add account/i }));
    await user.click(await screen.findByRole('button', { name: /discover accounts/i }));

    expect(
      await screen.findByText(/Add Account requires AssetAllocation\.AccountPolicy\.Write/i)
    ).toBeInTheDocument();
    expect(screen.getByText('req-403')).toBeInTheDocument();
    expect(screen.queryByText(/ApiError: API Error/i)).not.toBeInTheDocument();
  });

  it('starts and completes E*TRADE OAuth from missing live discovery', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      vi.mocked(accountOperationsApi.listOnboardingCandidates)
        .mockResolvedValueOnce(etradeNotConnectedResponse)
        .mockResolvedValueOnce(etradeOnboardingCandidatesResponse);

      const user = userEvent.setup();
      renderWithProviders(<AccountOperationsPage />);

      await user.click(await screen.findByRole('button', { name: /add account/i }));
      const dialog = screen.getByRole('dialog', { name: /add account/i });
      await user.click(within(dialog).getByRole('combobox', { name: /provider/i }));
      await user.click(await screen.findByRole('option', { name: 'E*TRADE' }));
      await user.click(within(dialog).getByRole('combobox', { name: /environment/i }));
      await user.click(await screen.findByRole('option', { name: 'Live' }));
      await user.click(within(dialog).getByRole('button', { name: /discover accounts/i }));

      expect(
        await screen.findByText(/E\*TRADE live OAuth session is not connected/i)
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /connect E\*TRADE live/i }));

      await waitFor(() => {
        expect(accountOperationsApi.startETradeConnect).toHaveBeenCalledWith('live');
      });
      expect(openSpy).toHaveBeenCalledWith(
        'https://us.etrade.com/e/t/etws/authorize?key=test-key&token=request-token',
        '_blank',
        'noopener,noreferrer'
      );
      expect(screen.getByRole('link', { name: /open E\*TRADE/i })).toHaveAttribute(
        'href',
        'https://us.etrade.com/e/t/etws/authorize?key=test-key&token=request-token'
      );

      await user.type(screen.getByLabelText(/verifier/i), 'verifier-123');
      await user.click(screen.getByRole('button', { name: /complete OAuth/i }));

      await waitFor(() => {
        expect(accountOperationsApi.completeETradeConnect).toHaveBeenCalledWith(
          'live',
          'verifier-123'
        );
      });
      expect(await screen.findByText('E*TRADE Live Account 1')).toBeInTheDocument();
      expect(accountOperationsApi.listOnboardingCandidates).toHaveBeenLastCalledWith(
        'etrade',
        'live',
        expect.any(AbortSignal)
      );
    } finally {
      openSpy.mockRestore();
    }
  });

  it('does not allow an already configured discovered account to be added again', async () => {
    vi.mocked(accountOperationsApi.listOnboardingCandidates).mockResolvedValue({
      ...onboardingCandidatesResponse,
      candidates: [
        {
          ...onboardingCandidatesResponse.candidates[0],
          state: 'already_configured',
          stateReason: 'Account is already configured.',
          canOnboard: false
        }
      ]
    });

    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /add account/i }));
    await user.click(await screen.findByRole('button', { name: /discover accounts/i }));

    expect(await screen.findByText(/account is already configured/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(accountOperationsApi.onboardAccount).not.toHaveBeenCalled();
  });

  it('shows blocked execution postures with explicit reasons during onboarding setup', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /add account/i }));
    await user.click(await screen.findByRole('button', { name: /discover accounts/i }));
    await user.click(await screen.findByText('Alpaca Paper'));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    const liveButton = screen.getByRole('button', {
      name: /live live posture requires environment=live/i
    });
    expect(liveButton).toBeDisabled();
    expect(liveButton).toHaveAttribute('title', 'Live posture requires environment=live.');
  });

  it('shows an unavailable panel when the account list request fails', async () => {
    vi.mocked(accountOperationsApi.listAccounts).mockRejectedValue(
      new Error('API Error: 404 - Not Found')
    );

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account operations unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/api error: 404 - not found/i)).toBeInTheDocument();
    expect(screen.queryByTestId('account-summary-panel')).not.toBeInTheDocument();
  });

  it('keeps the board visible when the selected account detail request fails', async () => {
    const user = userEvent.setup();
    vi.mocked(accountOperationsApi.getAccountDetail).mockRejectedValue(new Error('detail failed'));

    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/account board/i)).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /open dossier/i })[0]);

    expect(await screen.findByText(/account dossier unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/detail failed/i)).toBeInTheDocument();
  });

  it('renders adjacent workflow links in the desk verdict rail', async () => {
    renderWithProviders(<AccountOperationsPage />);

    expect(await screen.findByText(/exception brief/i)).toBeInTheDocument();

    const adjacentSurfaceCard = screen.getByText('Adjacent Surfaces').parentElement;
    expect(adjacentSurfaceCard).not.toBeNull();
    expect(
      within(adjacentSurfaceCard as HTMLElement).getByRole('link', { name: /portfolio workspace/i })
    ).toHaveAttribute('href', '/portfolios');
    expect(
      within(adjacentSurfaceCard as HTMLElement).getByRole('link', { name: /runtime config/i })
    ).toHaveAttribute('href', '/runtime-config');
  });
});
