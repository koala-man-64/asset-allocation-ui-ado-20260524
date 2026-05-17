import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Loader2,
  Search,
  Table as TableIcon,
  TrendingUp
} from 'lucide-react';

import { PageHero } from '@/app/components/common/PageHero';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { buildStockDetailPath } from '@/features/stocks/stockRoutes';
import { StockChartWorkspace } from '@/features/stocks/StockChartWorkspace';
import { DataService } from '@/services/DataService';
import type { FinanceData, MarketData } from '@/types/data';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return `$${value.toFixed(2)}`;
}

function formatSignedPriceChange(value: number): string {
  const absoluteValue = Math.abs(value).toFixed(2);
  return `${value >= 0 ? '+' : '-'}$${absoluteValue}`;
}

function formatSignedPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function formatVolume(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return value.toLocaleString();
}

function formatDate(value: string | null | undefined): string {
  if (!value) {
    return '--';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString();
}

export function StockDetailPage() {
  const { ticker: paramTicker } = useParams();
  const navigate = useNavigate();

  const [ticker, setTicker] = useState(paramTicker || '');
  const [stats, setStats] = useState<MarketData[]>([]);
  const [finance, setFinance] = useState<FinanceData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const loadData = useCallback(async (symbol: string) => {
    if (!symbol) {
      setStats([]);
      setFinance([]);
      setError(null);
      setWarning(null);
      return;
    }

    setLoading(true);
    setError(null);
    setWarning(null);
    setStats([]);
    setFinance([]);

    try {
      const [marketResult, financeResult] = await Promise.allSettled([
        DataService.getMarketData(symbol, 'silver'),
        DataService.getFinanceData(symbol, 'summary', 'silver')
      ]);

      if (marketResult.status === 'fulfilled') {
        setStats(marketResult.value);
      } else {
        console.warn('Market data failed', marketResult.reason);
      }

      if (financeResult.status === 'fulfilled') {
        setFinance(financeResult.value);
      } else {
        console.warn('Finance data failed', financeResult.reason);
      }

      if (marketResult.status === 'rejected' && financeResult.status === 'rejected') {
        setError('Could not retrieve data for this symbol.');
      } else if (marketResult.status === 'rejected') {
        setWarning('Price history is unavailable. Fundamental records remain visible below.');
      } else if (financeResult.status === 'rejected') {
        setWarning('Fundamental data is unavailable. Quote and chart data are still live.');
      }
    } catch (nextError) {
      setError(formatSystemStatusText(nextError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!paramTicker) {
      setTicker('');
      setStats([]);
      setFinance([]);
      setError(null);
      setWarning(null);
      return;
    }

    setTicker(paramTicker);
    void loadData(paramTicker);
  }, [loadData, paramTicker]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ticker.trim()) {
      return;
    }

    navigate(buildStockDetailPath(ticker));
  };

  const latestPrice = stats.length > 0 ? stats[stats.length - 1] : null;
  const previousPrice = stats.length > 1 ? stats[stats.length - 2] : null;
  const priceChange = latestPrice && previousPrice ? latestPrice.close - previousPrice.close : 0;
  const percentChange =
    latestPrice && previousPrice && previousPrice.close
      ? (priceChange / previousPrice.close) * 100
      : 0;
  const quoteToneClass =
    priceChange >= 0
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-rose-600 dark:text-rose-400';
  const financeRows = useMemo(
    () =>
      finance.flatMap((row, rowIndex) =>
        Object.entries(row)
          .filter(([key]) => key !== 'symbol' && key !== 'date' && key !== 'sub_domain')
          .map(([key, value]) => ({
            id: `${rowIndex}-${key}`,
            key,
            value: String(value)
          }))
      ),
    [finance]
  );

  return (
    <div className="page-shell">
      <PageHero
        kicker="Market Intelligence"
        title={
          <span className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-mcm-teal" />
            {paramTicker ? `${paramTicker.toUpperCase()} Detail` : 'Stock Detail'}
          </span>
        }
        subtitle="Keep symbol lookup, quote readout, chart context, and fundamentals on the same operations desk instead of a separate terminal-style surface."
        actions={
          <form
            onSubmit={handleSearch}
            className="flex w-full flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="relative min-w-0 flex-1 sm:min-w-[18rem]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Symbol"
                placeholder="ENTER SYMBOL (e.g. SPY)"
                value={ticker}
                onChange={(event) => setTicker(event.target.value)}
                className="h-10 pl-9 font-mono uppercase"
              />
            </div>
            <Button type="submit" disabled={loading} className="h-10 min-w-[7rem]">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'LOAD'}
            </Button>
          </form>
        }
        metrics={[
          {
            label: 'Last Close',
            value: latestPrice
              ? formatPrice(latestPrice.close)
              : paramTicker
                ? 'Awaiting tape'
                : 'No symbol',
            detail: latestPrice
              ? `Date ${formatDate(latestPrice.date)}`
              : 'Load a symbol to populate quote data.'
          },
          {
            label: 'Day Change',
            value: latestPrice && previousPrice ? formatSignedPercent(percentChange) : '--',
            detail:
              latestPrice && previousPrice
                ? formatSignedPriceChange(priceChange)
                : 'Requires at least two market observations.'
          },
          {
            label: 'Fundamentals',
            value: String(financeRows.length),
            detail: financeRows.length
              ? 'Visible summary fields returned by the finance endpoint.'
              : 'No finance fields are currently available.'
          }
        ]}
      />

      {error ? (
        <StatePanel
          tone="error"
          title="Stock Detail Unavailable"
          message={
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              {error}
            </span>
          }
        />
      ) : null}

      {warning ? (
        <div
          role="status"
          className="rounded-2xl border border-mcm-mustard/35 bg-mcm-mustard/10 px-4 py-3 text-sm text-mcm-walnut"
        >
          {warning}
        </div>
      ) : null}

      {loading ? <PageLoader text="Loading Live Market Data..." className="h-[60vh]" /> : null}

      {!loading && stats.length > 0 ? (
        <section className="mcm-panel overflow-hidden" data-testid="stock-chart-workbench">
          <div className="border-b border-border/40 px-4 py-4 sm:px-5">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
              <div className="min-w-0">
                <div className="page-kicker">Price Action</div>
                <h2 className="text-lg">Quote Dossier</h2>
                <p className="mt-1 max-w-4xl text-sm text-muted-foreground">
                  Chart-first silver market tape with visible-window controls, exact-date gold
                  overlays, and compact quote context.
                </p>
              </div>

              <div className="grid min-w-0 gap-2 text-sm sm:grid-cols-3 lg:min-w-[34rem]">
                <div className="border border-border/45 bg-background/55 px-3 py-2">
                  <div className="page-kicker">Last Close</div>
                  <div className="mt-1 font-display text-2xl">
                    {formatPrice(latestPrice?.close)}
                  </div>
                </div>
                <div className="border border-border/45 bg-background/55 px-3 py-2">
                  <div className="page-kicker">Day Change</div>
                  <div className={`mt-1 font-mono text-sm ${quoteToneClass}`}>
                    {latestPrice && previousPrice
                      ? `${formatSignedPriceChange(priceChange)} (${formatSignedPercent(percentChange)})`
                      : '--'}
                  </div>
                </div>
                <div className="border border-border/45 bg-background/55 px-3 py-2">
                  <div className="page-kicker">Session</div>
                  <div className="mt-1 font-mono text-sm">{formatDate(latestPrice?.date)}</div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="font-mono text-[11px] uppercase tracking-[0.18em]"
              >
                {stats.length} data points
              </Badge>
              <Badge
                variant="outline"
                className="font-mono text-[11px] uppercase tracking-[0.18em]"
              >
                Silver market data
              </Badge>
              <Badge
                variant="outline"
                className="font-mono text-[11px] uppercase tracking-[0.18em]"
              >
                {financeRows.length} fundamental fields
              </Badge>
            </div>
          </div>

          <div className="grid min-w-0 gap-0 2xl:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 p-3 sm:p-5">
              <StockChartWorkspace ticker={paramTicker?.toUpperCase() ?? ''} stats={stats} />
            </div>

            <aside
              className="border-t border-border/40 p-4 2xl:border-l 2xl:border-t-0"
              aria-labelledby="quote-detail-heading"
              data-testid="quote-context-rail"
            >
              <div className="flex items-center gap-2">
                <TableIcon className="h-4 w-4 text-mcm-olive" />
                <div>
                  <div className="page-kicker">Quote Detail</div>
                  <h2 id="quote-detail-heading" className="text-base">
                    Quote Detail
                  </h2>
                </div>
              </div>

              <div className="mt-4 grid gap-3 text-sm md:grid-cols-2 2xl:grid-cols-1">
                <div className="flex items-center justify-between gap-4 border-b border-border/35 pb-2">
                  <span className="text-muted-foreground">Open</span>
                  <span className="font-mono">{formatPrice(latestPrice?.open)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-border/35 pb-2">
                  <span className="text-muted-foreground">High</span>
                  <span className="font-mono">{formatPrice(latestPrice?.high)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-border/35 pb-2">
                  <span className="text-muted-foreground">Low</span>
                  <span className="font-mono">{formatPrice(latestPrice?.low)}</span>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-border/35 pb-2">
                  <span className="text-muted-foreground">Volume</span>
                  <span className="font-mono">{formatVolume(latestPrice?.volume)}</span>
                </div>
              </div>
            </aside>
          </div>

          <section
            className="border-t border-border/40 px-4 py-4 sm:px-5"
            aria-labelledby="fundamental-data-heading"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-mcm-teal" />
                <div>
                  <div className="page-kicker">Secondary Data</div>
                  <h2 id="fundamental-data-heading" className="text-base">
                    Fundamental Data
                  </h2>
                </div>
              </div>
              <Badge
                variant="outline"
                className="font-mono text-[11px] uppercase tracking-[0.18em]"
              >
                {financeRows.length ? `${financeRows.length} fields` : 'Unavailable'}
              </Badge>
            </div>

            <div className="max-h-[18rem] overflow-auto">
              {financeRows.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Field</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {financeRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {row.key}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{row.value}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="py-8 text-center font-mono text-xs text-muted-foreground">
                  NO FUNDAMENTAL DATA AVAILABLE
                </div>
              )}
            </div>
          </section>
        </section>
      ) : null}

      {!loading && !error && stats.length === 0 && financeRows.length > 0 ? (
        <section className="mcm-panel p-5">
          <StatePanel
            tone="warning"
            title="Price History Unavailable"
            message="Fundamental records loaded successfully, but market candles are not currently available for this symbol."
          />
        </section>
      ) : null}

      {!loading && stats.length === 0 && financeRows.length === 0 && !error ? (
        <section className="mcm-panel flex h-64 flex-col items-center justify-center border-2 border-dashed border-border/50 bg-muted/20">
          <TrendingUp className="mb-4 h-12 w-12 text-dim" />
          <p className="font-medium text-muted-foreground">
            Enter a symbol to view live market data
          </p>
        </section>
      ) : null}
    </div>
  );
}
