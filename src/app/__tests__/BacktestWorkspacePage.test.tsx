import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BacktestWorkspacePage } from '@/features/backtests/BacktestWorkspacePage';
import { renderWithProviders } from '@/test/utils';

const strategyDetail = vi.hoisted(() => ({
  name: 'quality-trend',
  type: 'configured',
  description: 'Quality trend preset',
  config: {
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
    riskProfileName: 'balanced-profile',
    riskProfileVersion: 2,
    exitRuleSetName: 'standard-exits',
    exitRuleSetVersion: 3,
    rebalance: 'monthly',
    longOnly: true,
    topN: 25,
    lookbackWindow: 63,
    holdingPeriod: 21,
    costModel: 'default',
    intrabarConflictPolicy: 'stop_first',
    positionPolicy: {
      targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 0.05 },
      maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 0.1 },
      maxOpenPositions: 20,
      allowedAssetClasses: ['equity'],
      requireOrderConfirmation: true
    },
    strategyRiskPolicy: {
      enabled: true,
      scope: 'strategy',
      reentry: { cooldownBars: 1, requireApproval: true },
      exposureLimits: {
        maxGrossExposurePct: 1,
        drawdownBlockPct: 0.18
      }
    },
    exits: [
      {
        id: 'lifecycle-stop',
        type: 'stop_loss_fixed',
        priority: 1,
        minHoldBars: 3,
        thresholdPct: 0.08
      }
    ]
  }
}));

