import { describe, expect, it } from 'vitest';
import type { ExitRule } from '@/types/strategy';
import {
  buildDefaultRiskPolicy,
  buildEmptyStrategy,
  buildExitRule,
  buildStrategyDraft,
  getExitRuleDescription,
  getExitRuleVisualKey,
  normalizeStrategyComponentRefs,
  normalizeStrategyDetail
} from '@/features/strategies/lib/strategyDraft';

describe('strategyDraft helpers', () => {
  it('builds an empty strategy with the expected defaults', () => {
    const draft = buildEmptyStrategy();

    expect(draft.name).toBe('');
    expect(draft.type).toBe('configured');
    expect(draft.config.regimeSource).toEqual({
      modelName: 'default-regime',
      modelVersion: undefined
    });
    expect(draft.config.regimeGates).toEqual({});
    expect(draft.config.rebalance).toBe('monthly');
    expect(draft.config.longOnly).toBe(true);
    expect(draft.config.exits).toEqual([]);
  });

  it('normalizes weighted strategy regime gates on incoming strategy detail', () => {
    const strategy = normalizeStrategyDetail({
      name: 'weighted-routing',
      type: 'configured',
      description: 'desk note',
      config: {
        rebalance: 'weekly',
        longOnly: true,
        topN: 15,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [],
        regimeGates: {
          'risk-on': {
            when: {
              requiredRegimes: ['trending_up', 'trending_up'],
              blockedRegimes: ['liquidity_stress'],
              requireAllRequired: true,
              honorModelHalt: false,
              blockWhenUnclassified: true
            },
            allocations: [
              {
                strategyRef: {
                  name: 'quality-trend',
                  version: 2
                },
                weight: 0.7
              }
            ]
          }
        }
      }
    });

    expect(strategy.config.regimeGates).toEqual({
      'risk-on': {
        when: {
          requiredRegimes: ['trending_up'],
          blockedRegimes: ['liquidity_stress'],
          requireAllRequired: true,
          honorModelHalt: false,
          blockWhenUnclassified: true
        },
        allocations: [
          {
            strategyRef: {
              name: 'quality-trend',
              version: 2
            },
            weight: 0.7
          }
        ]
      }
    });
  });

  it('normalizes incoming strategy detail and maps legacy regime policy fields to regime source', () => {
    const strategy = normalizeStrategyDetail({
      name: 'quality-trend',
      type: 'configured',
      description: 'desk note',
      config: {
        rebalance: 'weekly',
        longOnly: true,
        topN: 15,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [],
        regimeGates: {},
        regimePolicy: {
          modelName: 'desk-regime',
          mode: 'observe_only'
        },
        strategyRiskPolicy: {
          ...buildDefaultRiskPolicy(),
          strategyVolatilityTolerance: {
            metric: 'realized_vol_60d',
            maxPct: 24
          }
        }
      }
    });

    expect(strategy.config.regimeSource).toEqual({
      modelName: 'desk-regime',
      modelVersion: null
    });
    expect(strategy.config.regimeGates).toEqual({});
    expect(strategy.config.regimePolicy).toBeUndefined();
    expect(strategy.config.strategyRiskPolicy?.strategyVolatilityTolerance).toEqual({
      metric: 'realized_vol_60d',
      maxPct: 24
    });
  });

  it('preserves weighted strategy regime gates on incoming strategy detail', () => {
    const strategy = normalizeStrategyDetail({
      name: 'weighted-routing',
      type: 'configured',
      config: {
        rebalance: 'weekly',
        longOnly: true,
        topN: 15,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: [],
        regimeGates: {
          'risk-on': {
            when: {
              requiredRegimes: ['trending_up'],
              blockedRegimes: ['liquidity_stress'],
              requireAllRequired: false,
              honorModelHalt: true,
              blockWhenUnclassified: true
            },
            allocations: [
              {
                strategyRef: { name: 'quality-momentum', version: 3 },
                weight: 1.5
              }
            ]
          }
        }
      }
    });

    expect(strategy.config.regimeGates).toEqual({
      'risk-on': {
        when: {
          requiredRegimes: ['trending_up'],
          blockedRegimes: ['liquidity_stress'],
          requireAllRequired: false,
          honorModelHalt: true,
          blockWhenUnclassified: true
        },
        allocations: [
          {
            strategyRef: { name: 'quality-momentum', version: 3 },
            weight: 1.5
          }
        ]
      }
    });
  });

  it('normalizes component refs as the canonical reusable pins while clearing legacy regime pins', () => {
    const config = normalizeStrategyComponentRefs({
      universeConfigName: 'legacy-universe',
      universeConfigVersion: 1,
      rankingSchemaName: 'legacy-ranking',
      rankingSchemaVersion: 2,
      regimeSource: {
        modelName: 'desk-regime',
        modelVersion: 5
      },
      regimeGates: {},
      regimePolicyConfigName: 'legacy-regime',
      regimePolicyConfigVersion: 3,
      riskPolicyName: 'legacy-risk',
      riskPolicyVersion: 4,
      riskProfileName: 'balanced-sizing',
      positionPolicy: {
        targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
        maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
        maxOpenPositions: 20,
        positionVolatilityTolerance: {
          metric: 'atr_14d_pct_of_close',
          maxPct: 12
        },
        allowedAssetClasses: ['equity'],
        requireOrderConfirmation: true
      },
      exitRuleSetName: 'legacy-exits',
      exitRuleSetVersion: 5,
      rebalance: 'monthly',
      longOnly: true,
      topN: 20,
      lookbackWindow: 63,
      holdingPeriod: 21,
      costModel: 'default',
      intrabarConflictPolicy: 'stop_first',
      exits: [],
      componentRefs: {
        universe: { name: 'component-universe', version: 7 },
        regimePolicy: { name: 'legacy-regime', version: 3 },
        rebalance: { name: 'monthly-last-trading-day', version: 1 }
      }
    });

    expect(config.componentRefs?.universe).toEqual({ name: 'component-universe', version: 7 });
    expect(config.componentRefs?.ranking).toEqual({ name: 'legacy-ranking', version: 2 });
    expect(config.componentRefs?.rebalance).toEqual({
      name: 'monthly-last-trading-day',
      version: 1
    });
    expect(config.universeConfigName).toBe('component-universe');
    expect(config.universeConfigVersion).toBe(7);
    expect(config.rankingSchemaName).toBe('legacy-ranking');
    expect(config.regimeSource).toEqual({
      modelName: 'desk-regime',
      modelVersion: 5
    });
    expect(config.regimePolicyConfigName).toBeUndefined();
    expect(config.regimePolicyConfigVersion).toBeUndefined();
    expect(config.componentRefs?.regimePolicy).toBeUndefined();
    expect(config.riskProfileName).toBe('balanced-sizing');
    expect(config.positionPolicy?.maxOpenPositions).toBe(20);
    expect(config.positionPolicy?.positionVolatilityTolerance).toEqual({
      metric: 'atr_14d_pct_of_close',
      maxPct: 12
    });
  });

  it('builds exit rules with type-specific defaults', () => {
    const atrRule = buildExitRule('trailing_stop_atr', 'atr-1');
    const timeRule = buildExitRule('time_stop', 'time-1');

    expect(atrRule.atrColumn).toBe('atr_14d');
    expect(atrRule.reference).toBe('highest_since_entry');
    expect(atrRule.description).toContain('volatility-scaled trail');
    expect(atrRule.visualKey).toBe('trailing_stop_atr');
    expect(timeRule.priceField).toBe('close');
    expect(timeRule.value).toBe(40);
    expect(timeRule.description).toContain('stale capital');
    expect(timeRule.visualKey).toBe('time_stop');
  });

  it('normalizes missing exit display metadata for legacy payloads', () => {
    const legacyRule = {
      id: 'stop-8',
      type: 'stop_loss_fixed',
      scope: 'position',
      action: 'exit_full',
      minHoldBars: 0,
      value: 0.08
    } as unknown as ExitRule;

    const strategy = normalizeStrategyDetail({
      name: 'legacy-exits',
      type: 'configured',
      config: {
        rebalance: 'weekly',
        longOnly: true,
        topN: 20,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        regimeGates: {},
        exits: [legacyRule]
      }
    });

    expect(strategy.config.exits[0]?.description).toBe('');
    expect(strategy.config.regimeGates).toEqual({});
    expect(getExitRuleDescription(strategy.config.exits[0]!)).toContain('single-position drawdown');
    expect(getExitRuleVisualKey(strategy.config.exits[0]!)).toBe('stop_loss_fixed');
  });

  it('clears identifying fields when building a duplicate draft', () => {
    const duplicate = buildStrategyDraft('duplicate', {
      name: 'quality-trend',
      type: 'configured',
      description: 'desk note',
      updated_at: '2026-04-15T12:00:00Z',
      output_table_name: 'quality_trend_daily',
      config: {
        regimeGates: {},
        rebalance: 'weekly',
        longOnly: true,
        topN: 20,
        lookbackWindow: 63,
        holdingPeriod: 21,
        costModel: 'default',
        intrabarConflictPolicy: 'stop_first',
        exits: []
      }
    });

    expect(duplicate.name).toBe('');
    expect(duplicate.output_table_name).toBeUndefined();
    expect(duplicate.updated_at).toBeUndefined();
    expect(duplicate.config.rebalance).toBe('weekly');
  });
});
