import { describe, expect, it } from 'vitest';

import {
  buildBacktestRunRequest,
  buildDefaultBacktestDraft,
  getStrategyConfigDirtyPaths,
  validateBacktestDraft
} from '@/features/backtests/lib/backtestDraft';
import type { StrategyConfigWithRiskPolicy } from '@/types/strategy';

const presetConfig: StrategyConfigWithRiskPolicy = {
  componentRefs: {
    universe: { name: 'liquid-large-cap', version: 3 },
    ranking: { name: 'quality-rank', version: 7 },
    riskPolicy: { name: 'balanced-risk', version: 2 },
    rebalance: { name: 'monthly-last', version: 4 },
    exitPolicy: { name: 'standard-exits', version: 3 }
  },
  regimeGates: {},
  regimeSource: { modelName: 'macro-regime', modelVersion: 1 },
  universeConfigName: 'liquid-large-cap',
  universeConfigVersion: 3,
  rankingSchemaName: 'quality-rank',
  rankingSchemaVersion: 7,
  riskPolicyName: 'balanced-risk',
  riskPolicyVersion: 2,
  rebalance: 'monthly',
  longOnly: true,
  topN: 25,
  lookbackWindow: 63,
  holdingPeriod: 21,
  costModel: 'default',
  intrabarConflictPolicy: 'stop_first',
  exits: []
};

function validDraft() {
  return {
    ...buildDefaultBacktestDraft('quality-trend'),
    startTs: '2026-03-03T14:30',
    endTs: '2026-03-03T14:35',
    presetConfig,
    strategyConfig: structuredClone(presetConfig)
  };
}

describe('backtestDraft', () => {
  it('uses strategyRef for an untouched preset strategy', () => {
    const request = buildBacktestRunRequest(validDraft());

    expect(request.strategyRef).toEqual({
      strategyName: 'quality-trend',
      strategyVersion: undefined
    });
    expect(request.strategyConfig).toBeUndefined();
    expect(request.executionSettings).toMatchObject({
      initialCapital: 1000000,
      benchmarkSymbol: 'SPY',
      executionModel: 'simple_bps',
      commissionBps: 1,
      slippageBps: 2
    });
    expect('assumptions' in request).toBe(false);
  });

  it('uses strategyConfig and not strategyRef when strategy settings change', () => {
    const draft = validDraft();
    draft.strategyConfig = {
      ...draft.strategyConfig!,
      topN: 15
    };

    const request = buildBacktestRunRequest(draft);

    expect(request.strategyRef).toBeUndefined();
    expect(request.strategyConfig).toMatchObject({ topN: 15, costModel: 'default' });
    expect(getStrategyConfigDirtyPaths(draft)).toContain('strategy execution');
  });

  it('blocks invalid date ordering before submission', () => {
    const draft = validDraft();
    draft.endTs = '2026-03-03T14:00';

    expect(validateBacktestDraft(draft).errors).toContain(
      'End timestamp must be after start timestamp.'
    );
    expect(() => buildBacktestRunRequest(draft)).toThrow(/End timestamp/);
  });

  it('blocks unsupported inline cost models', () => {
    const draft = validDraft();
    draft.strategyConfig = {
      ...draft.strategyConfig!,
      topN: 15,
      costModel: 'custom-cost-model'
    };

    expect(validateBacktestDraft(draft).errors).toContain(
      "Inline backtests currently require strategyConfig.costModel='default'."
    );
  });

  it('blocks legacy regime policy refs when no regimeSource is present', () => {
    const draft = validDraft();
    draft.strategyConfig = {
      ...draft.strategyConfig!,
      regimeSource: null,
      regimePolicyConfigName: 'legacy-policy'
    };

    expect(validateBacktestDraft(draft).errors).toContain(
      'Legacy regime policy references require a normalized regimeSource.'
    );
  });
});
