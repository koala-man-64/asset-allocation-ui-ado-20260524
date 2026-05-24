import { describe, expect, it } from 'vitest';

import type { AccountMonitoringSnapshot } from '@/features/accounts/lib/accountMonitoring';
import { buildAccountSummaryMetrics } from '@/features/accounts/lib/accountSummary';
import type { TradeAccountSummaryView } from '@/services/tradeDeskModels';
import type { BrokerAccountSummary } from '@/types/brokerAccounts';

function snapshot({
  accountId,
  configured = true,
  overallStatus = 'healthy',
  tradeReadiness = 'ready',
  connectionState = 'connected',
  syncStatus = 'fresh',
  syncPaused = false,
  baseCurrency = 'USD',
  buyingPower = 0,
  equity = 0,
  cash = 0,
  tradeAccount = null,
  alertCount = 0
}: {
  accountId: string;
  configured?: boolean;
  overallStatus?: BrokerAccountSummary['overallStatus'];
  tradeReadiness?: BrokerAccountSummary['tradeReadiness'];
  connectionState?: BrokerAccountSummary['connectionHealth']['connectionState'];
  syncStatus?: BrokerAccountSummary['connectionHealth']['syncStatus'];
  syncPaused?: boolean;
  baseCurrency?: string;
  buyingPower?: number;
  equity?: number;
  cash?: number;
  tradeAccount?: TradeAccountSummaryView | null;
  alertCount?: number;
}): AccountMonitoringSnapshot & { configured: boolean } {
  return {
    configured,
    account: {
      accountId,
      baseCurrency,
      overallStatus,
      tradeReadiness,
      alertCount,
      buyingPower,
      equity,
      cash,
      connectionHealth: {
        connectionState,
        syncStatus,
        syncPaused
      }
    } as BrokerAccountSummary,
    tradeAccount
  };
}

function tradeAccount({
  readiness = 'ready',
  readOnly = false,
  killSwitchActive = false,
  unresolvedAlertCount = 0,
  dayPnl = 0,
  realizedPnl = 0,
  unrealizedPnl = 0,
  grossExposure = 0,
  netExposure = 0
}: {
  readiness?: TradeAccountSummaryView['readiness'];
  readOnly?: boolean;
  killSwitchActive?: boolean;
  unresolvedAlertCount?: number;
  dayPnl?: number | null;
  realizedPnl?: number | null;
  unrealizedPnl?: number | null;
  grossExposure?: number | null;
  netExposure?: number | null;
}): TradeAccountSummaryView {
  return {
    readiness,
    capabilities: { readOnly },
    killSwitchActive,
    unresolvedAlertCount,
    pnl: {
      dayPnl,
      unrealizedPnl,
      realizedPnl,
      grossExposure,
      netExposure
    }
  } as TradeAccountSummaryView;
}

