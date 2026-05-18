import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BacktestWorkspacePage } from '@/features/backtests/BacktestWorkspacePage';
import { renderWithProviders } from '@/test/utils';

const mocks = vi.hoisted(() => ({
  refreshRuns: vi.fn(),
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

vi.mock('@/services/backtestApi', () => ({
  backtestApi: {
    validateRun: mocks.validateRun,
    runBacktest: mocks.runBacktest,
    compareRuns: mocks.compareRuns
  }
}));

vi.mock('@/services/backtestHooks', () => ({
  backtestKeys: { all: ['backtest'] },
  useRunList: () => mocks.runList,
  useRunDetail: () => mocks.detail,
  useRunSummary: () => mocks.summary,
  useTimeseries: () => mocks.emptyQuery,
  useRolling: () => mocks.emptyQuery,
  useTrades: () => mocks.emptyQuery,
  useClosedPositions: () => mocks.emptyQuery,
  useReplayTimeline: () => mocks.replay,
  useAttributionExposure: () => mocks.attribution,
  useExitRuleAttribution: () => mocks.exitRuleAttribution
}));

describe('BacktestWorkspacePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, 'Backtests', '/backtests?strategy=quality-trend');
  });

  it('defaults to run review with selected run evidence visible', async () => {
    renderWithProviders(<BacktestWorkspacePage />);

    expect(await screen.findByText('Backtesting Workspace')).toBeInTheDocument();
    expect(screen.getAllByText('Desk Run').length).toBeGreaterThan(0);
    expect(screen.getByText('12.0%')).toBeInTheDocument();
    expect(screen.getByText('provenance complete')).toBeInTheDocument();
    expect(screen.getByText('standard-exits')).toBeInTheDocument();
  });

  it('opens the replay tab and shows simulated replay evidence', async () => {
    renderWithProviders(<BacktestWorkspacePage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Replay' }));

    await waitFor(() => {
      expect(screen.getByText('Buy 10 MSFT @ 100')).toBeInTheDocument();
      expect(screen.getAllByText('simulated').length).toBeGreaterThan(0);
    });
  });

  it('opens diagnostics and shows exit-rule attribution', async () => {
    const user = userEvent.setup();
    renderWithProviders(<BacktestWorkspacePage />);

    expect((await screen.findAllByText('Desk Run')).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: 'Diagnostics' }));

    await waitFor(() => {
      expect(screen.getByText('Exit Rule Attribution')).toBeInTheDocument();
      expect(screen.getByText('lifecycle-stop')).toBeInTheDocument();
      expect(screen.getByText(/legacy-stop/)).toBeInTheDocument();
    });
  });
});
