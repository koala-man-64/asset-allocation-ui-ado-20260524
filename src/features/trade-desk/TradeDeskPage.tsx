import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BadgeDollarSign,
  BarChart3,
  CheckCircle2,
  FileClock,
  RefreshCw,
  ShieldCheck,
  Ticket,
  XCircle
} from 'lucide-react';

import { PageLoader } from '@/app/components/common/PageLoader';
import { QueryStateBoundary } from '@/app/components/common/QueryStateBoundary';
import { StatePanel } from '@/app/components/common/StatePanel';
import {
  CommandStrip,
  DeskGrid,
  DeskPane,
  PersistentStatusBanner
} from '@/app/components/common/WorkspacePrimitives';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/app/components/ui/alert-dialog';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/app/components/ui/toggle-group';
import {
  createTradeDeskIdempotencyKey,
  tradeDeskApi,
  tradeDeskKeys
} from '@/services/tradeDeskApi';
import {
  optionStrategyApi,
  optionStrategyKeys,
  type OptionStrategyLadderResponseView,
  type OptionStrategyTemplateView
} from '@/services/optionStrategyApi';
import { queryTiming } from '@/services/queryTiming';
import type {
  TradeOrder,
  TradeOrderPlaceRequest,
  TradeOrderPlaceResponse,
  TradeOrderPreviewRequest,
  TradeOrderPreviewResponse,
  TradeOrderSide,
  TradeOrderType,
  TradePosition,
  TradeTimeInForce
} from '@asset-allocation/contracts';
import type { TradeAccountDetailView, TradeAccountSummaryView } from '@/services/tradeDeskModels';
import {
  ActivityTimeline,
  BlotterTable,
  OrdersTable,
  PositionsTable,
  RiskCheckEvidence
} from '@/features/trade-desk/tradeDeskComponents';
import {
  brokerLabel,
  buildTradeDeskPath,
  buildTradeMonitorPath,
  environmentVariant,
  extractTradeDeskErrorMessage,
  formatCurrency,
  formatNumber,
  formatTimestamp,
  readinessVariant,
  titleCase
} from '@/features/trade-desk/tradeDeskUtils';

type OrderDraft = {
  symbol: string;
  side: TradeOrderSide;
  quantity: string;
  notional: string;
  orderType: TradeOrderType;
  timeInForce: TradeTimeInForce;
  limitPrice: string;
  stopPrice: string;
  allowExtendedHours: boolean;
};

type WorkflowMessage = {
  tone: 'info' | 'warning' | 'error';
  title: string;
  message: string;
};

type SizingMode = 'quantity' | 'notional';

type WorkflowStep = 'enter' | 'verify' | 'received';

type ExecutionGuardrailStatus = 'disabled' | 'submit_locked' | 'ready';

type ExecutionGuardrail = {
  status: ExecutionGuardrailStatus;
  title: string;
  message: string;
  chips: string[];
  notes: string[];
};

type SubmitReceipt = {
  response: TradeOrderPlaceResponse;
  account: TradeAccountSummaryView;
  receivedAt: string;
};

const EMPTY_ACCOUNTS: TradeAccountSummaryView[] = [];
const EXECUTION_GUARDRAIL_MESSAGE_ID = 'trade-execution-guardrails-message';

const equityOrderDefaults = {
  optionLegs: []
};

const EMPTY_DRAFT: OrderDraft = {
  symbol: '',
  side: 'buy',
  quantity: '',
  notional: '',
  orderType: 'market',
  timeInForce: 'day',
  limitPrice: '',
  stopPrice: '',
  allowExtendedHours: false
};

const TRADE_WORKSPACE_TABS = [
  'execute',
  'monitor',
  'orders',
  'positions',
  'blotter',
  'activity'
] as const;

type TradeWorkspaceTab = (typeof TRADE_WORKSPACE_TABS)[number];

const DEFAULT_TRADE_WORKSPACE_TAB: TradeWorkspaceTab = 'execute';

function normalizeTradeWorkspaceTab(value: string | null): TradeWorkspaceTab {
  return TRADE_WORKSPACE_TABS.includes(value as TradeWorkspaceTab)
    ? (value as TradeWorkspaceTab)
    : DEFAULT_TRADE_WORKSPACE_TAB;
}

const TIME_IN_FORCE_OPTIONS: Array<{ value: TradeTimeInForce; label: string }> = [
  { value: 'day', label: 'Day' },
  { value: 'gtc', label: 'GTC' },
  { value: 'ioc', label: 'IOC' },
  { value: 'fok', label: 'FOK' }
];

const ORDER_TYPE_LABELS: Record<TradeOrderType, string> = {
  market: 'Market',
  limit: 'Limit',
  stop: 'Stop',
  stop_limit: 'Stop Limit'
};

const OPTION_STAGE_LABELS: Record<string, string> = {
  core_research: 'Core Research',
  experimental_research: 'Experimental',
  specified_blocked: 'Specified Blocked',
  out_of_v1: 'Out Of V1'
};

const OPTION_RISK_GATES = [
  'Quote age',
  'Bid/ask width',
  'Greeks',
  'IV',
  'OI/volume',
  'Feed metadata',
  'Pagination'
];

function formatOptionLabel(value: string | undefined | null): string {
  return titleCase(String(value ?? '').replaceAll('_', ' '));
}

function optionStageLabel(value: string): string {
  return OPTION_STAGE_LABELS[value] ?? formatOptionLabel(value);
}

function optionSupportVariant(
  strategy: OptionStrategyTemplateView
): 'default' | 'secondary' | 'outline' {
  if (strategy.support.researchBacktestSupported) {
    return strategy.stage === 'experimental_research' ? 'secondary' : 'default';
  }
  return 'outline';
}

function optionSupportText(strategy: OptionStrategyTemplateView): string {
  if (strategy.support.researchBacktestSupported) {
    return strategy.stage === 'experimental_research'
      ? 'Experimental Research'
      : 'Research Supported';
  }
  return 'Blocked';
}

function parsePositiveNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
}

function getCapabilityOrderTypes(account: TradeAccountSummaryView): TradeOrderType[] {
  const types: TradeOrderType[] = [];
  if (account.capabilities.supportsMarketOrders) types.push('market');
  if (account.capabilities.supportsLimitOrders) types.push('limit');
  if (account.capabilities.supportsStopOrders) {
    types.push('stop', 'stop_limit');
  }
  return types;
}

function getAllowedOrderTypes(
  account: TradeAccountSummaryView,
  detail?: TradeAccountDetailView | null
): TradeOrderType[] {
  const capabilityTypes = getCapabilityOrderTypes(account);
  const policyTypes = detail?.riskLimits.allowedOrderTypes ?? [];
  if (!policyTypes.length) {
    return capabilityTypes;
  }
  const allowed = capabilityTypes.filter((type) => policyTypes.includes(type));
  return allowed.length ? allowed : capabilityTypes;
}

function buildPreviewRequest(
  account: TradeAccountSummaryView,
  detail: TradeAccountDetailView | null,
  draft: OrderDraft
): { payload?: TradeOrderPreviewRequest; errors: string[] } {
  const symbol = draft.symbol.trim().toUpperCase();
  const quantity = parsePositiveNumber(draft.quantity);
  const notional = parsePositiveNumber(draft.notional);
  const limitPrice = parsePositiveNumber(draft.limitPrice);
  const stopPrice = parsePositiveNumber(draft.stopPrice);
  const errors: string[] = [];
  const allowedOrderTypes = getAllowedOrderTypes(account, detail);
  const blockingAlerts =
    detail?.alerts.filter((alert) => alert.status === 'open' && alert.blocking) ?? [];

  if (!symbol) errors.push('Symbol is required.');
  if (quantity !== undefined && Number.isNaN(quantity)) {
    errors.push('Quantity must be greater than zero.');
  }
  if (notional !== undefined && Number.isNaN(notional)) {
    errors.push('Notional must be greater than zero.');
  }
  if ((quantity === undefined) === (notional === undefined)) {
    errors.push('Enter exactly one of quantity or notional.');
  }
  if (!allowedOrderTypes.includes(draft.orderType)) {
    errors.push(`${ORDER_TYPE_LABELS[draft.orderType]} orders are not enabled for this account.`);
  }
  if (draft.orderType === 'limit' || draft.orderType === 'stop_limit') {
    if (limitPrice === undefined || Number.isNaN(limitPrice)) {
      errors.push('Limit price is required for limit orders.');
    }
  }
  if (draft.orderType === 'stop' || draft.orderType === 'stop_limit') {
    if (stopPrice === undefined || Number.isNaN(stopPrice)) {
      errors.push('Stop price is required for stop orders.');
    }
  }
  if (
    detail?.riskLimits.maxShareQuantity &&
    quantity &&
    quantity > detail.riskLimits.maxShareQuantity
  ) {
    errors.push(
      `Quantity exceeds the account share limit of ${formatNumber(detail.riskLimits.maxShareQuantity)}.`
    );
  }
  if (
    detail?.riskLimits.maxOrderNotional &&
    notional &&
    notional > detail.riskLimits.maxOrderNotional
  ) {
    errors.push(
      `Notional exceeds the account order limit of ${formatCurrency(detail.riskLimits.maxOrderNotional)}.`
    );
  }
  if (detail?.restrictions.length) {
    errors.push(`Trading is restricted: ${detail.restrictions.join('; ')}.`);
  }
  if (detail?.unresolvedAlerts.length) {
    errors.push(`Resolve account alerts before preview: ${detail.unresolvedAlerts.join('; ')}.`);
  }
  if (blockingAlerts.length) {
    errors.push(`Blocking alert: ${blockingAlerts.map((alert) => alert.title).join('; ')}.`);
  }
  if (!account.capabilities.supportsEquities) {
    errors.push('Equity orders are not supported for this account.');
  }
  if (account.capabilities.readOnly) {
    errors.push(account.capabilities.unsupportedReason || 'This account is read-only.');
  }
  if (!account.capabilities.canPreview) {
    errors.push('Order preview is not supported for this account.');
  }

  if (errors.length) {
    return { errors };
  }

  return {
    errors,
    payload: {
      accountId: account.accountId,
      environment: account.environment,
      clientRequestId: createTradeDeskIdempotencyKey('preview'),
      symbol,
      side: draft.side,
      orderType: draft.orderType,
      timeInForce: draft.timeInForce,
      assetClass: 'equity',
      quantity,
      notional,
      limitPrice,
      stopPrice,
      ...equityOrderDefaults,
      allowExtendedHours: draft.allowExtendedHours,
      source: 'manual'
    }
  };
}

function invalidateAccountQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  accountId: string
) {
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.accounts() });
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.detail(accountId) });
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.positions(accountId) });
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.orders(accountId) });
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.history(accountId) });
  void queryClient.invalidateQueries({ queryKey: tradeDeskKeys.blotter(accountId) });
}

function pnlClassName(value?: number | null) {
  if (value === null || value === undefined || Number.isNaN(value) || value === 0) {
    return 'text-foreground';
  }
  return value > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive';
}

function activeAlertCount(
  account: TradeAccountSummaryView,
  detail?: TradeAccountDetailView | null
) {
  const detailCount = detail?.alerts.filter((alert) => alert.status !== 'resolved').length;
  return detailCount ?? account.unresolvedAlertCount;
}

function getWorkflowStep(preview: TradeOrderPreviewResponse | null, receipt: SubmitReceipt | null) {
  if (receipt) {
    return 'received' satisfies WorkflowStep;
  }
  if (preview) {
    return 'verify' satisfies WorkflowStep;
  }
  return 'enter' satisfies WorkflowStep;
}

function WorkflowStepper({ step }: { step: WorkflowStep }) {
  const steps: Array<{ id: WorkflowStep; label: string }> = [
    { id: 'enter', label: 'Enter Order' },
    { id: 'verify', label: 'Verify Order' },
    { id: 'received', label: 'Order Received' }
  ];
  const activeIndex = steps.findIndex((item) => item.id === step);

  return (
    <nav
      aria-label="Trade desk workflow"
      className="mcm-panel grid gap-1 p-2 sm:grid-cols-3"
      data-testid="trade-desk-workflow-stepper"
    >
      {steps.map((item, index) => {
        const isActive = item.id === step;
        const isComplete = index < activeIndex;
        return (
          <div
            key={item.id}
            aria-current={isActive ? 'step' : undefined}
            className={[
              'flex min-h-10 items-center justify-between gap-2 border px-3 py-2 font-mono text-[11px] font-bold uppercase',
              'border-border/55 bg-background/35',
              isActive ? 'border-mcm-teal/60 bg-accent/45 text-foreground' : '',
              isComplete ? 'text-mcm-teal' : 'text-muted-foreground'
            ].join(' ')}
          >
            <span className="flex min-w-0 items-center gap-2">
              {isComplete ? (
                <CheckCircle2 className="size-4 shrink-0" />
              ) : (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">
                  {index + 1}
                </span>
              )}
              <span className="truncate">{item.label}</span>
            </span>
            {index < steps.length - 1 ? <ArrowRight className="hidden size-4 sm:block" /> : null}
          </div>
        );
      })}
    </nav>
  );
}

function findSymbolPosition(symbol: string, positions: readonly TradePosition[]) {
  return positions.find((position) => position.symbol.toUpperCase() === symbol.toUpperCase());
}

function sameSymbolOpenOrders(symbol: string, orders: readonly TradeOrder[]): TradeOrder[] {
  if (!symbol) {
    return [];
  }
  return orders.filter((order) => order.symbol.toUpperCase() === symbol.toUpperCase());
}

function getEquityActionDisabledReason(
  account: TradeAccountSummaryView,
  detailErrorMessage?: string | null
) {
  if (detailErrorMessage) {
    return 'Account risk detail is unavailable; refresh this account before previewing or submitting.';
  }
  if (account.killSwitchActive) {
    return 'Account kill switch is active.';
  }
  if (!account.capabilities.supportsEquities) {
    return 'Equity orders are not supported for this account.';
  }
  if (account.capabilities.readOnly) {
    return account.capabilities.unsupportedReason || 'This account is read-only.';
  }
  if (!account.capabilities.canPreview) {
    return 'Order preview is not supported for this account.';
  }
  return null;
}

function uniqueText(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const text = String(value || '').trim();
    if (!text) continue;

    const key = text.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(text);
  }

  return result;
}

function isSameText(left: string, right?: string | null) {
  return (
    left.trim().toLowerCase() ===
    String(right || '')
      .trim()
      .toLowerCase()
  );
}

function buildExecutionGuardrail({
  account,
  detail,
  detailErrorMessage,
  liveConfirmed
}: {
  account: TradeAccountSummaryView;
  detail: TradeAccountDetailView | null;
  detailErrorMessage?: string | null;
  liveConfirmed: boolean;
}): ExecutionGuardrail {
  const disabledReason = getEquityActionDisabledReason(account, detailErrorMessage);
  const hasBrokerNotes = Boolean(
    account.capabilities.unsupportedReason ||
    detail?.restrictions.length ||
    detail?.unresolvedAlerts.length
  );
  const chips = uniqueText([
    account.environment === 'live' ? 'Live account' : null,
    account.capabilities.readOnly ? 'Read-only' : null,
    account.killSwitchActive ? 'Kill switch' : null,
    hasBrokerNotes ? 'Broker restriction' : null
  ]);

  let title: ExecutionGuardrail['title'] = 'Ready to trade';
  let message = 'Preview and supported submit actions are available for this account.';
  let status: ExecutionGuardrailStatus = 'ready';

  if (disabledReason) {
    status = 'disabled';
    title = 'Trading disabled';
    message =
      account.capabilities.readOnly && !account.capabilities.unsupportedReason
        ? account.environment === 'live'
          ? 'This account is read-only. Preview and live submit are unavailable.'
          : 'This account is read-only. Preview is unavailable.'
        : disabledReason;
  } else if (account.environment === 'live' && !account.capabilities.canSubmitLive) {
    status = 'submit_locked';
    title = 'Submit locked';
    message = 'Preview is available, but live submit is disabled for this account.';
  } else if (account.environment === 'live' && !liveConfirmed) {
    status = 'submit_locked';
    title = 'Submit locked';
    message = 'Preview is available. Live submit requires final confirmation before routing.';
  }

  const notes = uniqueText([
    account.capabilities.unsupportedReason,
    ...(detail?.restrictions ?? []),
    ...(detail?.unresolvedAlerts ?? [])
  ]).filter((note) => !isSameText(note, message) && !isSameText(note, disabledReason));

  return {
    status,
    title,
    message,
    chips,
    notes
  };
}

function needsLimitPrice(orderType: TradeOrderType) {
  return orderType === 'limit' || orderType === 'stop_limit';
}

function needsStopPrice(orderType: TradeOrderType) {
  return orderType === 'stop' || orderType === 'stop_limit';
}

