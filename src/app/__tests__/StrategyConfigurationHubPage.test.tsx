import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';

import { StrategyConfigurationHubPage } from '@/features/configurations/StrategyConfigurationHubPage';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';

vi.mock('@/features/universes/UniverseConfigPage', () => ({
  UniverseConfigPage: () => <div data-testid="universe-tab-body">Universe configuration body</div>
}));

vi.mock('@/features/rankings/RankingConfigPage', () => ({
  RankingConfigPage: () => <div data-testid="ranking-tab-body">Ranking configuration body</div>
}));

vi.mock('@/services/rebalancePolicyApi', () => ({
  rebalancePolicyApi: {
    listRebalancePolicies: vi.fn(),
    getRebalancePolicyDetail: vi.fn(),
    saveRebalancePolicy: vi.fn(),
    archiveRebalancePolicy: vi.fn()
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

describe('StrategyConfigurationHubPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it('updates the visible configuration panel when the URL-backed tab changes', async () => {
    const user = userEvent.setup();

    renderHub();

    expect(screen.getByTestId('universe-tab-body')).toBeInTheDocument();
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

  it('renders existing rebalance policy controls and revision metadata', async () => {
    renderHub('/strategy-configurations?tab=rebalance-policy');

    expect(
      await screen.findByRole('heading', { name: /rebalance policy editor/i })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText(/trade delay bars/i)).toHaveValue(1);
    });
    expect(screen.getByLabelText(/drift threshold bps/i)).toHaveValue(100);
    expect(screen.getByLabelText(/max turnover ratio/i)).toHaveValue(0.25);
    expect(screen.getByLabelText(/min trade notional/i)).toHaveValue(5000);
    expect(screen.getByLabelText(/cash buffer %/i)).toHaveValue(2.5);
    expect(screen.getByLabelText(/max turnover %/i)).toHaveValue(25);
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
    const minTradeNotional = await screen.findByLabelText(/min trade notional/i);
    fireEvent.change(minTradeNotional, { target: { value: '7500' } });

    const cashBuffer = screen.getByLabelText(/cash buffer %/i);
    fireEvent.change(cashBuffer, { target: { value: '3' } });

    const maxTurnoverPct = screen.getByLabelText(/max turnover %/i);
    fireEvent.change(maxTurnoverPct, { target: { value: '30' } });

    await user.click(screen.getByRole('checkbox', { name: /close removed positions/i }));
    const saveButton = screen.getByRole('button', { name: /save rebalance policy/i });
    await user.click(saveButton);
    expect(saveButton).toBeDisabled();

    await waitFor(() => {
      expect(rebalancePolicyApi.saveRebalancePolicy).toHaveBeenCalledWith({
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
      });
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
    const cashBuffer = await screen.findByLabelText(/cash buffer %/i);
    fireEvent.change(cashBuffer, { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: /save rebalance policy/i }));

    await waitFor(() => {
      expect(rebalancePolicyApi.saveRebalancePolicy).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to save rebalance policy: Cash buffer percent must be between 0 and less than 100.'
      );
    });
  });
});
