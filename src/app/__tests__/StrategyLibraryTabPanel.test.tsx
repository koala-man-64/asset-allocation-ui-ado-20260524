import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';

import { StrategyLibraryTabPanel } from '@/features/configurations/components/StrategyLibraryTabPanel';
import { strategyApi } from '@/services/strategyApi';
import { renderWithProviders } from '@/test/utils';

vi.mock('@/services/strategyApi', () => ({
  strategyApi: {
    listStrategies: vi.fn(),
    getStrategyDetail: vi.fn(),
    deleteStrategy: vi.fn()
  }
}));

vi.mock('@/features/strategies/components/StrategyEditorWorkspace', () => ({
  StrategyEditorWorkspace: ({ mode, onCancel }: { mode: string; onCancel: () => void }) => (
    <div data-testid="strategy-editor-workspace">
      <div>{mode}</div>
      <button type="button" onClick={onCancel}>
        Close editor
      </button>
    </div>
  )
}));

vi.mock('@/features/strategies/components/StrategyDeleteDialog', () => ({
  StrategyDeleteDialog: ({
    open,
    strategyName,
    onConfirm,
    onOpenChange
  }: {
    open: boolean;
    strategyName: string | null;
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
  }) =>
    open ? (
      <div data-testid="strategy-delete-dialog">
        <div>{strategyName}</div>
        <button type="button" onClick={onConfirm}>
          Confirm delete
        </button>
        <button type="button" onClick={() => onOpenChange(false)}>
          Close delete
        </button>
      </div>
    ) : null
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

function buildStrategyDetail(name: string) {
  return {
    name,
    type: 'configured',
    description: `${name} desk note`,
    updated_at: '2026-04-18T14:30:00Z',
    output_table_name: `${name.replace(/[^a-z0-9]+/gi, '_')}_daily`,
    config: {
      componentRefs: {
        universe: { name: 'large-cap-quality', version: 1 },
        ranking: { name: 'quality-momentum', version: 1 },
        rebalance: { name: 'monthly_last_trading_day', version: 1 },
        riskPolicy: { name: 'balanced_long_only', version: 1 },
        exitPolicy: { name: 'standard-exits', version: 2 }
      },
      universeConfigName: 'large-cap-quality',
      universeConfigVersion: 1,
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 1,
      regimeSource: {
        modelName: 'default-regime',
        modelVersion: 1
      },
      riskPolicyName: 'balanced_long_only',
      riskPolicyVersion: 1,
      riskProfileName: 'balanced-sizing',
      riskProfileVersion: 2,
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
      rebalance: 'weekly',
      longOnly: true,
      topN: 25,
      lookbackWindow: 90,
      holdingPeriod: 30,
      costModel: 'default',
      riskPolicy: {
        enabled: true,
        scope: 'strategy',
        reentry: {
          cooldownBars: 0,
          requireApproval: false
        },
        strategyVolatilityTolerance: {
          metric: 'realized_vol_60d',
          maxPct: 22
        },
        vixSpikeHalt: {
          threshold: 32,
          streakBars: 2,
          cooldownBars: 2
        },
        exposureLimits: {
          drawdownReducePct: 8,
          drawdownBlockPct: 12
        }
      },
      intrabarConflictPolicy: 'stop_first',
      exits: []
    }
  };
}

describe('StrategyLibraryTabPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (strategyApi.listStrategies as Mock).mockResolvedValue([
      {
        name: 'quality-trend',
        type: 'configured',
        description: 'Quality trend desk note',
        updated_at: '2026-04-18T14:30:00Z'
      }
    ]);
    (strategyApi.getStrategyDetail as Mock).mockResolvedValue(buildStrategyDetail('quality-trend'));
    (strategyApi.deleteStrategy as Mock).mockResolvedValue({
      status: 'success',
      message: 'deleted'
    });
  });

  it('renders a loading state while the strategy library list is hydrating', () => {
    (strategyApi.listStrategies as Mock).mockReturnValue(new Promise(() => undefined));

    renderWithProviders(<StrategyLibraryTabPanel />);

    expect(screen.getByText(/loading strategies/i)).toBeInTheDocument();
  });

  it('renders the empty strategy library state when no saved strategies exist', async () => {
    (strategyApi.listStrategies as Mock).mockResolvedValue([]);

    renderWithProviders(<StrategyLibraryTabPanel />);

    expect(await screen.findByText(/no strategies found/i)).toBeInTheDocument();
    expect(
      screen.getByText(/select a strategy from the library or create a new one/i)
    ).toBeInTheDocument();
  });

  it('renders the strategy library error state when the list query fails', async () => {
    (strategyApi.listStrategies as Mock).mockRejectedValue(new Error('strategy list offline'));

    renderWithProviders(<StrategyLibraryTabPanel />);

    expect(await screen.findByText(/strategy list offline/i)).toBeInTheDocument();
  });

  it('shows pinned regime and position policy details for the selected strategy', async () => {
    renderWithProviders(<StrategyLibraryTabPanel />);

    expect(
      await screen.findByRole('heading', { name: 'Strategy Library Summary' })
    ).toBeInTheDocument();
    const strategyLibrary = await screen.findByRole('table', { name: /^strategy library$/i });
    expect(
      strategyLibrary.closest('[data-configuration-library-viewport="table"]')
    ).toHaveAttribute('data-visible-rows', '4');
    expect(strategyLibrary.querySelector('tr[data-state="selected"]')).toBeInTheDocument();
    expect(await screen.findByText('default-regime')).toBeInTheDocument();
    expect(await screen.findByText('balanced-sizing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Regime Source library' })).toHaveAttribute(
      'href',
      '/strategy-configurations?tab=regime'
    );
    expect(screen.getByRole('link', { name: 'Open Position Policy library' })).toHaveAttribute(
      'href',
      '/strategy-configurations?tab=position-policy'
    );
    expect(screen.getByText('ATR 14D % Of Close <= 12.0%')).toBeInTheDocument();
    expect(screen.getByText('Realized Vol 60D <= 22.0%')).toBeInTheDocument();
    expect(screen.getByText('Reduce 8.0% | Block 12.0%')).toBeInTheDocument();
    expect(screen.getByText('VIX 32 / 2 bars / 2 cooldown')).toBeInTheDocument();
  });

  it('shows help tooltips for strategy library filters, summary fields, and pinned revisions', async () => {
    const user = userEvent.setup();

    renderWithProviders(<StrategyLibraryTabPanel />);

    expect(
      await screen.findByRole('heading', { name: 'Strategy Library Summary' })
    ).toBeInTheDocument();
    expect(await screen.findByText('default-regime')).toBeInTheDocument();
    expect(await screen.findByText('balanced-sizing')).toBeInTheDocument();

    const helpLabels = [
      'Search strategies',
      'Sort strategies',
      'Selection',
      'Execution',
      'Output',
      'Universe',
      'Ranking',
      'Rebalance Policy',
      'Regime Source',
      'Risk Policy',
      'Position Policy',
      'Exit Rule Set'
    ];

    for (const label of helpLabels) {
      expect(screen.getByRole('button', { name: `${label} help` })).toBeInTheDocument();
    }

    await user.hover(screen.getByRole('button', { name: 'Search strategies help' }));
    expect(await screen.findAllByText(/Filters saved strategies by name/i)).not.toHaveLength(0);
  });

  it('opens the create strategy editor from the library table', async () => {
    const user = userEvent.setup();
    renderWithProviders(<StrategyLibraryTabPanel />);

    await user.click(await screen.findByRole('button', { name: 'Create Strategy' }));

    expect(screen.getByTestId('strategy-editor-workspace')).toHaveTextContent('create');
  });

  it('opens edit and duplicate flows from the summary panel actions', async () => {
    const user = userEvent.setup();
    renderWithProviders(<StrategyLibraryTabPanel />);

    await user.click(await screen.findByRole('button', { name: 'Edit Pins' }));
    expect(screen.getByTestId('strategy-editor-workspace')).toHaveTextContent('edit');

    await user.click(screen.getByRole('button', { name: 'Close editor' }));
    await waitFor(() => {
      expect(screen.queryByTestId('strategy-editor-workspace')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Duplicate As New' }));
    expect(screen.getByTestId('strategy-editor-workspace')).toHaveTextContent('duplicate');
  });

  it('opens the delete confirmation flow for the selected strategy', async () => {
    const user = userEvent.setup();
    renderWithProviders(<StrategyLibraryTabPanel />);

    await user.click(await screen.findByRole('button', { name: 'Delete Strategy' }));
    expect(screen.getByTestId('strategy-delete-dialog')).toHaveTextContent('quality-trend');

    await user.click(screen.getByRole('button', { name: 'Confirm delete' }));
    await waitFor(() => {
      expect(strategyApi.deleteStrategy).toHaveBeenCalledWith('quality-trend');
    });
  });
});
