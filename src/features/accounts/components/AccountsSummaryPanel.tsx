import { Cable, CheckCircle2, Gauge, Landmark, ShieldAlert, Wallet } from 'lucide-react';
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

function actionDetail(summary: AccountSummaryMetrics, writeRoleUnavailable: boolean): string {
  const base = `${summary.blockedAccountCount} blocked | ${summary.readOnlyAccountCount} read only | ${summary.alertAccountCount} alerts`;
  return writeRoleUnavailable ? `${base} | Writes disabled` : base;
}

function SummaryMetric({
  label,
  value,
  detail,
  icon
}: {
  label: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="grid min-h-[58px] grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-sm border border-border bg-[#0b1326] px-2 py-1.5 shadow-none">
      <div className="min-w-0">
        <div className="label-caps text-[11px] font-bold uppercase text-muted-foreground">{label}</div>
        <div className="mt-0.5 break-words font-mono text-base font-semibold text-foreground">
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
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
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