const mocks = vi.hoisted(() => ({
  validateRun: vi.fn(),
  runBacktest: vi.fn(),
  compareRuns: vi.fn(),
  runList: {
    response: { runs: [], limit: 250, offset: 0 },
    runs: [
      {
        run_id: 'run-1',
        run_name: 'Desk Run',
        status: 'completed',
        submitted_at: '2026-03-03T14:30:00Z',
        start_date: '2026-03-01',
        end_date: '2026-03-08',
        strategy_name: 'quality-trend',
        strategy_version: 4,
        bar_size: '5m',
        results_ready_at: '2026-03-08T12:00:00Z',
        results_schema_version: 4
      }
    ],
    loading: false,
    error: undefined,
    refresh: vi.fn()
  },
  detail: {
    data: {
      run: {
        run_id: 'run-1',
        run_name: 'Desk Run',
        status: 'completed',
        submitted_at: '2026-03-03T14:30:00Z',
        start_date: '2026-03-01',
        end_date: '2026-03-08',
        strategy_name: 'quality-trend',
        strategy_version: 4,
        bar_size: '5m',
        results_ready_at: '2026-03-08T12:00:00Z',
        results_schema_version: 4,
        pins: {
          strategyName: 'quality-trend',
          strategyVersion: 4,
          universeName: 'liquid-large-cap',
          universeVersion: 3,
          rankingSchemaName: 'quality-rank',
          rankingSchemaVersion: 7,
          riskPolicyName: 'balanced-risk',
          riskPolicyVersion: 2,
          exitPolicyName: 'standard-exits',
          exitPolicyVersion: 3,
          rebalancePolicyName: 'monthly-last',
          rebalancePolicyVersion: 4
        }
      },
      effectiveConfig: {},
      owner: 'pm@example.com',
      executionSettings: {
        benchmarkSymbol: 'SPY',
        executionModel: 'simple_bps',
        commissionBps: 1,
        slippageBps: 2
      },
      validation: { verdict: 'pass', checks: [], blockedReasons: [], warnings: [] },
      provenance: {
        quality: 'complete',
        source: 'gold',
        dataSnapshotId: 'snap-1',
        quarantined: false,
        warnings: []
      },
      warnings: []
    },
    loading: false,
    error: undefined
  },
  summary: {
    data: {
      run_id: 'run-1',
      total_return: 0.12,
      gross_total_return: 0.125,
      max_drawdown: -0.04,
      sharpe_ratio: 1.8,
      sortino_ratio: 2.2,
      calmar_ratio: 3.1,
      cost_drag_bps: 5,
      total_transaction_cost: 500,
      avg_gross_exposure: 0.92,
      avg_net_exposure: 0.88,
      hit_rate: 0.6,
      winning_positions: 6,
      closed_positions: 10,
      payoff_ratio: 1.4,
      expectancy_pnl: 120,
      profit_factor: 1.8,
      benchmarkAttribution: {
        benchmarkSymbol: 'SPY',
        attributionMethod: 'simple_total_return',
        dataQualityStatus: 'complete',
        strategyTotalReturn: 0.12,
        benchmarkTotalReturn: 0.09,
        excessTotalReturn: 0.03,
        strategyAnnualizedReturn: 0.5,
        benchmarkAnnualizedReturn: 0.4,
        excessAnnualizedReturn: 0.1,
        startTs: '2026-03-03T14:30:00Z',
        endTs: '2026-03-03T14:40:00Z',
        observationCount: 12
      },
      metadata: {
        results_schema_version: 4,
        bar_size: '5m',
        periods_per_year: 19656,
        strategy_scope: 'long_only'
      }
    },
    loading: false,
    error: undefined
  },
  emptyQuery: { data: undefined, loading: false, error: undefined },
  liveStatus: { data: undefined, loading: false, error: undefined },
  replay: {
    data: {
      runId: 'run-1',
      events: [
        {
          eventId: 'run-1:0',
          sequence: 0,
          timestamp: '2026-03-03T14:30:00Z',
          eventType: 'fill_assumption',
          symbol: 'MSFT',
          source: 'simulated',
          summary: 'Buy 10 MSFT @ 100',
          beforePositions: [],
          afterPositions: [],
          transactionCost: 1.5,
          afterCash: 98998.5,
          evidence: { derivedFrom: 'core.backtest_trades' },
          warnings: []
        }
      ],
      total: 1,
      limit: 500,
      offset: 0,
      warnings: ['Replay events are simulated.']
    },
    loading: false,
    error: undefined
  },
  attribution: {
    data: {
      runId: 'run-1',
      grossToNet: { grossReturn: 0.125, netReturn: 0.12, costDragBps: 5 },
      slices: [],
      concentration: [],
      warnings: []
    },
    loading: false,
    error: undefined
  },
  exitRuleAttribution: {
    data: {
      runId: 'run-1',
      exitPolicyName: 'standard-exits',
      exitPolicyVersion: 3,
      exitPolicyConfigHash: 'sha256:exit',
      rules: [
        {
          ruleId: 'lifecycle-stop',
          ruleType: 'stop_loss_fixed',
          description: 'Fixed stop.',
          visualKey: 'stop_loss_fixed',
          priority: 0,
          closedPositionCount: 4,
          realizedPnl: -1200,
          averageRealizedReturn: -0.03,
          winRate: 0.25,
          averageHoldingPeriodBars: 12,
          totalTransactionCost: 45
        }
      ],
      unattributedExitCount: 1,
      missingRuleIds: ['legacy-stop']
    },
    loading: false,
    error: undefined
  }
}));

type MockEventSourceListener = (event: MessageEvent<string>) => void;

const mockEventSources: MockEventSource[] = [];

class MockEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;

  readonly url: string;
  readonly withCredentials = false;
  readyState = MockEventSource.OPEN;
  onerror: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onopen: ((event: Event) => void) | null = null;
  close = vi.fn(() => {
    this.readyState = MockEventSource.CLOSED;
  });

  private readonly listeners = new Map<string, MockEventSourceListener[]>();

  constructor(url: string | URL) {
    this.url = String(url);
    mockEventSources.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (typeof listener !== 'function') return;
    this.listeners.set(type, [
      ...(this.listeners.get(type) ?? []),
      listener as MockEventSourceListener
    ]);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const listeners = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      listeners.filter((candidate) => candidate !== listener)
    );
  }

  dispatchEvent(event: Event): boolean {
    const listeners = this.listeners.get(event.type) ?? [];
    listeners.forEach((listener) => listener(event as MessageEvent<string>));
    return true;
  }

  emit(type: string, payload: unknown) {
    const event = new MessageEvent<string>(type, { data: JSON.stringify(payload) });
    this.dispatchEvent(event);
    if (type === 'message') {
      this.onmessage?.(event);
    }
  }

  fail() {
    this.onerror?.(new Event('error'));
  }
}

