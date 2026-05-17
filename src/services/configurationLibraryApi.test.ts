import { afterEach, describe, expect, it, vi } from 'vitest';

import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { rankingApi } from '@/services/rankingApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { regimePolicyApi } from '@/services/regimePolicyApi';
import { request } from '@/services/apiService';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import { universeApi } from '@/services/universeApi';
import type {
  RiskPolicyConfigUpsertRequest,
  StrategyRiskProfileUpsertRequest
} from '@/types/strategy';

vi.mock('@/services/apiService', () => ({
  request: vi.fn()
}));

const mockedRequest = vi.mocked(request);

describe('configuration library APIs', () => {
  afterEach(() => {
    mockedRequest.mockReset();
  });

  it('uses canonical collection routes for configuration library lists', async () => {
    mockedRequest
      .mockResolvedValueOnce([{ name: 'universe', version: 1 }])
      .mockResolvedValueOnce([{ name: 'ranking', version: 1 }])
      .mockResolvedValueOnce({ policies: [{ name: 'regime', version: 1 }] })
      .mockResolvedValueOnce({ policies: [{ name: 'risk', version: 2 }] })
      .mockResolvedValueOnce([{ name: 'balanced', presetClass: 'balanced', version: 1 }])
      .mockResolvedValueOnce({ policies: [{ name: 'monthly-last', version: 1 }] })
      .mockResolvedValueOnce({ ruleSets: [{ name: 'exits', version: 3 }] });

    await expect(universeApi.listUniverseConfigs()).resolves.toEqual([
      { name: 'universe', version: 1 }
    ]);
    await expect(rankingApi.listRankingSchemas()).resolves.toEqual([
      { name: 'ranking', version: 1 }
    ]);
    await expect(regimePolicyApi.listRegimePolicies()).resolves.toEqual([
      { name: 'regime', version: 1 }
    ]);
    await expect(riskPolicyApi.listRiskPolicies()).resolves.toEqual([{ name: 'risk', version: 2 }]);
    await expect(strategyRiskProfileApi.listStrategyRiskProfiles()).resolves.toEqual([
      { name: 'balanced', presetClass: 'balanced', version: 1 }
    ]);
    await expect(rebalancePolicyApi.listRebalancePolicies()).resolves.toEqual([
      { name: 'monthly-last', version: 1 }
    ]);
    await expect(exitRuleSetApi.listExitRuleSets()).resolves.toEqual([
      { name: 'exits', version: 3 }
    ]);

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/universes/', { signal: undefined });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/rankings/', { signal: undefined });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/regime-policies/', { signal: undefined });
    expect(mockedRequest).toHaveBeenNthCalledWith(4, '/risk-policies/', { signal: undefined });
    expect(mockedRequest).toHaveBeenNthCalledWith(5, '/strategy-risk-profiles/', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(6, '/rebalance-policies/', { signal: undefined });
    expect(mockedRequest).toHaveBeenNthCalledWith(7, '/exit-rule-sets/', { signal: undefined });
  });

  it('uses revision-aware detail and archive endpoints', async () => {
    mockedRequest.mockResolvedValue({});

    await rankingApi.getRankingSchemaRevision('ranking/a', 3);
    await regimePolicyApi.getRegimePolicyRevision('regime/a', 4);
    await riskPolicyApi.archiveRiskPolicy('risk/a');
    await strategyRiskProfileApi.getStrategyRiskProfileDetail('risk/profile');
    await strategyRiskProfileApi.deleteStrategyRiskProfile('risk/profile');
    await rebalancePolicyApi.getRebalancePolicyRevision('monthly/a', 2);
    await exitRuleSetApi.getExitRuleSetDetail('exit/a');

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/rankings/ranking%2Fa/revisions/3', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/regime-policies/regime%2Fa/revisions/4', {
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/risk-policies/risk%2Fa', {
      method: 'DELETE',
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(
      4,
      '/strategy-risk-profiles/risk%2Fprofile/detail',
      {
        signal: undefined
      }
    );
    expect(mockedRequest).toHaveBeenNthCalledWith(5, '/strategy-risk-profiles/risk%2Fprofile', {
      method: 'DELETE',
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(
      6,
      '/rebalance-policies/monthly%2Fa/revisions/2',
      {
        signal: undefined
      }
    );
    expect(mockedRequest).toHaveBeenNthCalledWith(7, '/exit-rule-sets/exit%2Fa/detail', {
      signal: undefined
    });
  });

  it('posts save payloads through control-plane APIs', async () => {
    mockedRequest.mockResolvedValue({ status: 'success', message: 'ok', version: 1 });
    const riskPayload: RiskPolicyConfigUpsertRequest = {
      name: 'balanced-risk',
      description: '',
      config: {
        policy: {
          enabled: true,
          scope: 'strategy',
          stopLoss: {
            id: 'strategy-stop-loss',
            enabled: true,
            basis: 'strategy_nav_drawdown',
            thresholdPct: 10,
            action: 'reduce_exposure',
            reductionPct: 50
          },
          takeProfit: null,
          reentry: {
            cooldownBars: 5,
            requireApproval: false
          }
        }
      }
    };
    const riskProfilePayload: StrategyRiskProfileUpsertRequest = {
      name: 'balanced-sizing',
      description: '',
      config: {
        presetClass: 'balanced',
        positionPolicy: {
          targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
          maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
          maxOpenPositions: 20,
          allowedAssetClasses: ['equity'],
          requireOrderConfirmation: true
        }
      }
    };

    await riskPolicyApi.saveRiskPolicy(riskPayload);
    await strategyRiskProfileApi.saveStrategyRiskProfile(riskProfilePayload);
    await rebalancePolicyApi.saveRebalancePolicy({
      name: 'monthly-last-trading-day',
      description: '',
      config: {
        frequency: 'every_bar',
        executionTiming: 'next_bar_open',
        cadence: 'monthly',
        dayRule: 'last_trading_day',
        anchor: 'next_open',
        tradeDelayBars: 0,
        driftThresholdBps: 100,
        maxTurnoverPerRebalance: 0.25,
        minTradeNotional: 0,
        cashBufferPct: 0,
        maxTurnoverPct: 25,
        allowPartialRebalance: true,
        closeRemovedPositions: true
      }
    });

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/risk-policies/', {
      method: 'POST',
      body: JSON.stringify(riskPayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/strategy-risk-profiles/', {
      method: 'POST',
      body: JSON.stringify(riskProfilePayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(3, '/rebalance-policies/', {
      method: 'POST',
      body: JSON.stringify({
        name: 'monthly-last-trading-day',
        description: '',
        config: {
          frequency: 'every_bar',
          executionTiming: 'next_bar_open',
          cadence: 'monthly',
          dayRule: 'last_trading_day',
          anchor: 'next_open',
          tradeDelayBars: 0,
          driftThresholdBps: 100,
          maxTurnoverPerRebalance: 0.25,
          minTradeNotional: 0,
          cashBufferPct: 0,
          maxTurnoverPct: 25,
          allowPartialRebalance: true,
          closeRemovedPositions: true
        }
      }),
      signal: undefined
    });
  });

  it('posts exit-rule preview and pin-impact requests through contract-owned routes', async () => {
    mockedRequest
      .mockResolvedValueOnce({ verdict: 'pass', diagnostics: [], candidates: [] })
      .mockResolvedValueOnce({
        strategyName: 'quality-trend',
        proposedExitPolicyName: 'standard-exits',
        diagnostics: [],
        ruleImpacts: [],
        changedRuleCount: 0
      });

    const config = {
      intrabarConflictPolicy: 'stop_first' as const,
      exits: [
        {
          id: 'stop',
          type: 'stop_loss_fixed' as const,
          description: 'Fixed stop.',
          visualKey: 'stop_loss_fixed' as const,
          scope: 'position' as const,
          action: 'exit_full' as const,
          minHoldBars: 0,
          priceField: 'low' as const,
          reference: 'entry_price' as const,
          value: 0.08,
          priority: 0
        }
      ]
    };
    const previewPayload = {
      config,
      sampleBar: { open: 100, high: 105, low: 92, close: 101 },
      samplePosition: { entryPrice: 100, barsHeld: 4 }
    };
    const impactPayload = {
      strategyName: 'quality-trend',
      strategyVersion: 4,
      currentExitPolicyName: 'standard-exits',
      currentExitPolicyVersion: 1,
      proposedExitPolicyName: 'standard-exits',
      proposedExitPolicyVersion: 2,
      currentConfig: config,
      proposedConfig: config
    };

    await expect(exitRuleSetApi.previewExitRuleSet(previewPayload)).resolves.toEqual({
      verdict: 'pass',
      diagnostics: [],
      candidates: []
    });
    await expect(exitRuleSetApi.previewExitPolicyPinImpact(impactPayload)).resolves.toEqual({
      strategyName: 'quality-trend',
      proposedExitPolicyName: 'standard-exits',
      diagnostics: [],
      ruleImpacts: [],
      changedRuleCount: 0
    });

    expect(mockedRequest).toHaveBeenNthCalledWith(1, '/exit-rule-sets/preview', {
      method: 'POST',
      body: JSON.stringify(previewPayload),
      signal: undefined
    });
    expect(mockedRequest).toHaveBeenNthCalledWith(2, '/exit-rule-sets/pin-impact', {
      method: 'POST',
      body: JSON.stringify(impactPayload),
      signal: undefined
    });
  });

  it('posts ranking draft generation through the control-plane draft endpoint', async () => {
    mockedRequest.mockResolvedValue({
      draft: {
        identity: {
          name: 'generated-ranking',
          version: 1,
          status: 'draft'
        },
        config: {
          universeConfigName: 'large-cap-quality',
          groups: [],
          overallTransforms: []
        }
      },
      explanation: 'ok',
      assumptions: [],
      warnings: [],
      fieldsUsed: [],
      unmappedSignals: []
    });

    const payload = {
      plaintext: 'rank by momentum',
      nameHint: 'generated-ranking',
      descriptionHint: null,
      universeConfigNameHint: 'large-cap-quality',
      intendedUse: 'research' as const,
      previewStrategyName: 'mom-spy-res',
      previewAsOfDate: '2026-03-08',
      previewSampleLimit: 25
    };

    await rankingApi.generateDraft(payload);

    expect(mockedRequest).toHaveBeenCalledWith('/rankings/generate-draft', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: undefined
    });
  });

  it('posts ranking materialization requests with an optional date window', async () => {
    mockedRequest.mockResolvedValue({
      runId: 'run-123',
      strategyName: 'mom-spy-res',
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 2,
      outputTableName: 'rankings_quality_momentum',
      startDate: '2026-03-01',
      endDate: '2026-03-08',
      rowCount: 10,
      dateCount: 2
    });

    const payload = {
      strategyName: 'mom-spy-res',
      startDate: '2026-03-01',
      endDate: '2026-03-08'
    };

    await rankingApi.materializeRankings(payload);

    expect(mockedRequest).toHaveBeenCalledWith('/rankings/materialize', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: undefined
    });
  });

  it('posts plaintext universe draft generation requests without touching save routes', async () => {
    mockedRequest.mockResolvedValue({
      draft: {
        identity: {
          name: 'generated-liquid-quality',
          version: 1,
          status: 'draft',
          description: 'Generated liquid quality universe',
          intendedUse: 'research',
          thesis: '',
          whatToMonitor: []
        },
        config: {
          source: 'postgres_gold',
          root: { kind: 'group', operator: 'and', clauses: [] }
        }
      },
      explanation: '',
      assumptions: [],
      warnings: [],
      fieldsUsed: [],
      preview: null
    });

    const payload = {
      plaintext: 'Liquid quality stocks.',
      nameHint: 'liquid-quality',
      previewSampleLimit: 25
    };

    await universeApi.generateUniverseConfigDraft(payload);

    expect(mockedRequest).toHaveBeenCalledTimes(1);
    expect(mockedRequest).toHaveBeenCalledWith('/universes/generate-draft', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: undefined
    });
  });
});
