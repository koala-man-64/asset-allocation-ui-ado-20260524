import { describe, expect, it } from 'vitest';
import {
  describeComponentRegimeGates,
  describeRegimeGate,
  describeRegimeSource,
  sortStrategies,
  summarizeExitStack
} from '@/features/strategies/lib/strategySummary';

describe('strategySummary helpers', () => {
  it('sorts strategy summaries by recent update', () => {
    const sorted = sortStrategies(
      [
        { name: 'beta', type: 'configured', updated_at: '2026-04-14T00:00:00Z' },
        { name: 'alpha', type: 'configured', updated_at: '2026-04-15T00:00:00Z' },
        { name: 'gamma', type: 'configured' }
      ],
      'updated-desc'
    );

    expect(sorted.map((item) => item.name)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('summarizes exit stacks into desk-readable copy', () => {
    const summary = summarizeExitStack({
      name: 'quality-trend',
      type: 'configured',
      config: {
        regimeGates: {},
        rebalance: 'weekly',
        longOnly: true,
        topN: 20,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [
          {
            id: 'stop-8',
            type: 'stop_loss_fixed',
            description: 'Exit on fixed downside breach.',
            visualKey: 'stop_loss_fixed',
            scope: 'position',
            action: 'exit_full',
            minHoldBars: 0,
            reference: 'entry_price',
            priceField: 'low',
            value: 0.08
          }
        ]
      }
    });

    expect(summary).toContain('Stop Loss Fixed');
    expect(summary).toContain('0.08 via low');
  });

  it('describes the shared regime source when present', () => {
    const description = describeRegimeSource({
      name: 'quality-trend',
      type: 'configured',
      config: {
        regimeGates: {},
        rebalance: 'weekly',
        longOnly: true,
        topN: 20,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [],
        regimeSource: {
          modelName: 'desk-regime',
          modelVersion: 3
        }
      }
    });

    expect(description).toContain('desk-regime');
    expect(description).toContain('v3');
  });

  it('describes component blocked-regime gates', () => {
    const description = describeComponentRegimeGates({
      name: 'quality-trend',
      type: 'configured',
      config: {
        regimeGates: {},
        rebalance: 'weekly',
        longOnly: true,
        topN: 20,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [],
        rebalancePolicy: {
          frequency: 'every_bar',
          executionTiming: 'next_bar_open',
          cadence: 'monthly',
          dayRule: 'last_trading_day',
          anchor: 'next_open',
          tradeDelayBars: 0,
          driftThresholdBps: null,
          maxTurnoverPerRebalance: null,
          intervalBars: null,
          driftThresholdPct: null,
          minTradeNotional: 0,
          cashBufferPct: 0,
          maxTurnoverPct: null,
          allowPartialRebalance: true,
          closeRemovedPositions: true,
          regimeGate: {
            blockedRegimes: ['liquidity_stress']
          }
        },
        riskRegimeGate: {
          blockedRegimes: ['high_volatility']
        },
        positionPolicy: {
          regimeGate: {
            blockedRegimes: ['trending_down']
          },
          allowedAssetClasses: ['equity'],
          requireOrderConfirmation: true
        },
        exitRegimeGate: {
          blockedRegimes: ['unclassified']
        }
      }
    });

    expect(description).toContain('Rebalance: Liquidity Stress');
    expect(description).toContain('Position: Trending Down');
    expect(description).toContain('Risk: High Volatility');
    expect(description).toContain('Exit: Unclassified');
  });

  it('describes a single gate by blocked regimes', () => {
    expect(
      describeRegimeGate({
        blockedRegimes: ['trending_down', 'liquidity_stress']
      })
    ).toBe('Trending Down, Liquidity Stress');
  });
});
