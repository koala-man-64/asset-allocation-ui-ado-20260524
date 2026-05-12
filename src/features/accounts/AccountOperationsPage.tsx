import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Cable,
  ExternalLink,
  FileText,
  KeyRound,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wifi
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { useConfirmAction } from '@/app/components/common/ConfirmActionDialog';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/app/components/ui/dialog';
import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/app/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { Textarea } from '@/app/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/app/components/ui/toggle-group';
import { cn } from '@/app/components/ui/utils';
import { AccountsSummaryPanel } from '@/features/accounts/components/AccountsSummaryPanel';
import { AccountConfigurationPanel } from '@/features/accounts/components/AccountConfigurationPanel';
import {
  accountMatchesBoardFilters,
  getAccountActionAvailability
} from '@/features/accounts/lib/accountMonitoring';
import type {
  AccountActionAvailability,
  AccountProvider,
  AccountBoardScope,
  AccountMonitoringSnapshot,
  AccountStatusFilter,
  BrokerFilter
} from '@/features/accounts/lib/accountMonitoring';
import { buildAccountSummaryMetrics } from '@/features/accounts/lib/accountSummary';
import {
  accountAssignmentDetail,
  accountAssignmentTitle,
  alertToneClass,
  compactMetricToneClass,
  formatCurrency,
  formatNumber,
  formatTimestamp,
  sortAccountsByPriority,
  statusBadgeVariant,
  tradeReadinessLabel
} from '@/features/accounts/lib/accountPresentation';
import {
  ActivityTimeline,
  BlotterTable,
  OrdersTable,
  PositionsTable
} from '@/features/trade-desk/tradeDeskComponents';
import {
  buildTradeDeskPath,
  buildTradeMonitorPath,
  environmentVariant,
  extractTradeDeskErrorMessage,
  titleCase
} from '@/features/trade-desk/tradeDeskUtils';
import { accountOperationsApi, accountOperationsKeys } from '@/services/accountOperationsApi';
import type {
  BrokerOAuthEnvironment,
  BrokerOAuthProvider,
  BrokerOAuthSessionStatus,
  ETradeConnectStartResponse
} from '@/services/accountOperationsApi';
import { ApiError } from '@/services/apiService';
import { DataService } from '@/services/DataService';
import { tradeDeskApi, tradeDeskKeys } from '@/services/tradeDeskApi';
import type {
  TradeAccountDetailView,
  TradeAccountSummaryView,
  TradeBlotterRow
} from '@/services/tradeDeskModels';
import type {
  BrokerAccountAlert,
  BrokerAccountConfiguration,
  BrokerAccountDetail,
  BrokerAccountExecutionPosture,
  BrokerAccountAllocationUpdateRequest,
  BrokerHealthTone,
  BrokerAccountOnboardingCandidate,
  BrokerAccountOnboardingEnvironment,
  BrokerAccountOnboardingResponse,
  BrokerAccountSummary,
  BrokerSyncStatus,
  BrokerSyncScope,
  BrokerTradeReadiness,
  BrokerTradingPolicyUpdateRequest,
  BrokerVendor
} from '@/types/brokerAccounts';
import type { TradeDataFreshness, TradeOrder, TradePosition } from '@asset-allocation/contracts';

type DetailTab = 'overview' | 'connectivity' | 'risk' | 'monitoring' | 'activity' | 'configuration';

type CapabilityQueryState = {
  detail: BrokerAccountDetail | null;
  loading: boolean;
  error: unknown;
};

type AccountActionDialogTarget =
  | { kind: 'refresh'; account: BrokerAccountSummary }
  | { kind: 'reconnect'; account: BrokerAccountSummary }
  | { kind: 'pause_sync'; account: BrokerAccountSummary }
  | { kind: 'resume_sync'; account: BrokerAccountSummary }
  | { kind: 'acknowledge_alert'; account: BrokerAccountSummary; alert: BrokerAccountAlert };

type AccountActionDialogPayload = {
  reason: string;
  scope: BrokerSyncScope;
};

type AccountRemovalTarget = BrokerAccountSummary;

type AccountRemovalPayload = {
  account: BrokerAccountSummary;
  reason: string;
};

type OnboardingStep = 'provider' | 'candidates' | 'setup' | 'review';
type ETradeOnboardingEnvironment = Extract<BrokerAccountOnboardingEnvironment, 'sandbox' | 'live'>;
type BrokerOAuthScopeId = `${BrokerOAuthProvider}:${BrokerOAuthEnvironment}`;
type BrokerOAuthCardStatus =
  | 'connected'
  | 'pending'
  | 'needs_authorization'
  | 'unconfigured'
  | 'role_denied'
  | 'unknown';

type BrokerOAuthScope = {
  id: BrokerOAuthScopeId;
  provider: BrokerOAuthProvider;
  environment: BrokerOAuthEnvironment;
  label: string;
};

type BrokerOAuthScopeView = BrokerOAuthScope & {
  accountCount: number;
  status: BrokerOAuthSessionStatus | null;
  error: unknown;
  loading: boolean;
  fetching: boolean;
  dataUpdatedAt: number;
  verifier: string;
  authorizeUrl?: string | null;
};

type AccountMonitoringData = {
  tradeAccount: TradeAccountSummaryView | null;
  tradeAccountsError: unknown;
  tradeDetail: TradeAccountDetailView | null;
  tradeDetailLoading: boolean;
  tradeDetailError: unknown;
  positions: readonly TradePosition[];
  positionsFreshness: TradeDataFreshness | null;
  positionsLoading: boolean;
  positionsError: unknown;
  orders: readonly TradeOrder[];
  ordersLoading: boolean;
  ordersError: unknown;
  history: readonly TradeOrder[];
  historyLoading: boolean;
  historyError: unknown;
  blotterRows: readonly TradeBlotterRow[];
  blotterLoading: boolean;
  blotterError: unknown;
};

const EMPTY_ACCOUNTS: readonly BrokerAccountSummary[] = [];
const EMPTY_TRADE_ACCOUNTS: readonly TradeAccountSummaryView[] = [];
const EMPTY_POSITIONS: readonly TradePosition[] = [];
const EMPTY_ORDERS: readonly TradeOrder[] = [];
const EMPTY_BLOTTER_ROWS: readonly TradeBlotterRow[] = [];
const ACCOUNT_POLICY_WRITE_ROLE = 'AssetAllocation.AccountPolicy.Write';
const ACCOUNT_POLICY_SESSION_QUERY_KEY = ['account-operations', 'auth-session'] as const;
const ACCOUNT_POLICY_WRITE_REQUIRED_MESSAGE = `Add Account requires ${ACCOUNT_POLICY_WRITE_ROLE}. Ask an administrator to grant the role, then sign out and back in.`;
const ACCOUNT_POLICY_WRITE_CHECKING_MESSAGE =
  'Checking your account-policy role assignment before opening Add Account.';
const ACCOUNT_REMOVE_WRITE_REQUIRED_MESSAGE = `Remove Account requires ${ACCOUNT_POLICY_WRITE_ROLE}. Ask an administrator to grant the role, then sign out and back in.`;
const ACCOUNT_REMOVE_WRITE_CHECKING_MESSAGE =
  'Checking your account-policy role assignment before enabling account removal.';
const MISSING_REQUIRED_ROLE_PATTERN = /missing required roles?:/i;
const REQUEST_ID_PATTERN = /\[requestId=([^\]]+)\]/i;
const OAUTH_DEFAULT_REFETCH_INTERVAL_MS = 30000;
const OAUTH_PENDING_REFETCH_INTERVAL_MS = 5000;
const BROKER_OAUTH_SCOPES: readonly BrokerOAuthScope[] = [
  {
    id: 'etrade:sandbox',
    provider: 'etrade',
    environment: 'sandbox',
    label: 'E*TRADE sandbox'
  },
  {
    id: 'etrade:live',
    provider: 'etrade',
    environment: 'live',
    label: 'E*TRADE live'
  },
  {
    id: 'schwab:live',
    provider: 'schwab',
    environment: 'live',
    label: 'Schwab live'
  }
];

function tradeSyncStatus(account: TradeAccountSummaryView): BrokerSyncStatus {
  const states = [
    account.freshness.balancesState,
    account.freshness.positionsState,
    account.freshness.ordersState
  ];

  if (states.every((state) => state === 'fresh')) {
    return 'fresh';
  }

  if (states.some((state) => state === 'stale')) {
    return 'stale';
  }

  return 'never_synced';
}

function tradeOverallStatus(
  account: TradeAccountSummaryView,
  syncStatus: BrokerSyncStatus
): BrokerHealthTone {
  if (
    account.readiness === 'blocked' ||
    account.killSwitchActive ||
    !account.capabilities.canReadAccount
  ) {
    return 'critical';
  }

  if (
    account.readiness === 'review' ||
    account.capabilities.readOnly ||
    syncStatus !== 'fresh' ||
    account.unresolvedAlertCount > 0
  ) {
    return 'warning';
  }

  return 'healthy';
}

function tradeConnectionHealth(
  account: TradeAccountSummaryView,
  syncStatus: BrokerSyncStatus,
  overallStatus: BrokerHealthTone
): BrokerAccountSummary['connectionHealth'] {
  const canReadAccount = account.capabilities.canReadAccount;
  const lastObservedAt = account.snapshotAsOf ?? account.lastSyncedAt ?? null;
  const failureMessage = !canReadAccount
    ? account.capabilities.unsupportedReason ||
      account.readinessReason ||
      'Trade account cannot be read.'
    : account.readiness === 'blocked' || account.killSwitchActive
      ? account.readinessReason || 'Account trading is blocked.'
      : null;

  return {
    overallStatus,
    authStatus: canReadAccount ? 'authenticated' : 'not_connected',
    connectionState: !canReadAccount
      ? 'disconnected'
      : syncStatus === 'fresh'
        ? 'connected'
        : 'degraded',
    syncStatus,
    lastCheckedAt: lastObservedAt,
    lastSuccessfulSyncAt:
      syncStatus === 'fresh' || syncStatus === 'stale' ? (account.lastSyncedAt ?? null) : null,
    lastFailedSyncAt: null,
    authExpiresAt: null,
    staleReason: syncStatus === 'stale' ? (account.freshness.staleReason ?? null) : null,
    failureMessage,
    syncPaused: false
  };
}

function brokerSummaryFromTradeAccount(account: TradeAccountSummaryView): BrokerAccountSummary {
  const syncStatus = tradeSyncStatus(account);
  const overallStatus = tradeOverallStatus(account, syncStatus);

  return {
    accountId: account.accountId,
    broker: account.provider,
    name: account.name,
    accountNumberMasked: account.accountNumberMasked,
    baseCurrency: account.baseCurrency,
    overallStatus,
    tradeReadiness: account.readiness,
    tradeReadinessReason: account.readinessReason,
    highestAlertSeverity: account.unresolvedAlertCount > 0 ? 'warning' : null,
    connectionHealth: tradeConnectionHealth(account, syncStatus, overallStatus),
    equity: account.equity,
    cash: account.cash,
    buyingPower: account.buyingPower,
    openPositionCount: account.positionCount,
    openOrderCount: account.openOrderCount,
    lastSyncedAt: account.lastSyncedAt,
    snapshotAsOf: account.snapshotAsOf,
    activePortfolioName: null,
    strategyLabel: null,
    configurationVersion: account.policyVersion ?? null,
    allocationSummary: null,
    alertCount: account.unresolvedAlertCount
  };
}

function populateExistingTradeAccounts(
  brokerAccounts: readonly BrokerAccountSummary[],
  tradeAccounts: readonly TradeAccountSummaryView[]
): readonly BrokerAccountSummary[] {
  if (!tradeAccounts.length) {
    return brokerAccounts;
  }

  const knownAccountIds = new Set(brokerAccounts.map((account) => account.accountId));
  const missingBrokerAccounts = tradeAccounts
    .filter((account) => !knownAccountIds.has(account.accountId))
    .map(brokerSummaryFromTradeAccount);

  return missingBrokerAccounts.length
    ? [...brokerAccounts, ...missingBrokerAccounts]
    : brokerAccounts;
}

function hasGrantedRole(grantedRoles: readonly string[] | null | undefined, role: string): boolean {
  return Boolean(grantedRoles?.includes(role));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? 'Unknown error');
}

function requestIdFromError(error: unknown): string | null {
  const match = errorMessage(error).match(REQUEST_ID_PATTERN);
  return match?.[1]?.trim() || null;
}

function isMissingAccountPolicyWriteRoleError(error: unknown): boolean {
  const message = errorMessage(error);
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    MISSING_REQUIRED_ROLE_PATTERN.test(message) &&
    message.includes(ACCOUNT_POLICY_WRITE_ROLE)
  );
}

function discoveryFailureFeedback(error: unknown): { message: string; requestId: string | null } {
  if (isMissingAccountPolicyWriteRoleError(error)) {
    return {
      message: ACCOUNT_POLICY_WRITE_REQUIRED_MESSAGE,
      requestId: requestIdFromError(error)
    };
  }

  return {
    message: errorMessage(error),
    requestId: requestIdFromError(error)
  };
}

const ACTION_REASON_PRESETS: Record<AccountActionDialogTarget['kind'], string[]> = {
  refresh: [
    'Refresh requested before rebalance review.',
    'Refresh requested after broker sync warning.',
    'Refresh requested for stale account snapshot.'
  ],
  reconnect: [
    'Reconnect requested after broker session expiry.',
    'Reconnect requested before execution window.',
    'Reconnect requested after authentication warning.'
  ],
  pause_sync: [
    'Sync paused while account exception is investigated.',
    'Sync paused during broker maintenance window.',
    'Sync paused to prevent stale data overwrite.'
  ],
  resume_sync: [
    'Sync resumed after exception review.',
    'Sync resumed after broker maintenance cleared.',
    'Sync resumed for normal monitoring.'
  ],
  acknowledge_alert: [
    'Acknowledged for active desk review.',
    'Acknowledged after operator triage.',
    'Acknowledged pending broker follow-up.'
  ]
};

const ACCOUNT_REMOVAL_REASON_PRESETS = [
  'Remove account after broker relationship was closed.',
  'Remove account created for testing or onboarding validation.',
  'Remove duplicate account configuration after review.'
];

const ONBOARDING_PROVIDERS: Array<{ value: BrokerVendor; label: string }> = [
  { value: 'alpaca', label: 'Alpaca' },
  { value: 'kalshi', label: 'Kalshi' },
  { value: 'etrade', label: 'E*TRADE' },
  { value: 'schwab', label: 'Schwab' }
];

const ONBOARDING_ENVIRONMENTS: Array<{
  value: BrokerAccountOnboardingEnvironment;
  label: string;
}> = [
  { value: 'paper', label: 'Paper' },
  { value: 'sandbox', label: 'Sandbox' },
  { value: 'live', label: 'Live' }
];

const ONBOARDING_PROVIDER_ENVIRONMENTS: Record<BrokerVendor, BrokerAccountOnboardingEnvironment[]> =
  {
    alpaca: ['paper', 'live'],
    etrade: ['sandbox', 'live'],
    schwab: ['live'],
    kalshi: ['paper', 'live']
  };

