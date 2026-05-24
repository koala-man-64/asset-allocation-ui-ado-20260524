import {
  BadgeDollarSign,
  Cable,
  CheckCircle2,
  Gauge,
  Landmark,
  LineChart,
  ShieldAlert,
  TrendingUp,
  Wallet
} from 'lucide-react';
import type { ReactNode } from 'react';

import { formatCurrency } from '@/features/accounts/lib/accountPresentation';
import type { AccountSummaryMetrics } from '@/features/accounts/lib/accountSummary';

interface AccountsSummaryPanelProps {
  summary: AccountSummaryMetrics;
  hasActiveFilters: boolean;
  tradeDataUnavailable: boolean;
  writeRoleUnavailable: boolean;
  writeRoleChecking: boolean;
}

function filteredPrefix(hasActiveFilters: boolean): string {
  return hasActiveFilters ? 'Visible filtered accounts' : 'Visible accounts';
}

function currencyDetail(summary: AccountSummaryMetrics): string {
  if (summary.mixedCurrency) {
    return 'Mixed currencies; totals not converted.';
  }

  return `Equity ${formatCurrency(summary.aggregateEquity, summary.baseCurrency)} | Cash ${formatCurrency(
    summary.aggregateCash,
    summary.baseCurrency
  )}.`;
}

function currencyValue(summary: AccountSummaryMetrics, value: number): string {
  return summary.mixedCurrency ? 'Mixed' : formatCurrency(value, summary.baseCurrency);
}

function exposureValue(summary: AccountSummaryMetrics): string {
  if (summary.exposureAccountCount === 0) {
    return 'n/a';
  }

  return currencyValue(summary, summary.aggregateNetExposure);
}

function exposureDetail(summary: AccountSummaryMetrics, tradeDataUnavailable: boolean): string {
  if (summary.exposureAccountCount === 0) {
    return tradeDataUnavailable ? 'Trade monitor unavailable.' : 'No exposure rows.';
  }

  const partialSuffix = tradeDataUnavailable ? ' | Partial monitor snapshot' : '';
  if (summary.mixedCurrency) {
    return `Mixed currencies across ${summary.exposureAccountCount} exposure rows${partialSuffix}`;
  }

  return `Gross ${formatCurrency(summary.aggregateGrossExposure, summary.baseCurrency)} across ${
    summary.exposureAccountCount
  } accounts${partialSuffix}`;
}

function pnlValue(summary: AccountSummaryMetrics, value: number, accountCount: number): string {
  if (accountCount === 0) {
    return 'n/a';
  }

  return currencyValue(summary, value);
}

function pnlDetail(
  summary: AccountSummaryMetrics,
  accountCount: number,
  label: 'day' | 'realized' | 'unrealized',
  tradeDataUnavailable: boolean
): string {
  if (accountCount === 0) {
    return tradeDataUnavailable ? 'Trade monitor unavailable.' : `No ${label} P&L rows.`;
  }

  const partialSuffix = tradeDataUnavailable ? ' | Partial monitor snapshot' : '';
  if (summary.mixedCurrency) {
    return `Mixed currencies across ${accountCount} ${label} P&L rows${partialSuffix}`;
  }

  return `${accountCount} accounts with ${label} P&L${partialSuffix}`;
}

function pnlToneClass(value: number, accountCount: number): string {
  if (accountCount === 0 || value === 0) {
    return 'text-foreground';
  }

  return value > 0 ? 'text-mcm-olive' : 'text-destructive';
}

function actionDetail(summary: AccountSummaryMetrics, writeRoleUnavailable: boolean): string {
  const base = `${summary.blockedAccountCount} blocked | ${summary.readOnlyAccountCount} read only | ${summary.alertAccountCount} alerts`;
  return writeRoleUnavailable ? `${base} | Writes disabled` : base;
}

function SummaryMetric({
  label,
  value,
  detail,
  icon,
  valueClassName
}: {
  label: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
  valueClassName?: string;
}) {
  return (
    <div className="grid min-h-[64px] grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-sm border border-border bg-[#0b1326] px-2 py-1.5 shadow-none">
      <div className="min-w-0">
        <div className="label-caps text-[11px] font-bold uppercase text-muted-foreground">
          {label}
        </div>
        <div
          className={`mt-0.5 break-words font-mono text-base font-semibold ${valueClassName ?? 'text-foreground'}`}
        >
          {value}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground" title={String(detail)}>
          {detail}
        </div>
      </div>
      <div className="text-muted-foreground">{icon}</div>
    </div>
  );
}

