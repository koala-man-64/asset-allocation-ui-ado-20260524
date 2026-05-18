import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import type { TradeMetricFeedResponse } from '@asset-allocation/contracts';

import { formatTradeMetricValue, GlobalMetricsFooter } from './GlobalMetricsFooter';
import { ApiError } from '@/services/apiService';
import { tradeMetricsApi } from '@/services/tradeMetricsApi';

vi.mock('@/services/tradeMetricsApi', () => ({
  tradeMetricsApi: {
    getGlobal: vi.fn()
  },
  tradeMetricsKeys: {
    all: () => ['trade-metrics'] as const,
    global: () => ['trade-metrics', 'global'] as const
  }
}));

const mockedGetGlobal = vi.mocked(tradeMetricsApi.getGlobal);

function feed(overrides: Partial<TradeMetricFeedResponse> = {}): TradeMetricFeedResponse {
  return {
    scope: 'global',
    generatedAt: '2026-05-15T15:00:00Z',
    coverage: {
      accountCount: 2,
      includedAccountCount: 2,
      environments: ['paper', 'live'],
      currencies: ['USD'],
      mixedEnvironment: true,
      mixedCurrency: false
    },
    metrics: [
      {
        metricId: 'open_positions',
        label: 'Open Positions',
        value: 2,
        valueType: 'count',
        status: 'available',
        asOf: '2026-05-15T15:00:00Z',
        segments: [
          {
            segmentId: 'paper',
            environment: 'paper',
            accountCount: 1,
            value: 1,
            status: 'available'
          },
          {
            segmentId: 'live',
            environment: 'live',
            accountCount: 1,
            value: 1,
            status: 'available'
          }
        ],
        warnings: []
      },
      {
        metricId: 'buying_power',
        label: 'Buying Power',
        value: 350_000,
        valueType: 'currency',
        currency: 'USD',
        status: 'available',
        asOf: '2026-05-15T15:00:00Z',
        segments: [
          {
            segmentId: 'paper',
            environment: 'paper',
            accountCount: 1,
            value: 200_000,
            status: 'available',
            currency: 'USD'
          },
          {
            segmentId: 'live',
            environment: 'live',
            accountCount: 1,
            value: 150_000,
            status: 'available',
            currency: 'USD'
          }
        ],
        warnings: []
      },
      {
        metricId: 'total_pnl',
        label: 'Total P/L',
        value: 4_260,
        valueType: 'currency',
        currency: 'USD',
        status: 'available',
        asOf: '2026-05-15T15:00:00Z',
        segments: [],
        warnings: []
      }
    ],
    warnings: ['Global metrics cover multiple execution environments.'],
    ...overrides
  };
}

function renderFooter(enabled: boolean) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0
      }
    }
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  return render(<GlobalMetricsFooter enabled={enabled} />, { wrapper: Wrapper });
}