vi.mock('@/services/backtestApi', () => ({
  backtestApi: {
    validateRun: mocks.validateRun,
    runBacktest: mocks.runBacktest,
    compareRuns: mocks.compareRuns
  }
}));

vi.mock('@/services/backtestHooks', () => ({
  backtestKeys: {
    all: ['backtest'],
    status: (runId: string) => ['backtest', 'runs', runId, 'status']
  },
  useRunList: () => mocks.runList,
  useRunDetail: () => mocks.detail,
  useRunStatus: () => mocks.liveStatus,
  useRunSummary: () => mocks.summary,
  useTimeseries: () => mocks.emptyQuery,
  useRolling: () => mocks.emptyQuery,
  useTrades: () => mocks.emptyQuery,
  useClosedPositions: () => mocks.emptyQuery,
  useReplayTimeline: () => mocks.replay,
  useAttributionExposure: () => mocks.attribution,
  useExitRuleAttribution: () => mocks.exitRuleAttribution
}));

vi.mock('@/services/strategyApi', () => ({
  strategyApi: {
    listStrategies: vi.fn(async () => [
      { name: 'quality-trend', type: 'configured', description: 'Quality trend preset' }
    ]),
    getStrategyDetail: vi.fn(async () => strategyDetail)
  }
}));

vi.mock('@/services/universeApi', () => ({
  universeApi: {
    getUniverseConfigDetail: vi.fn(async () => ({
      name: 'liquid-large-cap',
      version: 3,
      config: {
        source: 'gold_symbols',
        root: {
          kind: 'group',
          operator: 'and',
          clauses: [{ kind: 'condition', field: 'market_cap', operator: 'gte', value: 1000000000 }]
        }
      }
    })),
    getUniverseConfigRevision: vi.fn(async () => ({
      name: 'liquid-large-cap',
      version: 3,
      config: {
        source: 'gold_symbols',
        root: { kind: 'group', operator: 'and', clauses: [] }
      }
    }))
  }
}));

vi.mock('@/services/rankingApi', () => ({
  rankingApi: {
    listRankingSchemas: vi.fn(async () => [
      { name: 'quality-rank', version: 7, description: 'Quality score' }
    ]),
    getRankingSchemaDetail: vi.fn(async () => ({
      rankingSchema: { name: 'quality-rank', version: 7 },
      activeRevision: {
        name: 'quality-rank',
        version: 7,
        config: {
          groups: [
            {
              name: 'quality',
              weight: 1,
              factors: [{ name: 'roe', weight: 0.6, direction: 'desc' }]
            }
          ]
        }
      },
      revisions: []
    })),
    getRankingSchemaRevision: vi.fn(async () => ({
      name: 'quality-rank',
      version: 7,
      config: {
        groups: [
          {
            name: 'quality',
            weight: 1,
            factors: [{ name: 'roe', weight: 0.6, direction: 'desc' }]
          }
        ]
      }
    }))
  }
}));

vi.mock('@/services/riskPolicyApi', () => ({
  riskPolicyApi: {
    getRiskPolicyDetail: vi.fn(async () => ({
      policy: { name: 'balanced-risk', version: 2 },
      activeRevision: { config: { policy: { enabled: true, scope: 'strategy' } } },
      revisions: []
    })),
    getRiskPolicyRevision: vi.fn(async () => ({
      name: 'balanced-risk',
      version: 2,
      config: { policy: { enabled: true, scope: 'strategy' } }
    }))
  }
}));

vi.mock('@/services/strategyRiskProfileApi', () => ({
  strategyRiskProfileApi: {
    getStrategyRiskProfileDetail: vi.fn(async () => ({
      name: 'balanced-profile',
      version: 2,
      presetClass: 'balanced',
      config: strategyDetail.config
    }))
  }
}));

