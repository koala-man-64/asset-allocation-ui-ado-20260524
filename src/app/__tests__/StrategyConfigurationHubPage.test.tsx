import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { StrategyConfigurationHubPage } from '@/features/configurations/StrategyConfigurationHubPage';
import { DataService } from '@/services/DataService';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { regimeApi } from '@/services/regimeApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import type { RegimeModelConfig, RegimeSnapshot } from '@/types/regime';
import type { ExitRule, ExitRuleVisualKey, StrategyRiskProfileDetail } from '@/types/strategy';
import { buildDefaultRiskPolicy } from '@/features/strategies/lib/strategyDraft';

type ExitRuleEditorFixture = ExitRule & {
  description?: string;
  visualKey?: ExitRuleVisualKey;
};

vi.mock('@/features/universes/UniverseConfigPage', () => ({
  UniverseConfigPage: () => <div data-testid="universe-tab-body">Universe configuration body</div>
}));

vi.mock('@/features/rankings/RankingConfigPage', () => ({
  RankingConfigPage: () => <div data-testid="ranking-tab-body">Ranking configuration body</div>
}));

vi.mock('@/features/configurations/components/StrategyLibraryTabPanel', () => ({
  StrategyLibraryTabPanel: () => <div data-testid="strategy-tab-body">Strategy library body</div>
}));

vi.mock('@/services/exitRuleSetApi', () => ({
  exitRuleSetApi: {
    listExitRuleSets: vi.fn(),
    getExitRuleSetDetail: vi.fn(),
    saveExitRuleSet: vi.fn(),
    previewExitRuleSet: vi.fn(),
    previewExitPolicyPinImpact: vi.fn(),
    archiveExitRuleSet: vi.fn()
  }
}));

vi.mock('@/services/rebalancePolicyApi', () => ({
  rebalancePolicyApi: {
    listRebalancePolicies: vi.fn(),
    getRebalancePolicyDetail: vi.fn(),
    saveRebalancePolicy: vi.fn(),
    archiveRebalancePolicy: vi.fn()
  }
}));

vi.mock('@/services/regimeApi', () => ({
  regimeApi: {
    getCurrent: vi.fn(),
    getHistory: vi.fn(),
    listModels: vi.fn(),
    getModel: vi.fn(),
    createModel: vi.fn(),
    activateModel: vi.fn()
  }
}));

vi.mock('@/services/DataService', () => ({
  DataService: {
    getMarketData: vi.fn()
  }
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

const rebalancePolicyDetail = {
  policy: {
    name: 'rp01_monthly_core_close',
    description: 'Default monthly production rebalance with moderate drift tolerance.',
    version: 3
  },
  activeRevision: {
    name: 'rp01_monthly_core_close',
    version: 3,
    description: 'Default monthly production rebalance with moderate drift tolerance.',
    configHash: 'sha256:abc123',
    createdAt: '2026-05-14T15:30:00Z',
    createdBy: 'desk-ops',
    config: {
      frequency: 'every_bar',
      executionTiming: 'next_bar_open',
      cadence: 'monthly',
      dayRule: 'last_trading_day',
      anchor: 'close',
      tradeDelayBars: 1,
      driftThresholdBps: 100,
      maxTurnoverPerRebalance: 0.25,
      intervalBars: null,
      driftThresholdPct: null,
      minTradeNotional: 5000,
      cashBufferPct: 2.5,
      maxTurnoverPct: 25,
      allowPartialRebalance: true,
      closeRemovedPositions: true
    }
  },
  revisions: []
};

const defaultRegimeConfig: RegimeModelConfig = {
  activationThreshold: 0.6,
  haltVixThreshold: 32,
  haltVixStreakDays: 2,
  signalConfigs: {
    trending_up: {
      displayName: 'Trending Up',
      requiredMetrics: ['spy_return_20d'],
      rules: [
        {
          metric: 'spy_return_20d',
          comparison: 'gte',
          lower: 0.02,
          upper: null,
          description: 'Broad market 20-day return is positive.'
        }
      ]
    },
    trending_down: {
      displayName: 'Trending Down',
      requiredMetrics: ['spy_return_20d'],
      rules: []
    },
    mean_reverting: {
      displayName: 'Mean Reverting',
      requiredMetrics: [],
      rules: []
    },
    low_volatility: {
      displayName: 'Low Volatility',
      requiredMetrics: [],
      rules: []
    },
    high_volatility: {
      displayName: 'High Volatility',
      requiredMetrics: ['vix_spot_close'],
      rules: [
        {
          metric: 'vix_spot_close',
          comparison: 'gte',
          lower: 25,
          upper: null,
          description: 'Spot VIX is elevated.'
        }
      ]
    },
    liquidity_stress: {
      displayName: 'Liquidity Stress',
      requiredMetrics: [],
      rules: []
    },
    macro_alignment: {
      displayName: 'Macro Alignment',
      requiredMetrics: [],
      rules: []
    },
    unclassified: {
      displayName: 'Unclassified',
      requiredMetrics: [],
      rules: []
    }
  }
};

const spyMarketRows = [
  { date: '2026-05-13', open: 515, high: 519, low: 512, close: 518, volume: 72_000_000 },
  { date: '2026-05-14', open: 518, high: 523, low: 517, close: 522, volume: 75_000_000 },
  { date: '2026-05-15', open: 522, high: 526, low: 520, close: 525, volume: 77_000_000 },
  { date: '2026-05-16', open: 525, high: 528, low: 521, close: 523, volume: 74_000_000 }
];

const contextRegimeHistoryRows: RegimeSnapshot[] = [
  {
    model_name: 'default-regime',
    model_version: 1,
    as_of_date: '2026-05-16',
    effective_from_date: '2026-05-17',
    active_regimes: ['trending_up'],
    signals: [],
    halt_flag: false
  }
];

const previewRegimeHistoryRows: RegimeSnapshot[] = [
  {
    model_name: 'default-regime',
    model_version: 1,
    as_of_date: '2026-05-13',
    effective_from_date: '2026-05-14',
    active_regimes: ['trending_up'],
    signals: [],
    halt_flag: false
  },
  {
    model_name: 'default-regime',
    model_version: 1,
    as_of_date: '2026-05-14',
    effective_from_date: '2026-05-15',
    active_regimes: ['trending_up', 'high_volatility'],
    signals: [],
    halt_flag: false
  },
  {
    model_name: 'default-regime',
    model_version: 1,
    as_of_date: '2026-05-16',
    effective_from_date: '2026-05-17',
    active_regimes: ['high_volatility'],
    signals: [],
    halt_flag: false
  }
];

vi.mock('@/services/riskPolicyApi', () => ({
  riskPolicyApi: {
    listRiskPolicies: vi.fn(),
    getRiskPolicyDetail: vi.fn(),
    saveRiskPolicy: vi.fn(),
    archiveRiskPolicy: vi.fn()
  }
}));

vi.mock('@/services/strategyRiskProfileApi', () => ({
  strategyRiskProfileApi: {
    listStrategyRiskProfiles: vi.fn(),
    getStrategyRiskProfileDetail: vi.fn(),
    saveStrategyRiskProfile: vi.fn(),
    deleteStrategyRiskProfile: vi.fn()
  }
}));
function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderHub(initialEntry = '/strategy-configurations') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false
      }
    }
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          {children}
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  return render(<StrategyConfigurationHubPage />, { wrapper: Wrapper });
}