describe('buildAccountSummaryMetrics', () => {
  it('returns neutral metrics for an empty visible set', () => {
    const summary = buildAccountSummaryMetrics([], {
      configuredAccountIds: new Set(),
      totalAccountCount: 0
    });

    expect(summary).toMatchObject({
      visibleAccountCount: 0,
      totalAccountCount: 0,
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
      baseCurrency: 'USD',
      mixedCurrency: false
    });
  });

  it('normalizes visible account, readiness, balance, exposure, and sync totals', () => {
    const snapshots = [
      snapshot({
        accountId: 'acct-1',
        buyingPower: 100,
        equity: 120,
        cash: 20,
        tradeAccount: tradeAccount({
          dayPnl: 10,
          realizedPnl: 15,
          unrealizedPnl: -5,
          grossExposure: 80,
          netExposure: 50
        })
      }),
      snapshot({
        accountId: 'acct-2',
        configured: false,
        overallStatus: 'critical',
        tradeReadiness: 'blocked',
        connectionState: 'reconnect_required',
        syncStatus: 'failed',
        buyingPower: 200,
        equity: 240,
        cash: 40,
        tradeAccount: tradeAccount({
          readiness: 'blocked',
          readOnly: true,
          killSwitchActive: true,
          unresolvedAlertCount: 2,
          dayPnl: -25,
          realizedPnl: 35,
          unrealizedPnl: -12,
          grossExposure: 150,
          netExposure: 90
        })
      }),
      snapshot({
        accountId: 'acct-3',
        overallStatus: 'warning',
        tradeReadiness: 'review',
        connectionState: 'degraded',
        syncStatus: 'stale',
        syncPaused: true,
        buyingPower: 300,
        equity: 360,
        cash: 60,
        alertCount: 1,
        tradeAccount: null
      })
    ];
    const configuredAccountIds = new Set(
      snapshots.filter((item) => item.configured).map((item) => item.account.accountId)
    );

    const summary = buildAccountSummaryMetrics(snapshots, {
      configuredAccountIds,
      totalAccountCount: 4
    });

    expect(summary).toMatchObject({
      visibleAccountCount: 3,
      totalAccountCount: 4,
      configuredVisibleCount: 2,
      tradeOnlyVisibleCount: 1,
      connectedAccountCount: 1,
      tradeReadyAccountCount: 1,
      needsActionAccountCount: 2,
      blockedAccountCount: 1,
      readOnlyAccountCount: 1,
      alertAccountCount: 2,
      syncHealthyAccountCount: 1,
      syncIssueAccountCount: 2,
      aggregateBuyingPower: 600,
      aggregateEquity: 720,
      aggregateCash: 120,
      aggregateDayPnl: -15,
      aggregateRealizedPnl: 50,
      aggregateUnrealizedPnl: -17,
      aggregateGrossExposure: 230,
      aggregateNetExposure: 140,
      dayPnlAccountCount: 2,
      realizedPnlAccountCount: 2,
      unrealizedPnlAccountCount: 2,
      exposureAccountCount: 2,
      baseCurrency: 'USD',
      mixedCurrency: false
    });
  });

  it('flags mixed-currency snapshots without trying browser-side conversion', () => {
    const usdSnapshot = snapshot({
      accountId: 'acct-usd',
      buyingPower: 100,
      equity: 120,
      cash: 20,
      tradeAccount: tradeAccount({ grossExposure: 80, netExposure: 50 })
    });
    const eurSnapshot = snapshot({
      accountId: 'acct-eur',
      baseCurrency: 'EUR',
      buyingPower: 200,
      equity: 240,
      cash: 40,
      tradeAccount: tradeAccount({ grossExposure: 120, netExposure: 75 })
    });

    const summary = buildAccountSummaryMetrics([usdSnapshot, eurSnapshot], {
      configuredAccountIds: new Set(['acct-usd', 'acct-eur']),
      totalAccountCount: 2
    });

    expect(summary.mixedCurrency).toBe(true);
    expect(summary.baseCurrency).toBe('USD');
    expect(summary.aggregateBuyingPower).toBe(300);
    expect(summary.aggregateGrossExposure).toBe(200);
    expect(summary.aggregateNetExposure).toBe(125);
  });

  it('ignores missing and malformed P&L/exposure rows while preserving currency flags', () => {
    const summary = buildAccountSummaryMetrics(
      [
        snapshot({
          accountId: 'acct-usd',
          tradeAccount: tradeAccount({
            dayPnl: 4,
            realizedPnl: 8,
            unrealizedPnl: -2,
            grossExposure: 25,
            netExposure: 10
          })
        }),
        snapshot({
          accountId: 'acct-eur',
          baseCurrency: 'EUR',
          tradeAccount: tradeAccount({
            dayPnl: null,
            realizedPnl: Number.NaN,
            unrealizedPnl: 3,
            grossExposure: null,
            netExposure: 5
          })
        }),
        snapshot({
          accountId: 'acct-gbp',
          baseCurrency: 'GBP',
          tradeAccount: tradeAccount({
            dayPnl: Number.NaN,
            realizedPnl: null,
            unrealizedPnl: null,
            grossExposure: Number.NaN,
            netExposure: 15
          })
        })
      ],
      {
        configuredAccountIds: new Set(['acct-usd', 'acct-eur', 'acct-gbp']),
        totalAccountCount: 3
      }
    );

    expect(summary.mixedCurrency).toBe(true);
    expect(summary.aggregateDayPnl).toBe(4);
    expect(summary.aggregateRealizedPnl).toBe(8);
    expect(summary.aggregateUnrealizedPnl).toBe(1);
    expect(summary.dayPnlAccountCount).toBe(1);
    expect(summary.realizedPnlAccountCount).toBe(1);
    expect(summary.unrealizedPnlAccountCount).toBe(2);
    expect(summary.aggregateGrossExposure).toBe(25);
    expect(summary.aggregateNetExposure).toBe(10);
    expect(summary.exposureAccountCount).toBe(1);
  });
});
