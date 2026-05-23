import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithProviders } from '@/test/utils';
import { TradeDeskPage } from '@/features/trade-desk/TradeDeskPage';
import type {
  TradeOrder,
  TradeOrderPreviewResponse,
  TradePosition
} from '@asset-allocation/contracts';
import type { TradeAccountDetailView, TradeAccountSummaryView } from '@/services/tradeDeskModels';

const mocks = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  getAccountDetail: vi.fn(),
  listPositions: vi.fn(),
  listOrders: vi.fn(),
  listHistory: vi.fn(),
  listBlotter: vi.fn(),
  getOptionLadder: vi.fn(),
  previewOrder: vi.fn(),
  placeOrder: vi.fn(),
  cancelOrder: vi.fn(),
  createKey: vi.fn((prefix = 'trade-desk') => `${prefix}-key`)
}));

vi.mock('@/services/tradeDeskApi', () => ({
  createTradeDeskIdempotencyKey: mocks.createKey,
  tradeDeskApi: {
    listAccounts: mocks.listAccounts,
    getAccountDetail: mocks.getAccountDetail,
    listPositions: mocks.listPositions,
    listOrders: mocks.listOrders,
    listHistory: mocks.listHistory,
    listBlotter: mocks.listBlotter,
    previewOrder: mocks.previewOrder,
    placeOrder: mocks.placeOrder,
    cancelOrder: mocks.cancelOrder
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

vi.mock('@/services/optionStrategyApi', () => ({
  optionStrategyApi: {
    getLadder: mocks.getOptionLadder
  },
  optionStrategyKeys: {
    all: () => ['option-strategies'],
    ladder: () => ['option-strategies', 'ladder']
  }
}));

const now = '2026-04-24T15:00:00Z';

const equityCapabilityDefaults = {
  supportsOptionChains: false,
  supportsOptionGreeks: false,
  supportsOptionMultiLegOrders: false,
  supportsOptionExercise: false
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

const paperAccount: TradeAccountSummaryView = withAccountNormalization({
  accountId: 'acct-paper',
  name: 'Core Paper',
  provider: 'alpaca',
  environment: 'paper',
  accountNumberMasked: '****1234',
  baseCurrency: 'USD',
  readiness: 'ready',
  readinessReason: null,
  capabilities: {
    ...equityCapabilityDefaults,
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
    supportsFractionalQuantity: false,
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
  },
  cash: 100000,
  buyingPower: 100000,
  equity: 125000,
  openOrderCount: 1,
  positionCount: 1,
  unresolvedAlertCount: 0,
  killSwitchActive: false,
  confirmationRequired: false,
  lastSyncedAt: now,
  snapshotAsOf: now,
  freshness: {
    balancesState: 'fresh',
    positionsState: 'fresh',
    ordersState: 'fresh',
    balancesAsOf: now,
    positionsAsOf: now,
    ordersAsOf: now,
    maxAgeSeconds: 300,
    staleReason: null
  },
  pnl: {
    realizedPnl: 1200,
    unrealizedPnl: 100,
    dayPnl: 45,
    grossExposure: 21000,
    netExposure: 18000,
    asOf: now
  },
  lastTradeAt: now
});

const liveAccount: TradeAccountSummaryView = withAccountNormalization({
  accountId: 'acct-live',
  name: 'Live Alpha',
  provider: 'schwab',
  environment: 'live',
  accountNumberMasked: '****9876',
  baseCurrency: 'USD',
  readiness: 'review',
  readinessReason: 'Supervisor acknowledgement required before live execution.',
  capabilities: {
    ...equityCapabilityDefaults,
    canReadAccount: true,
    canReadPositions: true,
    canReadOrders: true,
    canReadHistory: true,
    canPreview: true,
    canSubmitPaper: false,
    canSubmitSandbox: false,
    canSubmitLive: true,
    canCancel: true,
    supportsMarketOrders: true,
    supportsLimitOrders: true,
    supportsStopOrders: true,
    supportsFractionalQuantity: false,
    supportsNotionalOrders: false,
    supportsEquities: true,
    supportsEtfs: true,
    supportsOptions: false,
    supportsOptionChains: false,
    supportsOptionGreeks: false,
    supportsOptionMultiLegOrders: false,
    supportsOptionExercise: false,
    readOnly: false,
    unsupportedReason: null
  },
  cash: 250000,
  buyingPower: 250000,
  equity: 300000,
  openOrderCount: 2,
  positionCount: 2,
  unresolvedAlertCount: 1,
  killSwitchActive: false,
  confirmationRequired: true,
  lastSyncedAt: now,
  snapshotAsOf: now,
  freshness: {
    balancesState: 'fresh',
    positionsState: 'fresh',
    ordersState: 'stale',
    balancesAsOf: now,
    positionsAsOf: now,
    ordersAsOf: now,
    maxAgeSeconds: 300,
    staleReason: 'Order feed lag is under review.'
  },
  pnl: {
    realizedPnl: 2200,
    unrealizedPnl: -140,
    dayPnl: -20,
    grossExposure: 55000,
    netExposure: 42000,
    asOf: now
  },
  lastTradeAt: now
});

const liveReadOnlyAccount: TradeAccountSummaryView = {
  ...liveAccount,
  accountId: 'acct-live-readonly',
  name: 'Live Read Only',
  readiness: 'ready',
  readinessReason: null,
  capabilities: {
    ...liveAccount.capabilities,
    canPreview: false,
    canSubmitLive: false,
    readOnly: true,
    unsupportedReason: null
  },
  unresolvedAlertCount: 0,
  confirmationRequired: false,
  lastTradeAt: null,
  normalizationWarnings: [],
  quarantinedRowCount: 0
};

const kalshiAccount: TradeAccountSummaryView = {
  ...paperAccount,
  accountId: 'acct-kalshi',
  name: 'Kalshi Forecasts',
  provider: 'kalshi' as TradeAccountSummaryView['provider'],
  environment: 'live',
  accountNumberMasked: 'KLSH-01',
  readiness: 'review',
  readinessReason: 'Event-contract venue is enabled for monitoring only.',
  capabilities: {
    ...paperAccount.capabilities,
    canPreview: false,
    canSubmitPaper: false,
    canSubmitLive: false,
    canCancel: false,
    supportsMarketOrders: false,
    supportsLimitOrders: false,
    supportsStopOrders: false,
    supportsFractionalQuantity: false,
    supportsNotionalOrders: false,
    supportsEquities: false,
    supportsEtfs: false,
    readOnly: true,
    unsupportedReason: 'Kalshi account operations are monitoring-only.'
  },
  cash: 25000,
  buyingPower: 25000,
  equity: 25000,
  openOrderCount: 1,
  positionCount: 0,
  unresolvedAlertCount: 0,
  confirmationRequired: false,
  pnl: null,
  lastTradeAt: null
};

const paperOrder: TradeOrder = {
  ...equityOrderDefaults,
  orderId: 'order-1',
  accountId: 'acct-paper',
  provider: 'alpaca',
  environment: 'paper',
  status: 'accepted',
  symbol: 'MSFT',
  side: 'buy',
  orderType: 'market',
  timeInForce: 'day',
  assetClass: 'equity',
  optionLegs: [],
  clientRequestId: 'client-1',
  idempotencyKey: 'idem-1',
  correlationId: null,
  providerOrderId: 'alpaca-paper-1',
  providerCorrelationId: null,
  quantity: 1,
  notional: null,
  limitPrice: null,
  stopPrice: null,
  estimatedPrice: null,
  estimatedNotional: null,
  filledQuantity: 0,
  averageFillPrice: null,
  submittedAt: now,
  acceptedAt: now,
  filledAt: null,
  cancelledAt: null,
  expiresAt: null,
  createdAt: now,
  updatedAt: now,
  statusReason: null,
  riskChecks: [],
  reconciliationRequired: false
};

const paperPosition: TradePosition = withPositionNormalization({
  accountId: 'acct-paper',
  symbol: 'MSFT',
  assetClass: 'equity',
  quantity: 10,
  marketValue: 1000,
  averageEntryPrice: 90,
  lastPrice: 100,
  costBasis: 900,
  unrealizedPnl: 100,
  unrealizedPnlPercent: 0.11,
  dayPnl: 5,
  weight: 0.01,
  asOf: now
});

const detailsByAccountId: Record<string, TradeAccountDetailView> = {
  'acct-paper': {
    account: paperAccount,
    restrictions: [],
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
      liveTradingReason: null
    },
    unresolvedAlerts: [],
    recentAuditEvents: [
      {
        eventId: 'audit-1',
        accountId: 'acct-paper',
        provider: 'alpaca',
        environment: 'paper',
        eventType: 'preview',
        severity: 'info',
        occurredAt: now,
        actor: 'desk@example.com',
        orderId: 'order-1',
        providerOrderId: null,
        clientRequestId: 'client-1',
        idempotencyKey: null,
        statusBefore: null,
        statusAfter: 'previewed',
        summary: 'Manual order preview generated.',
        sanitizedError: null,
        grantedRoles: [],
        details: {}
      }
    ],
    alerts: []
  },
  'acct-live': {
    account: liveAccount,
    restrictions: [],
    riskLimits: {
      ...equityRiskLimitDefaults,
      maxOrderNotional: 75000,
      maxDailyNotional: 150000,
      maxShareQuantity: 2500,
      allowedAssetClasses: ['equity'],
      allowedOrderTypes: ['market', 'limit', 'stop'],
      allowedOptionStrategies: [],
      liveTradingAllowed: true,
      liveOptionSubmitAllowed: false,
      liveTradingReason: null
    },
    unresolvedAlerts: ['Awaiting supervisor acknowledgement'],
    recentAuditEvents: [],
    alerts: [
      {
        alertId: 'alert-live-1',
        accountId: 'acct-live',
        severity: 'warning',
        status: 'open',
        code: 'SUPERVISOR_ACK',
        title: 'Awaiting supervisor acknowledgement',
        message: 'Live routing requires supervisor acknowledgement before submission.',
        blocking: true,
        observedAt: now
      }
    ]
  },
  'acct-kalshi': {
    account: kalshiAccount,
    restrictions: ['Equity order routing is not supported for Kalshi accounts.'],
    riskLimits: {
      ...equityRiskLimitDefaults,
      maxOrderNotional: 0,
      maxDailyNotional: 0,
      maxShareQuantity: 0,
      allowedAssetClasses: [],
      allowedOrderTypes: [],
      allowedOptionStrategies: [],
      liveTradingAllowed: false,
      liveOptionSubmitAllowed: false,
      liveTradingReason: 'Kalshi account operations are monitoring-only.'
    },
    unresolvedAlerts: [],
    recentAuditEvents: [],
    alerts: []
  }
};

const optionLadder = {
  templates: [
    {
      strategyId: 'covered_call',
      displayName: 'Covered Call',
      payoffFamily: 'stock_overlay_income',
      stage: 'core_research',
      approvalLevel: 1,
      minLegs: 1,
      maxLegs: 1,
      usesStockOverlay: true,
      requiresStockPosition: true,
      definedRisk: true,
      netPremiumDirection: 'credit',
      lifecycleModelRequired: false,
      support: {
        researchBacktestSupported: true,
        brokerPreviewSupported: true,
        liveSubmitSupported: false,
        blockedReason: null
      },
      summary: 'Long stock plus a short call for stock-overlay income.'
    },
    {
      strategyId: 'calendar_spread',
      displayName: 'Calendar Spread',
      payoffFamily: 'time_spread',
      stage: 'specified_blocked',
      approvalLevel: 3,
      minLegs: 2,
      maxLegs: 2,
      definedRisk: true,
      netPremiumDirection: 'debit',
      lifecycleModelRequired: true,
      support: {
        researchBacktestSupported: false,
        brokerPreviewSupported: false,
        liveSubmitSupported: false,
        blockedReason:
          'Blocked until assignment, expiry, and path-dependent lifecycle modeling is trustworthy.'
      },
      summary: 'Near-term short option plus farther-dated long option at the same strike.'
    }
  ],
  exclusions: [{ strategyId: 'live_option_submission', reason: 'Explicitly out of v1.' }]
};

function configureSuccessMocks() {
  mocks.getOptionLadder.mockResolvedValue(optionLadder);
  mocks.listAccounts.mockResolvedValue({
    accounts: [paperAccount, liveAccount],
    generatedAt: now,
    ...responseNormalizationDefaults
  });
  mocks.getAccountDetail.mockImplementation(
    async (accountId: string) => detailsByAccountId[accountId]
  );
  mocks.listPositions.mockImplementation(async (accountId: string) => ({
    accountId,
    positions: accountId === 'acct-paper' ? [paperPosition] : [],
    generatedAt: now,
    freshness: (accountId === 'acct-paper' ? paperAccount : liveAccount).freshness,
    ...responseNormalizationDefaults
  }));
  mocks.listOrders.mockImplementation(async (accountId: string) => ({
    accountId,
    orders: accountId === 'acct-paper' ? [paperOrder] : [],
    generatedAt: now,
    ...responseNormalizationDefaults
  }));
}

describe('TradeDeskPage', () => {
  afterEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.createKey.mockImplementation((prefix = 'trade-desk') => `${prefix}-key`);
    window.history.pushState({}, '', '/');
  });

  it('renders the selected account workspace and monitor handoff link', async () => {
    configureSuccessMocks();

    const user = userEvent.setup();
    renderWithProviders(<TradeDeskPage />);

    expect(await screen.findByText(/Core Paper routes through Alpaca/)).toBeInTheDocument();
    expect(screen.getByTestId('trade-desk-workflow-stepper')).toHaveTextContent('Enter Order');
    expect(screen.getByRole('combobox', { name: 'Trade account' })).toHaveTextContent('Core Paper');
    expect(screen.getByRole('link', { name: 'View in Trade Monitor' })).toHaveAttribute(
      'href',
      '/trade-desk?tab=monitor&accountId=acct-paper'
    );

    await user.click(screen.getByRole('tab', { name: 'Options Capability' }));
    expect(await screen.findByTestId('options-review-panel')).toHaveTextContent('Research Ladder');
    expect(screen.getByText('Covered Call')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Options Submit Blocked' })).toBeDisabled();
    await user.click(screen.getByRole('tab', { name: 'Open Orders' }));
    expect((await screen.findAllByText('MSFT')).length).toBeGreaterThan(0);
    expect(screen.getByText('Manual order preview generated.')).toBeInTheDocument();
  });

  it('syncs top-level tabs to the URL while preserving the order draft', async () => {
    configureSuccessMocks();
    const user = userEvent.setup();
    window.history.pushState({}, '', '/trade-desk?accountId=acct-paper');

    renderWithProviders(<TradeDeskPage />);

    await user.type(await screen.findByLabelText('Symbol'), 'msft');
    await user.click(screen.getByRole('tab', { name: 'Monitor' }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/trade-desk');
      expect(window.location.search).toContain('tab=monitor');
      expect(window.location.search).toContain('accountId=acct-paper');
    });
    expect(screen.getByText('All Accounts')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Execute' }));

    await waitFor(() => {
      expect(window.location.search).toContain('tab=execute');
    });
    expect(screen.getByLabelText('Symbol')).toHaveValue('msft');
  });

  it('renders Kalshi accounts and disables unsupported equity trade actions', async () => {
    configureSuccessMocks();
    mocks.listAccounts.mockResolvedValue({
      accounts: [kalshiAccount],
      generatedAt: now,
      ...responseNormalizationDefaults
    });
    mocks.listOrders.mockResolvedValue({
      accountId: kalshiAccount.accountId,
      orders: [
        { ...paperOrder, accountId: kalshiAccount.accountId, provider: kalshiAccount.provider }
      ],
      generatedAt: now,
      ...responseNormalizationDefaults
    });

    renderWithProviders(<TradeDeskPage />);

    expect(await screen.findByText(/Kalshi Forecasts routes through Kalshi/)).toBeInTheDocument();
    const previewButton = screen.getByRole('button', { name: 'Preview' });
    expect(previewButton).toBeDisabled();
    expect(previewButton).toHaveAttribute(
      'title',
      'Equity orders are not supported for this account.'
    );
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(mocks.previewOrder).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
  });

  it('consolidates live read-only account blockers into one guardrail', async () => {
    configureSuccessMocks();
    mocks.listAccounts.mockResolvedValue({
      accounts: [liveReadOnlyAccount],
      generatedAt: now,
      ...responseNormalizationDefaults
    });
    mocks.getAccountDetail.mockResolvedValue({
      ...detailsByAccountId['acct-live'],
      account: liveReadOnlyAccount,
      restrictions: [],
      unresolvedAlerts: [],
      alerts: [],
      riskLimits: {
        ...detailsByAccountId['acct-live'].riskLimits,
        liveTradingAllowed: false,
        liveTradingReason: null
      }
    });

    renderWithProviders(<TradeDeskPage />);

    expect(await screen.findByText(/Live Read Only routes through Schwab/)).toBeInTheDocument();
    const guardrail = screen.getByTestId('trade-execution-guardrails');
    expect(screen.getAllByText('Trading disabled')).toHaveLength(1);
    expect(guardrail).toHaveTextContent(
      'This account is read-only. Preview and live submit are unavailable.'
    );
    expect(screen.queryByText('Preview disabled')).not.toBeInTheDocument();
    expect(screen.queryByText('Live submit disabled')).not.toBeInTheDocument();
    expect(screen.queryByText('Read-only account')).not.toBeInTheDocument();
    expect(screen.queryByText('Live Execution')).not.toBeInTheDocument();

    const previewButton = screen.getByRole('button', { name: 'Preview' });
    expect(previewButton).toBeDisabled();
    expect(previewButton).toHaveAttribute('aria-describedby', 'trade-execution-guardrails-message');
    expect(document.getElementById('trade-execution-guardrails-message')).toHaveTextContent(
      'This account is read-only. Preview and live submit are unavailable.'
    );
  });

  it('previews and submits a manual paper order with idempotency keys', async () => {
    configureSuccessMocks();
    const preview: TradeOrderPreviewResponse = {
      previewId: 'preview-1',
      accountId: 'acct-paper',
      provider: 'alpaca',
      environment: 'paper',
      order: { ...paperOrder, status: 'previewed', providerOrderId: null },
      generatedAt: now,
      expiresAt: '2026-04-24T15:05:00Z',
      estimatedCost: null,
      estimatedFees: 0,
      cashAfter: null,
      buyingPowerAfter: null,
      riskChecks: [],
      warnings: [],
      blocked: false,
      blockReason: null,
      freshness: paperAccount.freshness,
      confirmationRequired: false
    };
    mocks.previewOrder.mockResolvedValue(preview);
    mocks.placeOrder.mockResolvedValue({
      order: paperOrder,
      submitted: true,
      replayed: false,
      reconciliationRequired: false,
      confirmationRequired: false,
      auditEventId: 'audit-2',
      message: 'accepted'
    });

    const user = userEvent.setup();
    renderWithProviders(<TradeDeskPage />);

    await user.type(await screen.findByLabelText('Symbol'), 'msft');
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    await waitFor(() => expect(mocks.previewOrder).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('trade-ticket-preview-panel')).toHaveTextContent('Verify Order');
    await user.click(screen.getByTestId('trade-ticket-submit'));

    await waitFor(() => expect(mocks.placeOrder).toHaveBeenCalledTimes(1));
    expect(mocks.previewOrder.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        accountId: 'acct-paper',
        symbol: 'MSFT',
        clientRequestId: 'preview-key',
        source: 'manual'
      })
    );
    expect(mocks.placeOrder.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        idempotencyKey: 'submit-key',
        clientRequestId: 'submit-client-key',
        previewId: 'preview-1',
        source: 'manual'
      })
    );
    expect(await screen.findByText('The order was accepted for execution.')).toBeInTheDocument();
    expect(await screen.findByTestId('trade-order-receipt-panel')).toHaveTextContent('order-1');
    expect(screen.getByTestId('trade-desk-workflow-stepper')).toHaveTextContent('Order Received');
  });

  it('requires warning acknowledgement before submit', async () => {
    configureSuccessMocks();
    const preview: TradeOrderPreviewResponse = {
      previewId: 'preview-2',
      accountId: 'acct-paper',
      provider: 'alpaca',
      environment: 'paper',
      order: { ...paperOrder, status: 'previewed', providerOrderId: null },
      generatedAt: now,
      expiresAt: '2026-04-24T15:05:00Z',
      estimatedCost: null,
      estimatedFees: 0,
      cashAfter: null,
      buyingPowerAfter: null,
      riskChecks: [
        {
          checkId: 'warning-1',
          code: 'PRICE_BAND_ACK',
          label: 'Price band',
          status: 'warning',
          severity: 'warning',
          blocking: false,
          message: 'The price band is within tolerance but needs operator acknowledgement.',
          metadata: { headroomPct: 0.14 }
        }
      ],
      warnings: ['Review the price-band warning before submission.'],
      blocked: false,
      blockReason: null,
      freshness: paperAccount.freshness,
      confirmationRequired: false
    };
    mocks.previewOrder.mockResolvedValue(preview);
    mocks.placeOrder.mockResolvedValue({
      order: paperOrder,
      submitted: true,
      replayed: false,
      reconciliationRequired: false,
      confirmationRequired: false,
      auditEventId: 'audit-3',
      message: 'accepted'
    });

    const user = userEvent.setup();
    renderWithProviders(<TradeDeskPage />);

    await user.type(await screen.findByLabelText('Symbol'), 'msft');
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    await waitFor(() => expect(mocks.previewOrder).toHaveBeenCalledTimes(1));

    const submitButton = screen.getByTestId('trade-ticket-submit');
    expect(submitButton).toBeDisabled();

    await user.click(screen.getByTestId('trade-ticket-risk-ack-warning-1'));
    expect(submitButton).toBeEnabled();

    await user.click(submitButton);
    await waitFor(() => expect(mocks.placeOrder).toHaveBeenCalledTimes(1));
    expect(mocks.placeOrder.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        confirmedRiskCheckIds: ['warning-1']
      })
    );
  });

  it('requires live confirmation and resets it when the draft changes', async () => {
    configureSuccessMocks();
    window.history.pushState({}, '', '/trade-desk?accountId=acct-live');
    const executableLiveDetail: TradeAccountDetailView = {
      ...detailsByAccountId['acct-live'],
      restrictions: [],
      unresolvedAlerts: [],
      alerts: []
    };
    mocks.getAccountDetail.mockImplementation(async (accountId: string) =>
      accountId === 'acct-live' ? executableLiveDetail : detailsByAccountId[accountId]
    );
    const livePreview: TradeOrderPreviewResponse = {
      previewId: 'preview-live-1',
      accountId: 'acct-live',
      provider: 'schwab',
      environment: 'live',
      order: {
        ...paperOrder,
        orderId: 'order-live-preview',
        accountId: 'acct-live',
        provider: 'schwab',
        environment: 'live',
        status: 'previewed',
        providerOrderId: null
      },
      generatedAt: now,
      expiresAt: '2026-04-24T15:05:00Z',
      estimatedCost: 100,
      estimatedFees: 0,
      cashAfter: 249900,
      buyingPowerAfter: 249900,
      riskChecks: [],
      warnings: [],
      blocked: false,
      blockReason: null,
      freshness: liveAccount.freshness,
      confirmationRequired: true
    };
    mocks.previewOrder.mockResolvedValue(livePreview);

    const user = userEvent.setup();
    renderWithProviders(<TradeDeskPage />);

    expect(await screen.findByText(/Live Alpha routes through Schwab/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Symbol'), 'msft');
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.click(screen.getByRole('button', { name: 'Preview' }));

    await waitFor(() => expect(mocks.previewOrder).toHaveBeenCalledTimes(1));
    const liveCheckbox = screen.getByTestId('trade-ticket-live-confirmation');
    const submitButton = screen.getByTestId('trade-ticket-submit');
    expect(submitButton).toBeDisabled();

    await user.click(liveCheckbox);
    expect(submitButton).toBeEnabled();

    await user.type(screen.getByLabelText('Symbol'), 'a');
    expect(screen.getByText('Run Preview')).toBeInTheDocument();
    expect(screen.queryByTestId('trade-ticket-live-confirmation')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(mocks.previewOrder).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('trade-ticket-live-confirmation')).not.toBeChecked();
  });

  it('requires explicit confirmation before cancelling a live order', async () => {
    configureSuccessMocks();
    window.history.pushState({}, '', '/trade-desk?accountId=acct-live');
    const liveOrder: TradeOrder = {
      ...paperOrder,
      orderId: 'order-live-1',
      accountId: 'acct-live',
      provider: 'schwab',
      environment: 'live',
      symbol: 'TSLA',
      side: 'sell',
      providerOrderId: 'schwab-live-1'
    };
    mocks.listOrders.mockImplementation(async (accountId: string) => ({
      accountId,
      orders: accountId === 'acct-live' ? [liveOrder] : [paperOrder],
      generatedAt: now,
      ...responseNormalizationDefaults
    }));
    mocks.cancelOrder.mockResolvedValue({
      order: { ...liveOrder, status: 'cancel_pending' },
      cancelAccepted: true,
      replayed: false,
      reconciliationRequired: false,
      auditEventId: 'audit-live-cancel',
      message: 'cancel accepted'
    });

    const user = userEvent.setup();
    renderWithProviders(<TradeDeskPage />);

    expect(await screen.findByText(/Live Alpha routes through Schwab/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText('Confirm Live Cancel')).toBeInTheDocument();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirm Cancel' }));

    await waitFor(() => expect(mocks.cancelOrder).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Cancel Requested')).toBeInTheDocument();
  });
});