describe('GlobalMetricsFooter', () => {
  afterEach(() => {
    mockedGetGlobal.mockReset();
  });

  it('does not fetch before the protected session is accepted', () => {
    renderFooter(false);

    expect(screen.getByText('Global metrics pending session')).toBeInTheDocument();
    expect(mockedGetGlobal).not.toHaveBeenCalled();
  });

  it('renders available feed metrics in backend order', async () => {
    mockedGetGlobal.mockResolvedValue(feed());

    renderFooter(true);

    expect(await screen.findByText('Open Positions 2')).toBeInTheDocument();
    expect(screen.getByText('Buying Power $350,000')).toBeInTheDocument();
    expect(screen.getByText('Total P/L $4,260')).toBeInTheDocument();
    expect(screen.getByText('Mixed environment')).toBeInTheDocument();

    const accountsChip = screen.getByText('Accounts').closest('.status-chip');
    expect(accountsChip).toHaveAttribute('title', expect.stringContaining('Global metrics generated'));
    expect(accountsChip).toHaveAttribute(
      'title',
      expect.stringContaining('Feed coverage: 2 of 2 accounts.')
    );

    const openPositionsChip = screen.getByText('Open Positions 2').closest('.status-chip');
    expect(openPositionsChip).toHaveAttribute('title', expect.stringContaining('Generated:'));
    expect(openPositionsChip).toHaveAttribute('title', expect.stringContaining('As of:'));
    expect(openPositionsChip).toHaveAttribute(
      'title',
      expect.stringContaining('Segments: Paper (1 account): 1; Live (1 account): 1')
    );
  });

  it('filters the feed by selected account environments without inventing missing segmented totals', async () => {
    const user = userEvent.setup();
    mockedGetGlobal.mockResolvedValue(feed());

    renderFooter(true);

    expect(await screen.findByText('Open Positions 2')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /live/i }));

    expect(screen.getByText('Open Positions 1')).toBeInTheDocument();
    expect(screen.getByText('Buying Power $200,000')).toBeInTheDocument();
    expect(screen.getByText('Total P/L Unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Mixed environment')).not.toBeInTheDocument();

    const filteredPositionChip = screen.getByText('Open Positions 1').closest('.status-chip');
    expect(filteredPositionChip).toHaveAttribute('title', expect.stringContaining('Scope: Paper'));
    expect(filteredPositionChip).toHaveAttribute(
      'title',
      expect.stringContaining('Segments: Paper (1 account): 1')
    );

    const totalPnlChip = screen.getByText('Total P/L Unavailable').closest('.status-chip');
    expect(totalPnlChip).toHaveAttribute('title', expect.stringContaining('Status: Unavailable'));
    expect(totalPnlChip).toHaveAttribute(
      'title',
      expect.stringContaining('Warnings: Selected environment filter is not available for this metric.')
    );
  });

  it('renders partial and mixed-currency states truthfully', async () => {
    mockedGetGlobal.mockResolvedValue(
      feed({
        coverage: {
          accountCount: 2,
          includedAccountCount: 2,
          environments: ['paper', 'live'],
          currencies: ['EUR', 'USD'],
          mixedEnvironment: true,
          mixedCurrency: true
        },
        metrics: [
          {
            metricId: 'buying_power',
            label: 'Buying Power',
            value: null,
            valueType: 'currency',
            currency: null,
            status: 'partial',
            asOf: '2026-05-15T15:00:00Z',
            segments: [
              {
                segmentId: 'paper',
                environment: 'paper',
                accountCount: 1,
                value: 200_000,
                status: 'available',
                currency: 'USD'
              }
            ],
            warnings: ['Buying Power spans multiple account currencies.']
          }
        ],
        warnings: ['Global currency totals are unavailable.']
      })
    );

    renderFooter(true);

    expect(await screen.findByText('Buying Power Partial')).toBeInTheDocument();
    expect(screen.getByText('Mixed currency')).toBeInTheDocument();

    const buyingPowerChip = screen.getByText('Buying Power Partial').closest('.status-chip');
    expect(buyingPowerChip).toHaveAttribute('title', expect.stringContaining('Status: Partial'));
    expect(buyingPowerChip).toHaveAttribute(
      'title',
      expect.stringContaining('Segments: Paper (1 account): $200,000')
    );
    expect(buyingPowerChip).toHaveAttribute(
      'title',
      expect.stringContaining('Warnings: Buying Power spans multiple account currencies.')
    );
  });

  it('classifies service errors without stale synthetic metric values', async () => {
    mockedGetGlobal.mockRejectedValue(new ApiError(503, '503 Service Unavailable'));

    renderFooter(true);

    expect(await screen.findByText('Global metrics service degraded')).toBeInTheDocument();
    expect(screen.queryByText(/Buying Power/)).not.toBeInTheDocument();
  });

  it.each([
    [401, 'Global metrics auth required'],
    [403, 'Global metrics access denied'],
    [404, 'Global metrics endpoint missing']
  ])('classifies API status %s failures', async (status, label) => {
    mockedGetGlobal.mockRejectedValue(new ApiError(status, `HTTP ${status}`));

    renderFooter(true);

    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.queryByText(/Buying Power/)).not.toBeInTheDocument();
  });

  it('classifies network failures', async () => {
    mockedGetGlobal.mockRejectedValue(new TypeError('Failed to fetch'));

    renderFooter(true);

    expect(await screen.findByText('Global metrics network unavailable')).toBeInTheDocument();
    expect(screen.queryByText(/Buying Power/)).not.toBeInTheDocument();
  });

  it('formats unavailable metric values without coercing null to zero', () => {
    expect(
      formatTradeMetricValue({
        metricId: 'day_pnl',
        label: 'Daily P/L',
        value: null,
        valueType: 'currency',
        currency: 'USD',
        status: 'unavailable',
        asOf: null,
        segments: [],
        warnings: []
      })
    ).toBe('Unavailable');
  });
});