vi.mock('@/services/rebalancePolicyApi', () => ({
  rebalancePolicyApi: {
    getRebalancePolicyDetail: vi.fn(async () => ({
      policy: { name: 'monthly-last', version: 4 },
      activeRevision: { config: { frequency: 'monthly', anchor: 'close' } },
      revisions: []
    })),
    getRebalancePolicyRevision: vi.fn(async () => ({
      name: 'monthly-last',
      version: 4,
      config: { frequency: 'monthly', anchor: 'close' }
    }))
  }
}));

vi.mock('@/services/exitRuleSetApi', () => ({
  exitRuleSetApi: {
    getExitRuleSetDetail: vi.fn(async () => ({
      ruleSet: { name: 'standard-exits', version: 3 },
      activeRevision: { config: { rules: strategyDetail.config.exits } },
      revisions: []
    })),
    getExitRuleSetRevision: vi.fn(async () => ({
      name: 'standard-exits',
      version: 3,
      config: { rules: strategyDetail.config.exits }
    }))
  }
}));

describe('BacktestWorkspacePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEventSources.length = 0;
    vi.stubGlobal('EventSource', MockEventSource);
    mocks.validateRun.mockResolvedValue({
      verdict: 'pass',
      checks: [],
      blockedReasons: [],
      warnings: []
    });
    mocks.runBacktest.mockResolvedValue({
      run: {
        run_id: 'run-2',
        run_name: 'New Run',
        status: 'queued',
        submitted_at: '2026-03-03T14:30:00Z',
        strategy_name: 'quality-trend',
        bar_size: '5m'
      },
      created: true,
      reusedInflight: false,
      streamUrl: '/api/backtests/run-2/events'
    });
    mocks.compareRuns.mockResolvedValue({
      asOf: '2026-03-08T12:10:00Z',
      alignment: 'aligned',
      baselineRunId: 'run-1',
      runs: [
        mocks.runList.runs[0],
        {
          ...mocks.runList.runs[0],
          run_id: 'run-2',
          run_name: 'Challenger Run'
        }
      ],
      metrics: [
        {
          metric: 'benchmark_total_return',
          label: 'Benchmark return',
          unit: 'ratio',
          values: { 'run-1': 0.09, 'run-2': 0.09 },
          winnerRunId: null,
          notes: 'Informational benchmark metric; no winner selected.'
        },
        {
          metric: 'benchmark_excess_total_return',
          label: 'Excess return',
          unit: 'ratio',
          values: { 'run-1': 0.03, 'run-2': 0.04 },
          winnerRunId: 'run-2',
          notes: ''
        }
      ],
      alignmentWarnings: [],
      blockedReasons: []
    });
    window.history.pushState({}, 'Backtests', '/backtests?strategy=quality-trend');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to strategy configuration with preset context visible', async () => {
    renderWithProviders(<BacktestWorkspacePage />);

    expect(await screen.findByText('Backtesting Workspace')).toBeInTheDocument();
    expect(await screen.findByText('Strategy execution shape')).toBeInTheDocument();
    expect(screen.getAllByText(/Preset/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Top N')).toHaveValue('25');
  });

  it('tracks strategy config edits and can reset to preset', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    const topN = await screen.findByLabelText('Top N');
    await user.clear(topN);
    await user.type(topN, '15');

    expect(screen.getAllByText(/Modified/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Reset/ }));
    await waitFor(() => expect(screen.getByLabelText('Top N')).toHaveValue('25'));
  });

  it('opens historical backtests and shows selected run evidence', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    await user.click(await screen.findByRole('tab', { name: /Historical Backtests/ }));

    expect(screen.getAllByText('Desk Run').length).toBeGreaterThan(0);
    expect(screen.getByText('12.0%')).toBeInTheDocument();
    expect(screen.getByText('provenance complete')).toBeInTheDocument();
    expect(screen.getByText('standard-exits')).toBeInTheDocument();
    expect(screen.getByText('Benchmark Return')).toBeInTheDocument();
    expect(screen.getByText('9.0%')).toBeInTheDocument();
    expect(screen.getByText('Excess Return')).toBeInTheDocument();
    expect(screen.getByText('3.0%')).toBeInTheDocument();
  });

  it('renders comparison metric values and benchmark notes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    await user.click(await screen.findByRole('tab', { name: /Historical Backtests/ }));
    await user.click(await screen.findByRole('tab', { name: /Diagnostics/ }));
    await user.type(await screen.findByLabelText('Challenger run'), 'run-2');
    await user.click(screen.getByRole('button', { name: /Compare/ }));

    expect(await screen.findByText('Benchmark return')).toBeInTheDocument();
    expect(screen.getAllByText('9.0%').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText('Informational benchmark metric; no winner selected.')
    ).toBeInTheDocument();
    expect(screen.getAllByText('Challenger Run').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('4.0%')).toBeInTheDocument();
    expect(screen.getByText('Winner run-2')).toBeInTheDocument();
  });

  it('submits a pristine preset run by strategy reference and switches to live tab', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    await screen.findByLabelText('Top N');
    fireEvent.change(screen.getByLabelText('Start'), {
      target: { value: '2026-03-03T14:30' }
    });
    fireEvent.change(screen.getByLabelText('End'), {
      target: { value: '2026-03-03T14:35' }
    });

    await user.click(screen.getAllByRole('button', { name: /Run/ }).at(-1)!);

    await waitFor(() => expect(mocks.runBacktest).toHaveBeenCalledTimes(1));
    expect(mocks.runBacktest.mock.calls[0][0]).toMatchObject({
      strategyRef: { strategyName: 'quality-trend' },
      barSize: '5m',
      executionSettings: { executionModel: 'simple_bps' }
    });
    expect(mocks.runBacktest.mock.calls[0][0].strategyConfig).toBeUndefined();
    expect(await screen.findByText('Run event stream')).toBeInTheDocument();
  });

  it('opens the backtest event stream and renders terminal run updates', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    await screen.findByLabelText('Top N');
    fireEvent.change(screen.getByLabelText('Start'), {
      target: { value: '2026-03-03T14:30' }
    });
    fireEvent.change(screen.getByLabelText('End'), {
      target: { value: '2026-03-03T14:35' }
    });

    await user.click(screen.getAllByRole('button', { name: /Run/ }).at(-1)!);

    await waitFor(() => expect(mockEventSources).toHaveLength(1));
    expect(mockEventSources[0].url).toBe('/api/backtests/run-2/events');

    act(() => {
      mockEventSources[0].emit('status', {
        event: 'status',
        run: {
          run_id: 'run-2',
          run_name: 'New Run',
          status: 'running',
          submitted_at: '2026-03-03T14:30:00Z',
          strategy_name: 'quality-trend',
          bar_size: '5m'
        }
      });
    });

    expect(
      await screen.findByText('Status event received with status running.')
    ).toBeInTheDocument();

    act(() => {
      mockEventSources[0].emit('completed', {
        event: 'completed',
        run: {
          run_id: 'run-2',
          run_name: 'New Run',
          status: 'completed',
          submitted_at: '2026-03-03T14:30:00Z',
          strategy_name: 'quality-trend',
          bar_size: '5m',
          results_ready_at: '2026-03-03T14:40:00Z'
        },
        links: {
          summaryUrl: '/api/backtests/run-2/summary',
          metricsTimeseriesUrl: '/api/backtests/run-2/metrics/timeseries',
          metricsRollingUrl: '/api/backtests/run-2/metrics/rolling',
          tradesUrl: '/api/backtests/run-2/trades',
          closedPositionsUrl: '/api/backtests/run-2/closed-positions'
        }
      });
    });

    expect(
      await screen.findByText('Completed event received with status completed.')
    ).toBeInTheDocument();
    expect(mockEventSources[0].close).toHaveBeenCalled();
  });

  it('opens diagnostics in historical detail and shows exit-rule attribution', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    await user.click(await screen.findByRole('tab', { name: /Historical Backtests/ }));
    await user.click(screen.getByRole('tab', { name: 'Diagnostics' }));

    await waitFor(() => {
      expect(screen.getByText('Exit Rule Attribution')).toBeInTheDocument();
      expect(screen.getByText('lifecycle-stop')).toBeInTheDocument();
      expect(screen.getByText(/legacy-stop/)).toBeInTheDocument();
    });
  });
});
