import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StockDetailPage } from '@/features/stocks/StockDetailPage';
import { DataService } from '@/services/DataService';

vi.mock('@/app/components/CandlestickChart', () => ({
  CandlestickChart: ({
    data,
    overlaySeries = []
  }: {
    data: Array<{ date: string }>;
    overlaySeries?: Array<{ id: string; label: string; pane: string; axis: string }>;
  }) => (
    <div
      data-testid="candlestick-chart"
      data-point-count={data.length}
      data-overlay-count={overlaySeries.length}
    >
      {overlaySeries.map((series) => (
        <div key={series.id}>
          {series.label}|{series.pane}|{series.axis}
        </div>
      ))}
    </div>
  )
}));

vi.mock('@/services/DataService', () => ({
  DataService: {
    getMarketData: vi.fn(),
    getFinanceData: vi.fn(),
    getGenericData: vi.fn()
  }
}));

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0
      }
    }
  });
}

function LocationProbe() {
  const location = useLocation();

  return <div data-testid="location-probe">{location.pathname}</div>;
}

function renderStockDetail(initialEntry = '/stock-detail/AAPL') {
  const queryClient = createTestQueryClient();

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/stock-detail/:ticker?"
            element={
              <>
                <StockDetailPage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('StockDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(DataService.getMarketData).mockResolvedValue([
      {
        date: '2026-04-17',
        open: 178,
        high: 181,
        low: 177,
        close: 180,
        volume: 1200000
      },
      {
        date: '2026-04-18',
        open: 180,
        high: 183,
        low: 179,
        close: 182,
        volume: 1300000
      }
    ]);
    vi.mocked(DataService.getFinanceData).mockResolvedValue([
      {
        date: '2026-04-18',
        symbol: 'AAPL',
        sub_domain: 'summary',
        marketCap: 3000000000000
      }
    ]);
    vi.mocked(DataService.getGenericData).mockImplementation(async (_layer, domain, ticker, limit) => {
      const rows =
        domain === 'market'
          ? [
              { date: '2026-04-17', ticker, ema_20: 178.4, zscore_20: 0.14 },
              { date: '2026-04-18', ticker, ema_20: 180.8, zscore_20: 0.42 }
            ]
          : [];

      if (limit === 200) {
        return rows;
      }

      return rows;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads market and finance data from the URL ticker', async () => {
    renderStockDetail('/stock-detail/AAPL');

    expect(await screen.findByRole('heading', { name: /AAPL Detail/i })).toBeInTheDocument();
    expect(await screen.findByTestId('candlestick-chart')).toBeInTheDocument();
    expect(DataService.getMarketData).toHaveBeenCalledWith('AAPL', 'silver');
    expect(DataService.getFinanceData).toHaveBeenCalledWith('AAPL', 'summary', 'silver');
  });

  it('navigates through the search form', async () => {
    const user = userEvent.setup();

    renderStockDetail('/stock-detail');

    const searchInput = screen.getByRole('textbox');
    await user.type(searchInput, 'MSFT');
    await user.click(screen.getByRole('button', { name: 'LOAD' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/stock-detail/MSFT');
    });
    await waitFor(() => {
      expect(DataService.getMarketData).toHaveBeenCalledWith('MSFT', 'silver');
    });
  });

  it('keeps the quote view available when finance data fails', async () => {
    vi.mocked(DataService.getFinanceData).mockRejectedValueOnce(new Error('Finance unavailable'));

    renderStockDetail('/stock-detail/AAPL');

    expect(await screen.findByRole('heading', { name: /AAPL Detail/i })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Quote Detail' })).toBeInTheDocument();
    expect(await screen.findByText('NO FUNDAMENTAL DATA AVAILABLE')).toBeInTheDocument();
  });

  it('shows the empty state when no symbol is selected', async () => {
    renderStockDetail('/stock-detail');

    expect(screen.getByText('Enter a symbol to view live market data')).toBeInTheDocument();
  });

  it('shows an error state when both data sources fail', async () => {
    vi.mocked(DataService.getMarketData).mockRejectedValueOnce(new Error('Market unavailable'));
    vi.mocked(DataService.getFinanceData).mockRejectedValueOnce(new Error('Finance unavailable'));

    renderStockDetail('/stock-detail/BAD');

    expect(await screen.findByText('Could not retrieve data for this symbol.')).toBeInTheDocument();
  });

  it('synchronizes the visible window with date input changes', async () => {
    renderStockDetail('/stock-detail/AAPL');

    const chart = await screen.findByTestId('candlestick-chart');
    expect(chart).toHaveAttribute('data-point-count', '2');

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '2026-04-18' } });

    await waitFor(() => {
      expect(screen.getByTestId('candlestick-chart')).toHaveAttribute('data-point-count', '1');
    });
  });

  it('adds a gold series and renders it in the default lower pane', async () => {
    const user = userEvent.setup();

    renderStockDetail('/stock-detail/AAPL');

    expect(await screen.findByTestId('candlestick-chart')).toHaveAttribute('data-overlay-count', '0');

    await user.click(screen.getByRole('button', { name: /add gold series/i }));
    await user.selectOptions(screen.getByLabelText('Numeric Column'), 'ema_20');
    await user.click(screen.getByRole('button', { name: /plot series/i }));

    await waitFor(() => {
      expect(screen.getByTestId('candlestick-chart')).toHaveAttribute('data-overlay-count', '1');
    });

    expect(screen.getByText('Gold Market · Ema 20|below|primary')).toBeInTheDocument();
  });

  it('lets the user move a gold series across panes and axes', async () => {
    const user = userEvent.setup();

    renderStockDetail('/stock-detail/AAPL');

    await screen.findByTestId('candlestick-chart');
    await user.click(screen.getByRole('button', { name: /add gold series/i }));
    await user.selectOptions(screen.getByLabelText('Numeric Column'), 'ema_20');
    await user.click(screen.getByRole('button', { name: /plot series/i }));

    const paneSelect = await screen.findByLabelText('Pane for Gold Market · Ema 20');
    await user.selectOptions(paneSelect, 'same');

    await waitFor(() => {
      expect(screen.getByText('Gold Market · Ema 20|same|secondary')).toBeInTheDocument();
    });

    const axisSelect = screen.getByLabelText('Y axis for Gold Market · Ema 20');
    await user.selectOptions(axisSelect, 'primary');

    await waitFor(() => {
      expect(screen.getByText('Gold Market · Ema 20|same|primary')).toBeInTheDocument();
    });

    await user.selectOptions(paneSelect, 'above');
    await waitFor(() => {
      expect(screen.getByText('Gold Market · Ema 20|above|primary')).toBeInTheDocument();
    });
  });

  it('shows a clear message when a gold dataset has no plottable columns', async () => {
    const user = userEvent.setup();

    vi.mocked(DataService.getGenericData).mockImplementation(async (_layer, domain, ticker, limit) => {
      if (domain === 'finance' && limit === 200) {
        return [
          { date: '2026-04-17', ticker, status: 'ok', sector: 'Technology' },
          { date: '2026-04-18', ticker, status: 'ok', sector: 'Technology' }
        ];
      }

      return [
        { date: '2026-04-17', ticker, ema_20: 178.4 },
        { date: '2026-04-18', ticker, ema_20: 180.8 }
      ];
    });

    renderStockDetail('/stock-detail/AAPL');

    await screen.findByTestId('candlestick-chart');
    await user.click(screen.getByRole('button', { name: /add gold series/i }));
    await user.selectOptions(screen.getByLabelText('Gold Domain'), 'finance');

    expect(await screen.findByText(/does not expose a stable date field plus numeric columns/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /plot series/i })).toBeDisabled();
  });
});
