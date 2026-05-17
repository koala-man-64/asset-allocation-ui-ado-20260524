import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, SlidersHorizontal, X } from 'lucide-react';

import { CandlestickChart } from '@/app/components/CandlestickChart';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/components/ui/popover';
import { Slider } from '@/app/components/ui/slider';
import { DataService } from '@/services/DataService';
import type { MarketData } from '@/types/data';
import type {
  CachedGoldDomainData,
  ChartOverlaySeries,
  GoldDomain,
  GoldSeriesConfig,
  PanePlacement
} from '@/features/stocks/stockChartTypes';
import {
  GOLD_DOMAIN_OPTIONS,
  alignSeriesToDates,
  buildDefaultWindowRange,
  buildGoldSeriesPoints,
  clampWindowRange,
  createSeriesId,
  formatChartDateLabel,
  formatDomainLabel,
  formatFieldLabel,
  inferGoldDomainDiscovery,
  nextAxisForPaneMove,
  normalizeChartDate,
  sliceByWindow
} from '@/features/stocks/stockChartUtils';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const controlClass =
  'h-8 w-full rounded-sm border border-input bg-input-background px-2 py-1 text-xs font-medium outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring/35';

const SERIES_COLORS = [
  'var(--terminal-cyan)',
  'var(--mcm-mustard)',
  'var(--terminal-green)',
  '#f97316',
  '#38bdf8',
  '#f472b6'
] as const;

function createEmptyDomainCacheState(): Record<GoldDomain, CachedGoldDomainData> {
  return GOLD_DOMAIN_OPTIONS.reduce(
    (next, option) => ({
      ...next,
      [option.value]: {
        dateKey: null,
        numericColumns: [],
        sampleRows: [],
        fullRows: [],
        discoveryStatus: 'idle',
        fullStatus: 'idle',
        error: null
      }
    }),
    {} as Record<GoldDomain, CachedGoldDomainData>
  );
}

function findSeriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

interface StockChartWorkspaceProps {
  ticker: string;
  stats: MarketData[];
}

