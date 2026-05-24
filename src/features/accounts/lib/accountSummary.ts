import type { AccountMonitoringSnapshot } from '@/features/accounts/lib/accountMonitoring';

interface AccountSummaryOptions {
  configuredAccountIds: ReadonlySet<string>;
  totalAccountCount: number;
}

export interface AccountSummaryMetrics {
  visibleAccountCount: number;
  totalAccountCount: number;
  configuredVisibleCount: number;
  tradeOnlyVisibleCount: number;
  connectedAccountCount: number;
  tradeReadyAccountCount: number;
  needsActionAccountCount: number;
  blockedAccountCount: number;
  readOnlyAccountCount: number;
  alertAccountCount: number;
  syncHealthyAccountCount: number;
  syncIssueAccountCount: number;
  aggregateBuyingPower: number;
  aggregateEquity: number;
  aggregateCash: number;
  aggregateDayPnl: number;
  aggregateRealizedPnl: number;
  aggregateUnrealizedPnl: number;
  aggregateGrossExposure: number;
  aggregateNetExposure: number;
  dayPnlAccountCount: number;
  realizedPnlAccountCount: number;
  unrealizedPnlAccountCount: number;
  exposureAccountCount: number;
  baseCurrency: string;
  mixedCurrency: boolean;
}

function isReady(snapshot: AccountMonitoringSnapshot): boolean {
  return (
    snapshot.account.tradeReadiness === 'ready' &&
    (!snapshot.tradeAccount || snapshot.tradeAccount.readiness === 'ready')
  );
}

function needsAction(snapshot: AccountMonitoringSnapshot): boolean {
  const { account, tradeAccount } = snapshot;

  return (
    account.overallStatus !== 'healthy' ||
    account.tradeReadiness !== 'ready' ||
    tradeAccount?.readiness !== 'ready' ||
    Boolean(tradeAccount?.killSwitchActive) ||
    Boolean(tradeAccount?.capabilities.readOnly) ||
    (tradeAccount?.unresolvedAlertCount ?? 0) > 0
  );
}

function hasSyncIssue(snapshot: AccountMonitoringSnapshot): boolean {
  const { connectionHealth } = snapshot.account;

  return (
    connectionHealth.connectionState !== 'connected' ||
    connectionHealth.syncStatus !== 'fresh' ||
    connectionHealth.syncPaused
  );
}

function finiteMetric(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function buildAccountSummaryMetrics(
  snapshots: readonly AccountMonitoringSnapshot[],
  { configuredAccountIds, totalAccountCount }: AccountSummaryOptions
): AccountSummaryMetrics {
  const currencies = new Set(snapshots.map((snapshot) => snapshot.account.baseCurrency));

  return snapshots.reduce<AccountSummaryMetrics>(
    (summary, snapshot) => {
      const { account, tradeAccount } = snapshot;
      const pnl = tradeAccount?.pnl;
      const dayPnl = finiteMetric(pnl?.dayPnl);
      const realizedPnl = finiteMetric(pnl?.realizedPnl);
      const unrealizedPnl = finiteMetric(pnl?.unrealizedPnl);
      const grossExposure = finiteMetric(pnl?.grossExposure);
      const netExposure = finiteMetric(pnl?.netExposure);

      summary.visibleAccountCount += 1;
      summary.configuredVisibleCount += configuredAccountIds.has(account.accountId) ? 1 : 0;
      summary.tradeOnlyVisibleCount += configuredAccountIds.has(account.accountId) ? 0 : 1;
      summary.connectedAccountCount +=
        account.connectionHealth.connectionState === 'connected' ? 1 : 0;
      summary.tradeReadyAccountCount += isReady(snapshot) ? 1 : 0;
      summary.needsActionAccountCount += needsAction(snapshot) ? 1 : 0;
      summary.blockedAccountCount +=
        account.tradeReadiness === 'blocked' ||
        tradeAccount?.readiness === 'blocked' ||
        Boolean(tradeAccount?.killSwitchActive)
          ? 1
          : 0;
      summary.readOnlyAccountCount += tradeAccount?.capabilities.readOnly ? 1 : 0;
      summary.alertAccountCount +=
        account.alertCount > 0 || (tradeAccount?.unresolvedAlertCount ?? 0) > 0 ? 1 : 0;
      summary.syncIssueAccountCount += hasSyncIssue(snapshot) ? 1 : 0;
      summary.syncHealthyAccountCount += hasSyncIssue(snapshot) ? 0 : 1;
      summary.aggregateBuyingPower += account.buyingPower;
      summary.aggregateEquity += account.equity;
      summary.aggregateCash += account.cash;

      if (dayPnl !== null) {
        summary.aggregateDayPnl += dayPnl;
        summary.dayPnlAccountCount += 1;
      }

      if (realizedPnl !== null) {
        summary.aggregateRealizedPnl += realizedPnl;
        summary.realizedPnlAccountCount += 1;
      }

      if (unrealizedPnl !== null) {
        summary.aggregateUnrealizedPnl += unrealizedPnl;
        summary.unrealizedPnlAccountCount += 1;
      }

      if (grossExposure !== null && netExposure !== null) {
        summary.aggregateGrossExposure += grossExposure;
        summary.aggregateNetExposure += netExposure;
        summary.exposureAccountCount += 1;
      }

      return summary;
    },
    {
      visibleAccountCount: 0,
      totalAccountCount,
      configuredVisibleCount: 0,
      tradeOnlyVisibleCount: 0,
      connectedAccountCount: 0,
      tradeReadyAccountCount: 0,
      needsActionAccountCount: 0,
      blockedAccountCount: 0,
      readOnlyAccountCount: 0,
      alertAccountCount: 0,
      syncHealthyAccountCount: 0,
      syncIssueAccountCount: 0,
      aggregateBuyingPower: 0,
      aggregateEquity: 0,
      aggregateCash: 0,
      aggregateDayPnl: 0,
      aggregateRealizedPnl: 0,
      aggregateUnrealizedPnl: 0,
      aggregateGrossExposure: 0,
      aggregateNetExposure: 0,
      dayPnlAccountCount: 0,
      realizedPnlAccountCount: 0,
      unrealizedPnlAccountCount: 0,
      exposureAccountCount: 0,
      baseCurrency: currencies.size <= 1 ? (currencies.values().next().value ?? 'USD') : 'USD',
      mixedCurrency: currencies.size > 1
    }
  );
}