function RiskLimitsPanel({ detail }: { detail: TradeAccountDetailView | null }) {
  if (!detail) {
    return null;
  }

  const { riskLimits } = detail;
  const allowedOptionStrategies = riskLimits.allowedOptionStrategies ?? [];

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
        Risk Limits
      </h2>
      <div className="space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Max order notional</span>
          <span>{formatCurrency(riskLimits.maxOrderNotional)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Max daily notional</span>
          <span>{formatCurrency(riskLimits.maxDailyNotional)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Max share quantity</span>
          <span>{formatNumber(riskLimits.maxShareQuantity)}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Live options</span>
          <span>{riskLimits.liveOptionSubmitAllowed ? 'Allowed' : 'Blocked'}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {riskLimits.allowedOrderTypes.map((orderType) => (
          <Badge key={orderType} variant="outline">
            {ORDER_TYPE_LABELS[orderType]}
          </Badge>
        ))}
        {allowedOptionStrategies.map((strategyId) => (
          <Badge key={strategyId} variant="secondary">
            {formatOptionLabel(strategyId)}
          </Badge>
        ))}
      </div>
    </section>
  );
}

function ExecutionGuardrailsCard({ guardrail }: { guardrail: ExecutionGuardrail }) {
  const toneClass =
    guardrail.status === 'ready'
      ? 'border-mcm-teal/25 bg-mcm-teal/10'
      : guardrail.status === 'submit_locked'
        ? 'border-mcm-mustard/30 bg-mcm-mustard/10'
        : 'border-destructive/30 bg-destructive/10';
  const Icon = guardrail.status === 'ready' ? ShieldCheck : AlertTriangle;

  return (
    <section className="space-y-3" data-testid="trade-execution-guardrails">
      <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
        Execution Guardrails
      </h2>
      <div className={`rounded-xl border p-3 ${toneClass}`}>
        <div className="flex items-start gap-2">
          <Icon className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">
            <div className="font-semibold">{guardrail.title}</div>
            <p id={EXECUTION_GUARDRAIL_MESSAGE_ID} className="mt-1 text-sm text-muted-foreground">
              {guardrail.message}
            </p>
          </div>
        </div>
        {guardrail.chips.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {guardrail.chips.map((chip) => (
              <Badge key={chip} variant="outline">
                {chip}
              </Badge>
            ))}
          </div>
        ) : null}
        {guardrail.notes.length ? (
          <div className="mt-3 space-y-1 border-t border-border/40 pt-3 text-sm text-muted-foreground">
            {guardrail.notes.map((note) => (
              <div key={note}>{note}</div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function DeskControlsRail({
  account,
  detail,
  detailErrorMessage,
  liveConfirmed
}: {
  account: TradeAccountSummaryView;
  detail: TradeAccountDetailView | null;
  detailErrorMessage?: string | null;
  liveConfirmed: boolean;
}) {
  const guardrail = buildExecutionGuardrail({
    account,
    detail,
    detailErrorMessage,
    liveConfirmed
  });
  const activeAlerts = detail?.alerts.filter((alert) => alert.status !== 'resolved') ?? [];
  const freshness = account.freshness;

  return (
    <aside className="mcm-panel flex min-h-[42rem] flex-col overflow-hidden">
      <div className="border-b border-border/40 px-5 py-4">
        <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Account Controls
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant={readinessVariant(account.readiness)}>
            {titleCase(account.readiness)}
          </Badge>
          <Badge variant={environmentVariant(account.environment)}>
            {account.environment.toUpperCase()}
          </Badge>
        </div>
      </div>

      <div
        role="region"
        aria-label="Trade desk account controls"
        tabIndex={0}
        className="flex-1 space-y-5 overflow-y-auto p-5"
      >
        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Readiness
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Broker</span>
              <span className="font-semibold">{brokerLabel(account.provider)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Positions</span>
              <span className="font-semibold">{titleCase(freshness.positionsState)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Cash</span>
              <span className="font-semibold">{titleCase(freshness.balancesState)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Orders</span>
              <span className="font-semibold">{titleCase(freshness.ordersState)}</span>
            </div>
          </div>
          {account.readinessReason ? (
            <p className="rounded-xl border border-mcm-walnut/20 bg-background/40 p-3 text-sm">
              {account.readinessReason}
            </p>
          ) : null}
        </section>

        <ExecutionGuardrailsCard guardrail={guardrail} />

        {activeAlerts.length ? (
          <section className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
              Active Alerts
            </h2>
            <div className="space-y-2">
              {activeAlerts.map((alert) => (
                <div
                  key={alert.alertId}
                  className="rounded-xl border border-mcm-walnut/20 bg-background/35 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={alert.blocking ? 'destructive' : 'secondary'}>
                      {titleCase(alert.severity)}
                    </Badge>
                    <span className="font-semibold">{alert.title}</span>
                  </div>
                  <p className="mt-2 text-muted-foreground">{alert.message}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <RiskLimitsPanel detail={detail} />

        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Freshness
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Balances</span>
              <span>{formatTimestamp(freshness.balancesAsOf)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Positions</span>
              <span>{formatTimestamp(freshness.positionsAsOf)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Orders</span>
              <span>{formatTimestamp(freshness.ordersAsOf)}</span>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Activity
          </h2>
          <ActivityTimeline events={detail?.recentAuditEvents ?? []} compact />
        </section>
      </div>
    </aside>
  );
}

function TradeWorkspaceTabPanel({
  active,
  children,
  forceMount = false,
  value
}: {
  active: boolean;
  children: ReactNode;
  forceMount?: boolean;
  value: TradeWorkspaceTab;
}) {
  return (
    <TabsContent
      value={value}
      forceMount={forceMount || undefined}
      hidden={forceMount ? !active : undefined}
      className={forceMount ? 'mt-0 data-[state=inactive]:hidden' : 'mt-0'}
    >
      {children}
    </TabsContent>
  );
}

function MonitorAccountCard({
  account,
  selected,
  activeAlerts,
  onSelect
}: {
  account: TradeAccountSummaryView;
  selected: boolean;
  activeAlerts: number;
  onSelect: () => void;
}) {
  return (
    <article
      className={[
        'mcm-panel flex h-full flex-col gap-4 p-5',
        selected ? 'ring-2 ring-mcm-teal/40' : ''
      ].join(' ')}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{account.name}</h2>
            <Badge variant={environmentVariant(account.environment)}>
              {account.environment.toUpperCase()}
            </Badge>
            <Badge variant={readinessVariant(account.readiness)}>
              {titleCase(account.readiness)}
            </Badge>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {brokerLabel(account.provider)} {account.accountNumberMasked}
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>Last sync</div>
          <div className="font-medium text-foreground">{formatTimestamp(account.lastSyncedAt)}</div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-sm border border-border/50 bg-background/50 p-3">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
            Buying Power
          </div>
          <div className="mt-2 text-lg font-semibold">{formatCurrency(account.buyingPower)}</div>
          <div className="text-sm text-muted-foreground">Cash {formatCurrency(account.cash)}</div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/50 p-3">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
            Open Risk
          </div>
          <div className="mt-2 text-lg font-semibold">{account.openOrderCount} open orders</div>
          <div className="text-sm text-muted-foreground">{account.positionCount} positions</div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/50 p-3">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
            Day P&amp;L
          </div>
          <div className={`mt-2 text-lg font-semibold ${pnlClassName(account.pnl?.dayPnl)}`}>
            {formatCurrency(account.pnl?.dayPnl)}
          </div>
          <div className={`text-sm ${pnlClassName(account.pnl?.unrealizedPnl)}`}>
            Unrealized {formatCurrency(account.pnl?.unrealizedPnl)}
          </div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/50 p-3">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
            Alerts
          </div>
          <div className="mt-2 text-lg font-semibold">{activeAlerts}</div>
          <div className="text-sm text-muted-foreground">
            Last trade {formatTimestamp(account.lastTradeAt)}
          </div>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap gap-3">
        <Button type="button" variant={selected ? 'default' : 'outline'} onClick={onSelect}>
          {selected ? 'Selected' : 'Monitor Account'}
        </Button>
        <Button asChild type="button" variant="secondary">
          <Link
            to={buildTradeDeskPath(account.accountId)}
            aria-label={`Open ${account.name} in Trade Desk`}
          >
            Open in Trade Desk
          </Link>
        </Button>
      </div>
    </article>
  );
}

function SelectedAccountRail({
  account,
  detail,
  detailLoading
}: {
  account: TradeAccountSummaryView;
  detail: TradeAccountDetailView | null;
  detailLoading: boolean;
}) {
  if (detailLoading && !detail) {
    return <PageLoader variant="panel" text="Loading account controls..." />;
  }

  const restrictions = [
    account.killSwitchActive ? 'Account kill switch active.' : null,
    account.capabilities.readOnly ? 'Account is read only.' : null,
    account.capabilities.unsupportedReason ?? null,
    ...(detail?.restrictions ?? []),
    ...(detail?.unresolvedAlerts ?? [])
  ].filter(Boolean);
  const alerts = detail?.alerts.filter((alert) => alert.status !== 'resolved') ?? [];

  return (
    <aside className="mcm-panel flex min-h-[38rem] flex-col overflow-hidden">
      <div className="border-b border-border/40 px-5 py-4">
        <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Account Health
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant={environmentVariant(account.environment)}>
            {account.environment.toUpperCase()}
          </Badge>
          <Badge variant={readinessVariant(account.readiness)}>
            {titleCase(account.readiness)}
          </Badge>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Summary
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Broker</span>
              <span className="font-semibold">{brokerLabel(account.provider)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Account</span>
              <span className="font-semibold">{account.accountNumberMasked}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Cash</span>
              <span className="font-semibold">{formatCurrency(account.cash)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Buying power</span>
              <span className="font-semibold">{formatCurrency(account.buyingPower)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Realized P&amp;L</span>
              <span className={`font-semibold ${pnlClassName(account.pnl?.realizedPnl)}`}>
                {formatCurrency(account.pnl?.realizedPnl)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Unrealized P&amp;L</span>
              <span className={`font-semibold ${pnlClassName(account.pnl?.unrealizedPnl)}`}>
                {formatCurrency(account.pnl?.unrealizedPnl)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Gross exposure</span>
              <span className="font-semibold">{formatCurrency(account.pnl?.grossExposure)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Net exposure</span>
              <span className="font-semibold">{formatCurrency(account.pnl?.netExposure)}</span>
            </div>
          </div>
          {account.readinessReason ? (
            <p className="rounded-sm border border-mcm-walnut/20 bg-background/40 p-3 text-sm">
              {account.readinessReason}
            </p>
          ) : null}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Restrictions
          </h2>
          {restrictions.length ? (
            <div className="space-y-2">
              {restrictions.map((restriction) => (
                <div
                  key={restriction}
                  className="flex items-start gap-2 rounded-sm border border-destructive/25 bg-destructive/10 p-3 text-sm"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{restriction}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-sm border border-mcm-teal/25 bg-accent/35 p-3 text-sm">
              No account-level restrictions are currently active.
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Alerts
          </h2>
          {alerts.length ? (
            <div className="space-y-2">
              {alerts.map((alert) => (
                <div
                  key={alert.alertId}
                  className="rounded-sm border border-mcm-walnut/20 bg-background/35 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={alert.blocking ? 'destructive' : 'secondary'}>
                      {titleCase(alert.severity)}
                    </Badge>
                    <Badge variant="outline">{titleCase(alert.status)}</Badge>
                    <span className="font-semibold">{alert.title}</span>
                  </div>
                  <p className="mt-2 text-muted-foreground">{alert.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-sm border border-mcm-teal/25 bg-accent/35 p-3 text-sm">
              No active trader alerts are open for this account.
            </div>
          )}
        </section>

        <RiskLimitsPanel detail={detail} />

        <section className="space-y-3">
          <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
            Freshness
          </h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Balances</span>
              <span>{formatTimestamp(account.freshness.balancesAsOf)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Positions</span>
              <span>{formatTimestamp(account.freshness.positionsAsOf)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Orders</span>
              <span>{formatTimestamp(account.freshness.ordersAsOf)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Last trade</span>
              <span>{formatTimestamp(account.lastTradeAt)}</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}

function OptionStrategyReviewPanel({
  ladder,
  isLoading,
  error,
  onRetry
}: {
  ladder: OptionStrategyLadderResponseView | undefined;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const templates = ladder?.templates ?? [];
  const [selectedStrategyId, setSelectedStrategyId] = useState('covered_call');
  const selectedStrategy =
    templates.find((template) => template.strategyId === selectedStrategyId) ??
    templates.find((template) => template.support.researchBacktestSupported) ??
    templates[0];
  const coreCount = templates.filter((template) => template.stage === 'core_research').length;
  const experimentalCount = templates.filter(
    (template) => template.stage === 'experimental_research'
  ).length;
  const blockedCount = templates.filter(
    (template) => !template.support.researchBacktestSupported
  ).length;

  return (
    <section className="mcm-panel space-y-5 p-5" data-testid="options-review-panel">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Options Capability
          </div>
          <h2 className="mt-2 text-xl font-black tracking-normal">Research Ladder</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Research Only</Badge>
          <Badge variant="destructive">Live Submit Blocked</Badge>
        </div>
      </div>

      {isLoading ? (
        <StatePanel
          tone="info"
          title="Loading Options Ladder"
          message="Fetching strategy support flags from control-plane."
          icon={<RefreshCw className="size-4" />}
        />
      ) : error ? (
        <StatePanel
          tone="error"
          title="Options Ladder Unavailable"
          message={extractTradeDeskErrorMessage(
            error,
            'Option strategy support could not be loaded.'
          )}
          action={
            <Button type="button" variant="outline" onClick={onRetry}>
              <RefreshCw className="size-4" />
              Retry
            </Button>
          }
        />
      ) : selectedStrategy ? (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-sm border border-border/50 bg-background/35 p-3">
              <div className="text-xs font-semibold uppercase text-muted-foreground">Core</div>
              <div className="mt-1 text-2xl font-black">{coreCount}</div>
            </div>
            <div className="rounded-sm border border-border/50 bg-background/35 p-3">
              <div className="text-xs font-semibold uppercase text-muted-foreground">
                Experimental
              </div>
              <div className="mt-1 text-2xl font-black">{experimentalCount}</div>
            </div>
            <div className="rounded-sm border border-border/50 bg-background/35 p-3">
              <div className="text-xs font-semibold uppercase text-muted-foreground">Blocked</div>
              <div className="mt-1 text-2xl font-black">{blockedCount}</div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
            <div className="space-y-2">
              <Label htmlFor="option-strategy-select" className="text-foreground">
                Strategy
              </Label>
              <Select value={selectedStrategy.strategyId} onValueChange={setSelectedStrategyId}>
                <SelectTrigger id="option-strategy-select" aria-label="Option strategy">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((template) => (
                    <SelectItem key={template.strategyId} value={template.strategyId}>
                      {template.displayName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-wrap gap-2 pt-2">
                <Badge variant={optionSupportVariant(selectedStrategy)}>
                  {optionSupportText(selectedStrategy)}
                </Badge>
                <Badge variant="outline">Level {selectedStrategy.approvalLevel}</Badge>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-3 rounded-sm border border-border/50 bg-background/35 p-4">
                <div className="flex items-center gap-2 text-sm font-black uppercase text-muted-foreground">
                  <BarChart3 className="size-4" />
                  Payoff Family
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <span className="text-muted-foreground">Family</span>
                  <span className="text-right font-semibold">
                    {formatOptionLabel(selectedStrategy.payoffFamily)}
                  </span>
                  <span className="text-muted-foreground">Stage</span>
                  <span className="text-right font-semibold">
                    {optionStageLabel(selectedStrategy.stage)}
                  </span>
                  <span className="text-muted-foreground">Premium</span>
                  <span className="text-right font-semibold">
                    {formatOptionLabel(selectedStrategy.netPremiumDirection)}
                  </span>
                  <span className="text-muted-foreground">Defined risk</span>
                  <span className="text-right font-semibold">
                    {selectedStrategy.definedRisk === false ? 'No' : 'Yes'}
                  </span>
                </div>
              </div>

              <div className="space-y-3 rounded-sm border border-border/50 bg-background/35 p-4">
                <div className="flex items-center gap-2 text-sm font-black uppercase text-muted-foreground">
                  <ShieldCheck className="size-4" />
                  Support Flags
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <span className="text-muted-foreground">Research</span>
                  <span className="text-right font-semibold">
                    {selectedStrategy.support.researchBacktestSupported ? 'Supported' : 'Blocked'}
                  </span>
                  <span className="text-muted-foreground">Preview</span>
                  <span className="text-right font-semibold">
                    {selectedStrategy.support.brokerPreviewSupported ? 'Supported' : 'Blocked'}
                  </span>
                  <span className="text-muted-foreground">Live</span>
                  <span className="text-right font-semibold">Blocked</span>
                  <span className="text-muted-foreground">Lifecycle</span>
                  <span className="text-right font-semibold">
                    {selectedStrategy.lifecycleModelRequired ? 'Required' : 'Standard'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
            <div className="space-y-3">
              <div className="text-sm font-black uppercase text-muted-foreground">Risk Matrix</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {OPTION_RISK_GATES.map((gate) => (
                  <div
                    key={gate}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-sm border border-border/50 bg-background/35 px-3 py-2 text-sm"
                  >
                    <span>{gate}</span>
                    <Badge variant="outline">Required</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 rounded-sm border border-destructive/25 bg-destructive/10 p-4">
              <div className="text-sm font-black uppercase text-destructive">Submit State</div>
              <Button type="button" variant="outline" disabled className="w-full justify-center">
                <XCircle className="size-4" />
                Options Submit Blocked
              </Button>
              <p className="text-sm text-muted-foreground">
                {selectedStrategy.support.blockedReason ??
                  'Paper and live options order submission are unavailable in v1.'}
              </p>
            </div>
          </div>
        </>
      ) : (
        <StatePanel
          tone="empty"
          title="No Options Strategies"
          message="Control-plane returned an empty options ladder."
        />
      )}
    </section>
  );
}

function OrderTicket({
  account,
  detail,
  draft,
  sizingMode,
  onDraftChange,
  onSizingModeChange,
  onPreview,
  previewPending,
  detailErrorMessage
}: {
  account: TradeAccountSummaryView;
  detail: TradeAccountDetailView | null;
  draft: OrderDraft;
  sizingMode: SizingMode;
  onDraftChange: (nextDraft: OrderDraft) => void;
  onSizingModeChange: (mode: SizingMode) => void;
  onPreview: () => void;
  previewPending: boolean;
  detailErrorMessage?: string | null;
}) {
  const allowedOrderTypes = getAllowedOrderTypes(account, detail);
  const equityActionDisabledReason = getEquityActionDisabledReason(account, detailErrorMessage);
  const quantityValue = parsePositiveNumber(draft.quantity);
  const notionalValue = parsePositiveNumber(draft.notional);
  const hasQuantity = draft.quantity.trim().length > 0;
  const hasNotional = draft.notional.trim().length > 0;
  const activeSizingValue = sizingMode === 'quantity' ? draft.quantity : draft.notional;
  const activeSizingInvalid =
    sizingMode === 'quantity'
      ? (hasQuantity && Number.isNaN(quantityValue)) || hasNotional
      : (hasNotional && Number.isNaN(notionalValue)) || hasQuantity;
  const previewDisabled = previewPending || Boolean(equityActionDisabledReason);
  const showLimit = needsLimitPrice(draft.orderType);
  const showStop = needsStopPrice(draft.orderType);

  return (
    <DeskPane as="section" className="min-h-[32rem] overflow-hidden" data-testid="trade-ticket">
      <div className="border-b border-border/40 px-5 py-4">
        <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Enter Order
        </div>
        <h2 className="mt-1 text-lg font-black">Equity Ticket</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={environmentVariant(account.environment)}>{account.environment}</Badge>
          <span>{brokerLabel(account.provider)}</span>
        </div>
      </div>

      <form
        className="space-y-4 p-4 sm:p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!previewDisabled) {
            onPreview();
          }
        }}
      >
        {detailErrorMessage ? (
          <PersistentStatusBanner
            tone="error"
            title="Account Risk Detail Unavailable"
            message={detailErrorMessage}
            testId="trade-ticket-detail-error"
          />
        ) : null}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="space-y-2">
            <Label htmlFor="trade-symbol" className="text-foreground">
              Symbol
            </Label>
            <Input
              id="trade-symbol"
              value={draft.symbol}
              disabled={Boolean(equityActionDisabledReason)}
              aria-invalid={!draft.symbol.trim()}
              data-testid="trade-ticket-symbol"
              onChange={(event) => onDraftChange({ ...draft, symbol: event.target.value })}
              placeholder="MSFT"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="trade-side" className="text-foreground">
              Side
            </Label>
            <ToggleGroup
              type="single"
              value={draft.side}
              variant="outline"
              className="grid w-full grid-cols-2"
              onValueChange={(value) => {
                if (value === 'buy' || value === 'sell') {
                  onDraftChange({ ...draft, side: value as TradeOrderSide });
                }
              }}
            >
              <ToggleGroupItem
                value="buy"
                aria-label="Buy"
                disabled={Boolean(equityActionDisabledReason)}
              >
                Buy
              </ToggleGroupItem>
              <ToggleGroupItem
                value="sell"
                aria-label="Sell"
                disabled={Boolean(equityActionDisabledReason)}
              >
                Sell
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="space-y-2">
            <Label htmlFor="trade-order-type" className="text-foreground">
              Order Type
            </Label>
            <Select
              value={draft.orderType}
              disabled={Boolean(equityActionDisabledReason)}
              onValueChange={(value) => {
                const nextOrderType = value as TradeOrderType;
                onDraftChange({
                  ...draft,
                  orderType: nextOrderType,
                  limitPrice: needsLimitPrice(nextOrderType) ? draft.limitPrice : '',
                  stopPrice: needsStopPrice(nextOrderType) ? draft.stopPrice : ''
                });
              }}
            >
              <SelectTrigger id="trade-order-type" aria-label="Trade order type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allowedOrderTypes.map((orderType) => (
                  <SelectItem key={orderType} value={orderType}>
                    {ORDER_TYPE_LABELS[orderType]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="trade-time-in-force" className="text-foreground">
              Time In Force
            </Label>
            <Select
              value={draft.timeInForce}
              disabled={Boolean(equityActionDisabledReason)}
              onValueChange={(value) =>
                onDraftChange({ ...draft, timeInForce: value as TradeTimeInForce })
              }
            >
              <SelectTrigger id="trade-time-in-force" aria-label="Trade time in force">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIME_IN_FORCE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label
                htmlFor={sizingMode === 'quantity' ? 'trade-quantity' : 'trade-notional'}
                className="text-foreground"
              >
                {sizingMode === 'quantity' ? 'Quantity' : 'Notional'}
              </Label>
              <ToggleGroup
                type="single"
                value={sizingMode}
                variant="outline"
                size="sm"
                data-testid="trade-ticket-sizing-mode"
                onValueChange={(value) => {
                  if (value === 'quantity' || value === 'notional') {
                    if (value === 'notional' && !account.capabilities.supportsNotionalOrders) {
                      return;
                    }
                    onSizingModeChange(value);
                    onDraftChange({
                      ...draft,
                      quantity: value === 'quantity' ? draft.quantity : '',
                      notional: value === 'notional' ? draft.notional : ''
                    });
                  }
                }}
              >
                <ToggleGroupItem value="quantity" aria-label="Shares sizing">
                  Shares
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="notional"
                  aria-label="Dollars sizing"
                  disabled={!account.capabilities.supportsNotionalOrders}
                >
                  Dollars
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <Input
              id={sizingMode === 'quantity' ? 'trade-quantity' : 'trade-notional'}
              inputMode="decimal"
              value={activeSizingValue}
              disabled={Boolean(equityActionDisabledReason)}
              aria-invalid={activeSizingInvalid || undefined}
              data-testid={
                sizingMode === 'quantity' ? 'trade-ticket-quantity' : 'trade-ticket-notional'
              }
              onChange={(event) =>
                onDraftChange({
                  ...draft,
                  quantity: sizingMode === 'quantity' ? event.target.value : '',
                  notional: sizingMode === 'notional' ? event.target.value : ''
                })
              }
            />
          </div>

          {showLimit ? (
            <div className="space-y-2">
              <Label htmlFor="trade-limit-price" className="text-foreground">
                Limit
              </Label>
              <Input
                id="trade-limit-price"
                inputMode="decimal"
                value={draft.limitPrice}
                disabled={Boolean(equityActionDisabledReason)}
                data-testid="trade-ticket-limit-price"
                onChange={(event) => onDraftChange({ ...draft, limitPrice: event.target.value })}
              />
            </div>
          ) : null}

          {showStop ? (
            <div className="space-y-2 lg:col-start-2">
              <Label htmlFor="trade-stop-price" className="text-foreground">
                Stop
              </Label>
              <Input
                id="trade-stop-price"
                inputMode="decimal"
                value={draft.stopPrice}
                disabled={Boolean(equityActionDisabledReason)}
                data-testid="trade-ticket-stop-price"
                onChange={(event) => onDraftChange({ ...draft, stopPrice: event.target.value })}
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            disabled={previewDisabled}
            title={equityActionDisabledReason ?? undefined}
            aria-describedby={
              equityActionDisabledReason ? EXECUTION_GUARDRAIL_MESSAGE_ID : undefined
            }
            data-testid="trade-ticket-preview"
          >
            <Ticket className="size-4" />
            {previewPending ? 'Previewing...' : 'Preview'}
          </Button>
        </div>
      </form>
    </DeskPane>
  );
}

function OrderVerificationPanel({
  account,
  preview,
  positions,
  openOrders,
  acknowledgedRiskCheckIds,
  liveConfirmed,
  onSubmit,
  onChangeOrder,
  onLiveConfirmedChange,
  onRiskAcknowledgementChange,
  submitPending,
  detailErrorMessage
}: {
  account: TradeAccountSummaryView;
  preview: TradeOrderPreviewResponse | null;
  positions: readonly TradePosition[];
  openOrders: readonly TradeOrder[];
  acknowledgedRiskCheckIds: Set<string>;
  liveConfirmed: boolean;
  onSubmit: () => void;
  onChangeOrder: () => void;
  onLiveConfirmedChange: (checked: boolean) => void;
  onRiskAcknowledgementChange: (checkId: string, checked: boolean) => void;
  submitPending: boolean;
  detailErrorMessage?: string | null;
}) {
  const equityActionDisabledReason = getEquityActionDisabledReason(account, detailErrorMessage);
  const warningChecks =
    preview?.riskChecks.filter((check) => !check.blocking && check.status === 'warning') ?? [];
  const missingAcknowledgements = warningChecks.some(
    (check) => !acknowledgedRiskCheckIds.has(check.checkId)
  );
  const requiresConfirmation =
    Boolean(preview?.confirmationRequired) || account.environment === 'live';
  const confirmationMissing = requiresConfirmation && !liveConfirmed;
  const liveCapabilityBlocked =
    account.environment === 'live' && !account.capabilities.canSubmitLive;
  const submitDisabled =
    !preview ||
    preview.blocked ||
    submitPending ||
    Boolean(equityActionDisabledReason) ||
    missingAcknowledgements ||
    confirmationMissing ||
    liveCapabilityBlocked;
  const symbol = preview?.order.symbol ?? '';
  const symbolPosition = preview ? findSymbolPosition(symbol, positions) : undefined;
  const symbolOrders = preview ? sameSymbolOpenOrders(symbol, openOrders) : [];
  const orderSize =
    preview?.order.quantity != null
      ? formatNumber(preview.order.quantity)
      : formatCurrency(preview?.order.notional);

  return (
    <DeskPane
      as="section"
      className="min-h-[32rem] overflow-hidden"
      data-testid="trade-ticket-preview-panel"
    >
      <div className="border-b border-border/40 px-5 py-4">
        <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Verify Order
        </div>
        <h2 className="mt-1 text-lg font-black">Risk & Submit</h2>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {!preview ? (
          <StatePanel
            tone="empty"
            title="Run Preview"
            message="Enter an order and run broker preview before the submit controls unlock."
          />
        ) : (
          <>
            <section className="rounded-sm border border-border/50 bg-background/35 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] uppercase text-muted-foreground">
                    {preview.order.side.toUpperCase()} {preview.order.symbol}
                  </div>
                  <h3 className="mt-1 text-xl font-black">{orderSize}</h3>
                </div>
                <Badge variant={preview.blocked ? 'destructive' : 'default'}>
                  {preview.blocked ? 'Blocked' : 'Preview Clear'}
                </Badge>
              </div>

              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <span className="text-muted-foreground">Order type</span>
                <span className="text-right font-semibold">
                  {ORDER_TYPE_LABELS[preview.order.orderType]}
                </span>
                <span className="text-muted-foreground">Time in force</span>
                <span className="text-right font-semibold">
                  {preview.order.timeInForce.toUpperCase()}
                </span>
                <span className="text-muted-foreground">Estimated cost</span>
                <span className="text-right font-mono">
                  {formatCurrency(preview.estimatedCost)}
                </span>
                <span className="text-muted-foreground">Estimated fees</span>
                <span className="text-right font-mono">
                  {formatCurrency(preview.estimatedFees)}
                </span>
                <span className="text-muted-foreground">Cash after</span>
                <span className="text-right font-mono">{formatCurrency(preview.cashAfter)}</span>
                <span className="text-muted-foreground">Buying power after</span>
                <span className="text-right font-mono">
                  {formatCurrency(preview.buyingPowerAfter)}
                </span>
                <span className="text-muted-foreground">Preview generated</span>
                <span className="text-right">{formatTimestamp(preview.generatedAt)}</span>
                <span className="text-muted-foreground">Preview expires</span>
                <span className="text-right">{formatTimestamp(preview.expiresAt)}</span>
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-border/50 bg-background/35 p-3 text-sm">
                <div className="font-mono text-[11px] font-bold uppercase text-muted-foreground">
                  Current Position
                </div>
                {symbolPosition ? (
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between gap-3">
                      <span>Quantity</span>
                      <span className="font-mono">{formatNumber(symbolPosition.quantity)}</span>
                    </div>
                    <div className="flex justify-between gap-3">
                      <span>Market value</span>
                      <span className="font-mono">
                        {formatCurrency(symbolPosition.marketValue)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-muted-foreground">
                    No current {symbol} position in this account.
                  </p>
                )}
              </div>

              <div className="rounded-sm border border-border/50 bg-background/35 p-3 text-sm">
                <div className="font-mono text-[11px] font-bold uppercase text-muted-foreground">
                  Same-Symbol Orders
                </div>
                {symbolOrders.length ? (
                  <div className="mt-2 space-y-1">
                    {symbolOrders.slice(0, 3).map((order) => (
                      <div key={order.orderId} className="flex justify-between gap-3">
                        <span>
                          {order.side.toUpperCase()} {ORDER_TYPE_LABELS[order.orderType]}
                        </span>
                        <span className="font-mono">{titleCase(order.status)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-muted-foreground">No open {symbol} orders.</p>
                )}
              </div>
            </section>

            {preview.blockReason ? (
              <p className="rounded-sm border border-destructive/25 bg-destructive/10 p-3 text-sm">
                {preview.blockReason}
              </p>
            ) : null}

            {preview.warnings.length ? (
              <div className="rounded-sm border border-mcm-mustard/35 bg-mcm-cream/80 p-3 text-sm text-foreground">
                {preview.warnings.join(' ')}
              </div>
            ) : null}

            <section className="space-y-3" data-testid="trade-ticket-risk-panel">
              <div className="font-mono text-[11px] font-bold uppercase text-muted-foreground">
                Risk Checks
              </div>
              {preview.riskChecks.length ? (
                preview.riskChecks.map((check) => {
                  const requiresAcknowledgement = !check.blocking && check.status === 'warning';
                  return (
                    <div
                      key={check.checkId}
                      className="rounded-sm border border-border/50 bg-background/35 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold">{check.label}</div>
                          {'code' in check && check.code ? (
                            <div className="font-mono text-xs text-muted-foreground">
                              {String(check.code)}
                            </div>
                          ) : null}
                        </div>
                        <Badge
                          variant={
                            check.blocking
                              ? 'destructive'
                              : check.status === 'warning'
                                ? 'secondary'
                                : 'outline'
                          }
                        >
                          {titleCase(check.status)}
                        </Badge>
                      </div>
                      <div className="mt-2">
                        <RiskCheckEvidence message={check.message} metadata={check.metadata} />
                      </div>
                      {requiresAcknowledgement ? (
                        <label className="mt-3 flex items-start gap-3 rounded-sm border border-mcm-walnut/20 bg-background/45 p-3 text-sm">
                          <Checkbox
                            id={`trade-risk-ack-${check.checkId}`}
                            data-testid={`trade-ticket-risk-ack-${check.checkId}`}
                            checked={acknowledgedRiskCheckIds.has(check.checkId)}
                            onCheckedChange={(checked) =>
                              onRiskAcknowledgementChange(check.checkId, checked === true)
                            }
                          />
                          <span>
                            I acknowledge this warning and want to proceed with submission.
                          </span>
                        </label>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="rounded-sm border border-mcm-teal/25 bg-accent/35 p-3 text-sm">
                  Broker preview returned no risk warnings.
                </div>
              )}
            </section>

            {requiresConfirmation ? (
              <label className="flex items-start gap-3 rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-sm">
                <Checkbox
                  id="trade-live-confirmation"
                  data-testid="trade-ticket-live-confirmation"
                  checked={liveConfirmed}
                  onCheckedChange={(checked) => onLiveConfirmedChange(checked === true)}
                />
                <span>
                  I confirm this is a {account.environment.toUpperCase()} order for {account.name}.
                </span>
              </label>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={onSubmit}
                disabled={submitDisabled}
                title={equityActionDisabledReason ?? undefined}
                aria-describedby={
                  equityActionDisabledReason ? EXECUTION_GUARDRAIL_MESSAGE_ID : undefined
                }
                data-testid="trade-ticket-submit"
              >
                <ShieldCheck className="size-4" />
                {submitPending
                  ? 'Submitting...'
                  : account.environment === 'live'
                    ? 'Place Live Order'
                    : 'Place Order'}
              </Button>
              <Button type="button" variant="outline" onClick={onChangeOrder}>
                Change
              </Button>
            </div>
          </>
        )}
      </div>
    </DeskPane>
  );
}

function OrderReceiptPanel({
  receipt,
  onNewOrder
}: {
  receipt: SubmitReceipt;
  onNewOrder: () => void;
}) {
  const { response, account, receivedAt } = receipt;

  return (
    <section className="mcm-panel space-y-4 p-5" data-testid="trade-order-receipt-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Order Received
          </div>
          <h2 className="mt-1 text-xl font-black">{response.order.symbol}</h2>
        </div>
        <Badge variant={response.submitted ? 'default' : 'destructive'}>
          {response.submitted ? 'Accepted' : 'Blocked'}
        </Badge>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-sm border border-border/50 bg-background/35 p-3">
          <div className="text-muted-foreground">Order ID</div>
          <div className="mt-1 truncate font-mono">{response.order.orderId}</div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/35 p-3">
          <div className="text-muted-foreground">Provider order</div>
          <div className="mt-1 truncate font-mono">{response.order.providerOrderId ?? 'n/a'}</div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/35 p-3">
          <div className="text-muted-foreground">Status</div>
          <div className="mt-1 font-semibold">{titleCase(response.order.status)}</div>
        </div>
        <div className="rounded-sm border border-border/50 bg-background/35 p-3">
          <div className="text-muted-foreground">Audit event</div>
          <div className="mt-1 truncate font-mono">{response.auditEventId ?? 'n/a'}</div>
        </div>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-3">
        <div className="flex justify-between gap-3 rounded-sm border border-border/50 bg-background/35 p-3">
          <span className="text-muted-foreground">Replay</span>
          <span className="font-semibold">{response.replayed ? 'Yes' : 'No'}</span>
        </div>
        <div className="flex justify-between gap-3 rounded-sm border border-border/50 bg-background/35 p-3">
          <span className="text-muted-foreground">Reconcile</span>
          <span className="font-semibold">
            {response.reconciliationRequired ? 'Required' : 'Clear'}
          </span>
        </div>
        <div className="flex justify-between gap-3 rounded-sm border border-border/50 bg-background/35 p-3">
          <span className="text-muted-foreground">Received</span>
          <span>{formatTimestamp(receivedAt)}</span>
        </div>
      </div>

      {response.message ? (
        <p className="text-sm text-muted-foreground">{response.message}</p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button asChild type="button" variant="secondary">
          <Link to={buildTradeMonitorPath(account.accountId)}>View in Trade Monitor</Link>
        </Button>
        <Button type="button" variant="outline" onClick={onNewOrder}>
          New Order
        </Button>
      </div>
    </section>
  );
}

function LiveCancelConfirmDialog({
  order,
  open,
  onOpenChange,
  onConfirm
}: {
  order: TradeOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Live Cancel</AlertDialogTitle>
          <AlertDialogDescription>
            Review the live order before sending a cancel request. This action is routed to the
            broker for the selected account.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {order ? (
          <div className="grid gap-2 rounded-sm border border-border/50 bg-background/35 p-3 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Symbol</span>
              <span className="font-mono">{order.symbol}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Side</span>
              <span>{order.side.toUpperCase()}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Quantity</span>
              <span className="font-mono">{formatNumber(order.quantity)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Status</span>
              <span>{titleCase(order.status)}</span>
            </div>
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep Order</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Confirm Cancel</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function TradeWorkspacePage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAccountId = searchParams.get('accountId');
  const activeTab = normalizeTradeWorkspaceTab(searchParams.get('tab'));
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(requestedAccountId);
  const [draft, setDraft] = useState<OrderDraft>(EMPTY_DRAFT);
  const [sizingMode, setSizingMode] = useState<SizingMode>('quantity');
  const [preview, setPreview] = useState<TradeOrderPreviewResponse | null>(null);
  const [submitReceipt, setSubmitReceipt] = useState<SubmitReceipt | null>(null);
  const [liveConfirmed, setLiveConfirmed] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [pendingLiveCancelOrder, setPendingLiveCancelOrder] = useState<TradeOrder | null>(null);
  const [workflowMessage, setWorkflowMessage] = useState<WorkflowMessage | null>(null);
  const [acknowledgedRiskCheckIds, setAcknowledgedRiskCheckIds] = useState<Set<string>>(new Set());

  const accountsQuery = useQuery({
    queryKey: tradeDeskKeys.accounts(),
    queryFn: ({ signal }) => tradeDeskApi.listAccounts(signal),
    refetchInterval: queryTiming.tradeDesk.accountsMs
  });
  const accounts = accountsQuery.data?.accounts ?? EMPTY_ACCOUNTS;

  useEffect(() => {
    if (!accounts.length) {
      return;
    }
    const nextAccountId =
      (requestedAccountId && accounts.some((account) => account.accountId === requestedAccountId)
        ? requestedAccountId
        : null) ??
      selectedAccountId ??
      accounts[0].accountId;
    if (selectedAccountId !== nextAccountId) {
      setSelectedAccountId(nextAccountId);
    }
  }, [accounts, requestedAccountId, selectedAccountId]);

  const selectedAccount = useMemo(
    () =>
      accounts.find((account) => account.accountId === selectedAccountId) ?? accounts[0] ?? null,
    [accounts, selectedAccountId]
  );
  const activeAccountId = selectedAccount?.accountId ?? null;
  const loadExecutionFeeds = activeTab === 'execute';
  const loadOrdersFeed = loadExecutionFeeds || activeTab === 'orders';
  const loadPositionsFeed = loadExecutionFeeds || activeTab === 'positions';
  const loadHistoryFeed = activeTab === 'orders';
  const loadBlotterFeed = activeTab === 'blotter';

  const setActiveTab = (tab: TradeWorkspaceTab) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', tab);
    if (activeAccountId) {
      nextParams.set('accountId', activeAccountId);
    }
    setSearchParams(nextParams);
  };

  useEffect(() => {
    if (!activeAccountId) {
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    if (nextParams.get('accountId') !== activeAccountId) {
      nextParams.set('accountId', activeAccountId);
      setSearchParams(nextParams, { replace: true });
    }
  }, [activeAccountId, searchParams, setSearchParams]);

  const detailQuery = useQuery({
    queryKey: tradeDeskKeys.detail(activeAccountId),
    queryFn: ({ signal }) => tradeDeskApi.getAccountDetail(activeAccountId ?? '', signal),
    enabled: Boolean(activeAccountId),
    refetchInterval: queryTiming.tradeDesk.detailMs
  });
  const positionsQuery = useQuery({
    queryKey: tradeDeskKeys.positions(activeAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listPositions(activeAccountId ?? '', signal),
    enabled: Boolean(activeAccountId) && loadPositionsFeed,
    refetchInterval: queryTiming.tradeDesk.positionsMs
  });
  const ordersQuery = useQuery({
    queryKey: tradeDeskKeys.orders(activeAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listOrders(activeAccountId ?? '', signal),
    enabled: Boolean(activeAccountId) && loadOrdersFeed,
    refetchInterval: queryTiming.tradeDesk.ordersMs
  });
  const historyQuery = useQuery({
    queryKey: tradeDeskKeys.history(activeAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listHistory(activeAccountId ?? '', signal),
    enabled: Boolean(activeAccountId) && loadHistoryFeed,
    refetchInterval: queryTiming.tradeDesk.historyMs
  });
  const blotterQuery = useQuery({
    queryKey: tradeDeskKeys.blotter(activeAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listBlotter(activeAccountId ?? '', signal),
    enabled: Boolean(activeAccountId) && loadBlotterFeed,
    refetchInterval: queryTiming.tradeDesk.blotterMs
  });
  const optionLadderQuery = useQuery({
    queryKey: optionStrategyKeys.ladder(),
    queryFn: ({ signal }) => optionStrategyApi.getLadder(signal),
    staleTime: 5 * 60_000
  });

  const selectedDetail = detailQuery.data ?? null;
  const accountTotals = useMemo(() => {
    return accounts.reduce(
      (acc, account) => {
        acc.cash += account.cash ?? 0;
        acc.buyingPower += account.buyingPower ?? 0;
        acc.openOrders += account.openOrderCount ?? 0;
        acc.positions += account.positionCount ?? 0;
        acc.alerts += account.unresolvedAlertCount ?? 0;
        acc.dayPnl += account.pnl?.dayPnl ?? 0;
        acc.unrealizedPnl += account.pnl?.unrealizedPnl ?? 0;
        return acc;
      },
      {
        cash: 0,
        buyingPower: 0,
        openOrders: 0,
        positions: 0,
        alerts: 0,
        dayPnl: 0,
        unrealizedPnl: 0
      }
    );
  }, [accounts]);
  const detailErrorMessage = detailQuery.error
    ? extractTradeDeskErrorMessage(
        detailQuery.error,
        'The selected account detail could not be loaded.'
      )
    : null;

  useEffect(() => {
    if (!selectedAccount) {
      return;
    }
    const allowedOrderTypes = getAllowedOrderTypes(selectedAccount, selectedDetail);
    if (!allowedOrderTypes.includes(draft.orderType)) {
      setDraft((current) => ({ ...current, orderType: allowedOrderTypes[0] ?? 'market' }));
      setPreview(null);
    }
  }, [draft.orderType, selectedAccount, selectedDetail]);

  useEffect(() => {
    if (selectedAccount?.capabilities.supportsNotionalOrders || sizingMode === 'quantity') {
      return;
    }
    setSizingMode('quantity');
    setDraft((current) => ({ ...current, notional: '' }));
  }, [selectedAccount, sizingMode]);

  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!selectedAccount) {
        throw new Error('Select an account before previewing.');
      }
      const { payload, errors } = buildPreviewRequest(selectedAccount, selectedDetail, draft);
      if (!payload) {
        throw new Error(errors.join(' '));
      }
      return tradeDeskApi.previewOrder(selectedAccount.accountId, payload);
    },
    onSuccess: (result) => {
      setPreview(result);
      setSubmitReceipt(null);
      setLiveConfirmed(false);
      setAcknowledgedRiskCheckIds(new Set());
      setWorkflowMessage({
        tone: result.blocked ? 'warning' : 'info',
        title: result.blocked ? 'Preview Blocked' : 'Preview Ready',
        message: result.blocked
          ? result.blockReason || 'The preview returned trade blockers.'
          : 'Review the ticket, risk checks, and acknowledgement requirements before submitting.'
      });
    },
    onError: (error) => {
      setSubmitReceipt(null);
      setWorkflowMessage({
        tone: 'error',
        title: 'Preview Failed',
        message: extractTradeDeskErrorMessage(error, 'The order preview could not be created.')
      });
    }
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!selectedAccount || !preview) {
        throw new Error('Preview the order before submitting.');
      }

      const payload: TradeOrderPlaceRequest = {
        accountId: selectedAccount.accountId,
        environment: selectedAccount.environment,
        clientRequestId: createTradeDeskIdempotencyKey('submit-client'),
        symbol: preview.order.symbol,
        side: preview.order.side,
        orderType: preview.order.orderType,
        timeInForce: preview.order.timeInForce,
        assetClass: preview.order.assetClass,
        quantity: preview.order.quantity,
        notional: preview.order.notional,
        limitPrice: preview.order.limitPrice,
        stopPrice: preview.order.stopPrice,
        ...equityOrderDefaults,
        allowExtendedHours: draft.allowExtendedHours,
        source: 'manual',
        idempotencyKey: createTradeDeskIdempotencyKey('submit'),
        previewId: preview.previewId,
        confirmedAt: new Date().toISOString(),
        confirmedRiskCheckIds: Array.from(acknowledgedRiskCheckIds)
      };
      return tradeDeskApi.placeOrder(selectedAccount.accountId, payload);
    },
    onSuccess: (result) => {
      if (selectedAccount) {
        invalidateAccountQueries(queryClient, selectedAccount.accountId);
        setSubmitReceipt({
          response: result,
          account: selectedAccount,
          receivedAt: new Date().toISOString()
        });
      }
      setPreview(null);
      setLiveConfirmed(false);
      setAcknowledgedRiskCheckIds(new Set());
      setWorkflowMessage({
        tone: result.submitted ? 'info' : 'warning',
        title: result.submitted ? 'Order Submitted' : 'Order Blocked',
        message: result.submitted
          ? 'The order was accepted for execution.'
          : result.message || 'The trade was not submitted.'
      });
    },
    onError: (error) => {
      setWorkflowMessage({
        tone: 'error',
        title: 'Submit Failed',
        message: extractTradeDeskErrorMessage(error, 'The order submission could not be completed.')
      });
    }
  });

  const cancelMutation = useMutation({
    mutationFn: async (order: TradeOrder) => {
      if (!selectedAccount) {
        throw new Error('Select an account before cancelling.');
      }
      setCancellingOrderId(order.orderId);
      return tradeDeskApi.cancelOrder(selectedAccount.accountId, order.orderId, {
        accountId: selectedAccount.accountId,
        orderId: order.orderId,
        clientRequestId: createTradeDeskIdempotencyKey('cancel-client'),
        idempotencyKey: createTradeDeskIdempotencyKey('cancel'),
        reason: 'Operator cancel from trade desk.'
      });
    },
    onSuccess: (result) => {
      if (selectedAccount) {
        invalidateAccountQueries(queryClient, selectedAccount.accountId);
      }
      setWorkflowMessage({
        tone: result.cancelAccepted ? 'info' : 'warning',
        title: result.cancelAccepted ? 'Cancel Requested' : 'Cancel Blocked',
        message: result.cancelAccepted
          ? 'The cancel request was accepted.'
          : result.message || 'The cancel request was not accepted.'
      });
    },
    onError: (error) => {
      setWorkflowMessage({
        tone: 'error',
        title: 'Cancel Failed',
        message: extractTradeDeskErrorMessage(error, 'The cancel request could not be completed.')
      });
    },
    onSettled: () => setCancellingOrderId(null)
  });

  if (accountsQuery.isLoading) {
    return <PageLoader text="Loading trade accounts..." />;
  }

  if (accountsQuery.error && !accounts.length) {
    return (
      <div className="space-y-6">
        <CommandStrip
          kicker="Trade Desk"
          title="Trade Desk"
          subtitle="Execution entry is unavailable until the trade account snapshot can be loaded."
        />
        <QueryStateBoundary
          error={accountsQuery.error}
          errorTitle="Account Snapshot Unavailable"
          errorMessage={(error) =>
            extractTradeDeskErrorMessage(error, 'The trade account list could not be loaded.')
          }
          onRetry={() => {
            void accountsQuery.refetch();
          }}
        >
          {null}
        </QueryStateBoundary>
      </div>
    );
  }

  if (!selectedAccount) {
    return (
      <div className="space-y-6">
        <CommandStrip
          kicker="Trade Desk"
          title="Trade Desk"
          subtitle="No configured trade accounts are available."
        />
        <StatePanel
          tone="empty"
          title="No Trade Accounts"
          message="Configure account mappings in the control plane before using the trade desk."
        />
      </div>
    );
  }

  const positions = positionsQuery.data?.positions ?? [];
  const openOrders = ordersQuery.data?.orders ?? [];
  const orderHistory = historyQuery.data?.orders ?? [];
  const blotterRows = blotterQuery.data?.rows ?? [];
  const cancelUnavailableReason = !selectedAccount.capabilities.supportsEquities
    ? 'Equity order cancellation is not supported for this account.'
    : !selectedAccount.capabilities.canCancel
      ? 'Order cancellation is not supported for this account.'
      : selectedAccount.capabilities.readOnly
        ? selectedAccount.capabilities.unsupportedReason || 'This account is read-only.'
        : null;
  const workflowStep = getWorkflowStep(preview, submitReceipt);

  const resetVerificationState = () => {
    setPreview(null);
    setLiveConfirmed(false);
    setAcknowledgedRiskCheckIds(new Set());
  };

  const handleDraftChange = (nextDraft: OrderDraft) => {
    setDraft(nextDraft);
    setSubmitReceipt(null);
    setWorkflowMessage(null);
    resetVerificationState();
  };

  const handleAccountChange = (accountId: string) => {
    setSelectedAccountId(accountId);
    setSubmitReceipt(null);
    setWorkflowMessage(null);
    resetVerificationState();
  };

  const handleNewOrder = () => {
    setDraft(EMPTY_DRAFT);
    setSizingMode('quantity');
    setSubmitReceipt(null);
    setWorkflowMessage(null);
    resetVerificationState();
  };

  const requestCancel = (order: TradeOrder) => {
    if (selectedAccount.environment === 'live') {
      setPendingLiveCancelOrder(order);
      return;
    }
    cancelMutation.mutate(order);
  };

  const confirmLiveCancel = () => {
    if (!pendingLiveCancelOrder) {
      return;
    }
    const order = pendingLiveCancelOrder;
    setPendingLiveCancelOrder(null);
    cancelMutation.mutate(order);
  };

  return (
    <div className="space-y-6">
      <CommandStrip
        data-testid="trade-desk-command-strip"
        kicker="Trade Desk"
        title="Trade Desk"
        subtitle={`${selectedAccount.name} routes through ${brokerLabel(selectedAccount.provider)} with ${selectedAccount.environment.toUpperCase()} execution labeling.`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1 sm:min-w-[16rem]">
              <Select value={selectedAccount.accountId} onValueChange={handleAccountChange}>
                <SelectTrigger aria-label="Trade account">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.accountId} value={account.accountId}>
                      {account.name} · {account.environment.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                activeAccountId && invalidateAccountQueries(queryClient, activeAccountId)
              }
            >
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Button asChild type="button" variant="secondary">
              <Link to={buildTradeMonitorPath(activeAccountId)}>View in Trade Monitor</Link>
            </Button>
          </div>
        }
        metrics={[
          {
            label: 'Environment',
            value: selectedAccount.environment.toUpperCase(),
            detail: brokerLabel(selectedAccount.provider),
            icon: <BadgeDollarSign className="size-4" />
          },
          {
            label: 'Readiness',
            value: titleCase(selectedAccount.readiness),
            detail: selectedAccount.readinessReason ?? 'No blocker reported',
            icon: <ShieldCheck className="size-4" />
          },
          {
            label: 'Cash',
            value: formatCurrency(selectedAccount.cash),
            detail: `Buying power ${formatCurrency(selectedAccount.buyingPower)}`,
            icon: <BadgeDollarSign className="size-4" />
          },
          {
            label: 'Open Orders',
            value: selectedAccount.openOrderCount,
            detail: `${selectedAccount.positionCount} positions`,
            icon: <FileClock className="size-4" />
          }
        ]}
      />

      <WorkflowStepper step={workflowStep} />

      {workflowMessage ? (
        <PersistentStatusBanner
          tone={workflowMessage.tone === 'info' ? 'info' : workflowMessage.tone}
          title={workflowMessage.title}
          message={workflowMessage.message}
          testId="trade-workflow-banner"
        />
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(normalizeTradeWorkspaceTab(value))}
        className="gap-4"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList aria-label="Trade workspace sections" className="h-10 min-w-max">
            <TabsTrigger value="execute">Execute</TabsTrigger>
            <TabsTrigger value="monitor">Monitor</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="positions">Positions</TabsTrigger>
            <TabsTrigger value="blotter">Blotter</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
        </div>

        <TradeWorkspaceTabPanel value="execute" active={activeTab === 'execute'} forceMount>
          <DeskGrid className="xl:grid-cols-[18rem_minmax(0,1fr)_24rem]">
            <DeskControlsRail
              account={selectedAccount}
              detail={selectedDetail}
              detailErrorMessage={detailErrorMessage}
              liveConfirmed={liveConfirmed}
            />

            <div className="min-w-0 space-y-5">
              {detailErrorMessage ? (
                <PersistentStatusBanner
                  tone="error"
                  title="Account Detail Unavailable"
                  message={detailErrorMessage}
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void detailQuery.refetch();
                      }}
                    >
                      Retry
                    </Button>
                  }
                  testId="trade-detail-error-banner"
                />
              ) : null}

              {submitReceipt ? (
                <OrderReceiptPanel receipt={submitReceipt} onNewOrder={handleNewOrder} />
              ) : (
                <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,0.95fr)]">
                  <OrderTicket
                    account={selectedAccount}
                    detail={selectedDetail}
                    draft={draft}
                    sizingMode={sizingMode}
                    onDraftChange={handleDraftChange}
                    onSizingModeChange={setSizingMode}
                    onPreview={() => previewMutation.mutate()}
                    previewPending={previewMutation.isPending}
                    detailErrorMessage={detailErrorMessage}
                  />

                  <OrderVerificationPanel
                    account={selectedAccount}
                    preview={preview}
                    positions={positions}
                    openOrders={openOrders}
                    acknowledgedRiskCheckIds={acknowledgedRiskCheckIds}
                    liveConfirmed={liveConfirmed}
                    onSubmit={() => submitMutation.mutate()}
                    onChangeOrder={resetVerificationState}
                    onLiveConfirmedChange={setLiveConfirmed}
                    onRiskAcknowledgementChange={(checkId, checked) => {
                      setAcknowledgedRiskCheckIds((current) => {
                        const next = new Set(current);
                        if (checked) {
                          next.add(checkId);
                        } else {
                          next.delete(checkId);
                        }
                        return next;
                      });
                    }}
                    submitPending={submitMutation.isPending}
                    detailErrorMessage={detailErrorMessage}
                  />
                </div>
              )}

              <Tabs defaultValue="orders" className="mcm-panel p-5">
                <div className="-mx-1 overflow-x-auto px-1">
                  <TabsList className="min-w-max">
                    <TabsTrigger value="orders">Open Orders</TabsTrigger>
                    <TabsTrigger value="positions">Positions</TabsTrigger>
                    <TabsTrigger value="options">Options Capability</TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="orders" className="mt-5">
                  <QueryStateBoundary
                    isLoading={ordersQuery.isLoading}
                    loadingText="Loading open orders..."
                    error={ordersQuery.error}
                    errorTitle="Open Orders Unavailable"
                    errorMessage={(error) =>
                      extractTradeDeskErrorMessage(
                        error,
                        'Open orders could not be loaded for this account.'
                      )
                    }
                    onRetry={() => {
                      void ordersQuery.refetch();
                    }}
                  >
                    <OrdersTable
                      orders={openOrders}
                      onCancel={requestCancel}
                      cancellingOrderId={cancellingOrderId}
                      cancelUnavailableReason={cancelUnavailableReason}
                      emptyMessage="No open orders are currently staged for this account."
                    />
                  </QueryStateBoundary>
                </TabsContent>
                <TabsContent value="positions" className="mt-5">
                  <QueryStateBoundary
                    isLoading={positionsQuery.isLoading}
                    loadingText="Loading positions..."
                    error={positionsQuery.error}
                    errorTitle="Positions Unavailable"
                    errorMessage={(error) =>
                      extractTradeDeskErrorMessage(
                        error,
                        'Positions could not be loaded for this account.'
                      )
                    }
                    onRetry={() => {
                      void positionsQuery.refetch();
                    }}
                  >
                    <PositionsTable positions={positions} variant="desk" />
                  </QueryStateBoundary>
                </TabsContent>
                <TabsContent value="options" className="mt-5">
                  <OptionStrategyReviewPanel
                    ladder={optionLadderQuery.data}
                    isLoading={optionLadderQuery.isLoading}
                    error={optionLadderQuery.error}
                    onRetry={() => {
                      void optionLadderQuery.refetch();
                    }}
                  />
                </TabsContent>
              </Tabs>
            </div>
          </DeskGrid>
        </TradeWorkspaceTabPanel>

        <TradeWorkspaceTabPanel value="monitor" active={activeTab === 'monitor'}>
          <div className="space-y-5">
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">All Accounts</h2>
                  <p className="text-sm text-muted-foreground">
                    Cross-account readiness, P&amp;L, positions, order flow, and trader controls.
                  </p>
                </div>
                <div className="text-sm text-muted-foreground">
                  Total cash {formatCurrency(accountTotals.cash)}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {accounts.map((account) => (
                  <MonitorAccountCard
                    key={account.accountId}
                    account={account}
                    selected={account.accountId === activeAccountId}
                    activeAlerts={activeAlertCount(
                      account,
                      account.accountId === activeAccountId ? selectedDetail : null
                    )}
                    onSelect={() => setSelectedAccountId(account.accountId)}
                  />
                ))}
              </div>
            </section>

            <div className="grid gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
              <SelectedAccountRail
                account={selectedAccount}
                detail={selectedDetail}
                detailLoading={detailQuery.isLoading}
              />
              <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="mcm-panel p-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                    Accounts
                  </div>
                  <div className="mt-2 text-2xl font-black">{accounts.length}</div>
                  <div className="text-sm text-muted-foreground">
                    {accounts.filter((account) => account.readiness === 'ready').length} ready
                  </div>
                </div>
                <div className="mcm-panel p-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                    Day P&amp;L
                  </div>
                  <div className={`mt-2 text-2xl font-black ${pnlClassName(accountTotals.dayPnl)}`}>
                    {formatCurrency(accountTotals.dayPnl)}
                  </div>
                  <div className={pnlClassName(accountTotals.unrealizedPnl)}>
                    Unrealized {formatCurrency(accountTotals.unrealizedPnl)}
                  </div>
                </div>
                <div className="mcm-panel p-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                    Open Risk
                  </div>
                  <div className="mt-2 text-2xl font-black">{accountTotals.openOrders} orders</div>
                  <div className="text-sm text-muted-foreground">
                    {accountTotals.positions} positions
                  </div>
                </div>
                <div className="mcm-panel p-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                    Trader Alerts
                  </div>
                  <div className="mt-2 text-2xl font-black">{accountTotals.alerts}</div>
                  <div className="text-sm text-muted-foreground">
                    Buying power {formatCurrency(accountTotals.buyingPower)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </TradeWorkspaceTabPanel>

        <TradeWorkspaceTabPanel value="orders" active={activeTab === 'orders'}>
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="mcm-panel min-w-0 space-y-4 p-5">
              <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
                Open Orders
              </h2>
              <QueryStateBoundary
                isLoading={ordersQuery.isLoading}
                loadingText="Loading open orders..."
                error={ordersQuery.error}
                errorTitle="Open Orders Unavailable"
                errorMessage={(error) =>
                  extractTradeDeskErrorMessage(
                    error,
                    'Open orders could not be loaded for this account.'
                  )
                }
                onRetry={() => {
                  void ordersQuery.refetch();
                }}
              >
                <OrdersTable
                  orders={openOrders}
                  onCancel={requestCancel}
                  cancellingOrderId={cancellingOrderId}
                  cancelUnavailableReason={cancelUnavailableReason}
                  emptyMessage="No open orders are currently staged for this account."
                />
              </QueryStateBoundary>
            </section>

            <section className="mcm-panel min-w-0 space-y-4 p-5">
              <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
                Order History
              </h2>
              <QueryStateBoundary
                isLoading={historyQuery.isLoading}
                loadingText="Loading order history..."
                error={historyQuery.error}
                errorTitle="History Unavailable"
                errorMessage={(error) =>
                  extractTradeDeskErrorMessage(
                    error,
                    'Order history could not be loaded for this account.'
                  )
                }
                onRetry={() => {
                  void historyQuery.refetch();
                }}
              >
                <OrdersTable
                  orders={orderHistory}
                  emptyTitle="No History"
                  emptyMessage="No historical orders were returned for this account."
                />
              </QueryStateBoundary>
            </section>
          </div>
        </TradeWorkspaceTabPanel>

        <TradeWorkspaceTabPanel value="positions" active={activeTab === 'positions'}>
          <section className="mcm-panel min-w-0 space-y-4 p-5">
            <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
              Positions
            </h2>
            <QueryStateBoundary
              isLoading={positionsQuery.isLoading}
              loadingText="Loading positions..."
              error={positionsQuery.error}
              errorTitle="Positions Unavailable"
              errorMessage={(error) =>
                extractTradeDeskErrorMessage(
                  error,
                  'Positions could not be loaded for this account.'
                )
              }
              onRetry={() => {
                void positionsQuery.refetch();
              }}
            >
              <PositionsTable positions={positions} />
            </QueryStateBoundary>
          </section>
        </TradeWorkspaceTabPanel>

        <TradeWorkspaceTabPanel value="blotter" active={activeTab === 'blotter'}>
          <section className="mcm-panel min-w-0 space-y-4 p-5">
            <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
              Blotter
            </h2>
            <QueryStateBoundary
              isLoading={blotterQuery.isLoading}
              loadingText="Loading trader blotter..."
              error={blotterQuery.error}
              errorTitle="Blotter Unavailable"
              errorMessage={(error) =>
                extractTradeDeskErrorMessage(
                  error,
                  'Blotter rows could not be loaded for this account.'
                )
              }
              onRetry={() => {
                void blotterQuery.refetch();
              }}
            >
              <BlotterTable rows={blotterRows} />
            </QueryStateBoundary>
          </section>
        </TradeWorkspaceTabPanel>

        <TradeWorkspaceTabPanel value="activity" active={activeTab === 'activity'}>
          <section className="mcm-panel min-w-0 space-y-4 p-5">
            <h2 className="text-sm font-black uppercase tracking-[0.16em] text-muted-foreground">
              Activity
            </h2>
            <QueryStateBoundary
              isLoading={detailQuery.isLoading && !selectedDetail}
              loadingText="Loading activity..."
              error={detailQuery.error}
              errorTitle="Activity Unavailable"
              errorMessage={(error) =>
                extractTradeDeskErrorMessage(
                  error,
                  'Recent account activity could not be loaded for this account.'
                )
              }
              onRetry={() => {
                void detailQuery.refetch();
              }}
            >
              <ActivityTimeline events={selectedDetail?.recentAuditEvents ?? []} />
            </QueryStateBoundary>
          </section>
        </TradeWorkspaceTabPanel>
      </Tabs>

      <LiveCancelConfirmDialog
        order={pendingLiveCancelOrder}
        open={Boolean(pendingLiveCancelOrder)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingLiveCancelOrder(null);
          }
        }}
        onConfirm={confirmLiveCancel}
      />
    </div>
  );
}

export function TradeDeskPage() {
  return <TradeWorkspacePage />;
}