export function AccountsSummaryPanel({
  summary,
  hasActiveFilters,
  tradeDataUnavailable,
  writeRoleUnavailable,
  writeRoleChecking
}: AccountsSummaryPanelProps) {
  const visibleScope = filteredPrefix(hasActiveFilters);
  const roleDetail = writeRoleChecking
    ? 'Checking account policy write role before enabling account actions.'
    : actionDetail(summary, writeRoleUnavailable);

  return (
    <section
      aria-label="Account operations summary"
      className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-9"
      data-testid="account-summary-panel"
    >
      <SummaryMetric
        label="Visible Accounts"
        value={`${summary.visibleAccountCount}/${summary.totalAccountCount}`}
        detail={`${summary.configuredVisibleCount} configured | ${summary.tradeOnlyVisibleCount} trade-only | ${summary.connectedAccountCount} connected`}
        icon={<Landmark className="h-4 w-4 text-mcm-teal" />}
      />
      <SummaryMetric
        label="Trade Ready"
        value={String(summary.tradeReadyAccountCount)}
        detail={`${visibleScope} clear for broker and trade readiness`}
        icon={<CheckCircle2 className="h-4 w-4 text-mcm-teal" />}
      />
      <SummaryMetric
        label="Needs Action"
        value={String(summary.needsActionAccountCount)}
        detail={roleDetail}
        icon={<ShieldAlert className="h-4 w-4 text-mcm-rust" />}
      />
      <SummaryMetric
        label="Buying Power"
        value={currencyValue(summary, summary.aggregateBuyingPower)}
        detail={currencyDetail(summary)}
        icon={<Wallet className="h-4 w-4 text-mcm-olive" />}
      />
      <SummaryMetric
        label="Day P&L"
        value={pnlValue(summary, summary.aggregateDayPnl, summary.dayPnlAccountCount)}
        detail={pnlDetail(summary, summary.dayPnlAccountCount, 'day', tradeDataUnavailable)}
        icon={<LineChart className="h-4 w-4 text-mcm-teal" />}
        valueClassName={pnlToneClass(summary.aggregateDayPnl, summary.dayPnlAccountCount)}
      />
      <SummaryMetric
        label="Realized P&L"
        value={pnlValue(summary, summary.aggregateRealizedPnl, summary.realizedPnlAccountCount)}
        detail={pnlDetail(
          summary,
          summary.realizedPnlAccountCount,
          'realized',
          tradeDataUnavailable
        )}
        icon={<BadgeDollarSign className="h-4 w-4 text-mcm-mustard" />}
        valueClassName={pnlToneClass(summary.aggregateRealizedPnl, summary.realizedPnlAccountCount)}
      />
      <SummaryMetric
        label="Unrealized P&L"
        value={pnlValue(summary, summary.aggregateUnrealizedPnl, summary.unrealizedPnlAccountCount)}
        detail={pnlDetail(
          summary,
          summary.unrealizedPnlAccountCount,
          'unrealized',
          tradeDataUnavailable
        )}
        icon={<TrendingUp className="h-4 w-4 text-mcm-rust" />}
        valueClassName={pnlToneClass(
          summary.aggregateUnrealizedPnl,
          summary.unrealizedPnlAccountCount
        )}
      />
      <SummaryMetric
        label="Net Exposure"
        value={exposureValue(summary)}
        detail={exposureDetail(summary, tradeDataUnavailable)}
        icon={<Gauge className="h-4 w-4 text-mcm-mustard" />}
      />
      <SummaryMetric
        label="Sync Health"
        value={`${summary.syncHealthyAccountCount}/${summary.visibleAccountCount}`}
        detail={`${summary.syncIssueAccountCount} stale, paused, or disconnected`}
        icon={<Cable className="h-4 w-4 text-mcm-teal" />}
      />
    </section>
  );
}