function defaultOnboardingEnvironment(provider: BrokerVendor): BrokerAccountOnboardingEnvironment {
  return ONBOARDING_PROVIDER_ENVIRONMENTS[provider][0] ?? 'paper';
}

function onboardingEnvironmentOptions(provider: BrokerVendor) {
  const supported = new Set(ONBOARDING_PROVIDER_ENVIRONMENTS[provider]);
  return ONBOARDING_ENVIRONMENTS.filter((option) => supported.has(option.value));
}

const ONBOARDING_POSTURES: Array<{
  value: BrokerAccountExecutionPosture;
  label: string;
  detail: string;
}> = [
  {
    value: 'monitor_only',
    label: 'Monitor only',
    detail: 'Read-only monitoring, no preview, submit, or cancel.'
  },
  {
    value: 'paper',
    label: 'Paper',
    detail: 'Paper execution posture for paper broker environments.'
  },
  {
    value: 'sandbox',
    label: 'Sandbox',
    detail: 'Sandbox execution posture for broker sandbox environments.'
  },
  {
    value: 'live',
    label: 'Live',
    detail: 'Live execution posture after backend live gates pass.'
  }
];

function brokerLabel(broker: AccountProvider): string {
  if (broker === 'alpaca') {
    return 'Alpaca';
  }

  if (broker === 'schwab') {
    return 'Schwab';
  }

  if (broker === 'kalshi') {
    return 'Kalshi';
  }

  return 'E*TRADE';
}

function pnlClassName(value?: number | null) {
  if (value === null || value === undefined || Number.isNaN(value) || value === 0) {
    return 'text-foreground';
  }
  return value > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-destructive';
}

function buildVerdict(snapshots: readonly AccountMonitoringSnapshot[]): {
  title: string;
  summary: string;
} {
  const criticalCount = snapshots.filter(
    ({ account, tradeAccount }) =>
      account.overallStatus === 'critical' ||
      account.tradeReadiness === 'blocked' ||
      tradeAccount?.readiness === 'blocked' ||
      tradeAccount?.killSwitchActive
  ).length;
  const needsActionCount = snapshots.filter(
    ({ account, tradeAccount }) =>
      account.overallStatus !== 'healthy' ||
      account.tradeReadiness !== 'ready' ||
      tradeAccount?.readiness !== 'ready' ||
      Boolean(tradeAccount?.capabilities.readOnly) ||
      (tradeAccount?.unresolvedAlertCount ?? 0) > 0
  ).length;

  if (criticalCount > 0) {
    return {
      title: 'Broker posture is offside.',
      summary:
        'At least one account is carrying a hard operational blocker. Reconnect or refresh the affected brokers before treating buying power as actionable.'
    };
  }

  if (needsActionCount > 0) {
    return {
      title: 'Broker posture is tradable, but not clean.',
      summary:
        'The board is usable, but stale sync state, review flags, or muted permissions are already creating execution drag. Clean the exceptions before the next rebalance window.'
    };
  }

  return {
    title: 'Broker posture is orderly.',
    summary:
      'Connectivity, sync freshness, and trade readiness are aligned across the configured accounts. The page can stay in scan mode instead of triage mode.'
  };
}

function freshnessLabel(state?: string | null): string {
  return state ? titleCase(state) : 'Not available';
}

function AccountActionButton({
  label,
  icon,
  availability,
  onClick,
  variant = 'outline'
}: {
  label: string;
  icon?: ReactNode;
  availability?: AccountActionAvailability;
  onClick: () => void;
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost';
}) {
  const disabled = availability ? !availability.allowed : false;

  return (
    <Button
      type="button"
      size="sm"
      variant={variant}
      disabled={disabled}
      title={availability?.reason ?? undefined}
      onClick={onClick}
    >
      {icon}
      {label}
    </Button>
  );
}

function getAccountRemovalAvailability({
  account,
  configuredAccountIds,
  busy,
  disabledReason
}: {
  account: BrokerAccountSummary;
  configuredAccountIds: ReadonlySet<string>;
  busy: boolean;
  disabledReason: string | null;
}): AccountActionAvailability {
  if (busy) {
    return { allowed: false, reason: 'Another account operation is still processing.' };
  }

  if (disabledReason) {
    return { allowed: false, reason: disabledReason };
  }

  if (!configuredAccountIds.has(account.accountId)) {
    return {
      allowed: false,
      reason:
        'This account is only visible from trade monitoring; no configured broker account row can be removed.'
    };
  }

  return { allowed: true, reason: null };
}

function accountExceptionText(
  account: BrokerAccountSummary,
  tradeAccount: TradeAccountSummaryView | null
): string {
  return (
    account.tradeReadinessReason ||
    account.connectionHealth.staleReason ||
    account.connectionHealth.failureMessage ||
    tradeAccount?.readinessReason ||
    tradeAccount?.capabilities.unsupportedReason ||
    'No active exception.'
  );
}

function AccountLedgerActionButton({
  label,
  icon,
  availability,
  onClick,
  variant = 'outline'
}: {
  label: string;
  icon: ReactNode;
  availability?: AccountActionAvailability;
  onClick: () => void;
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost';
}) {
  const disabled = availability ? !availability.allowed : false;

  return (
    <Button
      type="button"
      size="icon"
      variant={variant}
      aria-label={label}
      title={availability?.reason ?? label}
      disabled={disabled}
      className="size-7"
      onClick={onClick}
    >
      {icon}
    </Button>
  );
}

