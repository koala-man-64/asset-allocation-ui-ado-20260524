import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MarketSignalsPage } from '@/features/market-signals/MarketSignalsPage';
import {
  MarketSignalsService,
  type SignalActivityScreenResponse
} from '@/services/MarketSignalsService';
import { renderWithProviders } from '@/test/utils';

vi.mock('@/services/MarketSignalsService', async () => {
  const actual = await vi.importActual<typeof import('@/services/MarketSignalsService')>(
    '@/services/MarketSignalsService'
  );
  return {
    ...actual,
    MarketSignalsService: {
      getActivity: vi.fn()
    }
  };
});

const activityPayload = {
  plots: [
    {
      source: 'congressional_trading',
      label: 'Congressional Trading',
      size_unit: 'usd_midpoint_proxy',
      quality_flags: [],
      points: [
        {
          source: 'congressional_trading',
          activity_date: '2026-04-18',
          date_basis: 'filed_at',
          activity_count: 1,
          size_value: 8000.5,
          size_unit: 'usd_midpoint_proxy',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 1,
          sell_count: 0,
          mention_count: 0,
          quality_flags: ['amount_range_midpoint_proxy']
        }
      ]
    },
    {
      source: 'insider_trading',
      label: 'Insider Trading',
      size_unit: 'usd_notional_proxy',
      quality_flags: [],
      points: [
        {
          source: 'insider_trading',
          activity_date: '2026-04-18',
          date_basis: 'as_of_date',
          activity_count: 2,
          size_value: 50000,
          size_unit: 'usd_notional_proxy',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 2,
          sell_count: 0,
          mention_count: 0,
          notional_proxy_usd: 50000,
          quality_flags: ['notional_proxy']
        }
      ]
    },
    {
      source: 'wall_street_bets',
      label: 'WallStreetBets',
      size_unit: 'mentions',
      quality_flags: [],
      points: [
        {
          source: 'wall_street_bets',
          activity_date: '2026-04-19',
          date_basis: 'event_time',
          activity_count: 12,
          size_value: 12,
          size_unit: 'mentions',
          active_symbol_count: 1,
          mapped_symbol_count: 1,
          missing_symbol_count: 0,
          buy_count: 0,
          sell_count: 0,
          mention_count: 12,
          quality_flags: ['mentions_not_dollars']
        }
      ]
    }
  ],
  events: [
    {
      event_id: 'congress-1',
      source: 'congressional_trading',
      activity_date: '2026-04-18',
      date_basis: 'filed_at',
      symbol: 'AAPL',
      issuer_name: 'Apple Inc.',
      activity_type: 'purchase',
      activity_label: 'Purchase',
      size_value: 8000.5,
      size_unit: 'usd_midpoint_proxy',
      amount_lower_usd: 1001,
      amount_upper_usd: 15000,
      mapping_status: 'mapped',
      quality_flags: ['amount_range_midpoint_proxy']
    },
    {
      event_id: 'wsb-1',
      source: 'wall_street_bets',
      activity_date: '2026-04-19',
      date_basis: 'event_time',
      symbol: 'TSLA',
      activity_type: 'mention',
      activity_label: '12 mentions',
      size_value: 12,
      size_unit: 'mentions',
      mapping_status: 'mapped',
      quality_flags: ['mentions_not_dollars']
    }
  ],
  freshness: [],
  data_quality: [
    {
      source: 'congressional_trading',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: ['quiver_congress_holdings_daily'],
      quality_flags: []
    },
    {
      source: 'insider_trading',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: [],
      quality_flags: []
    },
    {
      source: 'wall_street_bets',
      row_count: 1,
      mapped_symbol_count: 1,
      missing_symbol_count: 0,
      unmapped_symbol_count: 0,
      unavailable_metric_columns: [],
      excluded_tables: [],
      quality_flags: ['mentions_not_dollars']
    }
  ],
  total_events: 2,
  limit: 250,
  offset: 0
} satisfies SignalActivityScreenResponse;

describe('MarketSignalsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(MarketSignalsService.getActivity).mockResolvedValue(activityPayload);
  });

  it('renders three dot plot panels and the signal activity tape', async () => {
    renderWithProviders(<MarketSignalsPage />);

    expect(await screen.findByText('Market Signals')).toBeInTheDocument();
    expect(screen.getByTestId('market-signals-plot-congressional_trading')).toBeInTheDocument();
    expect(screen.getByTestId('market-signals-plot-insider_trading')).toBeInTheDocument();
    expect(screen.getByTestId('market-signals-plot-wall_street_bets')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('signal-activity-tape')).getByText('AAPL')
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('signal-activity-tape')).getByText('TSLA')
    ).toBeInTheDocument();
  });

  it('submits filters to the typed Market Signals API service', async () => {
    renderWithProviders(<MarketSignalsPage />);

    await screen.findByText('Signal Activity Tape');
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'wall_street_bets' } });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'TSLA' } });
    fireEvent.change(screen.getByLabelText('Min size'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(MarketSignalsService.getActivity).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sources: ['wall_street_bets'],
          query: 'TSLA',
          minimumSize: 10
        })
      );
    });
  });

  it('shows unavailable metric column states visibly', async () => {
    vi.mocked(MarketSignalsService.getActivity).mockResolvedValueOnce({
      ...activityPayload,
      plots: [
        activityPayload.plots[0],
        {
          source: 'insider_trading',
          label: 'Insider Trading',
          size_unit: 'unavailable',
          points: [],
          unavailable_reason: 'Missing daily metric columns: buy_count_1d.',
          quality_flags: ['missing_daily_measure', 'source_unavailable']
        },
        activityPayload.plots[2]
      ],
      data_quality: [
        activityPayload.data_quality[0],
        {
          source: 'insider_trading',
          row_count: 0,
          mapped_symbol_count: 0,
          missing_symbol_count: 0,
          unmapped_symbol_count: 0,
          unavailable_metric_columns: ['buy_count_1d'],
          excluded_tables: [],
          quality_flags: ['missing_daily_measure', 'source_unavailable']
        },
        activityPayload.data_quality[2]
      ]
    });

    renderWithProviders(<MarketSignalsPage />);

    expect(
      await screen.findByText('Missing daily metric columns: buy_count_1d.')
    ).toBeInTheDocument();
    expect(screen.getByText(/Insider: 0 rows missing buy_count_1d/)).toBeInTheDocument();
  });
});