export function StockChartWorkspace({ ticker, stats }: StockChartWorkspaceProps) {
  const [windowRange, setWindowRange] = useState(() => buildDefaultWindowRange(stats.length));
  const [activeSeries, setActiveSeries] = useState<GoldSeriesConfig[]>([]);
  const [domainCache, setDomainCache] = useState<Record<GoldDomain, CachedGoldDomainData>>(
    createEmptyDomainCacheState
  );
  const [isAddPopoverOpen, setIsAddPopoverOpen] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<GoldDomain>('market');
  const [selectedColumn, setSelectedColumn] = useState('');
  const [seriesActionError, setSeriesActionError] = useState<string | null>(null);

  const normalizedDates = useMemo(
    () => stats.map((point) => normalizeChartDate(point.date) ?? point.date),
    [stats]
  );

  useEffect(() => {
    setWindowRange(buildDefaultWindowRange(stats.length));
    setActiveSeries([]);
    setDomainCache(createEmptyDomainCacheState());
    setSelectedDomain('market');
    setSelectedColumn('');
    setSeriesActionError(null);
    setIsAddPopoverOpen(false);
  }, [ticker, stats]);

  const selectedDomainState = domainCache[selectedDomain];

  const overlaySeries = useMemo<ChartOverlaySeries[]>(() => {
    return activeSeries
      .map((series) => {
        const domainState = domainCache[series.domain];
        if (domainState.fullStatus !== 'ready' || !domainState.dateKey) {
          return null;
        }

        const rawPoints = buildGoldSeriesPoints(
          domainState.fullRows,
          domainState.dateKey,
          series.column
        );

        return {
          ...series,
          points: sliceByWindow(alignSeriesToDates(normalizedDates, rawPoints), windowRange)
        };
      })
      .filter((series): series is ChartOverlaySeries => series !== null);
  }, [activeSeries, domainCache, normalizedDates, windowRange]);

  const visibleStats = useMemo(() => sliceByWindow(stats, windowRange), [stats, windowRange]);
  const visibleStartDate = normalizedDates[windowRange.startIndex] ?? '';
  const visibleEndDate = normalizedDates[windowRange.endIndex] ?? '';
  const sliderMax = Math.max(1, stats.length - 1);

  const addSeriesDisabled =
    selectedDomainState.discoveryStatus !== 'ready' ||
    !selectedDomainState.numericColumns.length ||
    !selectedColumn;

  const loadDomainDiscovery = useCallback(async (domain: GoldDomain): Promise<CachedGoldDomainData> => {
    const existing = domainCache[domain];
    if (existing.discoveryStatus === 'ready') {
      return existing;
    }
    if (existing.discoveryStatus === 'loading') {
      return existing;
    }

    setDomainCache((current) => ({
      ...current,
      [domain]: {
        ...current[domain],
        discoveryStatus: 'loading',
        error: null
      }
    }));

    try {
      const sampleRows = await DataService.getGenericData('gold', domain, ticker, 200, {
        sortByDate: 'desc'
      });
      const discovery = inferGoldDomainDiscovery(sampleRows);
      const nextState: CachedGoldDomainData = {
        ...existing,
        sampleRows,
        dateKey: discovery.dateKey,
        numericColumns: discovery.numericColumns,
        discoveryStatus: 'ready',
        error: null
      };

      setDomainCache((current) => ({
        ...current,
        [domain]: {
          ...current[domain],
          ...nextState
        }
      }));

      if (domain === selectedDomain && discovery.numericColumns.length > 0) {
        setSelectedColumn((current) =>
          current && discovery.numericColumns.includes(current)
            ? current
            : discovery.numericColumns[0]
        );
      }

      return nextState;
    } catch (error) {
      const message = formatSystemStatusText(error);
      const nextState: CachedGoldDomainData = {
        ...existing,
        discoveryStatus: 'error',
        error: message
      };
      setDomainCache((current) => ({
        ...current,
        [domain]: {
          ...current[domain],
          ...nextState
        }
      }));
      throw error;
    }
  }, [domainCache, selectedDomain, ticker]);

  useEffect(() => {
    if (!isAddPopoverOpen) {
      return;
    }

    if (selectedDomainState.discoveryStatus === 'idle') {
      void loadDomainDiscovery(selectedDomain).catch(() => {});
      return;
    }

    if (
      selectedDomainState.discoveryStatus === 'ready' &&
      (!selectedColumn || !selectedDomainState.numericColumns.includes(selectedColumn))
    ) {
      setSelectedColumn(selectedDomainState.numericColumns[0] ?? '');
    }
  }, [
    isAddPopoverOpen,
    loadDomainDiscovery,
    selectedColumn,
    selectedDomain,
    selectedDomainState.discoveryStatus,
    selectedDomainState.numericColumns
  ]);

  async function loadFullDomainRows(domain: GoldDomain): Promise<CachedGoldDomainData> {
    const existing = domainCache[domain];
    if (existing.fullStatus === 'ready') {
      return existing;
    }
    if (existing.fullStatus === 'loading') {
      return existing;
    }

    const discoveryState =
      existing.discoveryStatus === 'ready' ? existing : await loadDomainDiscovery(domain);

    setDomainCache((current) => ({
      ...current,
      [domain]: {
        ...current[domain],
        fullStatus: 'loading',
        error: null
      }
    }));

    try {
      const fullRows = await DataService.getGenericData('gold', domain, ticker, undefined, {
        sortByDate: 'asc'
      });

      const nextState: CachedGoldDomainData = {
        ...discoveryState,
        fullRows,
        fullStatus: 'ready',
        error: null
      };

      setDomainCache((current) => ({
        ...current,
        [domain]: {
          ...current[domain],
          ...nextState
        }
      }));

      return nextState;
    } catch (error) {
      const message = formatSystemStatusText(error);
      const nextState: CachedGoldDomainData = {
        ...discoveryState,
        fullStatus: 'error',
        error: message
      };
      setDomainCache((current) => ({
        ...current,
        [domain]: {
          ...current[domain],
          ...nextState
        }
      }));
      throw error;
    }
  }

  function setWindowFromSlider(values: number[]) {
    if (values.length < 2) {
      return;
    }

    setWindowRange(
      clampWindowRange(
        {
          startIndex: values[0] ?? 0,
          endIndex: values[1] ?? 0
        },
        stats.length
      )
    );
  }

  function setWindowFromDate(position: 'start' | 'end', date: string) {
    const index = normalizedDates.findIndex((value) => value === date);
    if (index < 0) {
      return;
    }

    setWindowRange((current) => {
      const nextRange =
        position === 'start'
          ? {
              startIndex: index,
              endIndex: current.endIndex
            }
          : {
              startIndex: current.startIndex,
              endIndex: index
            };
      return clampWindowRange(nextRange, stats.length);
    });
  }

  async function handleAddSeries() {
    setSeriesActionError(null);

    if (!selectedColumn) {
      setSeriesActionError('Choose a gold column before adding a series.');
      return;
    }

    const id = createSeriesId(selectedDomain, selectedColumn);
    if (activeSeries.some((series) => series.id === id)) {
      setSeriesActionError('That gold series is already plotted.');
      return;
    }

    try {
      const domainState = await loadFullDomainRows(selectedDomain);
      if (!domainState.dateKey) {
        setSeriesActionError('This gold dataset does not expose a stable date field.');
        return;
      }

      const rawPoints = buildGoldSeriesPoints(
        domainState.fullRows,
        domainState.dateKey,
        selectedColumn
      );
      const alignedPoints = alignSeriesToDates(normalizedDates, rawPoints);
      if (!alignedPoints.some((point) => point.value !== null)) {
        setSeriesActionError(
          'The selected series does not overlap the current silver market history.'
        );
        return;
      }

      setActiveSeries((current) => [
        ...current,
        {
          id,
          domain: selectedDomain,
          column: selectedColumn,
          label: `${formatDomainLabel(selectedDomain)} · ${formatFieldLabel(selectedColumn)}`,
          color: findSeriesColor(current.length),
          pane: 'below',
          axis: 'primary'
        }
      ]);
      setIsAddPopoverOpen(false);
    } catch (error) {
      setSeriesActionError(formatSystemStatusText(error));
    }
  }

  function updateSeriesPlacement(id: string, nextPane: PanePlacement) {
    setActiveSeries((current) =>
      current.map((series) =>
        series.id === id
          ? {
              ...series,
              pane: nextPane,
              axis: nextAxisForPaneMove(series.pane, nextPane, series.axis)
            }
          : series
      )
    );
  }

  function updateSeriesAxis(id: string, nextAxis: 'primary' | 'secondary') {
    setActiveSeries((current) =>
      current.map((series) => (series.id === id ? { ...series, axis: nextAxis } : series))
    );
  }

  function removeSeries(id: string) {
    setActiveSeries((current) => current.filter((series) => series.id !== id));
  }

  return (
    <section
      className="space-y-4"
      aria-label="Chart workspace"
      data-testid="chart-workspace-primary"
    >
      <div className="rounded-md border border-border/35 bg-background/60 p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="page-kicker">Chart Workspace</div>
              <div className="mt-1 max-w-3xl text-sm text-muted-foreground">
                Slice the loaded silver tape, then layer ticker-scoped gold signals onto the price
                pane or shared indicator panes without leaving the quote dossier.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono tracking-[0.14em]">
                {visibleStats.length} visible bars
              </Badge>
              <Badge variant="outline" className="font-mono tracking-[0.14em]">
                {overlaySeries.length} gold series
              </Badge>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
            <div className="min-w-0 space-y-4">
              <CandlestickChart data={visibleStats} overlaySeries={overlaySeries} height={560} />

              <div className="rounded-md border border-border/35 bg-[#09111f]/80 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-mcm-teal" />
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Visible Window
                    </div>
                  </div>

                  <Popover open={isAddPopoverOpen} onOpenChange={setIsAddPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button type="button" size="sm">
                        <Plus className="h-4 w-4" />
                        Add Gold Series
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      className="w-[22rem] max-w-[calc(100vw-2rem)] space-y-4"
                    >
                      <div>
                        <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          Gold Series Builder
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Choose a ticker-scoped gold dataset and numeric field to plot.
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="gold-series-domain">Gold Domain</Label>
                        <select
                          id="gold-series-domain"
                          value={selectedDomain}
                          onChange={(event) => {
                            setSelectedDomain(event.target.value as GoldDomain);
                            setSelectedColumn('');
                            setSeriesActionError(null);
                          }}
                          className={controlClass}
                        >
                          {GOLD_DOMAIN_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="gold-series-column">Numeric Column</Label>
                        <select
                          id="gold-series-column"
                          value={selectedColumn}
                          onChange={(event) => setSelectedColumn(event.target.value)}
                          className={controlClass}
                          disabled={selectedDomainState.discoveryStatus !== 'ready'}
                        >
                          <option value="">
                            {selectedDomainState.discoveryStatus === 'loading'
                              ? 'Loading columns...'
                              : 'Select a field'}
                          </option>
                          {selectedDomainState.numericColumns.map((column) => (
                            <option key={column} value={column}>
                              {formatFieldLabel(column)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedDomainState.discoveryStatus === 'loading' ? (
                        <PageLoader
                          text="Scanning gold fields..."
                          variant="inline"
                          className="min-h-[7rem]"
                        />
                      ) : null}

                      {selectedDomainState.discoveryStatus === 'error' ? (
                        <StatePanel
                          tone="error"
                          title="Gold Discovery Failed"
                          message={
                            selectedDomainState.error ?? 'Unable to inspect the selected domain.'
                          }
                        />
                      ) : null}

                      {selectedDomainState.discoveryStatus === 'ready' &&
                      selectedDomainState.numericColumns.length === 0 ? (
                        <StatePanel
                          tone="warning"
                          title="No Plottable Fields"
                          message="This gold dataset does not expose a stable date field plus numeric columns for charting."
                        />
                      ) : null}

                      {seriesActionError ? (
                        <StatePanel
                          tone="warning"
                          title="Series Not Added"
                          message={seriesActionError}
                        />
                      ) : null}

                      <Button
                        type="button"
                        onClick={() => void handleAddSeries()}
                        disabled={addSeriesDisabled}
                      >
                        <Plus className="h-4 w-4" />
                        Plot Series
                      </Button>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="mt-4 space-y-4">
                  <Slider
                    aria-label="Visible date range"
                    thumbLabel="Visible date range"
                    min={0}
                    max={sliderMax}
                    step={1}
                    value={[windowRange.startIndex, windowRange.endIndex]}
                    onValueChange={setWindowFromSlider}
                  />

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="chart-range-start">Start Date</Label>
                      <Input
                        id="chart-range-start"
                        type="date"
                        value={visibleStartDate}
                        onChange={(event) => setWindowFromDate('start', event.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="chart-range-end">End Date</Label>
                      <Input
                        id="chart-range-end"
                        type="date"
                        value={visibleEndDate}
                        onChange={(event) => setWindowFromDate('end', event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-muted-foreground">
                    <span>
                      {formatChartDateLabel(visibleStartDate)} to{' '}
                      {formatChartDateLabel(visibleEndDate)}
                    </span>
                    <span>|</span>
                    <span>{stats.length} loaded bars</span>
                  </div>
                </div>
              </div>

              {activeSeries.length ? (
                <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                  {activeSeries.map((series) => (
                    <div
                      key={series.id}
                      className="rounded-md border border-border/35 bg-background/65 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: series.color }}
                            />
                            <div className="truncate text-sm font-semibold">{series.label}</div>
                          </div>
                          <div className="mt-1 text-[11px] font-mono uppercase tracking-[0.16em] text-muted-foreground">
                            {series.domain}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${series.label}`}
                          onClick={() => removeSeries(series.id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor={`series-pane-${series.id}`}>Pane</Label>
                          <select
                            id={`series-pane-${series.id}`}
                            aria-label={`Pane for ${series.label}`}
                            value={series.pane}
                            onChange={(event) =>
                              updateSeriesPlacement(series.id, event.target.value as PanePlacement)
                            }
                            className={controlClass}
                          >
                            <option value="same">Same Plot</option>
                            <option value="above">Above</option>
                            <option value="below">Below</option>
                          </select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={`series-axis-${series.id}`}>Y Axis</Label>
                          <select
                            id={`series-axis-${series.id}`}
                            aria-label={`Y axis for ${series.label}`}
                            value={series.axis}
                            onChange={(event) =>
                              updateSeriesAxis(
                                series.id,
                                event.target.value as 'primary' | 'secondary'
                              )
                            }
                            className={controlClass}
                          >
                            <option value="primary">Primary</option>
                            <option value="secondary">Secondary</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 border border-border/35 bg-background/55 p-3 text-sm text-muted-foreground xl:grid-cols-3">
              <div className="page-kicker">Overlay Rules</div>
              <p>
                Gold series align only on exact dates from the loaded silver history; gaps stay
                visible.
              </p>
              <p>Same-pane overlays default to the secondary axis so price stays readable.</p>
              <p>
                Separate panes are shared across ticker-scoped gold market, finance, earnings, and
                target fields.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