function AccountLedgerRow({
  snapshot,
  capabilityState,
  onOpenDetail,
  onRefresh,
  onReconnect,
  onTogglePause,
  onRemove,
  removeAvailability,
  busy
}: {
  snapshot: AccountMonitoringSnapshot;
  capabilityState: CapabilityQueryState;
  onOpenDetail: () => void;
  onRefresh: () => void;
  onReconnect: () => void;
  onTogglePause: () => void;
  onRemove: () => void;
  removeAvailability: AccountActionAvailability;
  busy: boolean;
}) {
  const { account, tradeAccount } = snapshot;
  const capabilities = capabilityState.detail?.capabilities ?? null;
  const pauseAction = account.connectionHealth.syncPaused ? 'resume_sync' : 'pause_sync';
  const pauseLabel = account.connectionHealth.syncPaused ? 'Resume Sync' : 'Pause Sync';
  const capabilityInput = {
    account,
    capabilities,
    capabilitiesLoading: capabilityState.loading,
    capabilitiesError: capabilityState.error,
    busy
  };
  const refreshAvailability = getAccountActionAvailability({
    ...capabilityInput,
    action: 'refresh'
  });
  const pauseAvailability = getAccountActionAvailability({
    ...capabilityInput,
    action: pauseAction
  });
  const reconnectAvailability = getAccountActionAvailability({
    ...capabilityInput,
    action: 'reconnect'
  });
  const freshness = tradeAccount?.freshness;
  const exceptionText = accountExceptionText(account, tradeAccount);

  return (
    <TableRow className="h-[64px]" data-testid={`account-card-${account.accountId}`}>
      <TableCell className="sticky left-0 z-10 min-w-[16rem] max-w-[18rem] bg-card group-hover:bg-[#14213a]">
        <div className="min-w-0 space-y-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-display text-sm font-semibold text-foreground">
              {account.name}
            </span>
            <Badge variant="outline">{brokerLabel(account.broker)}</Badge>
            {account.accountNumberMasked ? (
              <Badge variant="secondary">{account.accountNumberMasked}</Badge>
            ) : null}
          </div>
          <div
            className="truncate text-[11px] text-muted-foreground"
            title={`${accountAssignmentTitle(account)} | ${accountAssignmentDetail(account)}`}
          >
            {accountAssignmentTitle(account)} | {accountAssignmentDetail(account)}
          </div>
        </div>
      </TableCell>

      <TableCell className="min-w-[12rem]">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={statusBadgeVariant(account.overallStatus)}>
            {account.overallStatus.toUpperCase()}
          </Badge>
          <Badge variant={statusBadgeVariant(account.tradeReadiness)}>
            {tradeReadinessLabel(account.tradeReadiness)}
          </Badge>
          {tradeAccount ? (
            <Badge variant={environmentVariant(tradeAccount.environment)}>
              {tradeAccount.environment.toUpperCase()}
            </Badge>
          ) : (
            <Badge variant="outline">Monitor n/a</Badge>
          )}
          {tradeAccount?.killSwitchActive ? <Badge variant="destructive">Kill switch</Badge> : null}
          {tradeAccount?.capabilities.readOnly ? (
            <Badge variant="secondary">Read only</Badge>
          ) : null}
        </div>
      </TableCell>

      <TableCell className="min-w-[14rem] max-w-[16rem]">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={statusBadgeVariant(account.connectionHealth.syncStatus)}>
            {account.connectionHealth.syncStatus}
          </Badge>
          <Badge variant={statusBadgeVariant(account.connectionHealth.connectionState)}>
            {account.connectionHealth.connectionState}
          </Badge>
        </div>
        <div className="mt-1 truncate text-[11px] text-muted-foreground" title={exceptionText}>
          {exceptionText}
        </div>
      </TableCell>

      <TableCell className="min-w-[9rem] text-right">
        <div className="font-mono text-sm font-semibold">
          {formatCurrency(account.buyingPower, account.baseCurrency)}
        </div>
        <div className="text-[11px] text-muted-foreground">
          E {formatCurrency(account.equity, account.baseCurrency)} / C{' '}
          {formatCurrency(account.cash, account.baseCurrency)}
        </div>
      </TableCell>

      <TableCell className="min-w-[9rem] text-right">
        <div
          className={cn('font-mono text-sm font-semibold', pnlClassName(tradeAccount?.pnl?.dayPnl))}
        >
          {formatCurrency(tradeAccount?.pnl?.dayPnl, account.baseCurrency)}
        </div>
        <div className="text-[11px] text-muted-foreground">
          N {formatCurrency(tradeAccount?.pnl?.netExposure, account.baseCurrency)} / G{' '}
          {formatCurrency(tradeAccount?.pnl?.grossExposure, account.baseCurrency)}
        </div>
      </TableCell>

      <TableCell className="min-w-[9rem] text-right">
        <div className="font-mono text-sm font-semibold">
          {formatNumber(tradeAccount?.positionCount ?? account.openPositionCount)} pos
        </div>
        <div className="text-[11px] text-muted-foreground">
          {formatNumber(tradeAccount?.openOrderCount ?? account.openOrderCount)} orders /{' '}
          {freshnessLabel(freshness?.ordersState)}
        </div>
      </TableCell>

      <TableCell className="min-w-[12rem]">
        <div className="flex items-center justify-end gap-1.5">
          <AccountLedgerActionButton
            label="Open Dossier"
            icon={<FileText className="size-3.5" />}
            variant="secondary"
            onClick={onOpenDetail}
          />
          <AccountLedgerActionButton
            label="Refresh Now"
            icon={<RefreshCw className="size-3.5" />}
            availability={refreshAvailability}
            onClick={onRefresh}
          />
          <AccountLedgerActionButton
            label={pauseLabel}
            icon={
              account.connectionHealth.syncPaused ? (
                <Play className="size-3.5" />
              ) : (
                <Pause className="size-3.5" />
              )
            }
            availability={pauseAvailability}
            onClick={onTogglePause}
          />
          <AccountLedgerActionButton
            label="Reconnect"
            icon={<Wifi className="size-3.5" />}
            availability={reconnectAvailability}
            onClick={onReconnect}
          />
          <AccountLedgerActionButton
            label="Remove Account"
            icon={<Trash2 className="size-3.5" />}
            availability={removeAvailability}
            variant="destructive"
            onClick={onRemove}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

function brokerOAuthStatus(view: BrokerOAuthScopeView): BrokerOAuthCardStatus {
  if (view.error instanceof ApiError) {
    if (view.error.status === 403) {
      return 'role_denied';
    }
    if (view.error.status === 503) {
      return 'unconfigured';
    }
    return 'unknown';
  }

  if (!view.status) {
    return 'unknown';
  }

  if (!view.status.configured) {
    return 'unconfigured';
  }

  if (view.status.connected) {
    return 'connected';
  }

  if (view.status.pendingConnect) {
    return 'pending';
  }

  return 'needs_authorization';
}

function brokerOAuthStatusLabel(status: BrokerOAuthCardStatus): string {
  if (status === 'connected') return 'Connected';
  if (status === 'pending') return 'Authorization pending';
  if (status === 'needs_authorization') return 'Needs authorization';
  if (status === 'unconfigured') return 'Unconfigured';
  if (status === 'role_denied') return 'Role denied';
  return 'Unknown';
}

function brokerOAuthStatusVariant(
  status: BrokerOAuthCardStatus
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'connected') return 'default';
  if (status === 'pending' || status === 'needs_authorization') return 'secondary';
  if (status === 'role_denied') return 'destructive';
  return 'outline';
}

function brokerOAuthStatusMessage(view: BrokerOAuthScopeView, status: BrokerOAuthCardStatus) {
  if (view.loading) {
    return 'Loading OAuth status...';
  }

  if (status === 'role_denied') {
    return 'Your session cannot read this provider status.';
  }

  if (status === 'unconfigured') {
    return `${view.label} credentials or callback settings are not configured.`;
  }

  if (status === 'connected') {
    return view.status?.nearExpiry
      ? 'Connected; renewal is due soon.'
      : 'Connected for broker account reads.';
  }

  if (status === 'pending') {
    return `Authorization is pending until ${formatTimestamp(
      view.status?.pendingConnectExpiresAt
    )}.`;
  }

  if (status === 'needs_authorization') {
    return 'No active OAuth session. Start authorization before account reads are trusted.';
  }

  return view.error ? 'OAuth status could not be loaded.' : 'OAuth status has not reported yet.';
}

function BrokerOAuthStatusPanel({
  views,
  startingScopeId,
  completingScopeId,
  refreshAllBusy,
  onRefreshAll,
  onRefreshScope,
  onStartAuthorization,
  onVerifierChange,
  onCompleteETrade
}: {
  views: BrokerOAuthScopeView[];
  startingScopeId: BrokerOAuthScopeId | null;
  completingScopeId: BrokerOAuthScopeId | null;
  refreshAllBusy: boolean;
  onRefreshAll: () => void;
  onRefreshScope: (view: BrokerOAuthScopeView) => void;
  onStartAuthorization: (view: BrokerOAuthScopeView) => void;
  onVerifierChange: (scopeId: BrokerOAuthScopeId, value: string) => void;
  onCompleteETrade: (view: BrokerOAuthScopeView) => void;
}) {
  return (
    <section
      aria-label="Broker OAuth Status"
      className="mcm-panel"
      data-testid="broker-oauth-status-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 px-3 py-3">
        <div>
          <h2 className="font-display text-lg text-foreground">Broker OAuth Status</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Provider-scoped authorization state for account monitoring and intraday reads.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={refreshAllBusy}
          onClick={onRefreshAll}
        >
          <RefreshCw className="mr-2 size-4" />
          Refresh all
        </Button>
      </div>

      <div className="grid gap-3 p-3 lg:grid-cols-3">
        {views.map((view) => {
          const status = brokerOAuthStatus(view);
          const startDisabled =
            view.loading ||
            startingScopeId === view.id ||
            status === 'role_denied' ||
            status === 'unconfigured';
          const completionDisabled =
            completingScopeId === view.id || !view.verifier.trim() || view.provider !== 'etrade';
          const showVerifierFallback =
            view.provider === 'etrade' && (view.authorizeUrl || view.status?.pendingConnect);

          return (
            <article
              key={view.id}
              data-testid={`broker-oauth-card-${view.provider}-${view.environment}`}
              className="rounded-md border border-mcm-walnut/20 bg-mcm-paper/80 p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-4 text-mcm-teal" />
                    <h3 className="font-display text-sm font-semibold text-foreground">
                      {view.label}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {brokerOAuthStatusMessage(view, status)}
                  </p>
                </div>
                <Badge variant={brokerOAuthStatusVariant(status)}>
                  {brokerOAuthStatusLabel(status)}
                </Badge>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                    Accounts
                  </dt>
                  <dd className="font-mono text-foreground">{view.accountCount}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                    Refreshed
                  </dt>
                  <dd className="font-mono text-foreground">
                    {view.dataUpdatedAt
                      ? formatTimestamp(new Date(view.dataUpdatedAt).toISOString())
                      : 'n/a'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                    Expires
                  </dt>
                  <dd className="font-mono text-foreground">
                    {formatTimestamp(view.status?.tokenExpiresAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                    Pending
                  </dt>
                  <dd className="font-mono text-foreground">
                    {formatTimestamp(view.status?.pendingConnectExpiresAt)}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={view.fetching}
                  onClick={() => onRefreshScope(view)}
                >
                  <RefreshCw className="mr-2 size-4" />
                  Refresh status
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={startDisabled}
                  title={
                    status === 'role_denied' || status === 'unconfigured'
                      ? brokerOAuthStatusMessage(view, status)
                      : undefined
                  }
                  onClick={() => onStartAuthorization(view)}
                >
                  <ExternalLink className="mr-2 size-4" />
                  {status === 'connected' ? 'Renew authorization' : 'Start authorization'}
                </Button>
                {view.authorizeUrl ? (
                  <Button asChild type="button" variant="ghost" size="sm">
                    <a href={view.authorizeUrl} target="_blank" rel="noreferrer">
                      Open link
                    </a>
                  </Button>
                ) : null}
              </div>

              {showVerifierFallback ? (
                <div className="mt-3 grid gap-2">
                  <label
                    htmlFor={`${view.id}-verifier`}
                    className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground"
                  >
                    Verifier fallback
                  </label>
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Input
                      id={`${view.id}-verifier`}
                      aria-label={`${view.label} verifier`}
                      value={view.verifier}
                      placeholder="Verifier code"
                      disabled={completingScopeId === view.id}
                      onChange={(event) => onVerifierChange(view.id, event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={completionDisabled}
                      onClick={() => onCompleteETrade(view)}
                    >
                      Complete {view.label} OAuth
                    </Button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function DetailSection({
  label,
  value,
  detail
}: {
  label: string;
  value: string;
  detail?: string | null;
}) {
  return (
    <div className="rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-paper/80 p-3">
      <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-2 font-medium text-foreground">{value}</div>
      {detail ? <div className="mt-1 text-sm text-muted-foreground">{detail}</div> : null}
    </div>
  );
}

function AccountBoardControls({
  searchTerm,
  brokerFilter,
  statusFilter,
  scope,
  brokers,
  onSearchTermChange,
  onBrokerFilterChange,
  onStatusFilterChange,
  onScopeChange
}: {
  searchTerm: string;
  brokerFilter: BrokerFilter;
  statusFilter: AccountStatusFilter;
  scope: AccountBoardScope;
  brokers: readonly AccountProvider[];
  onSearchTermChange: (value: string) => void;
  onBrokerFilterChange: (value: BrokerFilter) => void;
  onStatusFilterChange: (value: AccountStatusFilter) => void;
  onScopeChange: (value: AccountBoardScope) => void;
}) {
  const scopeOptions: Array<{ value: AccountBoardScope; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'needs_action', label: 'Needs action' },
    { value: 'blocked', label: 'Blocked' },
    { value: 'disconnected', label: 'Disconnected' },
    { value: 'paused', label: 'Paused' },
    { value: 'live', label: 'Live' },
    { value: 'paper', label: 'Paper' }
  ];

  return (
    <div className="mt-3 space-y-2 border-t border-border/50 pt-3">
      <div className="grid gap-2 xl:grid-cols-[minmax(18rem,1fr)_12rem_12rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Account search"
            value={searchTerm}
            placeholder="Search account, broker, portfolio, symbol, freshness"
            className="pl-8"
            onChange={(event) => onSearchTermChange(event.target.value)}
          />
        </div>

        <Select
          value={brokerFilter}
          onValueChange={(value) => onBrokerFilterChange(value as BrokerFilter)}
        >
          <SelectTrigger aria-label="Broker filter">
            <SelectValue placeholder="All Brokers" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Brokers</SelectItem>
            {brokers.map((broker) => (
              <SelectItem key={broker} value={broker}>
                {brokerLabel(broker)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(value) => onStatusFilterChange(value as AccountStatusFilter)}
        >
          <SelectTrigger aria-label="Status filter">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="healthy">Healthy</SelectItem>
            <SelectItem value="warning">Warning</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="ready">Trade Ready</SelectItem>
            <SelectItem value="review">Review</SelectItem>
            <SelectItem value="blocked">Blocked</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <ToggleGroup
        type="single"
        value={scope}
        className="flex w-full flex-wrap items-center justify-start gap-1.5"
        aria-label="Account scope"
        onValueChange={(value) => {
          if (value) {
            onScopeChange(value as AccountBoardScope);
          }
        }}
      >
        {scopeOptions.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={option.label}
            className="h-7 flex-none rounded-sm border border-mcm-walnut/15 bg-mcm-paper/45 px-2.5 text-[10px] leading-none first:rounded-sm last:rounded-sm data-[state=on]:border-mcm-teal/30 data-[state=on]:bg-accent"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function actionDialogTitle(target: AccountActionDialogTarget): string {
  if (target.kind === 'refresh') return `Refresh ${target.account.name}`;
  if (target.kind === 'reconnect') return `Reconnect ${target.account.name}`;
  if (target.kind === 'pause_sync') return `Pause sync for ${target.account.name}`;
  if (target.kind === 'resume_sync') return `Resume sync for ${target.account.name}`;
  return `Acknowledge ${target.alert.title}`;
}

function actionDialogSubmitLabel(target: AccountActionDialogTarget): string {
  if (target.kind === 'refresh') return 'Queue Refresh';
  if (target.kind === 'reconnect') return 'Submit Reconnect';
  if (target.kind === 'pause_sync') return 'Pause Sync';
  if (target.kind === 'resume_sync') return 'Resume Sync';
  return 'Acknowledge Alert';
}

function AccountActionDialog({
  target,
  submitting,
  onCancel,
  onSubmit
}: {
  target: AccountActionDialogTarget | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (payload: AccountActionDialogPayload) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [scope, setScope] = useState<BrokerSyncScope>('full');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const targetKey = target
    ? `${target.kind}:${target.account.accountId}:${
        target.kind === 'acknowledge_alert' ? target.alert.alertId : 'account'
      }`
    : 'none';

  useEffect(() => {
    setReason('');
    setScope('full');
    setReasonError(null);
  }, [targetKey]);

  if (!target) {
    return null;
  }

  const presets = ACTION_REASON_PRESETS[target.kind];
  const trimmedReason = reason.trim();
  const reasonValid = trimmedReason.length >= 5;

  const handleSubmit = async () => {
    if (!reasonValid) {
      setReasonError('Enter an operator reason with at least 5 characters.');
      return;
    }
    await onSubmit({ reason: trimmedReason, scope });
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open && !submitting) {
          onCancel();
        }
      }}
    >
      <DialogContent className="border-2 border-mcm-walnut bg-mcm-paper sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{actionDialogTitle(target)}</DialogTitle>
          <DialogDescription>
            Operator actions are audited. Confirm the account, reason, and scope before sending the
            request.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-3 rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-4 text-sm md:grid-cols-2">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Account
              </div>
              <div className="mt-1 font-medium text-foreground">{target.account.name}</div>
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Broker
              </div>
              <div className="mt-1 font-medium text-foreground">
                {brokerLabel(target.account.broker)}
              </div>
            </div>
          </div>

          {target.kind === 'refresh' ? (
            <div className="space-y-2">
              <label
                htmlFor="account-action-refresh-scope"
                className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
              >
                Refresh Scope
              </label>
              <Select value={scope} onValueChange={(value) => setScope(value as BrokerSyncScope)}>
                <SelectTrigger id="account-action-refresh-scope">
                  <SelectValue placeholder="Refresh scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="balances">Balances</SelectItem>
                  <SelectItem value="positions">Positions</SelectItem>
                  <SelectItem value="orders">Orders</SelectItem>
                  <SelectItem value="full">Full</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Quick Reasons
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={reason === preset ? 'secondary' : 'outline'}
                  onClick={() => {
                    setReason(preset);
                    setReasonError(null);
                  }}
                >
                  {preset}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="account-action-reason"
              className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
            >
              {target.kind === 'acknowledge_alert' ? 'Acknowledgement Note' : 'Operator Reason'}
            </label>
            <Textarea
              id="account-action-reason"
              value={reason}
              placeholder="Describe the operational reason for this action."
              onChange={(event) => {
                setReason(event.target.value);
                if (event.target.value.trim().length >= 5) {
                  setReasonError(null);
                }
              }}
            />
            {reasonError ? <p className="text-sm text-destructive">{reasonError}</p> : null}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={submitting || !reasonValid} onClick={handleSubmit}>
            {actionDialogSubmitLabel(target)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AccountRemovalDialog({
  target,
  submitting,
  onCancel,
  onSubmit
}: {
  target: AccountRemovalTarget | null;
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (payload: AccountRemovalPayload) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const targetKey = target?.accountId ?? 'none';

  useEffect(() => {
    setReason('');
    setReasonError(null);
    setConfirmation('');
  }, [targetKey]);

  if (!target) {
    return null;
  }

  const trimmedReason = reason.trim();
  const reasonValid = trimmedReason.length >= 5;
  const confirmationText = target.name;
  const confirmationMatches = confirmation.trim() === confirmationText;

  const handleSubmit = async () => {
    if (!reasonValid) {
      setReasonError('Enter an operator reason with at least 5 characters.');
      return;
    }

    await onSubmit({ account: target, reason: trimmedReason });
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open && !submitting) {
          onCancel();
        }
      }}
    >
      <DialogContent className="border-2 border-destructive/60 bg-mcm-paper sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Remove {target.name}</DialogTitle>
          <DialogDescription>
            This asks the control plane to remove the configured broker account from account
            operations. It does not place trades.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-3 rounded-[1.2rem] border border-destructive/20 bg-destructive/5 p-4 text-sm md:grid-cols-2">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Account
              </div>
              <div className="mt-1 font-medium text-foreground">{target.name}</div>
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Broker
              </div>
              <div className="mt-1 font-medium text-foreground">{brokerLabel(target.broker)}</div>
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Account ID
              </div>
              <div className="mt-1 break-all font-mono text-xs text-foreground">
                {target.accountId}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Trade Readiness
              </div>
              <div className="mt-1">
                <Badge variant={statusBadgeVariant(target.tradeReadiness)}>
                  {tradeReadinessLabel(target.tradeReadiness)}
                </Badge>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Quick Reasons
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_REMOVAL_REASON_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={reason === preset ? 'secondary' : 'outline'}
                  disabled={submitting}
                  onClick={() => {
                    setReason(preset);
                    setReasonError(null);
                  }}
                >
                  {preset}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="account-removal-reason"
              className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
            >
              Operator Reason
            </label>
            <Textarea
              id="account-removal-reason"
              value={reason}
              disabled={submitting}
              placeholder="Describe why this account should be removed from account operations."
              onChange={(event) => {
                setReason(event.target.value);
                if (event.target.value.trim().length >= 5) {
                  setReasonError(null);
                }
              }}
            />
            {reasonError ? <p className="text-sm text-destructive">{reasonError}</p> : null}
          </div>

          <div className="grid gap-2 rounded-sm border border-destructive/25 bg-destructive/5 p-3">
            <label htmlFor="account-removal-confirmation" className="text-sm font-medium">
              Type {confirmationText} to confirm
            </label>
            <Input
              id="account-removal-confirmation"
              value={confirmation}
              disabled={submitting}
              aria-invalid={!confirmationMatches}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={submitting || !reasonValid || !confirmationMatches}
            onClick={handleSubmit}
          >
            {submitting ? 'Removing...' : 'Remove Account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function onboardingStepIndex(step: OnboardingStep): number {
  return {
    provider: 1,
    candidates: 2,
    setup: 3,
    review: 4
  }[step];
}

function candidateStateVariant(candidate: BrokerAccountOnboardingCandidate) {
  if (candidate.state === 'available' || candidate.state === 'disabled') {
    return 'default';
  }
  if (candidate.state === 'blocked' || candidate.state === 'already_configured') {
    return 'destructive';
  }
  return 'secondary';
}

function OnboardingDiscoveryFailure({ error }: { error: unknown }) {
  const feedback = discoveryFailureFeedback(error);

  return (
    <StatePanel tone="error" title="Discovery failed" message={feedback.message}>
      {feedback.requestId ? (
        <p className="text-xs text-muted-foreground">
          Request ID: <span className="font-mono">{feedback.requestId}</span>
        </p>
      ) : null}
    </StatePanel>
  );
}

function isETradeOnboardingEnvironment(
  environment: BrokerAccountOnboardingEnvironment
): environment is ETradeOnboardingEnvironment {
  return environment === 'sandbox' || environment === 'live';
}

function openAuthorizationWindow(authorizeUrl: string): boolean {
  const opened = window.open(authorizeUrl, '_blank', 'noopener,noreferrer');
  if (opened) {
    opened.opener = null;
  }
  return Boolean(opened);
}

function AccountOnboardingDialog({
  open,
  onOpenChange,
  onSuccess
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (response: BrokerAccountOnboardingResponse) => Promise<void>;
}) {
  const [step, setStep] = useState<OnboardingStep>('provider');
  const [provider, setProvider] = useState<BrokerVendor>('alpaca');
  const [environment, setEnvironment] = useState<BrokerAccountOnboardingEnvironment>('paper');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [readiness, setReadiness] = useState<BrokerTradeReadiness>('review');
  const [executionPosture, setExecutionPosture] =
    useState<BrokerAccountExecutionPosture>('monitor_only');
  const [initialRefresh, setInitialRefresh] = useState(true);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [etradeConnectStart, setEtradeConnectStart] = useState<ETradeConnectStartResponse | null>(
    null
  );
  const [etradeVerifier, setEtradeVerifier] = useState('');

  useEffect(() => {
    if (!open) {
      setStep('provider');
      setProvider('alpaca');
      setEnvironment('paper');
      setSelectedCandidateId(null);
      setDisplayName('');
      setReadiness('review');
      setExecutionPosture('monitor_only');
      setInitialRefresh(true);
      setReason('');
      setReasonError(null);
      setEtradeConnectStart(null);
      setEtradeVerifier('');
    }
  }, [open]);

  const candidatesQuery = useQuery({
    queryKey: accountOperationsKeys.onboardingCandidates(provider, environment),
    queryFn: ({ signal }) =>
      accountOperationsApi.listOnboardingCandidates(provider, environment, signal),
    enabled: open && step !== 'provider',
    staleTime: 5000
  });

  const candidates = candidatesQuery.data?.candidates ?? [];
  const selectedCandidate =
    candidates.find((candidate) => candidate.candidateId === selectedCandidateId) ?? null;
  const environmentOptions = useMemo(() => onboardingEnvironmentOptions(provider), [provider]);
  const etradeEnvironment = isETradeOnboardingEnvironment(environment) ? environment : null;

  const startEtradeConnectMutation = useMutation({
    mutationFn: () => {
      if (!etradeEnvironment) {
        throw new Error('E*TRADE onboarding supports sandbox and live environments.');
      }
      return accountOperationsApi.startETradeConnect(etradeEnvironment);
    },
    onSuccess: (response) => {
      setEtradeConnectStart(response);
      const opened = openAuthorizationWindow(response.authorize_url);
      toast.success(
        opened ? 'E*TRADE authorization opened.' : 'E*TRADE authorization link is ready.'
      );
    },
    onError: (error) => {
      toast.error(`Failed to start E*TRADE OAuth: ${String(error)}`);
    }
  });

  const completeEtradeConnectMutation = useMutation({
    mutationFn: (verifier: string) => {
      if (!etradeEnvironment) {
        throw new Error('E*TRADE onboarding supports sandbox and live environments.');
      }
      return accountOperationsApi.completeETradeConnect(etradeEnvironment, verifier);
    },
    onSuccess: async () => {
      toast.success('E*TRADE OAuth connected.');
      setEtradeConnectStart(null);
      setEtradeVerifier('');
      await candidatesQuery.refetch();
    },
    onError: (error) => {
      toast.error(`Failed to complete E*TRADE OAuth: ${String(error)}`);
    }
  });

  const onboardMutation = useMutation({
    mutationFn: (payload: {
      candidate: BrokerAccountOnboardingCandidate;
      displayName: string;
      readiness: BrokerTradeReadiness;
      executionPosture: BrokerAccountExecutionPosture;
      initialRefresh: boolean;
      reason: string;
    }) =>
      accountOperationsApi.onboardAccount({
        candidateId: payload.candidate.candidateId,
        provider: payload.candidate.provider,
        environment: payload.candidate.environment,
        displayName: payload.displayName,
        readiness: payload.readiness,
        executionPosture: payload.executionPosture,
        initialRefresh: payload.initialRefresh,
        reason: payload.reason
      }),
    onSuccess: async (response) => {
      await onSuccess(response);
      toast.success(response.reenabled ? 'Account re-enabled.' : 'Account onboarded.');
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(`Failed to onboard account: ${String(error)}`);
    }
  });

  const selectCandidate = (candidate: BrokerAccountOnboardingCandidate) => {
    if (!candidate.canOnboard) {
      return;
    }
    setSelectedCandidateId(candidate.candidateId);
    setDisplayName(candidate.displayName);
    setReadiness('review');
    setExecutionPosture('monitor_only');
    setStep('setup');
  };

  const handleProviderChange = (value: string) => {
    const nextProvider = value as BrokerVendor;
    const supportedEnvironments = ONBOARDING_PROVIDER_ENVIRONMENTS[nextProvider] ?? [];
    setProvider(nextProvider);
    setEnvironment((current) =>
      supportedEnvironments.includes(current) ? current : defaultOnboardingEnvironment(nextProvider)
    );
    setSelectedCandidateId(null);
    setEtradeConnectStart(null);
    setEtradeVerifier('');
  };

  const handleEnvironmentChange = (value: string) => {
    setEnvironment(value as BrokerAccountOnboardingEnvironment);
    setSelectedCandidateId(null);
    setEtradeConnectStart(null);
    setEtradeVerifier('');
  };

  const goBack = () => {
    if (step === 'review') {
      setStep('setup');
    } else if (step === 'setup') {
      setStep('candidates');
    } else if (step === 'candidates') {
      setStep('provider');
    }
  };

  const submit = async () => {
    if (!selectedCandidate) {
      return;
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setReasonError('Enter an operator reason with at least 5 characters.');
      return;
    }
    await onboardMutation.mutateAsync({
      candidate: selectedCandidate,
      displayName: displayName.trim(),
      readiness,
      executionPosture,
      initialRefresh,
      reason: trimmedReason
    });
  };

  const primaryDisabled =
    onboardMutation.isPending ||
    (step === 'candidates' && (!selectedCandidate || !selectedCandidate.canOnboard)) ||
    (step === 'setup' &&
      (!selectedCandidate ||
        !displayName.trim() ||
        !selectedCandidate.allowedExecutionPostures.includes(executionPosture))) ||
    (step === 'review' && reason.trim().length < 5);

  const primaryLabel =
    step === 'provider'
      ? 'Discover Accounts'
      : step === 'candidates'
        ? 'Continue'
        : step === 'setup'
          ? 'Review'
          : 'Onboard Account';

  const handlePrimary = async () => {
    if (step === 'provider') {
      setSelectedCandidateId(null);
      setStep('candidates');
      return;
    }
    if (step === 'candidates') {
      if (selectedCandidate?.canOnboard) {
        setStep('setup');
      }
      return;
    }
    if (step === 'setup') {
      setStep('review');
      return;
    }
    await submit();
  };

  const completeEtradeConnect = () => {
    const verifier = etradeVerifier.trim();
    if (!verifier) {
      return;
    }
    completeEtradeConnectMutation.mutate(verifier);
  };

  const showEtradeConnectActions =
    step === 'candidates' &&
    provider === 'etrade' &&
    candidatesQuery.data?.discoveryStatus === 'not_connected' &&
    etradeEnvironment !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && onboardMutation.isPending) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto border-2 border-mcm-walnut bg-mcm-paper sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Add Account</DialogTitle>
          <DialogDescription>
            Discover broker accounts, choose an initial control posture, and seed account monitoring
            without manual database changes.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          {(['provider', 'candidates', 'setup', 'review'] as OnboardingStep[]).map((item) => (
            <Badge key={item} variant={item === step ? 'default' : 'outline'}>
              {onboardingStepIndex(item)}. {titleCase(item)}
            </Badge>
          ))}
        </div>

        {step === 'provider' ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label
                htmlFor="onboarding-provider"
                className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
              >
                Provider
              </label>
              <Select value={provider} onValueChange={handleProviderChange}>
                <SelectTrigger id="onboarding-provider">
                  <SelectValue placeholder="Provider" />
                </SelectTrigger>
                <SelectContent>
                  {ONBOARDING_PROVIDERS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="onboarding-environment"
                className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
              >
                Environment
              </label>
              <Select value={environment} onValueChange={handleEnvironmentChange}>
                <SelectTrigger id="onboarding-environment">
                  <SelectValue placeholder="Environment" />
                </SelectTrigger>
                <SelectContent>
                  {environmentOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}

        {step === 'candidates' ? (
          <div className="space-y-4">
            {candidatesQuery.isLoading ? (
              <PageLoader variant="panel" text="Discovering broker accounts..." />
            ) : candidatesQuery.error ? (
              <OnboardingDiscoveryFailure error={candidatesQuery.error} />
            ) : candidatesQuery.data?.discoveryStatus !== 'completed' ? (
              <StatePanel
                tone="warning"
                title="Provider prerequisite missing"
                message={
                  candidatesQuery.data?.message ||
                  'The selected provider is not connected or configured for discovery.'
                }
                action={
                  showEtradeConnectActions ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="default"
                        className="gap-2"
                        disabled={startEtradeConnectMutation.isPending}
                        onClick={() => startEtradeConnectMutation.mutate()}
                      >
                        <Cable className="h-4 w-4" />
                        Connect E*TRADE {titleCase(environment)}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={candidatesQuery.isFetching}
                        onClick={() => void candidatesQuery.refetch()}
                      >
                        Refresh Discovery
                      </Button>
                    </div>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to="/runtime-config">Runtime Config</Link>
                    </Button>
                  )
                }
              >
                {showEtradeConnectActions ? (
                  <div className="grid gap-3 rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-3 md:grid-cols-[1fr_auto] md:items-end">
                    <div className="space-y-2">
                      <label
                        htmlFor="etrade-oauth-verifier"
                        className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
                      >
                        Verifier
                      </label>
                      <Input
                        id="etrade-oauth-verifier"
                        value={etradeVerifier}
                        onChange={(event) => setEtradeVerifier(event.target.value)}
                        placeholder="Verifier code"
                        disabled={completeEtradeConnectMutation.isPending}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2 md:justify-end">
                      {etradeConnectStart?.authorize_url ? (
                        <Button asChild variant="outline">
                          <a
                            href={etradeConnectStart.authorize_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open E*TRADE
                          </a>
                        </Button>
                      ) : null}
                      <Button
                        disabled={!etradeVerifier.trim() || completeEtradeConnectMutation.isPending}
                        onClick={completeEtradeConnect}
                      >
                        Complete OAuth
                      </Button>
                    </div>
                  </div>
                ) : null}
              </StatePanel>
            ) : candidates.length === 0 ? (
              <StatePanel
                tone="empty"
                title="No broker accounts discovered"
                message="The provider returned no account candidates for the selected environment."
              />
            ) : (
              <div className="grid gap-3">
                {candidates.map((candidate) => (
                  <button
                    key={candidate.candidateId}
                    type="button"
                    disabled={!candidate.canOnboard}
                    className={`rounded-[1.2rem] border p-4 text-left transition ${
                      selectedCandidateId === candidate.candidateId
                        ? 'border-mcm-teal bg-mcm-teal/10'
                        : 'border-mcm-walnut/18 bg-mcm-cream/55'
                    } ${candidate.canOnboard ? 'hover:border-mcm-teal' : 'cursor-not-allowed opacity-75'}`}
                    onClick={() => {
                      setSelectedCandidateId(candidate.candidateId);
                      if (candidate.canOnboard) {
                        setDisplayName(candidate.displayName);
                        setExecutionPosture('monitor_only');
                      }
                    }}
                    onDoubleClick={() => selectCandidate(candidate)}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-foreground">{candidate.displayName}</div>
                        <div className="mt-1 text-sm text-muted-foreground">
                          {candidate.suggestedAccountId} |{' '}
                          {candidate.accountNumberMasked || 'masked id unavailable'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline">{brokerLabel(candidate.provider)}</Badge>
                        <Badge variant={environmentVariant(candidate.environment)}>
                          {candidate.environment.toUpperCase()}
                        </Badge>
                        <Badge variant={candidateStateVariant(candidate)}>{candidate.state}</Badge>
                      </div>
                    </div>
                    {candidate.stateReason ? (
                      <div className="mt-3 text-sm text-muted-foreground">
                        {candidate.stateReason}
                      </div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {candidate.allowedExecutionPostures.map((posture) => (
                        <Badge key={posture} variant="secondary">
                          {titleCase(posture)}
                        </Badge>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {step === 'setup' && selectedCandidate ? (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-4 text-sm md:grid-cols-3">
              <DetailSection label="Candidate" value={selectedCandidate.suggestedAccountId} />
              <DetailSection
                label="Broker"
                value={`${brokerLabel(selectedCandidate.provider)} / ${selectedCandidate.environment.toUpperCase()}`}
              />
              <DetailSection
                label="Identifier"
                value={selectedCandidate.accountNumberMasked || 'Masked id unavailable'}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="onboarding-display-name"
                  className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
                >
                  Display Name
                </label>
                <Input
                  id="onboarding-display-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="onboarding-readiness"
                  className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
                >
                  Initial Readiness
                </label>
                <Select
                  value={readiness}
                  onValueChange={(value) => setReadiness(value as BrokerTradeReadiness)}
                >
                  <SelectTrigger id="onboarding-readiness">
                    <SelectValue placeholder="Initial readiness" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="review">Review</SelectItem>
                    <SelectItem value="ready">Ready</SelectItem>
                    <SelectItem value="blocked">Blocked</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Execution Posture
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {ONBOARDING_POSTURES.map((posture) => {
                  const allowed = selectedCandidate.allowedExecutionPostures.includes(
                    posture.value
                  );
                  const reason = selectedCandidate.blockedExecutionPostureReasons[posture.value];
                  const postureDescription = allowed
                    ? posture.detail
                    : reason || 'Unavailable for this candidate.';
                  return (
                    <Button
                      key={posture.value}
                      type="button"
                      variant={executionPosture === posture.value ? 'secondary' : 'outline'}
                      disabled={!allowed}
                      title={reason ?? undefined}
                      aria-label={`${posture.label} ${postureDescription}`}
                      className="h-auto justify-start whitespace-normal px-4 py-3 text-left"
                      onClick={() => setExecutionPosture(posture.value)}
                    >
                      <span>
                        <span className="block font-medium">{posture.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {postureDescription}
                        </span>
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-4 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={initialRefresh}
                onChange={(event) => setInitialRefresh(event.target.checked)}
              />
              <span>
                <span className="block font-medium text-foreground">Run initial refresh</span>
                <span className="block text-muted-foreground">
                  Hydrates balances, positions, orders, and account freshness after the seed is
                  created.
                </span>
              </span>
            </label>
          </div>
        ) : null}

        {step === 'review' && selectedCandidate ? (
          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2">
              <DetailSection label="Account ID" value={selectedCandidate.suggestedAccountId} />
              <DetailSection label="Display Name" value={displayName.trim()} />
              <DetailSection label="Readiness" value={titleCase(readiness)} />
              <DetailSection label="Execution Posture" value={titleCase(executionPosture)} />
              <DetailSection label="Initial Refresh" value={initialRefresh ? 'Yes' : 'No'} />
              <DetailSection
                label="Provider"
                value={`${brokerLabel(selectedCandidate.provider)} / ${selectedCandidate.environment.toUpperCase()}`}
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="onboarding-reason"
                className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
              >
                Operator Reason
              </label>
              <Textarea
                id="onboarding-reason"
                value={reason}
                placeholder="Describe why this account is being enabled for monitoring and controls."
                onChange={(event) => {
                  setReason(event.target.value);
                  if (event.target.value.trim().length >= 5) {
                    setReasonError(null);
                  }
                }}
              />
              {reasonError ? <p className="text-sm text-destructive">{reasonError}</p> : null}
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={onboardMutation.isPending}
            onClick={() => {
              if (step === 'provider') {
                onOpenChange(false);
              } else {
                goBack();
              }
            }}
          >
            {step === 'provider' ? 'Cancel' : 'Back'}
          </Button>
          <Button
            type="button"
            disabled={primaryDisabled || (step === 'candidates' && candidatesQuery.isLoading)}
            onClick={() => void handlePrimary()}
          >
            {primaryLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FreshnessPanel({ freshness }: { freshness: TradeDataFreshness | null }) {
  if (!freshness) {
    return (
      <StatePanel
        tone="empty"
        title="Freshness unavailable"
        message="The trade monitor did not return balance, position, or order freshness for this account."
      />
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <DetailSection
        label="Balances Feed"
        value={freshnessLabel(freshness.balancesState)}
        detail={`As of ${formatTimestamp(freshness.balancesAsOf)}`}
      />
      <DetailSection
        label="Positions Feed"
        value={freshnessLabel(freshness.positionsState)}
        detail={`As of ${formatTimestamp(freshness.positionsAsOf)}`}
      />
      <DetailSection
        label="Orders Feed"
        value={freshnessLabel(freshness.ordersState)}
        detail={freshness.staleReason || `As of ${formatTimestamp(freshness.ordersAsOf)}`}
      />
    </div>
  );
}

function QueryErrorPanel({
  title,
  error,
  fallback
}: {
  title: string;
  error: unknown;
  fallback: string;
}) {
  if (!error) {
    return null;
  }

  return (
    <StatePanel
      tone="error"
      title={title}
      message={extractTradeDeskErrorMessage(error, fallback)}
    />
  );
}

function AccountMonitoringDossier({
  subject,
  monitoring
}: {
  subject: BrokerAccountSummary;
  monitoring: AccountMonitoringData;
}) {
  const tradeAccount = monitoring.tradeDetail?.account ?? monitoring.tradeAccount;
  const freshness = monitoring.positionsFreshness ?? tradeAccount?.freshness ?? null;
  const riskLimits = monitoring.tradeDetail?.riskLimits ?? null;
  const brokerSourceProvider = (tradeAccount?.provider ?? subject.broker) as AccountProvider;
  const brokerSourceEnvironment = tradeAccount ? titleCase(tradeAccount.environment) : null;
  const brokerSourceLabel = brokerSourceEnvironment
    ? `${brokerLabel(brokerSourceProvider)} / ${brokerSourceEnvironment}`
    : brokerLabel(brokerSourceProvider);
  const brokerSourceDetail = tradeAccount?.name ?? subject.name;
  const restrictions = [
    tradeAccount?.killSwitchActive ? 'Account kill switch active.' : null,
    tradeAccount?.capabilities.readOnly ? 'Account is read only.' : null,
    tradeAccount?.capabilities.unsupportedReason ?? null,
    ...(monitoring.tradeDetail?.restrictions ?? []),
    ...(monitoring.tradeDetail?.unresolvedAlerts ?? [])
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Monitoring Surface
          </p>
          <h3 className="mt-1 font-display text-xl text-foreground">
            Positions, orders, fills, P&amp;L, and account-scoped activity
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Execution entry remains in Trade Desk. This dossier is for monitoring and account
            operations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild type="button" variant="secondary">
            <Link to={buildTradeDeskPath(subject.accountId)}>Open in Trade Desk</Link>
          </Button>
          <Button asChild type="button" variant="outline">
            <Link to={buildTradeMonitorPath(subject.accountId)}>Open in Trade Monitor</Link>
          </Button>
        </div>
      </div>

      {monitoring.tradeAccountsError && !tradeAccount ? (
        <QueryErrorPanel
          title="Trade Monitor Snapshot Unavailable"
          error={monitoring.tradeAccountsError}
          fallback="Trade monitor data could not be loaded for this broker account."
        />
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <DetailSection
          label="Environment"
          value={tradeAccount ? tradeAccount.environment.toUpperCase() : 'Unavailable'}
          detail={
            tradeAccount
              ? titleCase(tradeAccount.readiness)
              : 'No trade account match was returned.'
          }
        />
        <DetailSection
          label="Day P&L"
          value={formatCurrency(tradeAccount?.pnl?.dayPnl, subject.baseCurrency)}
          detail={`Unrealized ${formatCurrency(
            tradeAccount?.pnl?.unrealizedPnl,
            subject.baseCurrency
          )}`}
        />
        <DetailSection
          label="Exposure"
          value={`Gross ${formatCurrency(tradeAccount?.pnl?.grossExposure, subject.baseCurrency)}`}
          detail={`Net ${formatCurrency(tradeAccount?.pnl?.netExposure, subject.baseCurrency)}`}
        />
        <DetailSection
          label="Last Trade"
          value={formatTimestamp(tradeAccount?.lastTradeAt)}
          detail={`P&L as of ${formatTimestamp(tradeAccount?.pnl?.asOf)}`}
        />
      </div>

      <FreshnessPanel freshness={freshness} />

      {monitoring.tradeDetailError ? (
        <QueryErrorPanel
          title="Trade Controls Unavailable"
          error={monitoring.tradeDetailError}
          fallback="Trade detail, risk limits, and activity could not be loaded."
        />
      ) : null}

      {monitoring.tradeDetailLoading && !monitoring.tradeDetail ? (
        <PageLoader variant="panel" text="Loading trade monitor controls..." />
      ) : null}

      {riskLimits ? (
        <div className="space-y-3 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Trade Risk Controls
          </p>
          <div className="grid gap-3 md:grid-cols-3">
            <DetailSection
              label="Max Order"
              value={formatCurrency(riskLimits.maxOrderNotional, subject.baseCurrency)}
            />
            <DetailSection
              label="Max Daily"
              value={formatCurrency(riskLimits.maxDailyNotional, subject.baseCurrency)}
            />
            <DetailSection
              label="Max Share Qty"
              value={formatNumber(riskLimits.maxShareQuantity)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {riskLimits.allowedAssetClasses.map((assetClass) => (
              <Badge key={assetClass} variant="outline">
                {titleCase(assetClass)}
              </Badge>
            ))}
            {riskLimits.allowedOrderTypes.map((orderType) => (
              <Badge key={orderType} variant="outline">
                {titleCase(orderType)}
              </Badge>
            ))}
            <Badge variant={riskLimits.liveTradingAllowed ? 'default' : 'secondary'}>
              {riskLimits.liveTradingAllowed ? 'Live allowed' : 'Live restricted'}
            </Badge>
          </div>
        </div>
      ) : null}

      {restrictions.length ? (
        <div className="space-y-2 rounded-[1.4rem] border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Active Trading Restrictions
          </p>
          {restrictions.map((restriction) => (
            <div key={restriction} className="text-sm text-foreground">
              {restriction}
            </div>
          ))}
        </div>
      ) : null}

      <Tabs
        defaultValue="positions"
        className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4"
      >
        <div className="-mx-1 overflow-x-auto px-1">
          <TabsList className="min-w-max justify-start">
            <TabsTrigger value="positions">Positions</TabsTrigger>
            <TabsTrigger value="orders">Open Orders</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="blotter">Blotter/Fills</TabsTrigger>
            <TabsTrigger value="activity">Trade Activity</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="positions" className="mt-4">
          {monitoring.positionsLoading ? (
            <PageLoader variant="panel" text="Loading positions..." />
          ) : monitoring.positionsError ? (
            <QueryErrorPanel
              title="Positions Unavailable"
              error={monitoring.positionsError}
              fallback="Positions could not be loaded for this account."
            />
          ) : (
            <div className="-mx-2 overflow-x-auto px-2">
              <PositionsTable
                positions={monitoring.positions}
                brokerSourceLabel={brokerSourceLabel}
                brokerSourceDetail={brokerSourceDetail}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          {monitoring.ordersLoading ? (
            <PageLoader variant="panel" text="Loading open orders..." />
          ) : monitoring.ordersError ? (
            <QueryErrorPanel
              title="Orders Unavailable"
              error={monitoring.ordersError}
              fallback="Open orders could not be loaded for this account."
            />
          ) : (
            <div className="-mx-2 overflow-x-auto px-2">
              <OrdersTable
                orders={monitoring.orders}
                emptyMessage="No open orders are currently staged for this account."
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {monitoring.historyLoading ? (
            <PageLoader variant="panel" text="Loading order history..." />
          ) : monitoring.historyError ? (
            <QueryErrorPanel
              title="History Unavailable"
              error={monitoring.historyError}
              fallback="Order history could not be loaded for this account."
            />
          ) : (
            <div className="-mx-2 overflow-x-auto px-2">
              <OrdersTable
                orders={monitoring.history}
                emptyTitle="No History"
                emptyMessage="No historical orders were returned for this account."
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="blotter" className="mt-4">
          {monitoring.blotterLoading ? (
            <PageLoader variant="panel" text="Loading blotter..." />
          ) : monitoring.blotterError ? (
            <QueryErrorPanel
              title="Blotter Unavailable"
              error={monitoring.blotterError}
              fallback="Blotter rows could not be loaded for this account."
            />
          ) : (
            <div className="-mx-2 overflow-x-auto px-2">
              <BlotterTable rows={monitoring.blotterRows} />
            </div>
          )}
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <ActivityTimeline events={monitoring.tradeDetail?.recentAuditEvents ?? []} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AccountDetailSheet({
  open,
  onOpenChange,
  snapshot,
  detail,
  configuration,
  configurationLoading,
  configurationError,
  loading,
  error,
  monitoring,
  activeTab,
  onActiveTabChange,
  onRefresh,
  onReconnect,
  onTogglePause,
  onRemove,
  removeAvailability,
  onAcknowledgeAlert,
  onReloadConfiguration,
  onSaveTradingPolicy,
  onSaveAllocation,
  onConfigurationDirtyChange,
  configurationSavingPolicy,
  configurationSavingAllocation,
  mutationBusy
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  snapshot: AccountMonitoringSnapshot | null;
  detail: BrokerAccountDetail | null;
  configuration: BrokerAccountConfiguration | null;
  configurationLoading: boolean;
  configurationError: string | null;
  loading: boolean;
  error: string | null;
  monitoring: AccountMonitoringData;
  activeTab: DetailTab;
  onActiveTabChange: (value: DetailTab) => void;
  onRefresh: () => void;
  onReconnect: () => void;
  onTogglePause: () => void;
  onRemove: () => void;
  removeAvailability: AccountActionAvailability;
  onAcknowledgeAlert: (account: BrokerAccountSummary, alert: BrokerAccountAlert) => void;
  onReloadConfiguration: () => void;
  onSaveTradingPolicy: (
    payload: BrokerTradingPolicyUpdateRequest
  ) => Promise<BrokerAccountConfiguration>;
  onSaveAllocation: (
    payload: BrokerAccountAllocationUpdateRequest
  ) => Promise<BrokerAccountConfiguration>;
  onConfigurationDirtyChange: (dirty: boolean) => void;
  configurationSavingPolicy: boolean;
  configurationSavingAllocation: boolean;
  mutationBusy: boolean;
}) {
  const subject = detail?.account ?? snapshot?.account ?? null;
  const tradeAccount =
    monitoring.tradeDetail?.account ?? snapshot?.tradeAccount ?? monitoring.tradeAccount;
  const activeAlerts = detail?.alerts.filter((alert) => alert.status !== 'resolved') ?? [];
  const capabilities = detail?.capabilities ?? null;
  const capabilityEntries = Object.entries(detail?.capabilities ?? {}).filter(
    ([, value]) => typeof value === 'boolean'
  ) as Array<[string, boolean]>;
  const capabilityInput = subject
    ? {
        account: subject,
        capabilities,
        capabilitiesLoading: loading,
        capabilitiesError: error,
        busy: mutationBusy
      }
    : null;
  const refreshAvailability = capabilityInput
    ? getAccountActionAvailability({ ...capabilityInput, action: 'refresh' })
    : { allowed: false, reason: 'No account selected.' };
  const pauseAvailability = capabilityInput
    ? getAccountActionAvailability({
        ...capabilityInput,
        action: subject?.connectionHealth.syncPaused ? 'resume_sync' : 'pause_sync'
      })
    : { allowed: false, reason: 'No account selected.' };
  const reconnectAvailability = capabilityInput
    ? getAccountActionAvailability({ ...capabilityInput, action: 'reconnect' })
    : { allowed: false, reason: 'No account selected.' };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="overflow-y-auto border-l-2 border-mcm-walnut bg-mcm-paper sm:max-w-5xl"
      >
        <SheetHeader className="border-b border-border/40 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            {subject ? <Badge variant="outline">{brokerLabel(subject.broker)}</Badge> : null}
            {subject ? (
              <Badge variant={statusBadgeVariant(subject.tradeReadiness)}>
                {tradeReadinessLabel(subject.tradeReadiness)}
              </Badge>
            ) : null}
            {tradeAccount ? (
              <Badge variant={environmentVariant(tradeAccount.environment)}>
                {tradeAccount.environment.toUpperCase()}
              </Badge>
            ) : null}
            {tradeAccount?.killSwitchActive ? (
              <Badge variant="destructive">Kill switch</Badge>
            ) : null}
          </div>
          <SheetTitle className="font-display text-2xl text-foreground">
            {subject?.name || 'Account dossier'}
          </SheetTitle>
          <SheetDescription>
            Connectivity, risk, P&amp;L, positions, orders, fills, and recent operator actions for
            the selected account.
          </SheetDescription>
          {subject ? (
            <div className="flex flex-wrap gap-2 pt-2">
              <AccountActionButton
                label="Refresh Now"
                availability={refreshAvailability}
                onClick={onRefresh}
              />
              <AccountActionButton
                label={subject.connectionHealth.syncPaused ? 'Resume Sync' : 'Pause Sync'}
                availability={pauseAvailability}
                onClick={onTogglePause}
              />
              <AccountActionButton
                label="Reconnect"
                availability={reconnectAvailability}
                onClick={onReconnect}
              />
              <AccountActionButton
                label="Remove Account"
                icon={<Trash2 className="size-4" />}
                availability={removeAvailability}
                variant="destructive"
                onClick={onRemove}
              />
            </div>
          ) : null}
        </SheetHeader>

        <div className="p-5">
          {loading ? (
            <PageLoader
              text="Loading account dossier..."
              variant="panel"
              className="min-h-[28rem]"
            />
          ) : error ? (
            <StatePanel tone="error" title="Account Dossier Unavailable" message={error} />
          ) : detail && subject ? (
            <Tabs
              value={activeTab}
              onValueChange={(value) => onActiveTabChange(value as DetailTab)}
            >
              <div className="-mx-1 overflow-x-auto px-1">
                <TabsList className="min-w-max justify-start">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="connectivity">Connectivity</TabsTrigger>
                  <TabsTrigger value="risk">Risk</TabsTrigger>
                  <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
                  <TabsTrigger value="activity">Activity</TabsTrigger>
                  <TabsTrigger value="configuration">Configuration</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="overview" className="mt-4 space-y-4">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailSection label="Account Type" value={detail.accountType} />
                  <DetailSection
                    label="Buying Power"
                    value={formatCurrency(subject.buyingPower, subject.baseCurrency)}
                    detail={`Equity ${formatCurrency(subject.equity, subject.baseCurrency)}`}
                  />
                  <DetailSection
                    label="Cash"
                    value={formatCurrency(subject.cash, subject.baseCurrency)}
                    detail={`Snapshot ${formatTimestamp(subject.snapshotAsOf)}`}
                  />
                  <DetailSection
                    label="Assignment"
                    value={accountAssignmentTitle(subject)}
                    detail={accountAssignmentDetail(subject)}
                  />
                  <DetailSection
                    label="Open Inventory"
                    value={`${formatNumber(tradeAccount?.positionCount ?? subject.openPositionCount)} positions`}
                    detail={`${formatNumber(
                      tradeAccount?.openOrderCount ?? subject.openOrderCount
                    )} open orders`}
                  />
                  <DetailSection
                    label="Last Trade"
                    value={formatTimestamp(tradeAccount?.lastTradeAt)}
                    detail={`Trade monitor ${tradeAccount ? titleCase(tradeAccount.readiness) : 'unavailable'}`}
                  />
                </div>
              </TabsContent>

              <TabsContent value="connectivity" className="mt-4 space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <DetailSection
                    label="Connection State"
                    value={subject.connectionHealth.connectionState}
                    detail={
                      subject.connectionHealth.syncPaused
                        ? 'Sync is currently paused by an operator action.'
                        : 'Broker session routing is active.'
                    }
                  />
                  <DetailSection
                    label="Auth Status"
                    value={subject.connectionHealth.authStatus}
                    detail={`Expires ${formatTimestamp(subject.connectionHealth.authExpiresAt)}`}
                  />
                  <DetailSection
                    label="Sync Status"
                    value={subject.connectionHealth.syncStatus}
                    detail={
                      subject.connectionHealth.staleReason ||
                      subject.connectionHealth.failureMessage
                    }
                  />
                  <DetailSection
                    label="Last Successful Sync"
                    value={formatTimestamp(subject.connectionHealth.lastSuccessfulSyncAt)}
                  />
                  <DetailSection
                    label="Last Failed Sync"
                    value={formatTimestamp(subject.connectionHealth.lastFailedSyncAt)}
                    detail={subject.connectionHealth.failureMessage}
                  />
                </div>
                <FreshnessPanel
                  freshness={monitoring.positionsFreshness ?? tradeAccount?.freshness ?? null}
                />
                <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Capability Flags
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {capabilityEntries.map(([key, enabled]) => (
                      <Badge
                        key={key}
                        variant={enabled ? 'default' : 'outline'}
                        className="capitalize"
                      >
                        {key
                          .replace(/^can/, '')
                          .replace(/([A-Z])/g, ' $1')
                          .trim()}
                      </Badge>
                    ))}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="risk" className="mt-4 space-y-4">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailSection
                    label="Buying Power"
                    value={formatCurrency(subject.buyingPower, subject.baseCurrency)}
                    detail={`Cash ${formatCurrency(subject.cash, subject.baseCurrency)}`}
                  />
                  <DetailSection
                    label="Trading State"
                    value={detail.tradingBlocked ? 'Blocked' : 'Clear'}
                    detail={detail.tradingBlockedReason}
                  />
                  <DetailSection
                    label="Unsettled Funds"
                    value={formatCurrency(detail.unsettledFunds, subject.baseCurrency)}
                  />
                  <DetailSection
                    label="Day-Trade Buying Power"
                    value={formatCurrency(detail.dayTradeBuyingPower, subject.baseCurrency)}
                  />
                  <DetailSection
                    label="Maintenance Excess"
                    value={formatCurrency(detail.maintenanceExcess, subject.baseCurrency)}
                  />
                  <DetailSection
                    label="Trade Controls"
                    value={
                      tradeAccount?.killSwitchActive
                        ? 'Kill switch active'
                        : tradeAccount?.capabilities.readOnly
                          ? 'Read only'
                          : 'Control clear'
                    }
                    detail={tradeAccount?.capabilities.unsupportedReason ?? null}
                  />
                  <DetailSection
                    label="Day P&L"
                    value={formatCurrency(tradeAccount?.pnl?.dayPnl, subject.baseCurrency)}
                    detail={`Unrealized ${formatCurrency(
                      tradeAccount?.pnl?.unrealizedPnl,
                      subject.baseCurrency
                    )}`}
                  />
                  <DetailSection
                    label="Gross Exposure"
                    value={formatCurrency(tradeAccount?.pnl?.grossExposure, subject.baseCurrency)}
                    detail={`Net ${formatCurrency(tradeAccount?.pnl?.netExposure, subject.baseCurrency)}`}
                  />
                  <DetailSection
                    label="Trade Alerts"
                    value={`${formatNumber(tradeAccount?.unresolvedAlertCount ?? activeAlerts.length)} active`}
                    detail={tradeAccount?.readinessReason ?? subject.tradeReadinessReason}
                  />
                </div>

                <div className="space-y-3 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Active Alerts
                  </p>
                  {activeAlerts.length ? (
                    activeAlerts.map((alert) => {
                      const acknowledgeAvailability = getAccountActionAvailability({
                        account: subject,
                        capabilities,
                        capabilitiesLoading: loading,
                        capabilitiesError: error,
                        busy: mutationBusy,
                        action: 'acknowledge_alert',
                        alertStatus: alert.status
                      });
                      return (
                        <div
                          key={alert.alertId}
                          className={`rounded-[1.2rem] border p-3 ${alertToneClass(alert.severity)}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="font-medium text-foreground">{alert.title}</div>
                              <div className="mt-1 text-sm text-muted-foreground">
                                {alert.message}
                              </div>
                              <div className="mt-2 text-xs text-muted-foreground">
                                Observed {formatTimestamp(alert.observedAt)}
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!acknowledgeAvailability.allowed}
                              title={acknowledgeAvailability.reason ?? undefined}
                              onClick={() => onAcknowledgeAlert(subject, alert)}
                            >
                              {alert.status === 'open' ? 'Acknowledge' : alert.status}
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <StatePanel
                      tone="empty"
                      title="No active alerts"
                      message="The selected account is not carrying any open risk or connectivity alerts."
                    />
                  )}
                </div>
              </TabsContent>

              <TabsContent value="monitoring" className="mt-4">
                <AccountMonitoringDossier subject={subject} monitoring={monitoring} />
              </TabsContent>

              <TabsContent value="activity" className="mt-4 space-y-4">
                <div className="space-y-3 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Sync Runs
                  </p>
                  {detail.syncRuns.length ? (
                    detail.syncRuns.map((run) => (
                      <div
                        key={run.runId}
                        className="rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="font-medium text-foreground">
                              {run.trigger} | {run.scope}
                            </div>
                            <div className="mt-1 text-sm text-muted-foreground">
                              Requested {formatTimestamp(run.requestedAt)}
                            </div>
                          </div>
                          <Badge variant={statusBadgeVariant(run.status)}>{run.status}</Badge>
                        </div>
                        {run.errorMessage ? (
                          <div className="mt-2 text-sm text-muted-foreground">
                            {run.errorMessage}
                          </div>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <StatePanel
                      tone="empty"
                      title="No sync activity"
                      message="The selected account does not have any recent sync runs."
                    />
                  )}
                </div>

                <div className="space-y-3 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-paper/80 p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Manual Actions
                  </p>
                  {detail.recentActivity.length ? (
                    detail.recentActivity.map((activity) => (
                      <div
                        key={activity.activityId}
                        className="rounded-[1.2rem] border border-mcm-walnut/15 bg-mcm-cream/55 p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="font-medium text-foreground">{activity.summary}</div>
                            <div className="mt-1 text-sm text-muted-foreground">
                              {activity.actor || 'system'} | {formatTimestamp(activity.requestedAt)}
                            </div>
                            {activity.note ? (
                              <div className="mt-2 text-sm text-muted-foreground">
                                Reason: {activity.note}
                              </div>
                            ) : null}
                          </div>
                          <Badge variant={statusBadgeVariant(activity.status)}>
                            {activity.status}
                          </Badge>
                        </div>
                      </div>
                    ))
                  ) : (
                    <StatePanel
                      tone="empty"
                      title="No recent manual actions"
                      message="Reconnects, pauses, refreshes, and acknowledgements will appear here."
                    />
                  )}
                </div>
              </TabsContent>

              <TabsContent value="configuration" className="mt-4">
                <AccountConfigurationPanel
                  key={subject.accountId}
                  account={subject}
                  configuration={configuration}
                  loading={configurationLoading}
                  error={configurationError}
                  savingPolicy={configurationSavingPolicy}
                  savingAllocation={configurationSavingAllocation}
                  onReload={onReloadConfiguration}
                  onSavePolicy={onSaveTradingPolicy}
                  onSaveAllocation={onSaveAllocation}
                  onDirtyChange={onConfigurationDirtyChange}
                />
              </TabsContent>
            </Tabs>
          ) : (
            <StatePanel
              tone="empty"
              title="No account selected"
              message="Open an account dossier from the board to inspect connectivity and risk."
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DeskVerdictRail({
  snapshots,
  generatedAt
}: {
  snapshots: readonly AccountMonitoringSnapshot[];
  generatedAt?: string | null;
}) {
  const verdict = buildVerdict(snapshots);
  const immediateFocus = sortAccountsByPriority(snapshots.map((snapshot) => snapshot.account))
    .filter((account) => account.overallStatus !== 'healthy' || account.tradeReadiness !== 'ready')
    .slice(0, 4);

  const accounts = snapshots.map((snapshot) => snapshot.account);
  const connectedCount = accounts.filter(
    (account) => account.connectionHealth.connectionState === 'connected'
  ).length;
  const disconnectedCount = accounts.filter(
    (account) => account.connectionHealth.connectionState !== 'connected'
  ).length;
  const blockedCount = snapshots.filter(
    ({ account, tradeAccount }) =>
      account.tradeReadiness === 'blocked' ||
      tradeAccount?.readiness === 'blocked' ||
      tradeAccount?.killSwitchActive
  ).length;

  return (
    <aside
      aria-label="Desk verdict"
      className="mcm-panel flex flex-col overflow-hidden xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)]"
    >
      <div className="border-b border-border/40 px-3 py-3">
        <p className="text-[10px] font-black uppercase text-muted-foreground">Desk Verdict</p>
        <h2 className="mt-1 font-display text-base text-foreground">Exception Brief</h2>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        <div className="rounded-sm border border-mcm-walnut/20 bg-mcm-paper/85 p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase text-muted-foreground">Verdict</p>
              <p className="mt-1 font-display text-sm font-semibold text-foreground">
                {verdict.title}
              </p>
            </div>
            <Badge
              variant={
                blockedCount > 0 ? 'destructive' : disconnectedCount > 0 ? 'secondary' : 'default'
              }
            >
              {blockedCount > 0 ? 'BLOCKED' : disconnectedCount > 0 ? 'WATCHLIST' : 'ORDERLY'}
            </Badge>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{verdict.summary}</p>
        </div>

        <div className="space-y-2 rounded-sm border border-mcm-walnut/20 bg-mcm-paper/85 p-3">
          <p className="text-[10px] font-black uppercase text-muted-foreground">Observed Facts</p>
          {[
            `${connectedCount} connected | ${disconnectedCount} degraded`,
            `${blockedCount} blocked from clean trade readiness`,
            generatedAt
              ? `Snapshot ${formatTimestamp(generatedAt)}`
              : 'Snapshot timestamp unavailable'
          ].map((fact) => (
            <div
              key={fact}
              className="rounded-sm border border-mcm-walnut/15 bg-mcm-cream/60 px-2 py-1.5 text-xs text-muted-foreground"
            >
              {fact}
            </div>
          ))}
        </div>

        <div className="space-y-2 rounded-sm border border-mcm-walnut/20 bg-mcm-paper/85 p-3">
          <p className="text-[10px] font-black uppercase text-muted-foreground">Immediate Focus</p>
          {immediateFocus.length ? (
            immediateFocus.map((account) => (
              <div
                key={account.accountId}
                className={`rounded-sm border px-2 py-1.5 text-xs ${compactMetricToneClass(account.overallStatus)}`}
              >
                <div className="font-semibold text-foreground">
                  {account.name} | {brokerLabel(account.broker)}
                </div>
                <div
                  className="mt-1 truncate text-muted-foreground"
                  title={
                    account.tradeReadinessReason ||
                    account.connectionHealth.staleReason ||
                    account.connectionHealth.failureMessage ||
                    'Review the selected account before the next execution window.'
                  }
                >
                  {account.tradeReadinessReason ||
                    account.connectionHealth.staleReason ||
                    account.connectionHealth.failureMessage ||
                    'Review the selected account before the next execution window.'}
                </div>
              </div>
            ))
          ) : (
            <StatePanel
              tone="empty"
              title="No immediate queue"
              message="The board is clear enough to stay in scan mode."
            />
          )}
        </div>

        <div className="space-y-2 rounded-sm border border-mcm-walnut/20 bg-mcm-paper/85 p-3">
          <p className="text-[10px] font-black uppercase text-muted-foreground">
            Adjacent Surfaces
          </p>
          <Button asChild variant="ghost" className="w-full justify-between">
            <Link to="/portfolios">Portfolio Workspace</Link>
          </Button>
          <Button asChild variant="ghost" className="w-full justify-between">
            <Link to="/runtime-config">Runtime Config</Link>
          </Button>
        </div>
      </div>
    </aside>
  );
}

export function AccountOperationsPage() {
  const queryClient = useQueryClient();
  const { confirmAction, confirmationDialog } = useConfirmAction();
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [configurationDirty, setConfigurationDirty] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [brokerFilter, setBrokerFilter] = useState<BrokerFilter>('all');
  const [statusFilter, setStatusFilter] = useState<AccountStatusFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<AccountBoardScope>('all');
  const [actionTarget, setActionTarget] = useState<AccountActionDialogTarget | null>(null);
  const [removalTarget, setRemovalTarget] = useState<AccountRemovalTarget | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [oauthStartedScopeById, setOauthStartedScopeById] = useState<
    Partial<Record<BrokerOAuthScopeId, boolean>>
  >({});
  const [oauthAuthorizeUrlByScope, setOauthAuthorizeUrlByScope] = useState<
    Partial<Record<BrokerOAuthScopeId, string>>
  >({});
  const [oauthVerifierByScope, setOauthVerifierByScope] = useState<
    Partial<Record<BrokerOAuthScopeId, string>>
  >({});

  const listQuery = useQuery({
    queryKey: accountOperationsKeys.list(),
    queryFn: ({ signal }) => accountOperationsApi.listAccounts(signal),
    refetchInterval: 30000,
    refetchOnWindowFocus: true
  });

  const tradeAccountsQuery = useQuery({
    queryKey: tradeDeskKeys.accounts(),
    queryFn: ({ signal }) => tradeDeskApi.listAccounts(signal),
    refetchInterval: 30000,
    refetchOnWindowFocus: true
  });

  const authSessionQuery = useQuery({
    queryKey: ACCOUNT_POLICY_SESSION_QUERY_KEY,
    queryFn: async () => {
      const response = await DataService.getAuthSessionStatusWithMeta();
      return response.data;
    },
    enabled: true,
    retry: false,
    staleTime: 30000
  });

  const oauthStatusQueries = useQueries({
    queries: BROKER_OAUTH_SCOPES.map((scope) => ({
      queryKey: accountOperationsKeys.oauthSession(scope.provider, scope.environment),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        scope.provider === 'etrade'
          ? accountOperationsApi.getETradeSession(scope.environment, signal)
          : accountOperationsApi.getSchwabSession(signal),
      refetchInterval: (query: { state: { data?: BrokerOAuthSessionStatus } }) => {
        const status = query.state.data;
        if (status?.connected) {
          return OAUTH_DEFAULT_REFETCH_INTERVAL_MS;
        }
        if (status?.pendingConnect || (!status && oauthStartedScopeById[scope.id])) {
          return OAUTH_PENDING_REFETCH_INTERVAL_MS;
        }
        return OAUTH_DEFAULT_REFETCH_INTERVAL_MS;
      },
      refetchOnWindowFocus: true,
      retry: false,
      staleTime: 5000
    }))
  });

  const brokerAccounts = listQuery.data?.accounts ?? EMPTY_ACCOUNTS;
  const tradeAccounts = tradeAccountsQuery.data?.accounts ?? EMPTY_TRADE_ACCOUNTS;
  const configuredBrokerAccountIds = useMemo(
    () => new Set(brokerAccounts.map((account) => account.accountId)),
    [brokerAccounts]
  );
  const accounts = useMemo(
    () => populateExistingTradeAccounts(brokerAccounts, tradeAccounts),
    [brokerAccounts, tradeAccounts]
  );
  const tradeAccountsById = useMemo(
    () => new Map(tradeAccounts.map((account) => [account.accountId, account])),
    [tradeAccounts]
  );
  const snapshots = useMemo<AccountMonitoringSnapshot[]>(
    () =>
      accounts.map((account) => ({
        account,
        tradeAccount: tradeAccountsById.get(account.accountId) ?? null
      })),
    [accounts, tradeAccountsById]
  );
  const brokers = useMemo(
    () => Array.from(new Set(accounts.map((account) => account.broker as AccountProvider))).sort(),
    [accounts]
  );
  const filteredSnapshots = useMemo(
    () =>
      snapshots.filter((snapshot) =>
        accountMatchesBoardFilters(snapshot, {
          searchTerm,
          broker: brokerFilter,
          status: statusFilter,
          scope: scopeFilter
        })
      ),
    [snapshots, searchTerm, brokerFilter, statusFilter, scopeFilter]
  );
  const sortedSnapshots = useMemo(() => {
    const snapshotById = new Map(
      filteredSnapshots.map((snapshot) => [snapshot.account.accountId, snapshot])
    );
    return sortAccountsByPriority(filteredSnapshots.map((snapshot) => snapshot.account))
      .map((account) => snapshotById.get(account.accountId))
      .filter((snapshot): snapshot is AccountMonitoringSnapshot => Boolean(snapshot));
  }, [filteredSnapshots]);
  const oauthAccountCountByScope = useMemo(() => {
    const counts = BROKER_OAUTH_SCOPES.reduce(
      (accumulator, scope) => ({ ...accumulator, [scope.id]: 0 }),
      {} as Record<BrokerOAuthScopeId, number>
    );

    snapshots.forEach(({ account, tradeAccount }) => {
      if (account.broker === 'schwab') {
        counts['schwab:live'] += 1;
        return;
      }

      if (account.broker !== 'etrade') {
        return;
      }

      if (tradeAccount?.environment === 'sandbox' || tradeAccount?.environment === 'live') {
        const scopeId = `etrade:${tradeAccount.environment}` as BrokerOAuthScopeId;
        counts[scopeId] += 1;
      }
    });

    return counts;
  }, [snapshots]);
  const oauthScopeViews: BrokerOAuthScopeView[] = BROKER_OAUTH_SCOPES.map((scope, index) => {
    const query = oauthStatusQueries[index];
    return {
      ...scope,
      accountCount: oauthAccountCountByScope[scope.id] ?? 0,
      status: query?.data ?? null,
      error: query?.error ?? null,
      loading: query?.isLoading ?? true,
      fetching: query?.isFetching ?? false,
      dataUpdatedAt: query?.dataUpdatedAt ?? 0,
      verifier: oauthVerifierByScope[scope.id] ?? '',
      authorizeUrl: oauthAuthorizeUrlByScope[scope.id] ?? null
    };
  });

  const capabilityQueries = useQueries({
    queries: sortedSnapshots.map((snapshot) => ({
      queryKey: accountOperationsKeys.detail(snapshot.account.accountId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        accountOperationsApi.getAccountDetail(snapshot.account.accountId, signal),
      refetchInterval: 60000,
      refetchOnWindowFocus: true,
      staleTime: 15000
    }))
  });
  const capabilityStateByAccountId = useMemo(() => {
    const state = new Map<string, CapabilityQueryState>();
    sortedSnapshots.forEach((snapshot, index) => {
      const query = capabilityQueries[index];
      state.set(snapshot.account.accountId, {
        detail: query?.data ?? null,
        loading: query?.isLoading ?? true,
        error: query?.error ?? null
      });
    });
    return state;
  }, [sortedSnapshots, capabilityQueries]);

  const selectedSnapshot = useMemo(
    () => snapshots.find((snapshot) => snapshot.account.accountId === selectedAccountId) ?? null,
    [snapshots, selectedAccountId]
  );
  const selectedAccount = selectedSnapshot?.account ?? null;

  const detailQuery = useQuery({
    queryKey: accountOperationsKeys.detail(selectedAccountId),
    queryFn: ({ signal }) =>
      accountOperationsApi.getAccountDetail(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 60000 : false,
    refetchOnWindowFocus: true
  });

  const configurationQuery = useQuery({
    queryKey: accountOperationsKeys.configuration(selectedAccountId),
    queryFn: ({ signal }) =>
      accountOperationsApi.getConfiguration(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 60000 : false,
    refetchOnWindowFocus: true
  });

  const tradeDetailQuery = useQuery({
    queryKey: tradeDeskKeys.detail(selectedAccountId),
    queryFn: ({ signal }) => tradeDeskApi.getAccountDetail(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 30000 : false,
    refetchOnWindowFocus: true
  });
  const positionsQuery = useQuery({
    queryKey: tradeDeskKeys.positions(selectedAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listPositions(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 30000 : false,
    refetchOnWindowFocus: true
  });
  const ordersQuery = useQuery({
    queryKey: tradeDeskKeys.orders(selectedAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listOrders(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 15000 : false,
    refetchOnWindowFocus: true
  });
  const historyQuery = useQuery({
    queryKey: tradeDeskKeys.history(selectedAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listHistory(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 30000 : false,
    refetchOnWindowFocus: true
  });
  const blotterQuery = useQuery({
    queryKey: tradeDeskKeys.blotter(selectedAccountId),
    queryFn: ({ signal }) => tradeDeskApi.listBlotter(String(selectedAccountId), signal),
    enabled: Boolean(selectedAccountId),
    refetchInterval: selectedAccountId ? 30000 : false,
    refetchOnWindowFocus: true
  });

  const invalidateAccountViews = async (accountId?: string | null) => {
    const invalidations = [
      queryClient.invalidateQueries({ queryKey: accountOperationsKeys.list() }),
      queryClient.invalidateQueries({ queryKey: tradeDeskKeys.accounts() })
    ];

    if (accountId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: accountOperationsKeys.detail(accountId) }),
        queryClient.invalidateQueries({ queryKey: accountOperationsKeys.configuration(accountId) }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.detail(accountId) }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.positions(accountId) }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.orders(accountId) }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.history(accountId) }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.blotter(accountId) })
      );
    }

    await Promise.all(invalidations);
  };

  const invalidateOAuthScope = (scope: BrokerOAuthScope) =>
    queryClient.invalidateQueries({
      queryKey: accountOperationsKeys.oauthSession(scope.provider, scope.environment)
    });

  const startBrokerOAuthMutation = useMutation({
    mutationFn: async (scope: BrokerOAuthScope) => ({
      scope,
      response:
        scope.provider === 'etrade'
          ? await accountOperationsApi.startETradeConnect(scope.environment)
          : await accountOperationsApi.startSchwabConnect()
    }),
    onSuccess: async ({ scope, response }) => {
      setOauthAuthorizeUrlByScope((current) => ({
        ...current,
        [scope.id]: response.authorize_url
      }));
      setOauthStartedScopeById((current) => ({ ...current, [scope.id]: true }));
      const opened = openAuthorizationWindow(response.authorize_url);
      toast.success(
        opened
          ? `${scope.label} authorization opened.`
          : `${scope.label} authorization link is ready.`
      );
      await invalidateOAuthScope(scope);
    },
    onError: (error, scope) => {
      toast.error(`Failed to start ${scope.label} OAuth: ${String(error)}`);
    }
  });

  const completeEtradeOAuthMutation = useMutation({
    mutationFn: async (payload: { scope: BrokerOAuthScope; verifier: string }) => {
      if (payload.scope.provider !== 'etrade') {
        throw new Error('Verifier completion is only supported for E*TRADE.');
      }
      return accountOperationsApi.completeETradeConnect(
        payload.scope.environment,
        payload.verifier
      );
    },
    onSuccess: async (_, payload) => {
      setOauthVerifierByScope((current) => ({ ...current, [payload.scope.id]: '' }));
      setOauthAuthorizeUrlByScope((current) => ({ ...current, [payload.scope.id]: undefined }));
      setOauthStartedScopeById((current) => ({ ...current, [payload.scope.id]: false }));
      toast.success(`${payload.scope.label} OAuth connected.`);
      await Promise.all([invalidateOAuthScope(payload.scope), invalidateAccountViews()]);
    },
    onError: (error, payload) => {
      toast.error(`Failed to complete ${payload.scope.label} OAuth: ${String(error)}`);
    }
  });

  const reconnectMutation = useMutation({
    mutationFn: (payload: { accountId: string; reason: string }) =>
      accountOperationsApi.reconnectAccount(payload.accountId, {
        reason: payload.reason
      }),
    onSuccess: async (_, payload) => {
      await invalidateAccountViews(payload.accountId);
      toast.success('Reconnect request submitted.');
    },
    onError: (error) => {
      toast.error(`Failed to reconnect account: ${String(error)}`);
    }
  });

  const refreshMutation = useMutation({
    mutationFn: (payload: { accountId: string; reason: string; scope: BrokerSyncScope }) =>
      accountOperationsApi.refreshAccount(payload.accountId, {
        scope: payload.scope,
        force: true,
        reason: payload.reason
      }),
    onSuccess: async (_, payload) => {
      await invalidateAccountViews(payload.accountId);
      toast.success('Refresh queued.');
    },
    onError: (error) => {
      toast.error(`Failed to queue refresh: ${String(error)}`);
    }
  });

  const pauseMutation = useMutation({
    mutationFn: (payload: { accountId: string; paused: boolean; reason: string }) =>
      accountOperationsApi.setSyncPaused(payload.accountId, {
        paused: payload.paused,
        reason: payload.reason
      }),
    onSuccess: async (_, payload) => {
      await invalidateAccountViews(payload.accountId);
      toast.success(payload.paused ? 'Sync paused.' : 'Sync resumed.');
    },
    onError: (error) => {
      toast.error(`Failed to update sync state: ${String(error)}`);
    }
  });

  const acknowledgeMutation = useMutation({
    mutationFn: (payload: { accountId: string; alertId: string; note: string }) =>
      accountOperationsApi.acknowledgeAlert(payload.accountId, payload.alertId, {
        note: payload.note
      }),
    onSuccess: async (_, payload) => {
      await invalidateAccountViews(payload.accountId);
      toast.success('Alert acknowledged.');
    },
    onError: (error) => {
      toast.error(`Failed to acknowledge alert: ${String(error)}`);
    }
  });

  const removeAccountMutation = useMutation({
    mutationFn: (payload: { accountId: string; reason: string }) =>
      accountOperationsApi.removeAccount(payload.accountId, {
        reason: payload.reason
      }),
    onSuccess: async (_, payload) => {
      if (selectedAccountId === payload.accountId) {
        setSelectedAccountId(null);
        setConfigurationDirty(false);
      }

      queryClient.removeQueries({
        queryKey: accountOperationsKeys.detail(payload.accountId),
        exact: true
      });
      queryClient.removeQueries({
        queryKey: accountOperationsKeys.configuration(payload.accountId),
        exact: true
      });
      queryClient.removeQueries({ queryKey: tradeDeskKeys.detail(payload.accountId), exact: true });
      queryClient.removeQueries({
        queryKey: tradeDeskKeys.positions(payload.accountId),
        exact: true
      });
      queryClient.removeQueries({ queryKey: tradeDeskKeys.orders(payload.accountId), exact: true });
      queryClient.removeQueries({
        queryKey: tradeDeskKeys.history(payload.accountId),
        exact: true
      });
      queryClient.removeQueries({
        queryKey: tradeDeskKeys.blotter(payload.accountId),
        exact: true
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: accountOperationsKeys.list() }),
        queryClient.invalidateQueries({ queryKey: tradeDeskKeys.accounts() })
      ]);
      toast.success('Account removed.');
    },
    onError: (error) => {
      toast.error(`Failed to remove account: ${String(error)}`);
    }
  });

  const saveTradingPolicyMutation = useMutation({
    mutationFn: (payload: { accountId: string; body: BrokerTradingPolicyUpdateRequest }) =>
      accountOperationsApi.saveTradingPolicy(payload.accountId, payload.body),
    onSuccess: async (configuration, payload) => {
      queryClient.setQueryData(
        accountOperationsKeys.configuration(payload.accountId),
        configuration
      );
      await invalidateAccountViews(payload.accountId);
    }
  });

  const saveAllocationMutation = useMutation({
    mutationFn: (payload: { accountId: string; body: BrokerAccountAllocationUpdateRequest }) =>
      accountOperationsApi.saveAllocation(payload.accountId, payload.body),
    onSuccess: async (configuration, payload) => {
      queryClient.setQueryData(
        accountOperationsKeys.configuration(payload.accountId),
        configuration
      );
      await invalidateAccountViews(payload.accountId);
    }
  });

  const summaryMetrics = useMemo(
    () =>
      buildAccountSummaryMetrics(sortedSnapshots, {
        configuredAccountIds: configuredBrokerAccountIds,
        totalAccountCount: accounts.length
      }),
    [accounts.length, configuredBrokerAccountIds, sortedSnapshots]
  );
  const actionMutationBusy =
    reconnectMutation.isPending ||
    refreshMutation.isPending ||
    pauseMutation.isPending ||
    acknowledgeMutation.isPending ||
    removeAccountMutation.isPending;
  const mutationBusy = actionMutationBusy;
  const hasActiveFilters =
    searchTerm.trim() || brokerFilter !== 'all' || statusFilter !== 'all' || scopeFilter !== 'all';
  const selectedConfiguration = configurationQuery.data ?? detailQuery.data?.configuration ?? null;
  const hasAccountPolicyWriteRole = hasGrantedRole(
    authSessionQuery.data?.grantedRoles,
    ACCOUNT_POLICY_WRITE_ROLE
  );
  const accountPolicyWriteRoleMissing = authSessionQuery.isSuccess && !hasAccountPolicyWriteRole;
  const accountPolicyWriteRoleChecking = authSessionQuery.isLoading;
  const addAccountDisabledReason = accountPolicyWriteRoleMissing
    ? ACCOUNT_POLICY_WRITE_REQUIRED_MESSAGE
    : accountPolicyWriteRoleChecking
      ? ACCOUNT_POLICY_WRITE_CHECKING_MESSAGE
      : null;
  const addAccountDisabled = Boolean(addAccountDisabledReason);
  const removeAccountDisabledReason = accountPolicyWriteRoleMissing
    ? ACCOUNT_REMOVE_WRITE_REQUIRED_MESSAGE
    : accountPolicyWriteRoleChecking
      ? ACCOUNT_REMOVE_WRITE_CHECKING_MESSAGE
      : null;
  const accountRemovalAvailability = (account: BrokerAccountSummary) =>
    getAccountRemovalAvailability({
      account,
      configuredAccountIds: configuredBrokerAccountIds,
      busy: mutationBusy,
      disabledReason: removeAccountDisabledReason
    });
  const selectedRemoveAvailability = selectedAccount
    ? accountRemovalAvailability(selectedAccount)
    : { allowed: false, reason: 'No account selected.' };
  const selectedMonitoring: AccountMonitoringData = {
    tradeAccount: selectedSnapshot?.tradeAccount ?? null,
    tradeAccountsError: tradeAccountsQuery.error,
    tradeDetail: tradeDetailQuery.data ?? null,
    tradeDetailLoading: tradeDetailQuery.isLoading,
    tradeDetailError: tradeDetailQuery.error,
    positions: positionsQuery.data?.positions ?? EMPTY_POSITIONS,
    positionsFreshness: positionsQuery.data?.freshness ?? null,
    positionsLoading: positionsQuery.isLoading,
    positionsError: positionsQuery.error,
    orders: ordersQuery.data?.orders ?? EMPTY_ORDERS,
    ordersLoading: ordersQuery.isLoading,
    ordersError: ordersQuery.error,
    history: historyQuery.data?.orders ?? EMPTY_ORDERS,
    historyLoading: historyQuery.isLoading,
    historyError: historyQuery.error,
    blotterRows: blotterQuery.data?.rows ?? EMPTY_BLOTTER_ROWS,
    blotterLoading: blotterQuery.isLoading,
    blotterError: blotterQuery.error
  };

  const confirmDiscardConfiguration = () =>
    confirmAction({
      title: 'Discard Configuration Changes',
      description: 'Discard unsaved configuration changes?',
      confirmLabel: 'Discard Changes',
      cancelLabel: 'Keep Editing',
      tone: 'destructive'
    });

  const handleOpenDetail = async (accountId: string) => {
    if (
      selectedAccountId &&
      selectedAccountId !== accountId &&
      configurationDirty &&
      !(await confirmDiscardConfiguration())
    ) {
      return;
    }
    setSelectedAccountId(accountId);
    setDetailTab('overview');
    setConfigurationDirty(false);
  };

  const handleCloseDetail = async (open: boolean) => {
    if (open) {
      return;
    }
    if (configurationDirty && !(await confirmDiscardConfiguration())) {
      return;
    }
    setSelectedAccountId(null);
    setConfigurationDirty(false);
  };

  const handleOnboardingSuccess = async (response: BrokerAccountOnboardingResponse) => {
    const accountId = response.account.accountId;
    await Promise.all([
      invalidateAccountViews(accountId),
      queryClient.invalidateQueries({ queryKey: accountOperationsKeys.all() }),
      queryClient.invalidateQueries({ queryKey: tradeDeskKeys.all() })
    ]);
    setSelectedAccountId(accountId);
    setDetailTab('overview');
    setConfigurationDirty(false);
  };

  const openOnboardingDialog = () => {
    if (addAccountDisabledReason) {
      toast.error(addAccountDisabledReason);
      return;
    }
    setOnboardingOpen(true);
  };

  const handleSaveTradingPolicy = async (
    payload: BrokerTradingPolicyUpdateRequest
  ): Promise<BrokerAccountConfiguration> => {
    if (!selectedAccountId) {
      throw new Error('No broker account is selected.');
    }
    return saveTradingPolicyMutation.mutateAsync({
      accountId: selectedAccountId,
      body: payload
    });
  };

  const handleSaveAllocation = async (
    payload: BrokerAccountAllocationUpdateRequest
  ): Promise<BrokerAccountConfiguration> => {
    if (!selectedAccountId) {
      throw new Error('No broker account is selected.');
    }
    return saveAllocationMutation.mutateAsync({
      accountId: selectedAccountId,
      body: payload
    });
  };

  const submitAccountAction = async ({ reason, scope }: AccountActionDialogPayload) => {
    if (!actionTarget) {
      return;
    }

    try {
      if (actionTarget.kind === 'refresh') {
        await refreshMutation.mutateAsync({
          accountId: actionTarget.account.accountId,
          reason,
          scope
        });
      } else if (actionTarget.kind === 'reconnect') {
        await reconnectMutation.mutateAsync({
          accountId: actionTarget.account.accountId,
          reason
        });
      } else if (actionTarget.kind === 'pause_sync' || actionTarget.kind === 'resume_sync') {
        await pauseMutation.mutateAsync({
          accountId: actionTarget.account.accountId,
          paused: actionTarget.kind === 'pause_sync',
          reason
        });
      } else {
        await acknowledgeMutation.mutateAsync({
          accountId: actionTarget.account.accountId,
          alertId: actionTarget.alert.alertId,
          note: reason
        });
      }
      setActionTarget(null);
    } catch {
      // Mutation handlers surface the failure toast and keep the dialog available for correction.
    }
  };

  const requestAccountRemoval = (account: BrokerAccountSummary) => {
    const availability = accountRemovalAvailability(account);
    if (!availability.allowed) {
      toast.error(availability.reason ?? 'Account removal is unavailable.');
      return;
    }
    setRemovalTarget(account);
  };

  const submitAccountRemoval = async ({ account, reason }: AccountRemovalPayload) => {
    try {
      await removeAccountMutation.mutateAsync({
        accountId: account.accountId,
        reason
      });
      setRemovalTarget(null);
    } catch {
      // Mutation handlers surface the failure toast and keep the dialog available for correction.
    }
  };

  const refreshAllOAuthStatuses = () => {
    setOauthStartedScopeById({});
    void Promise.all(oauthStatusQueries.map((query) => query.refetch()));
  };

  const refreshOAuthStatus = (view: BrokerOAuthScopeView) => {
    setOauthStartedScopeById((current) => ({ ...current, [view.id]: false }));
    void oauthStatusQueries
      .find((_query, index) => BROKER_OAUTH_SCOPES[index].id === view.id)
      ?.refetch();
  };

  const startOAuthAuthorization = (view: BrokerOAuthScopeView) => {
    startBrokerOAuthMutation.mutate(view);
  };

  const completeETradeOAuth = (view: BrokerOAuthScopeView) => {
    const verifier = view.verifier.trim();
    if (!verifier) {
      return;
    }
    completeEtradeOAuthMutation.mutate({ scope: view, verifier });
  };

  if (listQuery.isLoading || (brokerAccounts.length === 0 && tradeAccountsQuery.isLoading)) {
    return <PageLoader text="Loading account operations board..." />;
  }

  if (listQuery.error) {
    return (
      <StatePanel
        tone="error"
        title="Account Operations Unavailable"
        message={String(listQuery.error)}
      />
    );
  }

  return (
    <div className="page-shell">
      <header className="page-header">
        <p className="page-kicker">Broker Operations</p>
        <h1 className="page-title">Account Operations</h1>
      </header>

      <AccountsSummaryPanel
        summary={summaryMetrics}
        hasActiveFilters={Boolean(hasActiveFilters)}
        tradeDataUnavailable={Boolean(tradeAccountsQuery.error)}
        writeRoleUnavailable={accountPolicyWriteRoleMissing}
        writeRoleChecking={accountPolicyWriteRoleChecking}
      />

      <BrokerOAuthStatusPanel
        views={oauthScopeViews}
        startingScopeId={
          startBrokerOAuthMutation.isPending
            ? ((startBrokerOAuthMutation.variables?.id as BrokerOAuthScopeId | undefined) ?? null)
            : null
        }
        completingScopeId={
          completeEtradeOAuthMutation.isPending
            ? ((completeEtradeOAuthMutation.variables?.scope.id as
                | BrokerOAuthScopeId
                | undefined) ?? null)
            : null
        }
        refreshAllBusy={oauthStatusQueries.some((query) => query.isFetching)}
        onRefreshAll={refreshAllOAuthStatuses}
        onRefreshScope={refreshOAuthStatus}
        onStartAuthorization={startOAuthAuthorization}
        onVerifierChange={(scopeId, value) =>
          setOauthVerifierByScope((current) => ({ ...current, [scopeId]: value }))
        }
        onCompleteETrade={completeETradeOAuth}
      />

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Account board" className="mcm-panel min-h-[560px] overflow-hidden">
          <div className="border-b border-border/40 px-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg text-foreground">Account Board</h2>
                {tradeAccountsQuery.error ? (
                  <p className="mt-1 text-xs text-destructive">
                    Trade monitor snapshot unavailable; broker controls remain visible.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={addAccountDisabled}
                  title={addAccountDisabledReason ?? undefined}
                  onClick={openOnboardingDialog}
                >
                  <Plus className="mr-2 size-4" />
                  Add Account
                </Button>
                <Badge variant="outline">
                  {hasActiveFilters
                    ? `${sortedSnapshots.length}/${accounts.length}`
                    : sortedSnapshots.length}{' '}
                  accounts
                </Badge>
              </div>
            </div>

            <AccountBoardControls
              searchTerm={searchTerm}
              brokerFilter={brokerFilter}
              statusFilter={statusFilter}
              scope={scopeFilter}
              brokers={brokers}
              onSearchTermChange={setSearchTerm}
              onBrokerFilterChange={setBrokerFilter}
              onStatusFilterChange={setStatusFilter}
              onScopeChange={setScopeFilter}
            />
            {accountPolicyWriteRoleMissing ? (
              <div className="mt-4">
                <StatePanel
                  tone="warning"
                  title="Account role required"
                  message={ACCOUNT_POLICY_WRITE_REQUIRED_MESSAGE}
                />
              </div>
            ) : null}
          </div>

          <div className="p-3">
            {!accounts.length ? (
              <StatePanel
                tone="empty"
                title="No configured accounts"
                message="Discover a connected broker account and seed it into account monitoring without manual SQL."
                action={
                  <Button
                    type="button"
                    disabled={addAccountDisabled}
                    title={addAccountDisabledReason ?? undefined}
                    onClick={openOnboardingDialog}
                  >
                    <Plus className="mr-2 size-4" />
                    Add Account
                  </Button>
                }
              />
            ) : !sortedSnapshots.length ? (
              <StatePanel
                tone="empty"
                title="No accounts match the current board controls"
                message="Relax the search, broker, status, or scope filters to restore the account queue."
              />
            ) : (
              <Table className="min-w-[1020px] table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky left-0 z-20 w-[18rem] bg-[#121c32]">
                      Account
                    </TableHead>
                    <TableHead className="w-[12rem]">State</TableHead>
                    <TableHead className="w-[16rem]">Sync</TableHead>
                    <TableHead className="w-[10rem] text-right">Capital</TableHead>
                    <TableHead className="w-[10rem] text-right">P&amp;L</TableHead>
                    <TableHead className="w-[10rem] text-right">Inventory</TableHead>
                    <TableHead className="w-[12rem] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedSnapshots.map((snapshot) => {
                    const account = snapshot.account.allocationSummary
                      ? { ...snapshot.account, strategyLabel: null }
                      : snapshot.account;
                    const displaySnapshot = { ...snapshot, account };
                    const capabilityState = capabilityStateByAccountId.get(
                      snapshot.account.accountId
                    ) ?? {
                      detail: null,
                      loading: true,
                      error: null
                    };
                    return (
                      <AccountLedgerRow
                        key={snapshot.account.accountId}
                        snapshot={displaySnapshot}
                        capabilityState={capabilityState}
                        busy={mutationBusy}
                        onOpenDetail={() => {
                          void handleOpenDetail(snapshot.account.accountId);
                        }}
                        onRefresh={() =>
                          setActionTarget({ kind: 'refresh', account: snapshot.account })
                        }
                        onReconnect={() =>
                          setActionTarget({ kind: 'reconnect', account: snapshot.account })
                        }
                        onTogglePause={() =>
                          setActionTarget({
                            kind: snapshot.account.connectionHealth.syncPaused
                              ? 'resume_sync'
                              : 'pause_sync',
                            account: snapshot.account
                          })
                        }
                        onRemove={() => requestAccountRemoval(snapshot.account)}
                        removeAvailability={accountRemovalAvailability(snapshot.account)}
                      />
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </section>

        <DeskVerdictRail snapshots={sortedSnapshots} generatedAt={listQuery.data?.generatedAt} />
      </div>

      <AccountDetailSheet
        open={Boolean(selectedAccountId)}
        onOpenChange={(open) => {
          void handleCloseDetail(open);
        }}
        snapshot={selectedSnapshot}
        detail={detailQuery.data ?? null}
        configuration={selectedConfiguration}
        configurationLoading={configurationQuery.isLoading}
        configurationError={configurationQuery.error ? String(configurationQuery.error) : null}
        loading={detailQuery.isLoading}
        error={detailQuery.error ? String(detailQuery.error) : null}
        monitoring={selectedMonitoring}
        activeTab={detailTab}
        onActiveTabChange={setDetailTab}
        onRefresh={() =>
          selectedAccount && setActionTarget({ kind: 'refresh', account: selectedAccount })
        }
        onReconnect={() =>
          selectedAccount && setActionTarget({ kind: 'reconnect', account: selectedAccount })
        }
        onTogglePause={() =>
          selectedAccount &&
          setActionTarget({
            kind: selectedAccount.connectionHealth.syncPaused ? 'resume_sync' : 'pause_sync',
            account: selectedAccount
          })
        }
        onRemove={() => selectedAccount && requestAccountRemoval(selectedAccount)}
        removeAvailability={selectedRemoveAvailability}
        onAcknowledgeAlert={(account, alert) =>
          setActionTarget({ kind: 'acknowledge_alert', account, alert })
        }
        onReloadConfiguration={() => void configurationQuery.refetch()}
        onSaveTradingPolicy={handleSaveTradingPolicy}
        onSaveAllocation={handleSaveAllocation}
        onConfigurationDirtyChange={setConfigurationDirty}
        configurationSavingPolicy={saveTradingPolicyMutation.isPending}
        configurationSavingAllocation={saveAllocationMutation.isPending}
        mutationBusy={mutationBusy}
      />

      <AccountActionDialog
        target={actionTarget}
        submitting={actionMutationBusy}
        onCancel={() => setActionTarget(null)}
        onSubmit={submitAccountAction}
      />

      <AccountRemovalDialog
        target={removalTarget}
        submitting={removeAccountMutation.isPending}
        onCancel={() => setRemovalTarget(null)}
        onSubmit={submitAccountRemoval}
      />

      <AccountOnboardingDialog
        open={onboardingOpen}
        onOpenChange={setOnboardingOpen}
        onSuccess={handleOnboardingSuccess}
      />
      {confirmationDialog}
    </div>
  );
}