function expectSelectedLibraryTable(table: HTMLElement) {
  expect(table.closest('[data-configuration-library-viewport="table"]')).toHaveAttribute(
    'data-visible-rows',
    '4'
  );
  expect(table.querySelector('tr[data-state="selected"]')).toBeInTheDocument();
}

describe('StrategyConfigurationHubPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(exitRuleSetApi.listExitRuleSets).mockResolvedValue([]);
    vi.mocked(exitRuleSetApi.getExitRuleSetDetail).mockRejectedValue(new Error('not mocked'));
    vi.mocked(exitRuleSetApi.saveExitRuleSet).mockResolvedValue({
      status: 'success',
      message: 'saved',
      version: 2
    });
    vi.mocked(exitRuleSetApi.previewExitRuleSet).mockResolvedValue({
      verdict: 'pass',
      normalizedConfig: null,
      diagnostics: [],
      candidates: [],
      selectedRuleId: null
    });
    vi.mocked(exitRuleSetApi.previewExitPolicyPinImpact).mockResolvedValue({
      strategyName: 'standard-exits',
      strategyVersion: null,
      currentExitPolicyName: 'standard-exits',
      currentExitPolicyVersion: 1,
      proposedExitPolicyName: 'standard-exits',
      proposedExitPolicyVersion: 2,
      currentConfigHash: null,
      proposedConfigHash: null,
      diagnostics: [],
      ruleImpacts: [],
      changedRuleCount: 0
    });
    vi.mocked(exitRuleSetApi.archiveExitRuleSet).mockResolvedValue({
      status: 'success',
      message: 'archived'
    });
    (rebalancePolicyApi.listRebalancePolicies as Mock).mockResolvedValue([
      {
        name: 'rp01_monthly_core_close',
        description: 'Default monthly production rebalance with moderate drift tolerance.',
        version: 3,
        updatedAt: '2026-05-14T15:30:00Z'
      }
    ]);
    (rebalancePolicyApi.getRebalancePolicyDetail as Mock).mockResolvedValue(rebalancePolicyDetail);
    (rebalancePolicyApi.saveRebalancePolicy as Mock).mockResolvedValue({
      status: 'ok',
      message: 'saved',
      version: 4
    });
    vi.mocked(regimeApi.getCurrent).mockResolvedValue({
      model_name: 'default-regime',
      model_version: 1,
      as_of_date: '2026-05-16',
      effective_from_date: '2026-05-16',
      active_regimes: ['trending_up'],
      signals: [],
      halt_flag: false
    });
    vi.mocked(regimeApi.getHistory).mockImplementation(async (params = {}) => ({
      modelName: 'default-regime',
      modelVersion: 1,
      limit: params.limit ?? 12,
      rows: params.limit === 252 ? previewRegimeHistoryRows : contextRegimeHistoryRows
    }));
    vi.mocked(DataService.getMarketData).mockResolvedValue(spyMarketRows);
    vi.mocked(regimeApi.listModels).mockResolvedValue({
      models: [
        {
          name: 'default-regime',
          description: 'System canonical model',
          version: 3,
          active_version: 3,
          activated_at: '2026-05-16T12:00:00Z',
          updated_at: '2026-05-16T12:00:00Z'
        },
        {
          name: 'desk-risk-regime',
          description: 'Custom desk risk source',
          version: 1,
          active_version: null,
          activated_at: null,
          updated_at: '2026-05-16T13:00:00Z'
        }
      ]
    });
    vi.mocked(regimeApi.getModel).mockResolvedValue({
      model: {
        name: 'default-regime',
        description: 'System canonical model',
        version: 3,
        active_version: 3,
        activated_at: '2026-05-16T12:00:00Z',
        updated_at: '2026-05-16T12:00:00Z'
      },
      activeRevision: {
        name: 'default-regime',
        version: 3,
        description: 'System canonical model',
        config: defaultRegimeConfig,
        config_hash: 'hash-default',
        published_at: '2026-05-16T12:00:00Z',
        activated_at: '2026-05-16T12:00:00Z'
      },
      revisions: [
        {
          name: 'default-regime',
          version: 3,
          description: 'System canonical model',
          config: defaultRegimeConfig,
          config_hash: 'hash-default',
          published_at: '2026-05-16T12:00:00Z',
          activated_at: '2026-05-16T12:00:00Z'
        }
      ],
      latest: null
    });
    vi.mocked(regimeApi.createModel).mockResolvedValue({
      model: {
        name: 'desk-risk-regime',
        description: 'Custom desk risk source',
        version: 2
      }
    });
    vi.mocked(regimeApi.activateModel).mockResolvedValue({
      model: 'desk-risk-regime',
      activatedRevision: {
        name: 'desk-risk-regime',
        version: 1,
        description: 'Custom desk risk source',
        config: defaultRegimeConfig
      }
    });
    vi.mocked(riskPolicyApi.listRiskPolicies).mockResolvedValue([]);
    vi.mocked(riskPolicyApi.getRiskPolicyDetail).mockRejectedValue(new Error('not mocked'));
    vi.mocked(riskPolicyApi.saveRiskPolicy).mockResolvedValue({
      status: 'success',
      message: 'saved',
      version: 2
    });
    vi.mocked(riskPolicyApi.archiveRiskPolicy).mockResolvedValue({
      status: 'success',
      message: 'archived'
    });
    vi.mocked(strategyRiskProfileApi.listStrategyRiskProfiles).mockResolvedValue([]);
    vi.mocked(strategyRiskProfileApi.getStrategyRiskProfileDetail).mockRejectedValue(
      new Error('not mocked')
    );
    vi.mocked(strategyRiskProfileApi.saveStrategyRiskProfile).mockResolvedValue({
      status: 'success',
      message: 'saved',
      version: 2
    });
    vi.mocked(strategyRiskProfileApi.deleteStrategyRiskProfile).mockResolvedValue({
      status: 'success',
      message: 'deleted'
    });
  });

  it('updates the visible configuration panel when the URL-backed tab changes', async () => {
    const user = userEvent.setup();

    renderHub();

    expect(screen.queryByRole('tab', { name: 'Regime Policy' })).not.toBeInTheDocument();
    expect(screen.getByTestId('universe-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('ranking-tab-body')).not.toBeInTheDocument();
    expect(screen.queryByTestId('strategy-tab-body')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Ranking' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/strategy-configurations?tab=ranking'
      );
    });
    expect(await screen.findByTestId('ranking-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
    expect(screen.queryByTestId('strategy-tab-body')).not.toBeInTheDocument();
  });

  it('switches to the strategy tab and keeps the URL in sync', async () => {
    const user = userEvent.setup();

    renderHub();

    await user.click(screen.getByRole('tab', { name: 'Strategy' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/strategy-configurations?tab=strategy'
      );
    });
    expect(await screen.findByTestId('strategy-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ranking-tab-body')).not.toBeInTheDocument();
  });

  it('keeps rendering panels after switching to and away from Universe', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=ranking');

    expect(screen.getByTestId('ranking-tab-body')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Universe' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/strategy-configurations?tab=universe'
      );
    });
    expect(await screen.findByTestId('universe-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('ranking-tab-body')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Ranking' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/strategy-configurations?tab=ranking'
      );
    });
    expect(await screen.findByTestId('ranking-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
  });

  it('renders the tab requested by the initial URL', () => {
    renderHub('/strategy-configurations?tab=ranking');

    expect(screen.getByRole('tab', { name: 'Ranking' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('ranking-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
  });

  it('renders the strategy tab requested by the initial URL', () => {
    renderHub('/strategy-configurations?tab=strategy');

    expect(screen.getByRole('tab', { name: 'Strategy' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('strategy-tab-body')).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ranking-tab-body')).not.toBeInTheDocument();
  });

  it('renders the regime tab requested by the initial URL', async () => {
    renderHub('/strategy-configurations?tab=regime');

    expect(screen.getByRole('tab', { name: 'Regime' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Regime Model Library')).toBeInTheDocument();
    expect(
      await screen.findByRole('table', { name: /^regime model library$/i })
    ).toBeInTheDocument();
    expect(screen.queryByTestId('universe-tab-body')).not.toBeInTheDocument();
  });

  it('shows the desk tab labels and removes the regime policy tab', () => {
    renderHub();

    expect(screen.getByRole('tab', { name: 'Universe' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Regime' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Ranking' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Rebalance' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Position Policy' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Risk' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Exit' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Regime Policy' })).not.toBeInTheDocument();
  });

  it('shows live rebalance gate status from the shared current regime snapshot', async () => {
    (rebalancePolicyApi.listRebalancePolicies as Mock).mockResolvedValue([
      {
        name: 'rp01_monthly_core_close',
        description: 'Default monthly production rebalance with moderate drift tolerance.',
        version: 3,
        updatedAt: '2026-05-14T15:30:00Z',
        regimeGate: { blockedRegimes: ['liquidity_stress'] }
      }
    ]);
    vi.mocked(regimeApi.getCurrent).mockResolvedValueOnce({
      model_name: 'default-regime',
      model_version: 1,
      as_of_date: '2026-05-16',
      effective_from_date: '2026-05-16',
      active_regimes: ['liquidity_stress'],
      signals: [],
      halt_flag: false
    });

    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByText('Inactive now')).toBeInTheDocument();
    expect(screen.getAllByText('Liquidity Stress').length).toBeGreaterThan(0);
  });

  it('shows status unavailable when the shared current regime snapshot cannot be loaded', async () => {
    (rebalancePolicyApi.listRebalancePolicies as Mock).mockResolvedValue([
      {
        name: 'rp01_monthly_core_close',
        description: 'Default monthly production rebalance with moderate drift tolerance.',
        version: 3,
        updatedAt: '2026-05-14T15:30:00Z',
        regimeGate: { blockedRegimes: ['liquidity_stress'] }
      }
    ]);
    vi.mocked(regimeApi.getCurrent).mockRejectedValueOnce(new Error('regime snapshot offline'));

    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByText('Status unavailable')).toBeInTheDocument();
  });

  it('saves rebalance blocked regimes in the policy payload', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(
      await screen.findByDisplayValue(
        'Default monthly production rebalance with moderate drift tolerance.'
      )
    ).toBeInTheDocument();

    await user.click(screen.getByText('High Volatility'));
    await user.click(screen.getByRole('button', { name: /^save rebalance policy$/i }));

    await waitFor(() => {
      expect(rebalancePolicyApi.saveRebalancePolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          config: expect.objectContaining({
            regimeGate: {
              blockedRegimes: ['high_volatility']
            }
          })
        })
      );
    });
  });

  it('edits exit rule descriptions and preserves visual template keys in the save payload', async () => {
    const user = userEvent.setup();
    vi.mocked(exitRuleSetApi.listExitRuleSets).mockResolvedValue([
      {
        name: 'standard-exits',
        description: 'Default exits',
        version: 1,
        ruleCount: 1
      }
    ]);
    vi.mocked(exitRuleSetApi.getExitRuleSetDetail).mockResolvedValue({
      ruleSet: {
        name: 'standard-exits',
        description: 'Default exits',
        version: 1,
        ruleCount: 1
      },
      activeRevision: {
        name: 'standard-exits',
        version: 1,
        description: 'Default exits',
        config: {
          intrabarConflictPolicy: 'stop_first',
          exits: [
            {
              id: 'stop-8',
              type: 'stop_loss_fixed',
              description: 'Original fixed stop desk note.',
              visualKey: 'stop_loss_fixed',
              scope: 'position',
              action: 'exit_full',
              minHoldBars: 0,
              priceField: 'low',
              reference: 'entry_price',
              value: 0.08,
              priority: 0
            } as ExitRuleEditorFixture
          ]
        }
      },
      revisions: []
    });

    renderHub('/strategy-configurations?tab=exit-rules');

    const description = await screen.findByLabelText('Rule Description');
    expect(description).toHaveValue('Original fixed stop desk note.');
    expect(screen.getByRole('img', { name: /fixed stop visual preview, 8%/i })).toBeInTheDocument();
    expect(await screen.findByText('Revision Diff')).toBeInTheDocument();

    fireEvent.change(description, {
      target: { value: 'Updated stop-loss rationale for operator review.' }
    });
    await user.click(screen.getByRole('button', { name: /^save exit rule set$/i }));

    await waitFor(() => {
      expect(exitRuleSetApi.saveExitRuleSet).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'standard-exits',
          config: expect.objectContaining({
            exits: [
              expect.objectContaining({
                id: 'stop-8',
                description: 'Updated stop-loss rationale for operator review.',
                visualKey: 'stop_loss_fixed',
                priority: 0
              })
            ]
          })
        })
      );
    });
  });

  it('shows exit-rule preview diagnostics, field errors, and revision impact', async () => {
    vi.mocked(exitRuleSetApi.listExitRuleSets).mockResolvedValue([
      {
        name: 'diagnostic-exits',
        description: 'Diagnostics example',
        version: 2,
        ruleCount: 2
      }
    ]);
    vi.mocked(exitRuleSetApi.getExitRuleSetDetail).mockResolvedValue({
      ruleSet: {
        name: 'diagnostic-exits',
        description: 'Diagnostics example',
        version: 2,
        ruleCount: 2
      },
      activeRevision: {
        name: 'diagnostic-exits',
        version: 2,
        description: 'Diagnostics example',
        config: {
          intrabarConflictPolicy: 'stop_first',
          exits: [
            {
              id: 'dup-rule',
              type: 'rank_decay',
              description: 'Rank decay test.',
              visualKey: 'rank_decay',
              scope: 'position',
              action: 'exit_full',
              minHoldBars: 0,
              rankThreshold: 50,
              priority: 0
            } as ExitRuleEditorFixture,
            {
              id: 'dup-rule',
              type: 'trailing_stop_atr',
              description: 'ATR test.',
              visualKey: 'trailing_stop_atr',
              scope: 'position',
              action: 'exit_full',
              minHoldBars: 0,
              priceField: 'low',
              reference: 'highest_since_entry',
              value: 3,
              priority: 1
            } as ExitRuleEditorFixture
          ]
        }
      },
      revisions: []
    });
    vi.mocked(exitRuleSetApi.previewExitRuleSet).mockResolvedValue({
      verdict: 'warning',
      normalizedConfig: null,
      diagnostics: [
        {
          code: 'unsupported_evaluator',
          severity: 'warning',
          message: 'rank_decay is contract-valid but evaluator-unsupported.',
          ruleId: 'dup-rule',
          field: 'type',
          details: {}
        }
      ],
      candidates: [
        {
          ruleId: 'dup-rule',
          ruleType: 'rank_decay',
          priority: 0,
          triggered: false,
          action: 'exit_full',
          message: 'Rank decay preview is not executable.'
        }
      ],
      selectedRuleId: null
    });
    vi.mocked(exitRuleSetApi.previewExitPolicyPinImpact).mockResolvedValue({
      strategyName: 'diagnostic-exits',
      strategyVersion: null,
      currentExitPolicyName: 'diagnostic-exits',
      currentExitPolicyVersion: 2,
      proposedExitPolicyName: 'diagnostic-exits',
      proposedExitPolicyVersion: 3,
      currentConfigHash: 'sha256:old',
      proposedConfigHash: 'sha256:new',
      diagnostics: [],
      ruleImpacts: [
        {
          ruleId: 'dup-rule',
          changeType: 'modified',
          ruleType: 'rank_decay',
          visualKey: 'rank_decay',
          previousPriority: 0,
          proposedPriority: 0,
          previousDescription: 'old',
          proposedDescription: 'new'
        }
      ],
      changedRuleCount: 1
    });

    renderHub('/strategy-configurations?tab=exit-rules');

    const exitLibrary = await screen.findByRole('table', { name: /^exit library$/i });
    expectSelectedLibraryTable(exitLibrary);
    expect(await screen.findByText('Preview Diagnostics')).toBeInTheDocument();
    expect(screen.getByText('unsupported evaluator')).toBeInTheDocument();
    expect(
      screen.getByText('rank_decay is contract-valid but evaluator-unsupported.')
    ).toBeInTheDocument();
    expect(screen.getAllByText("Rule ID 'dup-rule' is duplicated.").length).toBeGreaterThan(0);
    expect(screen.getByText('ATR column is required for trailing stop ATR.')).toBeInTheDocument();
  });

  it('renders existing rebalance policy controls and revision metadata', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByRole('heading', { name: /rebalance identity/i })).toBeInTheDocument();
    const rebalanceLibrary = await screen.findByRole('table', { name: /^rebalance library$/i });
    expectSelectedLibraryTable(rebalanceLibrary);
    await waitFor(() => {
      expect(screen.getByRole('spinbutton', { name: /trade delay bars/i })).toHaveValue(1);
    });
    await user.click(screen.getByRole('combobox', { name: /cadence/i }));
    expect(await screen.findByRole('option', { name: 'Daily' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Weekly' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Monthly' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Quarterly' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('spinbutton', { name: /drift threshold bps/i })).toHaveValue(100);
    expect(screen.getByRole('spinbutton', { name: /max turnover ratio/i })).toHaveValue(0.25);
    expect(screen.getByRole('spinbutton', { name: /min trade notional/i })).toHaveValue(5000);
    expect(screen.getByRole('spinbutton', { name: /cash buffer %/i })).toHaveValue(2.5);
    expect(screen.getByRole('spinbutton', { name: /max turnover %/i })).toHaveValue(25);
    expect(screen.getByRole('checkbox', { name: /allow partial rebalance/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByRole('checkbox', { name: /close removed positions/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByText('desk-ops')).toBeInTheDocument();
    expect(screen.getByText('sha256:abc123')).toBeInTheDocument();
  });

  it('shows help tooltips for rebalance policy editor elements', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByText('desk-ops')).toBeInTheDocument();

    const helpLabels = [
      'Policy Name',
      'Description',
      'Cadence',
      'Day Rule',
      'Anchor',
      'Trade Delay Bars',
      'Drift Threshold Bps',
      'Max Turnover Ratio',
      'Min Trade Notional',
      'Cash Buffer %',
      'Max Turnover %',
      'Allow Partial Rebalance',
      'Close Removed Positions',
      'Active Version',
      'Created',
      'Created By',
      'Config Hash',
      'Archive',
      'Save Rebalance Policy'
    ];

    for (const label of helpLabels) {
      expect(screen.getByRole('button', { name: `${label} help` })).toBeInTheDocument();
    }

    const policyNameHelp = screen.getByRole('button', { name: 'Policy Name help' });
    await user.hover(policyNameHelp);
    expect(await screen.findAllByText(/Stable identifier used by strategies/i)).not.toHaveLength(0);
    await user.unhover(policyNameHelp);

    const turnoverRatioHelp = screen.getByRole('button', { name: 'Max Turnover Ratio help' });
    await user.hover(turnoverRatioHelp);
    expect(await screen.findAllByText(/0 to 1 ratio/i)).not.toHaveLength(0);
    await user.unhover(turnoverRatioHelp);

    const saveHelp = screen.getByRole('button', { name: 'Save Rebalance Policy help' });
    await user.hover(saveHelp);
    expect(
      await screen.findAllByText(/Validates and persists the current policy draft/i)
    ).not.toHaveLength(0);
  });

  it('saves expanded rebalance policy fields without changing the shared contract shape', async () => {
    const user = userEvent.setup();
    const saveResponse = { status: 'ok', message: 'saved', version: 4 };
    let resolveSave: (value: typeof saveResponse) => void = () => undefined;
    (rebalancePolicyApi.saveRebalancePolicy as Mock).mockImplementationOnce(
      () =>
        new Promise<typeof saveResponse>((resolve) => {
          resolveSave = resolve;
        })
    );

    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByText('desk-ops')).toBeInTheDocument();
    const minTradeNotional = await screen.findByLabelText(/min trade notional/i, {
      selector: 'input'
    });
    fireEvent.change(minTradeNotional, { target: { value: '7500' } });

    const cashBuffer = screen.getByLabelText(/cash buffer %/i, { selector: 'input' });
    fireEvent.change(cashBuffer, { target: { value: '3' } });

    const maxTurnoverPct = screen.getByLabelText(/max turnover %/i, { selector: 'input' });
    fireEvent.change(maxTurnoverPct, { target: { value: '30' } });

    await user.click(screen.getByRole('checkbox', { name: /close removed positions/i }));
    const saveButton = screen.getByRole('button', { name: /^save rebalance policy$/i });
    await user.click(saveButton);
    expect(saveButton).toBeDisabled();

    await waitFor(() => {
      expect(rebalancePolicyApi.saveRebalancePolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'rp01_monthly_core_close',
          description: 'Default monthly production rebalance with moderate drift tolerance.',
          config: expect.objectContaining({
            cadence: 'monthly',
            dayRule: 'last_trading_day',
            anchor: 'close',
            tradeDelayBars: 1,
            driftThresholdBps: 100,
            maxTurnoverPerRebalance: 0.25,
            minTradeNotional: 7500,
            cashBufferPct: 3,
            maxTurnoverPct: 30,
            allowPartialRebalance: true,
            closeRemovedPositions: false
          })
        })
      );
    });
    resolveSave(saveResponse);
    await waitFor(() => {
      expect(saveButton).toBeEnabled();
    });
  });

  it('blocks invalid percentage values before saving', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(await screen.findByText('desk-ops')).toBeInTheDocument();
    const cashBuffer = await screen.findByLabelText(/cash buffer %/i, { selector: 'input' });
    fireEvent.change(cashBuffer, { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: /^save rebalance policy$/i }));

    await waitFor(() => {
      expect(rebalancePolicyApi.saveRebalancePolicy).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to save rebalance policy: Cash buffer percent must be between 0 and less than 100.'
      );
    });
  });

  it('redirects the removed regime-policy tab to the regime model library', async () => {
    renderHub('/strategy-configurations?tab=regime-policy');

    expect(await screen.findByText('Regime Model Library')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Regime' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('location')).toHaveTextContent('/strategy-configurations?tab=regime');
    expect(screen.queryByRole('tab', { name: 'Regime Policy' })).not.toBeInTheDocument();
  });

  it('shows regime model detail and keeps monitor access separate', async () => {
    renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('Regime Model Library')).toBeInTheDocument();
    expect(await screen.findByText('default-regime')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
    expect(await screen.findByText('Activation Threshold')).toBeInTheDocument();
    expect(screen.getAllByText('Trending Up').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Open full Regime Monitor' })).toHaveAttribute(
      'href',
      '/regimes'
    );
    expect(screen.queryByText('Regime Policy')).not.toBeInTheDocument();
  });

  it('renders a saved-history SPY preview for the selected regime model', async () => {
    renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('SPY Saved-Regime Preview')).toBeInTheDocument();
    expect(await screen.findByTestId('regime-spy-preview-panel')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /highlighted regime/i })).toHaveTextContent(
      'Trending Up'
    );
    expect(screen.getByTestId('regime-spy-highlight-count')).toHaveTextContent('2');
    expect(screen.getAllByTestId('chart-highlight-range')).toHaveLength(1);
    expect(screen.getByTestId('regime-spy-preview-range-summary')).toHaveTextContent(
      /Effective May 14, 2026 - May 15, 2026/i
    );

    await waitFor(() => {
      expect(DataService.getMarketData).toHaveBeenCalledWith('SPY', 'silver', expect.any(Object));
      expect(regimeApi.getHistory).toHaveBeenCalledWith(
        expect.objectContaining({ modelName: 'default-regime', limit: 252 })
      );
    });
  });

  it('updates the SPY preview highlight ranges when the selected regime changes', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=regime');

    await screen.findByTestId('regime-spy-preview-panel');
    await user.click(screen.getByRole('combobox', { name: /highlighted regime/i }));
    await user.click(await screen.findByRole('option', { name: 'High Volatility' }));

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: /highlighted regime/i })).toHaveTextContent(
        'High Volatility'
      );
      expect(screen.getByTestId('regime-spy-highlight-count')).toHaveTextContent('2');
      expect(screen.getAllByTestId('chart-highlight-range')).toHaveLength(2);
    });
  });

  it('shows SPY preview empty states for missing market data and missing history', async () => {
    vi.mocked(DataService.getMarketData).mockResolvedValueOnce([]);
    const { unmount } = renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('No SPY Market Data')).toBeInTheDocument();
    unmount();

    vi.mocked(regimeApi.getHistory).mockImplementation(async (params = {}) => ({
      modelName: 'default-regime',
      modelVersion: 1,
      limit: params.limit ?? 12,
      rows: params.limit === 252 ? [] : contextRegimeHistoryRows
    }));
    renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('No Preview History')).toBeInTheDocument();
  });

  it('shows a SPY preview error state when preview dependencies fail', async () => {
    vi.mocked(DataService.getMarketData).mockRejectedValueOnce(new Error('SPY market offline'));

    renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('SPY Preview Unavailable')).toBeInTheDocument();
    expect(screen.getByText('SPY market offline')).toBeInTheDocument();
  });

  it('shows regime model empty and backend error states', async () => {
    vi.mocked(regimeApi.listModels).mockResolvedValueOnce({ models: [] });
    const { unmount } = renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('No Regime Models')).toBeInTheDocument();
    unmount();

    vi.mocked(regimeApi.listModels).mockRejectedValueOnce(new Error('model list offline'));
    renderHub('/strategy-configurations?tab=regime');

    expect(await screen.findByText('Regime Model Library Unavailable')).toBeInTheDocument();
    expect(screen.getByText('model list offline')).toBeInTheDocument();
  });

  it('blocks invalid structured regime drafts before save', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=regime');

    await user.click(await screen.findByRole('button', { name: 'New Model' }));
    fireEvent.change(screen.getByLabelText(/^Model Name$/i), {
      target: { value: 'bad-regime' }
    });
    fireEvent.change(screen.getByLabelText(/^Activation Threshold$/i), {
      target: { value: '2' }
    });
    await user.click(screen.getByRole('button', { name: /^save revision$/i }));

    expect(regimeApi.createModel).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'Failed to save regime model: Activation threshold must be between 0 and 1.'
    );
  });

  it('saves a duplicated regime model through structured fields', async () => {
    const user = userEvent.setup();
    renderHub('/strategy-configurations?tab=regime');

    await user.click(await screen.findByRole('button', { name: 'Duplicate As New' }));
    fireEvent.change(screen.getByLabelText(/^Model Name$/i), {
      target: { value: 'desk-regime-copy' }
    });
    fireEvent.change(screen.getByLabelText(/^Description$/i), {
      target: { value: 'Custom desk model' }
    });
    await user.click(screen.getByRole('button', { name: /^save revision$/i }));

    await waitFor(() => {
      expect(regimeApi.createModel).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'desk-regime-copy',
          description: 'Custom desk model',
          config: expect.objectContaining({
            activationThreshold: 0.6,
            signalConfigs: expect.objectContaining({
              trending_up: expect.objectContaining({ displayName: 'Trending Up' })
            })
          })
        })
      );
    });
  });

  it('activates an explicit regime model revision pointer', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(regimeApi.getModel).mockImplementation(async (name: string) => {
      if (name === 'desk-risk-regime') {
        return {
          model: {
            name: 'desk-risk-regime',
            description: 'Custom desk risk source',
            version: 1,
            active_version: null,
            activated_at: null,
            updated_at: '2026-05-16T13:00:00Z'
          },
          activeRevision: null,
          revisions: [
            {
              name: 'desk-risk-regime',
              version: 1,
              description: 'Custom desk risk source',
              config: defaultRegimeConfig,
              config_hash: 'hash-custom',
              published_at: '2026-05-16T13:00:00Z'
            }
          ],
          latest: null
        };
      }
      return {
        model: {
          name: 'default-regime',
          description: 'System canonical model',
          version: 3,
          active_version: 3,
          activated_at: '2026-05-16T12:00:00Z',
          updated_at: '2026-05-16T12:00:00Z'
        },
        activeRevision: {
          name: 'default-regime',
          version: 3,
          description: 'System canonical model',
          config: defaultRegimeConfig,
          config_hash: 'hash-default',
          published_at: '2026-05-16T12:00:00Z'
        },
        revisions: [],
        latest: null
      };
    });

    renderHub('/strategy-configurations?tab=regime');

    await user.click(await screen.findByText('desk-risk-regime'));
    await user.click(await screen.findByRole('button', { name: 'Activate' }));

    expect(window.confirm).toHaveBeenCalledWith(
      'Activate desk-risk-regime v1 as the current regime source?'
    );
    await waitFor(() => {
      expect(regimeApi.activateModel).toHaveBeenCalledWith('desk-risk-regime', { version: 1 });
    });
    confirmSpy.mockRestore();
  });

  it('routes position policy and risk to separate top-level workbenches', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=position-policy');

    expect(screen.getByRole('tab', { name: 'Position Policy' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(await screen.findByText('Position Policy Library')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /^nav policy library$/i })).not.toBeInTheDocument();
    expect(screen.queryByText('NAV Policy Library')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Sizing Profiles' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'NAV Policies' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Risk' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(
        '/strategy-configurations?tab=risk-policy'
      );
    });
    expect(screen.getByRole('tab', { name: 'Risk' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();
    expect(screen.queryByText('Position Policy Library')).not.toBeInTheDocument();
  });

  it('does not render the desk context panel on the risk tab', async () => {
    renderHub('/strategy-configurations?tab=risk-policy');

    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Validate the current risk envelope before it is pinned to a strategy revision.'
      )
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Controls whether the saved circuit-breaker is active.')
    ).not.toBeInTheDocument();
  });

  it('wraps position policy sizing controls inside the available editor width', async () => {
    renderHub('/strategy-configurations?tab=position-policy');

    expect(await screen.findByText('Position Policy Library')).toBeInTheDocument();

    const targetMode = screen.getByRole('combobox', { name: /^target mode$/i });
    const sizingGrid = targetMode.closest('.grid')?.parentElement;

    expect(sizingGrid).toHaveClass('[grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]');
    expect(sizingGrid).not.toHaveClass('xl:grid-cols-5');
    expect(targetMode).toHaveClass('min-w-0', 'overflow-hidden');
  });

  it('stacks the position policy publish panel under the editor and removes desk context', async () => {
    renderHub('/strategy-configurations?tab=position-policy');

    expect(await screen.findByText('Position Policy Library')).toBeInTheDocument();

    const permissionsHeading = screen.getByRole('heading', { name: /^permissions$/i });
    const lifecycleHeading = screen.getByRole('heading', { name: /^lifecycle$/i });

    expect(screen.queryByRole('heading', { name: /^desk context$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^save position policy$/i })).toBeInTheDocument();
    expect(
      Boolean(
        permissionsHeading.compareDocumentPosition(lifecycleHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
  });

  it('renders a non-empty position policy library table with selected state and editor', async () => {
    const positionProfileDetails: Record<string, StrategyRiskProfileDetail> = {
      'balanced-core-position': {
        name: 'balanced-core-position',
        description: 'Balanced sizing policy with volatility review.',
        presetClass: 'balanced',
        version: 2,
        isSystem: false,
        usageCount: 4,
        updatedAt: '2026-05-18T14:20:00Z',
        regimeGate: { blockedRegimes: ['liquidity_stress'] },
        config: {
          presetClass: 'balanced',
          positionPolicy: {
            regimeGate: { blockedRegimes: ['liquidity_stress'] },
            targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
            maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
            maxOpenPositions: 20,
            allowedAssetClasses: ['equity', 'option'],
            requireOrderConfirmation: true,
            positionVolatilityTolerance: {
              metric: 'atr_14d_pct_of_close',
              maxPct: 12.5
            }
          }
        }
      },
      'conservative-core-position': {
        name: 'conservative-core-position',
        description: 'Conservative sizing policy.',
        presetClass: 'conservative',
        version: 1,
        isSystem: false,
        usageCount: 1,
        updatedAt: '2026-05-18T14:20:00Z',
        config: {
          presetClass: 'conservative',
          positionPolicy: {
            targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 3 },
            maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
            maxOpenPositions: 15,
            allowedAssetClasses: ['equity'],
            requireOrderConfirmation: true,
            positionVolatilityTolerance: null
          }
        }
      }
    };

    vi.mocked(strategyRiskProfileApi.listStrategyRiskProfiles).mockResolvedValue([
      {
        name: 'balanced-core-position',
        description: 'Balanced sizing policy with volatility review.',
        presetClass: 'balanced',
        version: 2,
        isSystem: true,
        usageCount: 4,
        updatedAt: '2026-05-18T14:20:00Z',
        regimeGate: { blockedRegimes: ['liquidity_stress'] }
      },
      {
        name: 'conservative-core-position',
        description: 'Conservative sizing policy.',
        presetClass: 'conservative',
        version: 1,
        isSystem: false,
        usageCount: 1,
        updatedAt: '2026-05-18T14:20:00Z'
      }
    ]);
    vi.mocked(strategyRiskProfileApi.getStrategyRiskProfileDetail).mockImplementation(
      async (name) => {
        const detail = positionProfileDetails[name as keyof typeof positionProfileDetails];
        if (!detail) {
          throw new Error(`Unknown position policy ${name}`);
        }
        return detail;
      }
    );

    renderHub('/strategy-configurations?tab=position-policy');

    const positionLibrary = await screen.findByRole('table', {
      name: /^position policy library$/i
    });
    expectSelectedLibraryTable(positionLibrary);
    expect(within(positionLibrary).getByText('balanced-core-position')).toBeInTheDocument();
    expect(
      within(positionLibrary).queryByText('Balanced sizing policy with volatility review.')
    ).not.toBeInTheDocument();
    expect(within(positionLibrary).queryByText('v2')).not.toBeInTheDocument();
    expect(within(positionLibrary).queryByText('System')).not.toBeInTheDocument();
    expect(screen.queryByText('Published')).not.toBeInTheDocument();
    expect(within(positionLibrary).queryByRole('columnheader', { name: 'Preset' })).toBeNull();
    expect(
      within(positionLibrary).queryByRole('columnheader', { name: 'Confirmation' })
    ).toBeNull();
    expect(within(positionLibrary).queryByRole('columnheader', { name: 'Action' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^current balanced-core-position$/i })).toBeNull();
    expect(await within(positionLibrary).findByText('ATR 14D % Of Close <= 12.5%')).toBeVisible();
    const conservativeRow = within(positionLibrary)
      .getByText('conservative-core-position')
      .closest('tr');
    expect(conservativeRow).not.toBeNull();
    expect(within(conservativeRow as HTMLElement).getByText('Disabled')).toBeInTheDocument();
    expect(within(conservativeRow as HTMLElement).getByText('1')).toBeInTheDocument();
    expect(within(positionLibrary).getByText('Liquidity Stress')).toBeInTheDocument();
    expect(within(positionLibrary).queryByText(/status unavailable/i)).toBeNull();
    expect(screen.getByRole('heading', { name: /^policy identity$/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('balanced-core-position')).toBeInTheDocument();
  });

  it('renders a non-empty NAV policy library table with selected state and editor', async () => {
    const riskPolicy = buildDefaultRiskPolicy();
    riskPolicy.strategyVolatilityTolerance = {
      metric: 'realized_vol_60d',
      maxPct: 22
    };

    vi.mocked(riskPolicyApi.listRiskPolicies).mockResolvedValue([
      {
        name: 'nav-prod-guard',
        description: 'Production NAV tripwire policy.',
        version: 5,
        archived: false,
        updatedAt: '2026-05-18T14:20:00Z',
        regimeGate: { blockedRegimes: ['liquidity_stress'] }
      }
    ]);
    vi.mocked(riskPolicyApi.getRiskPolicyDetail).mockResolvedValue({
      policy: {
        name: 'nav-prod-guard',
        description: 'Production NAV tripwire policy.',
        version: 5,
        status: 'active',
        intendedUse: 'research',
        thesis: 'Protect NAV during liquidity stress.',
        whatToMonitor: ['Drawdown', 'Liquidity'],
        regimeGate: { blockedRegimes: ['liquidity_stress'] }
      },
      activeRevision: {
        name: 'nav-prod-guard',
        version: 5,
        description: 'Production NAV tripwire policy.',
        config: {
          regimeGate: { blockedRegimes: ['liquidity_stress'] },
          policy: riskPolicy
        }
      },
      revisions: []
    });

    renderHub('/strategy-configurations?tab=risk-policy');

    const navLibrary = await screen.findByRole('table', { name: /^nav policy library$/i });
    expectSelectedLibraryTable(navLibrary);
    expect(navLibrary).not.toHaveTextContent('Mode');
    expect(navLibrary).toHaveTextContent('Drawdown');
    expect(navLibrary).toHaveTextContent('Block');
    expect(navLibrary).toHaveTextContent('VIX Halt');
    expect(navLibrary).not.toHaveTextContent('Core Diversified Long');
    expect(navLibrary).toHaveTextContent('8.0%');
    expect(navLibrary).toHaveTextContent('12.0%');
    expect(navLibrary).toHaveTextContent('VIX 32 / 2 bars / 2 cooldown');
    expect(await screen.findByRole('button', { name: /^current nav-prod-guard$/i })).toBeDisabled();
    expect(
      screen.getByRole('heading', { name: /^nav circuit breaker policy$/i })
    ).toBeInTheDocument();
    const navPolicyEditorHeading = screen.getByRole('heading', {
      name: /^nav circuit breaker policy$/i
    });
    const lifecycleHeading = screen.getByRole('heading', { name: /^lifecycle$/i });
    expect(
      navPolicyEditorHeading.compareDocumentPosition(lifecycleHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^desk context$/i })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('nav-prod-guard')).toBeInTheDocument();
  });

  it('saves position volatility tolerance from the position policy editor', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=position-policy');

    expect(await screen.findByText('Position Policy Library')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/policy name/i, { selector: 'input' }), {
      target: { value: 'balanced-vol-gated' }
    });
    await user.click(
      screen.getByRole('checkbox', { name: /enable position volatility tolerance/i })
    );
    await user.click(screen.getByRole('combobox', { name: /^volatility metric$/i }));
    await user.click(await screen.findByRole('option', { name: 'ATR 14D % Of Close' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /^max vol %$/i }), {
      target: { value: '12.5' }
    });
    await user.click(screen.getByRole('checkbox', { name: /^high volatility$/i }));
    await user.click(screen.getByRole('button', { name: /^save position policy$/i }));

    await waitFor(() => {
      expect(strategyRiskProfileApi.saveStrategyRiskProfile).toHaveBeenCalledWith({
        name: 'balanced-vol-gated',
        description: '',
        config: {
          presetClass: 'balanced',
          positionPolicy: expect.objectContaining({
            regimeGate: {
              blockedRegimes: ['high_volatility']
            },
            positionVolatilityTolerance: {
              metric: 'atr_14d_pct_of_close',
              maxPct: 12.5
            }
          })
        }
      });
    });
  });

  it('saves strategy volatility tolerance from the NAV policy editor', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=risk-policy');

    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/policy name/i, { selector: 'input' }), {
      target: { value: 'balanced-vol-policy' }
    });
    await user.click(
      screen.getByRole('checkbox', { name: /enable strategy volatility tolerance/i })
    );
    await user.click(screen.getByRole('combobox', { name: /strategy volatility metric/i }));
    await user.click(await screen.findByRole('option', { name: 'Realized Vol 60D' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /strategy max vol %/i }), {
      target: { value: '22' }
    });
    await user.click(screen.getByRole('button', { name: /^save nav policy$/i }));

    await waitFor(() => {
      expect(riskPolicyApi.saveRiskPolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'balanced-vol-policy',
          description: '',
          config: expect.objectContaining({
            policy: expect.objectContaining({
              strategyVolatilityTolerance: {
                metric: 'realized_vol_60d',
                maxPct: 22
              }
            })
          })
        })
      );
    });
  });

  it('saves VIX spike halt settings from the NAV policy editor', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=risk-policy');

    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/policy name/i, { selector: 'input' }), {
      target: { value: 'balanced-vix-halt-policy' }
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /^vix threshold$/i }), {
      target: { value: '34.5' }
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /^vix streak bars$/i }), {
      target: { value: '3' }
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /^vix cooldown bars$/i }), {
      target: { value: '4' }
    });
    await user.click(screen.getByRole('button', { name: /^save nav policy$/i }));

    await waitFor(() => {
      expect(riskPolicyApi.saveRiskPolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'balanced-vix-halt-policy',
          description: '',
          config: expect.objectContaining({
            policy: expect.objectContaining({
              vixSpikeHalt: {
                threshold: 34.5,
                streakBars: 3,
                cooldownBars: 4
              }
            })
          })
        })
      );
    });
  });

  it('applies the production NAV freeze archetype to the save payload', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=risk-policy');

    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: /policy archetype/i }));
    await user.click(await screen.findByRole('option', { name: 'Production NAV Freeze' }));
    await user.click(screen.getByRole('button', { name: /^save nav policy$/i }));

    await waitFor(() => {
      expect(riskPolicyApi.saveRiskPolicy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'production_nav_freeze',
          description: 'Production live NAV freeze policy with strict data-integrity requirements.',
          status: 'draft',
          intendedUse: 'research',
          config: expect.objectContaining({
            regimeGate: {
              blockedRegimes: ['unclassified']
            },
            policy: expect.objectContaining({
              tradingPermissions: expect.objectContaining({
                allowLiveOrders: true,
                requireOrderConfirmation: true,
                requireDifferentApprover: true,
                requireBorrowLocate: true
              }),
              dataQualityGates: expect.objectContaining({
                maxQuoteAgeSeconds: 60,
                maxSecurityMasterAgeSeconds: 3600,
                minVendorQuorum: 2,
                minCoveragePct: 99.5,
                corporateActionPolicy: 'freeze',
                requireSymbolIdentityLock: true,
                requiredAdjustmentStatuses: expect.arrayContaining([
                  'corporate_action_adjusted',
                  'dividend_adjusted'
                ])
              }),
              audit: {
                auditRetentionDays: 2555,
                requirePolicySnapshotHash: true,
                recordTriggeredOverlays: true
              }
            })
          })
        })
      );
    });
  });

  it('shows help tooltips for position policy and NAV circuit-breaker fields', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=position-policy');

    expect(await screen.findByText('Position Policy Library')).toBeInTheDocument();

    const positionPolicyHelpLabels = [
      'Policy Name',
      'Preset Class',
      'Target Size',
      'Volatility Metric',
      'Max Vol %',
      'Allowed Asset Classes',
      'Save Position Policy'
    ];

    for (const label of positionPolicyHelpLabels) {
      expect(
        screen.queryAllByRole('button', { name: `${label} help` }).length,
        label
      ).toBeGreaterThan(0);
    }

    await user.hover(screen.getByRole('button', { name: 'Preset Class help' }));
    expect(await screen.findAllByText(/High-level sizing posture/i)).not.toHaveLength(0);

    await user.click(screen.getByRole('tab', { name: 'Risk' }));
    expect(await screen.findByText('NAV Circuit Breaker Policy')).toBeInTheDocument();

    const navHelpLabels = [
      'Policy Name',
      'Policy Archetype',
      'Gross %',
      'Long %',
      'Short %',
      'Theme %',
      'Cluster %',
      'Leverage x',
      'Factor Beta Abs',
      'Drawdown Reduce %',
      'Max Drawdown / Block %',
      'Strategy Volatility Metric',
      'Strategy Max Vol %',
      'VIX Threshold',
      'VIX Streak Bars',
      'VIX Cooldown Bars',
      'Audit Retention Days',
      'Require Policy Snapshot Hash',
      'Record Triggered Overlays',
      'ADV %',
      'Corporate Action Policy',
      'Require Symbol Identity Lock',
      'Required Adjustment Statuses',
      'Reentry Cooldown Bars',
      'Save NAV Policy'
    ];

    for (const label of navHelpLabels) {
      expect(
        screen.queryAllByRole('button', { name: `${label} help` }).length,
        label
      ).toBeGreaterThan(0);
    }

    expect(screen.queryByRole('button', { name: 'Operating Mode help' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /^operating mode$/i })).not.toBeInTheDocument();
    for (const label of [
      'Allowed Sides',
      'Allowed Asset Classes',
      'Options Mode',
      'Allow Live Orders',
      'Require Confirmation',
      'Different Approver',
      'Borrow/Locate Required',
      'Reduce Only'
    ]) {
      expect(
        screen.queryByRole('button', { name: `${label} help` }),
        label
      ).not.toBeInTheDocument();
    }
    expect(screen.getAllByText('Context-dependent').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not currently derived').length).toBeGreaterThanOrEqual(2);

    await user.hover(screen.getByRole('button', { name: 'Theme % help' }));
    expect(
      await screen.findAllByText(/no current symbol-to-theme taxonomy is derived here/i)
    ).not.toHaveLength(0);

    await user.hover(screen.getByRole('button', { name: 'Cluster % help' }));
    expect(
      await screen.findAllByText(/no current correlation clustering is derived here/i)
    ).not.toHaveLength(0);
  });

  it('shows help tooltips for exit rule set fields', async () => {
    const user = userEvent.setup();

    renderHub('/strategy-configurations?tab=exit-rules');

    expect(await screen.findByText('Exit Rule Set Editor')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^add rule$/i }));

    const helpLabels = [
      'Rule Set Name',
      'Description',
      'Intrabar Conflict Policy',
      'New Rule Type',
      'Rule Type',
      'Rule ID',
      'Rule Description',
      'Visual Template',
      'Priority',
      'Min Hold Bars',
      'Price Field',
      'Value',
      'ATR Column',
      'Archive',
      'Save Exit Rule Set'
    ];

    for (const label of helpLabels) {
      expect(
        screen.queryAllByRole('button', { name: `${label} help` }).length,
        label
      ).toBeGreaterThan(0);
    }

    await user.hover(screen.getByRole('button', { name: 'Value help' }));
    expect(
      await screen.findAllByText(/Primary threshold for the selected rule type/i)
    ).not.toHaveLength(0);
  });
});
