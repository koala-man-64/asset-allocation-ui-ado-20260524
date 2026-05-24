import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrategyConfigPage } from '@/features/strategies/StrategyConfigPage';
import { buildDefaultRiskPolicy } from '@/features/strategies/lib/strategyDraft';
import { backtestApi } from '@/services/backtestApi';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { rankingApi } from '@/services/rankingApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { regimeApi } from '@/services/regimeApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyApi } from '@/services/strategyApi';
import { strategyAnalyticsApi } from '@/services/strategyAnalyticsApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import { universeApi } from '@/services/universeApi';
import { renderWithProviders } from '@/test/utils';
import { toast } from 'sonner';

vi.mock('@/services/strategyApi', () => ({
  strategyApi: {
    listStrategies: vi.fn(),
    saveStrategy: vi.fn(),
    saveGeneratedStrategy: vi.fn(),
    getStrategy: vi.fn(),
    getStrategyDetail: vi.fn(),
    deleteStrategy: vi.fn(),
    getUniverseCatalog: vi.fn(),
    previewUniverse: vi.fn()
  }
}));

vi.mock('@/services/backtestApi', () => ({
  backtestApi: {
    listRuns: vi.fn(),
    submitRun: vi.fn(),
    validateRun: vi.fn(),
    runBacktest: vi.fn(),
    getTrades: vi.fn(),
    getSummary: vi.fn(),
    getTimeseries: vi.fn(),
    getRolling: vi.fn()
  }
}));

vi.mock('@/services/rankingApi', () => ({
  rankingApi: {
    listRankingSchemas: vi.fn(),
    getRankingSchemaDetail: vi.fn(),
    getRankingCatalog: vi.fn(),
    saveRankingSchema: vi.fn()
  }
}));

vi.mock('@/services/rebalancePolicyApi', () => ({
  rebalancePolicyApi: {
    listRebalancePolicies: vi.fn()
  }
}));

vi.mock('@/services/regimeApi', () => ({
  regimeApi: {
    listModels: vi.fn()
  }
}));

vi.mock('@/services/riskPolicyApi', () => ({
  riskPolicyApi: {
    listRiskPolicies: vi.fn()
  }
}));

vi.mock('@/services/strategyRiskProfileApi', () => ({
  strategyRiskProfileApi: {
    listStrategyRiskProfiles: vi.fn()
  }
}));

vi.mock('@/services/exitRuleSetApi', () => ({
  exitRuleSetApi: {
    listExitRuleSets: vi.fn()
  }
}));

vi.mock('@/services/strategyAnalyticsApi', () => ({
  strategyAnalyticsApi: {
    compareStrategies: vi.fn(),
    getScenarioForecast: vi.fn(),
    getAllocationExposure: vi.fn(),
    getTradeHistory: vi.fn()
  }
}));

