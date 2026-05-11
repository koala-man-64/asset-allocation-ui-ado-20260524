import { Cable, CheckCircle2, Gauge, Landmark, ShieldAlert, Wallet } from 'lucide-react';

import { StatCard } from '@/app/components/common/StatCard';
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
    return 'Mixed account currencies; balance totals are not converted in the browser.';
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
    return tradeDataUnavailable
      ? 'Trade monitor exposure data is unavailable.'
      : 'No trade monitor exposure rows are available.';
  }

  const partialSuffix = tradeDataUnavailable ? ' Trade monitor snapshot is partial.' : '';
  if (summary.mixedCurrency) {
    return `Mixed account currencies across ${summary.exposureAccountCount} exposure rows; browser totals are not converted.${partialSuffix}`;
  }

  return `Gross ${formatCurrency(summary.aggregateGrossExposure, summary.baseCurrency)} across ${
    summary.exposureAccountCount
  } accounts.${partialSuffix}`;
}

function actionDetail(summary: AccountSummaryMetrics, writeRoleUnavailable: boolean): string {
  const base = `${summary.blockedAccountCount} blocked, ${summary.readOnlyAccountCount} read only, ${summary.alertAccountCount} with alerts.`;
  return writeRoleUnavailable ? `${base} Account policy writes disabled for this session.` : base;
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
      <StatCard
        label="Visible Accounts"
        value={`${summary.visibleAccountCount}/${summary.totalAccountCount}`}
        detail={`${summary.configuredVisibleCount} configured, ${summary.tradeOnlyVisibleCount} trade-monitor only, ${summary.connectedAccountCount} connected.`}
        icon={<Landmark className="h-4 w-4 text-mcm-teal" />}
      />
      <StatCard
        label="Trade Ready"
        value={String(summary.tradeReadyAccountCount)}
        detail={`${visibleScope} currently clear for broker and trade readiness.`}
        icon={<CheckCircle2 className="h-4 w-4 text-mcm-teal" />}
      />
      <StatCard
        label="Needs Action"
        value={String(summary.needsActionAccountCount)}
        detail={roleDetail}
        icon={<ShieldAlert className="h-4 w-4 text-mcm-rust" />}
      />
      <StatCard
        label="Buying Power"
        value={currencyValue(summary, summary.aggregateBuyingPower)}
        detail={currencyDetail(summary)}
        icon={<Wallet className="h-4 w-4 text-mcm-olive" />}
      />
      <StatCard
        label="Net Exposure"
        value={exposureValue(summary)}
        detail={exposureDetail(summary, tradeDataUnavailable)}
        icon={<Gauge className="h-4 w-4 text-mcm-mustard" />}
      />
      <StatCard
        label="Sync Health"
        value={`${summary.syncHealthyAccountCount}/${summary.visibleAccountCount}`}
        detail={`${summary.syncIssueAccountCount} accounts have stale, paused, or disconnected sync state.`}
        icon={<Cable className="h-4 w-4 text-mcm-teal" />}
      />
    </section>
  );
}