vi.mock('@/services/universeApi', () => ({
  universeApi: {
    listUniverseConfigs: vi.fn(),
    getUniverseConfigDetail: vi.fn(),
    saveUniverseConfig: vi.fn()
  }
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function buildStrategyDetail(name: string, overrides: Partial<Record<string, unknown>> = {}) {
  return {
    name,
    type: 'configured',
    description: `${name} desk note`,
    updated_at: '2026-04-15T12:00:00Z',
    output_table_name: `${name.replace(/[^a-z0-9]+/gi, '_')}_daily`,
    config: {
      componentRefs: {
        universe: { name: 'large-cap-quality', version: 1 },
        ranking: { name: 'quality-momentum', version: 1 }
      },
      universeConfigName: 'large-cap-quality',
      universeConfigVersion: 1,
      rebalance: 'weekly',
      longOnly: true,
      topN: 25,
      lookbackWindow: 90,
      holdingPeriod: 30,
      costModel: 'default',
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 1,
      intrabarConflictPolicy: 'stop_first',
      regimeSource: {
        modelName: 'default-regime',
        modelVersion: 1
      },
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
      riskPolicy: {
        ...buildDefaultRiskPolicy(),
        strategyVolatilityTolerance: {
          metric: 'realized_vol_60d',
          maxPct: 22
        }
      },
      strategyRiskPolicy: {
        ...buildDefaultRiskPolicy(),
        strategyVolatilityTolerance: {
          metric: 'realized_vol_60d',
          maxPct: 22
        }
      },
      exits: [
        {
          id: 'stop-8',
          type: 'stop_loss_fixed',
          description: 'Limit single-name downside when price breaches the fixed stop.',
          visualKey: 'stop_loss_fixed',
          scope: 'position',
          action: 'exit_full',
          minHoldBars: 0,
          priceField: 'low',
          reference: 'entry_price',
          value: 0.08,
          priority: 0
        }
      ]
    },
    ...overrides
  };
}

function buildGeneratedProvenance() {
  return {
    generationRequestId: 'gen-req-220',
    promptFingerprint: 'sha256:prompt-redacted',
    promptSummary: 'Momentum strategy with quality guardrails.',
    sourceContext: ['Generated from sanitized strategy workspace context.'],
    model: 'gpt-5',
    generatedAt: '2026-05-24T12:00:00Z',
    outputFingerprint: 'sha256:output-redacted',
    assumptions: ['Use existing large-cap universe.'],
    warnings: ['Review turnover before production use.'],
    unresolvedRequirements: ['Confirm benchmark.']
  };
}

function buildGeneratedSaveResponse(strategyName = 'generated-quality') {
  const provenance = buildGeneratedProvenance();

  return {
    status: 'success',
    message: 'saved',
    strategyName,
    strategyVersion: 2,
    strategyRef: { strategyName, strategyVersion: 2 },
    provenanceId: 'prov-generated-quality-2',
    provenanceStatus: 'recorded',
    reviewStatus: 'reviewed',
    provenance,
    backtestHandoff: {
      strategyRef: { strategyName, strategyVersion: 2 },
      validationPath: '/api/backtests/validation',
      runPath: '/api/backtests/runs',
      method: 'POST'
    }
  };
}

function seedGeneratedDraftState(strategyName = 'generated-quality') {
  window.history.pushState(
    {
      usr: {
        generatedStrategyDraft: {
          strategy: buildStrategyDetail(strategyName),
          provenance: buildGeneratedProvenance()
        }
      },
      key: 'generated-draft'
    },
    '',
    '/strategies'
  );
}

describe('StrategyConfigPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, '', '/');

    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'desc',
        version: 1,
        updated_at: '2026-03-08T00:00:00Z'
      }
    ]);
    (rankingApi.getRankingSchemaDetail as Mock).mockResolvedValue({
      name: 'quality-momentum',
      description: 'Quality and momentum factors',
      version: 1,
      updated_at: '2026-03-08T00:00:00Z',
      config: {
        universeConfigName: 'large-cap-quality',
        groups: [
          {
            name: 'Quality',
            weight: 1,
            transforms: [{ type: 'percentile_rank', params: {} }],
            factors: [
              {
                name: 'roe',
                table: 'market_data',
                column: 'return_20d',
                weight: 1,
                direction: 'desc',
                missingValuePolicy: 'exclude',
                transforms: [{ type: 'zscore', params: {} }]
              }
            ]
          }
        ],
        overallTransforms: []
      }
    });
    (rankingApi.getRankingCatalog as Mock).mockResolvedValue({
      source: 'postgres_gold',
      tables: [
        {
          name: 'market_data',
          asOfColumn: 'date',
          columns: [{ name: 'return_20d', dataType: 'float', valueKind: 'number' }]
        }
      ]
    });
    (rankingApi.saveRankingSchema as Mock).mockResolvedValue({
      status: 'ok',
      message: 'saved',
      version: 2
    });
    (universeApi.listUniverseConfigs as Mock).mockResolvedValue([
      {
        name: 'large-cap-quality',
        description: 'desc',
        version: 1,
        updated_at: '2026-03-08T00:00:00Z'
      }
    ]);
    (universeApi.getUniverseConfigDetail as Mock).mockResolvedValue({
      name: 'large-cap-quality',
      description: 'Large cap quality universe',
      version: 1,
      updated_at: '2026-03-08T00:00:00Z',
      config: {
        source: 'postgres_gold',
        root: {
          kind: 'group',
          operator: 'and',
          clauses: [{ kind: 'condition', field: 'market.close', operator: 'gt', value: 0 }]
        }
      }
    });
    (universeApi.saveUniverseConfig as Mock).mockResolvedValue({
      status: 'ok',
      message: 'saved',
      version: 2
    });
    (backtestApi.listRuns as Mock).mockResolvedValue({ runs: [], limit: 6, offset: 0 });
    (backtestApi.getTrades as Mock).mockResolvedValue({
      trades: [],
      total: 0,
      limit: 20,
      offset: 0
    });
    (backtestApi.getSummary as Mock).mockResolvedValue({
      run_id: 'run-1',
      total_return: 0.12,
      sharpe_ratio: 1.1,
      max_drawdown: -0.05,
      cost_drag_bps: 12,
      trades: 4,
      closed_positions: 2
    });
    (backtestApi.getTimeseries as Mock).mockResolvedValue({
      points: [],
      total_points: 0,
      truncated: false
    });
    (backtestApi.getRolling as Mock).mockResolvedValue({
      points: [],
      total_points: 0,
      truncated: false
    });
    (backtestApi.submitRun as Mock).mockResolvedValue({
      run_id: 'run-1',
      status: 'queued',
      submitted_at: '2026-03-08T00:00:00Z'
    });
    (strategyApi.saveGeneratedStrategy as Mock).mockResolvedValue(buildGeneratedSaveResponse());
    (backtestApi.validateRun as Mock).mockResolvedValue({
      verdict: 'pass',
      checks: [],
      blockedReasons: [],
      warnings: []
    });
    (backtestApi.runBacktest as Mock).mockResolvedValue({
      run: {
        run_id: 'generated-run-1',
        status: 'queued',
        submitted_at: '2026-05-24T12:05:00Z'
      },
      created: true,
      reusedInflight: false,
      streamUrl: '/api/backtests/generated-run-1/events'
    });
    (rebalancePolicyApi.listRebalancePolicies as Mock).mockResolvedValue([]);
    (regimeApi.listModels as Mock).mockResolvedValue({
      models: [{ name: 'default-regime', version: 1 }]
    });
    (riskPolicyApi.listRiskPolicies as Mock).mockResolvedValue([]);
    (strategyRiskProfileApi.listStrategyRiskProfiles as Mock).mockResolvedValue([]);
    (exitRuleSetApi.listExitRuleSets as Mock).mockResolvedValue([]);
    (strategyApi.getUniverseCatalog as Mock).mockResolvedValue({
      source: 'postgres_gold',
      fields: [
        {
          id: 'market.close',
          label: 'Market Close',
          valueKind: 'number',
          operators: ['gt', 'gte', 'lt', 'lte', 'eq']
        }
      ]
    });
    (strategyApi.previewUniverse as Mock).mockResolvedValue({
      source: 'postgres_gold',
      symbolCount: 2,
      sampleSymbols: ['AAPL', 'MSFT'],
      fieldsUsed: ['market.close'],
      warnings: [],
      rows: [
        {
          symbol: 'AAPL',
          name: 'Apple Inc.',
          sector: 'Technology',
          industry: 'Consumer Electronics',
          country: 'US',
          close: 182.31,
          volume: 1300000
        },
        {
          symbol: 'MSFT',
          name: 'Microsoft Corp.',
          sector: 'Technology',
          industry: 'Software',
          country: 'US',
          close: 421.03,
          volume: 990000
        }
      ],
      rowCount: 2,
      previewLimit: 12,
      truncated: false,
      asOf: '2026-05-16'
    });
    (strategyAnalyticsApi.getAllocationExposure as Mock).mockResolvedValue({
      strategyName: 'quality-trend',
      asOf: '2026-04-29T12:00:00Z',
      totalMarketValue: 100000,
      aggregateTargetWeight: 0.6,
      aggregateActualWeight: 0.58,
      exposures: [],
      positions: [],
      warnings: []
    });
    (strategyAnalyticsApi.getTradeHistory as Mock).mockResolvedValue({
      strategyName: 'quality-trend',
      trades: [],
      total: 0,
      limit: 100,
      offset: 0,
      warnings: []
    });
    (strategyAnalyticsApi.compareStrategies as Mock).mockResolvedValue({
      asOf: '2026-04-29T12:00:00Z',
      benchmarkSymbol: 'SPY',
      costModel: 'default',
      barSize: '1d',
      strategies: [
        { strategyName: 'quality-trend', role: 'baseline' },
        { strategyName: 'mean-revert', role: 'challenger' }
      ],
      metrics: [],
      runEvidence: [],
      warnings: [],
      blockedReasons: []
    });
    (strategyAnalyticsApi.getScenarioForecast as Mock).mockResolvedValue({
      asOf: '2026-04-29T12:00:00Z',
      horizon: '3M',
      regimeAssumption: 'current',
      source: 'control_plane',
      forecasts: [],
      warnings: []
    });
  });

  it('renders the empty workspace and opens a new strategy draft with keyboard input', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    const user = userEvent.setup();

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/no strategies found/i)).toBeInTheDocument();

    const createButtons = screen.getAllByRole('button', { name: /create strategy/i });
    createButtons[0]?.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('heading', { name: /new strategy/i })).toBeInTheDocument();
  });

  it('saves a generated strategy with redacted provenance and opens the backtest handoff', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(
      buildStrategyDetail('generated-quality-momentum')
    );
    (strategyApi.saveGeneratedStrategy as Mock).mockResolvedValue({
      status: 'saved',
      message: 'Generated strategy saved for review.',
      strategyName: 'generated-quality-momentum',
      strategyVersion: 7,
      strategyRef: {
        strategyName: 'generated-quality-momentum',
        strategyVersion: 7
      },
      provenanceId: 'generated-quality-momentum:7:abcdef1234567890',
      provenanceStatus: 'recorded',
      reviewStatus: 'pending_review',
      provenance: {
        generationRequestId: 'genreq-123',
        promptFingerprint: 'sha256:prompt-abcdef1234567890',
        promptSummary: 'Redacted summary of the requested strategy.',
        sourceContext: ['strategy workspace draft'],
        model: 'strategy-draft-v1',
        generatedAt: '2026-05-24T12:00:00.000Z',
        outputFingerprint: 'sha256:output-abcdef1234567890',
        assumptions: ['monthly rebalance'],
        warnings: ['review liquidity filters before backtest'],
        unresolvedRequirements: ['confirm benchmark']
      },
      backtestHandoff: {
        strategyRef: {
          strategyName: 'generated-quality-momentum',
          strategyVersion: 7
        },
        validationPath: '/api/backtests/validation',
        runPath: '/api/backtests/runs',
        method: 'POST'
      }
    });

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/no strategies found/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /create strategy/i })[0]);

    fireEvent.change(screen.getByRole('textbox', { name: /^strategy name$/i }), {
      target: { value: 'generated-quality-momentum' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /^desk note$/i }), {
      target: { value: 'Generated strategy under desk review.' }
    });
    fireEvent.click(
      screen.getByRole('switch', { name: /save with generated strategy provenance/i })
    );
    fireEvent.change(screen.getByRole('textbox', { name: /generation request id/i }), {
      target: { value: 'genreq-123' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /^model$/i }), {
      target: { value: 'strategy-draft-v1' }
    });
    fireEvent.change(screen.getByLabelText(/^generated at$/i, { selector: 'input' }), {
      target: { value: '2026-05-24T12:00' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /prompt fingerprint/i }), {
      target: { value: 'sha256:prompt-abcdef1234567890' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /output fingerprint/i }), {
      target: { value: 'sha256:output-abcdef1234567890' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /redacted prompt summary/i }), {
      target: { value: 'Redacted summary of the requested strategy.' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /source context/i }), {
      target: { value: 'strategy workspace draft' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /assumptions/i }), {
      target: { value: 'monthly rebalance' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /warnings/i }), {
      target: { value: 'review liquidity filters before backtest' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /unresolved requirements/i }), {
      target: { value: 'confirm benchmark' }
    });

    fireEvent.click(screen.getByRole('button', { name: /save generated draft/i }));

    await waitFor(() => {
      expect(strategyApi.saveGeneratedStrategy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'generated-quality-momentum',
          description: 'Generated strategy under desk review.',
          provenance: expect.objectContaining({
            generationRequestId: 'genreq-123',
            promptFingerprint: 'sha256:prompt-abcdef1234567890',
            promptSummary: 'Redacted summary of the requested strategy.',
            sourceContext: ['strategy workspace draft'],
            assumptions: ['monthly rebalance'],
            warnings: ['review liquidity filters before backtest'],
            unresolvedRequirements: ['confirm benchmark']
          })
        })
      );
    });

    expect(
      (strategyApi.saveGeneratedStrategy as Mock).mock.calls[0][0].provenance
    ).not.toHaveProperty('raw_generation_text');
    expect(await screen.findByRole('heading', { name: /launch backtest/i })).toBeInTheDocument();
    expect(
      screen.getByDisplayValue('generated-quality-momentum generated review')
    ).toBeInTheDocument();
  });

  it('renders the selected strategy dossier and opens duplicate and backtest flows', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'Quality trend desk note',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockImplementation((name: string) =>
      Promise.resolve(buildStrategyDetail(name))
    );
    (backtestApi.listRuns as Mock).mockResolvedValue({
      runs: [
        {
          run_id: 'run-1',
          status: 'completed',
          submitted_at: '2026-04-15T12:00:00Z',
          run_name: 'quality-trend-smoke'
        }
      ],
      limit: 6,
      offset: 0
    });
    (strategyAnalyticsApi.getTradeHistory as Mock).mockResolvedValue({
      strategyName: 'quality-trend',
      trades: [
        {
          source: 'backtest',
          timestamp: '2026-04-15T13:00:00Z',
          symbol: 'MSFT',
          side: 'buy',
          quantity: 25,
          price: 410.5,
          notional: 10262.5,
          commission: 2.5,
          slippageCost: 1.0
        }
      ],
      total: 1,
      limit: 100,
      offset: 0
    });

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();
    expect(screen.getByText(/top 25 with 90-bar lookback/i)).toBeInTheDocument();
    expect(
      screen.getByText(/limit single-name downside when price breaches the fixed stop/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /fixed stop visual preview, 8%/i })).toBeInTheDocument();
    expect(screen.getByText('ATR 14D % Of Close <= 12.0%')).toBeInTheDocument();
    expect(screen.getByText('Realized Vol 60D <= 22.0%')).toBeInTheDocument();
    expect(screen.getByText('Reduce 8.0% | Block 12.0%')).toBeInTheDocument();
    expect(screen.getByText(/strategy editor panel/i)).toBeInTheDocument();
    expect(screen.getByText(/strategy explorer panel/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /trade history/i })).toBeInTheDocument();
    expect(screen.getByText('MSFT')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /duplicate as new/i }));
    expect(await screen.findByRole('heading', { name: /duplicate strategy/i })).toBeInTheDocument();
    expect(screen.getAllByText(/from quality-trend/i)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /launch backtest/i }));
    expect(await screen.findByRole('heading', { name: /launch backtest/i })).toBeInTheDocument();
  });

  it('falls back to the remaining strategy after deleting the selected one', async () => {
    (strategyApi.listStrategies as Mock)
      .mockResolvedValueOnce([
        {
          name: 'quality-trend',
          type: 'configured',
          description: 'quality',
          updated_at: '2026-04-15T12:00:00Z'
        },
        {
          name: 'mean-revert',
          type: 'configured',
          description: 'mean',
          updated_at: '2026-04-14T12:00:00Z'
        }
      ])
      .mockResolvedValueOnce([
        {
          name: 'mean-revert',
          type: 'configured',
          description: 'mean',
          updated_at: '2026-04-14T12:00:00Z'
        }
      ]);
    (strategyApi.getStrategyDetail as Mock).mockImplementation((name: string) =>
      Promise.resolve(buildStrategyDetail(name))
    );
    (strategyApi.deleteStrategy as Mock).mockResolvedValue({
      status: 'success',
      message: 'deleted'
    });

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /delete strategy/i }));
    expect(await screen.findByRole('heading', { name: /delete strategy/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/type quality-trend to confirm/i), {
      target: { value: 'quality-trend' }
    });
    fireEvent.click(screen.getByRole('button', { name: /delete from postgres/i }));

    await waitFor(() => {
      expect(strategyApi.deleteStrategy).toHaveBeenCalledWith('quality-trend');
    });

    expect(await screen.findByRole('heading', { name: 'mean-revert' })).toBeInTheDocument();
  });

  it('shows detail errors while keeping the strategy library visible', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockRejectedValue(new Error('detail failed'));

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/detail failed/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /open strategy quality-trend/i })
    ).toBeInTheDocument();
  });

  it('keeps the editor open and raises a toast when save fails', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));
    (strategyApi.saveStrategy as Mock).mockRejectedValue(new Error('save failed'));

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit pins/i }));
    expect(await screen.findByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^desk note$/i }), {
      target: { value: 'Updated note' }
    });
    fireEvent.click(screen.getByRole('button', { name: /save strategy/i }));

    await waitFor(() => {
      expect(strategyApi.saveStrategy).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/failed to save strategy/i));
    });

    expect(screen.getByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();
  });

  it('reviews a generated draft, saves it, and starts a backtest with the saved strategy ref', async () => {
    seedGeneratedDraftState();
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    const user = userEvent.setup();

    renderWithProviders(<StrategyConfigPage />);

    expect(
      await screen.findByRole('heading', { name: /review generated strategy/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/momentum strategy with quality guardrails/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save generated strategy/i }));

    await waitFor(() => {
      expect(strategyApi.saveGeneratedStrategy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'generated-quality',
          provenance: expect.objectContaining({ generationRequestId: 'gen-req-220' })
        })
      );
    });

    expect(
      await screen.findByRole('heading', { name: /generated-quality v\s*2/i })
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/start timestamp/i), {
      target: { value: '2026-05-20T14:30:00Z' }
    });
    fireEvent.change(screen.getByLabelText(/end timestamp/i), {
      target: { value: '2026-05-20T15:30:00Z' }
    });
    await user.click(screen.getByRole('button', { name: /start backtest/i }));

    await waitFor(() => {
      expect(backtestApi.runBacktest).toHaveBeenCalledWith(
        expect.objectContaining({
          strategyRef: { strategyName: 'generated-quality', strategyVersion: 2 }
        })
      );
    });
    expect(await screen.findByText(/generated-run-1 queued/i)).toBeInTheDocument();
  });

  it('keeps generated save failures visible and retryable', async () => {
    seedGeneratedDraftState();
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    (strategyApi.saveGeneratedStrategy as Mock).mockRejectedValueOnce(
      new Error('provenance validation failed')
    );
    const user = userEvent.setup();

    renderWithProviders(<StrategyConfigPage />);

    expect(
      await screen.findByRole('heading', { name: /review generated strategy/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save generated strategy/i }));

    expect(await screen.findByText(/provenance validation failed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save generated strategy/i })).toBeEnabled();
  });

  it('keeps generated backtest validation blockers visible and retryable', async () => {
    seedGeneratedDraftState();
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    (backtestApi.validateRun as Mock).mockResolvedValueOnce({
      verdict: 'block',
      checks: [],
      blockedReasons: ['missing market data'],
      warnings: []
    });
    const user = userEvent.setup();

    renderWithProviders(<StrategyConfigPage />);

    await user.click(await screen.findByRole('button', { name: /save generated strategy/i }));
    await screen.findByRole('heading', { name: /generated-quality v\s*2/i });
    fireEvent.change(screen.getByLabelText(/start timestamp/i), {
      target: { value: '2026-05-20T14:30:00Z' }
    });
    fireEvent.change(screen.getByLabelText(/end timestamp/i), {
      target: { value: '2026-05-20T15:30:00Z' }
    });
    await user.click(screen.getByRole('button', { name: /start backtest/i }));

    expect(await screen.findByText(/missing market data/i)).toBeInTheDocument();
    expect(backtestApi.runBacktest).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /start backtest/i })).toBeEnabled();
  });

  it('keeps generated backtest submit failures visible and retryable', async () => {
    seedGeneratedDraftState();
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);
    (backtestApi.runBacktest as Mock).mockRejectedValueOnce(new Error('queue offline'));
    const user = userEvent.setup();

    renderWithProviders(<StrategyConfigPage />);

    await user.click(await screen.findByRole('button', { name: /save generated strategy/i }));
    await screen.findByRole('heading', { name: /generated-quality v\s*2/i });
    fireEvent.change(screen.getByLabelText(/start timestamp/i), {
      target: { value: '2026-05-20T14:30:00Z' }
    });
    fireEvent.change(screen.getByLabelText(/end timestamp/i), {
      target: { value: '2026-05-20T15:30:00Z' }
    });
    await user.click(screen.getByRole('button', { name: /start backtest/i }));

    expect(await screen.findByText(/queue offline/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start backtest/i })).toBeEnabled();
  });

  it('refreshes the dossier after saving edits to the selected strategy', async () => {
    const initialDetail = buildStrategyDetail('quality-trend', {
      description: 'Initial desk note'
    });
    const savedDetail = buildStrategyDetail('quality-trend', {
      description: 'Updated desk note'
    });

    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'Initial desk note',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock)
      .mockResolvedValueOnce(initialDetail)
      .mockResolvedValue(savedDetail);
    (strategyApi.saveStrategy as Mock).mockImplementation((payload: typeof savedDetail) =>
      Promise.resolve({
        ...savedDetail,
        ...payload
      })
    );

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/top 25 with 90-bar lookback/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit pins/i }));
    expect(await screen.findByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^desk note$/i }), {
      target: { value: 'Updated desk note' }
    });
    fireEvent.click(screen.getByRole('button', { name: /save strategy/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/updated desk note/i).length).toBeGreaterThan(0);
    });
  });

  it('keeps the delete dialog open and raises a toast when delete fails', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));
    (strategyApi.deleteStrategy as Mock).mockRejectedValue(new Error('delete failed'));

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /delete strategy/i }));
    const deleteHeading = await screen.findByRole('heading', { name: /delete strategy/i });
    expect(deleteHeading).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/type quality-trend to confirm/i), {
      target: { value: 'quality-trend' }
    });
    fireEvent.click(screen.getByRole('button', { name: /delete from postgres/i }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/failed to delete strategy/i));
    });

    expect(screen.getByRole('heading', { name: /delete strategy/i })).toBeInTheDocument();
  });

  it('shows catalog failures without allowing attachment edits to degrade silently', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));
    (rankingApi.listRankingSchemas as Mock).mockRejectedValue(new Error('ranking offline'));
    (universeApi.listUniverseConfigs as Mock).mockRejectedValue(new Error('universe offline'));

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/top 25 with 90-bar lookback/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit pins/i }));
    expect(await screen.findByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();

    expect(await screen.findByText(/universe offline/i)).toBeInTheDocument();
    expect(screen.getByText(/ranking offline/i)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /universe name/i })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /ranking name/i })).toBeDisabled();
  });

  it('exposes uniquely named pin controls for keyboard and assistive technology users', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();
    expect(await screen.findByText(/top 25 with 90-bar lookback/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit pins/i }));
    expect(await screen.findByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();
    expect(await screen.findByDisplayValue('quality-trend')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: /universe name/i })).toBeEnabled();
    });
    await waitFor(() => {
      expect(screen.getByRole('spinbutton', { name: /universe version/i })).toBeEnabled();
    });
    expect(screen.getByRole('link', { name: /open universe library/i })).toHaveAttribute(
      'href',
      '/strategy-configurations?tab=universe'
    );
    expect(
      screen.getByRole('button', { name: /repin universe to latest available revision/i })
    ).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(
      screen.queryByRole('heading', { name: /discard draft changes/i })
    ).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();
  });

  it('authors weighted regime playbook gates on the strategy editor save payload', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'quality',
        updated_at: '2026-04-15T12:00:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));
    (strategyApi.saveStrategy as Mock).mockImplementation(
      (payload: ReturnType<typeof buildStrategyDetail>) => Promise.resolve(payload)
    );

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByRole('heading', { name: 'quality-trend' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /edit pins/i }));
    expect(await screen.findByRole('heading', { name: /edit strategy/i })).toBeInTheDocument();
    expect(await screen.findByText('Regime Playbook')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add gate/i }));
    fireEvent.click(screen.getAllByLabelText('Trending Up')[0]);
    fireEvent.click(screen.getAllByLabelText('Liquidity Stress')[1]);
    fireEvent.click(screen.getByLabelText('Require all required'));
    fireEvent.change(screen.getByLabelText('gate-1 allocation 1 strategy name'), {
      target: { value: 'risk-on-sleeve' }
    });
    fireEvent.change(screen.getByLabelText('gate-1 allocation 1 strategy version'), {
      target: { value: '3' }
    });
    fireEvent.change(screen.getByLabelText('gate-1 allocation 1 weight'), {
      target: { value: '0.65' }
    });
    fireEvent.click(screen.getByRole('button', { name: /save strategy/i }));

    await waitFor(() => {
      expect(strategyApi.saveStrategy).toHaveBeenCalledWith(
        expect.objectContaining({
          config: expect.objectContaining({
            regimeGates: {
              'gate-1': {
                when: {
                  requiredRegimes: ['trending_up'],
                  blockedRegimes: ['liquidity_stress'],
                  requireAllRequired: true,
                  honorModelHalt: true,
                  blockWhenUnclassified: true
                },
                allocations: [
                  {
                    strategyRef: {
                      name: 'risk-on-sleeve',
                      version: 3
                    },
                    weight: 0.65
                  }
                ]
              }
            }
          })
        })
      );
    });
  });

  it('prompts before closing a dirty editor and honors a rejected discard', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);

    renderWithProviders(<StrategyConfigPage />);

    expect(await screen.findByText(/no strategies found/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /create strategy/i })[0]);

    fireEvent.change(screen.getByRole('textbox', { name: /^strategy name$/i }), {
      target: { value: 'new-draft' }
    });

    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(
      await screen.findByRole('heading', { name: /discard draft changes/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }));
    expect(screen.getByRole('heading', { name: /new strategy/i })).toBeInTheDocument();
  });
});
