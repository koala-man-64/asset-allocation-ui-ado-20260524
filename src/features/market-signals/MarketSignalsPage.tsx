import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Filter, RefreshCw, Search, X } from 'lucide-react';
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis
} from 'recharts';

import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  MARKET_SIGNAL_SOURCES,
  MarketSignalsService,
  type MarketSignalActivityType,
  type MarketSignalMappingStatus,
  type MarketSignalSource,
  type SignalActivityEvent,
  type SignalActivityPlot,
  type SignalActivityPlotPoint,
  type SignalActivityScreenResponse
} from '@/services/MarketSignalsService';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

import './MarketSignalsPage.css';

const DEFAULT_LIMIT = 250;

const SOURCE_META: Record<
  MarketSignalSource,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  congressional_trading: {
    label: 'Congressional Trading',
    shortLabel: 'Congress',
    color: '#38bdf8',
    description: 'Filing/disclosure activity sized by amount midpoint proxy'
  },
  insider_trading: {
    label: 'Insider Trading',
    shortLabel: 'Insider',
    color: '#34d399',
    description: 'Daily insider buy/sell activity sized by notional proxy'
  },
  wall_street_bets: {
    label: 'WallStreetBets',
    shortLabel: 'WSB',
    color: '#f59e0b',
    description: 'Daily mention intensity sized by mentions'
  }
};

const EMPTY_RESPONSE: SignalActivityScreenResponse = {
  plots: [],
  events: [],
  freshness: [],
  data_quality: [],
  total_events: 0,
  limit: DEFAULT_LIMIT,
  offset: 0
};

interface FilterState {
  fromDate: string;
  toDate: string;
  source: 'all' | MarketSignalSource;
  query: string;
  activityType: '' | MarketSignalActivityType;
  mappingStatus: '' | MarketSignalMappingStatus;
  minimumSize: string;
  minimumCount: string;
}

interface PlotSelection {
  source: MarketSignalSource;
  activityDate: string;
}

const INITIAL_FILTERS: FilterState = {
  fromDate: '',
  toDate: '',
  source: 'all',
  query: '',
  activityType: '',
  mappingStatus: '',
  minimumSize: '',
  minimumCount: ''
};

function formatError(error: unknown): string {
  if (error instanceof Error && error.message) {
    return formatSystemStatusText(error.message);
  }
  return 'Failed to load Market Signals activity.';
}

function formatDate(value?: string | null): string {
  if (!value) return '-';
  return value.slice(0, 10);
}

function formatNumber(value?: number | null, options: Intl.NumberFormatOptions = {}): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  return new Intl.NumberFormat('en-US', options).format(value);
}

function formatSize(value?: number | null, unit?: string): string {
  if (value === null || value === undefined || unit === 'unavailable') return '-';
  if (unit === 'usd_midpoint_proxy' || unit === 'usd_notional_proxy') {
    return formatNumber(value, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0
    });
  }
  return formatNumber(value, { maximumFractionDigits: 0 });
}

function formatQualityFlag(flag: string): string {
  return flag.replaceAll('_', ' ');
}

function buildSources(source: FilterState['source']): MarketSignalSource[] {
  return source === 'all' ? MARKET_SIGNAL_SOURCES : [source];
}

function buildChartRows(points: SignalActivityPlotPoint[]) {
  return points.map((point, index) => ({
    ...point,
    index,
    x: index + 1,
    y: point.activity_count,
    z: Math.max(20, point.size_value ?? point.activity_count ?? 1)
  }));
}

function CustomTooltip({
  active,
  payload
}: {
  active?: boolean;
  payload?: { payload: SignalActivityPlotPoint }[];
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="market-signals-tooltip">
      <strong>{formatDate(point.activity_date)}</strong>
      <span>{formatNumber(point.activity_count)} activity</span>
      <span>{formatSize(point.size_value, point.size_unit)}</span>
      {point.quality_flags.length ? (
        <small>{point.quality_flags.map(formatQualityFlag).join(', ')}</small>
      ) : null}
    </div>
  );
}

function DotPlotPanel({
  plot,
  selected,
  onSelect
}: {
  plot: SignalActivityPlot;
  selected: PlotSelection | null;
  onSelect: (point: SignalActivityPlotPoint) => void;
}) {
  const meta = SOURCE_META[plot.source];
  const rows = useMemo(() => buildChartRows(plot.points), [plot.points]);
  const isUnavailable = Boolean(
    plot.unavailable_reason || plot.quality_flags.includes('source_unavailable')
  );
  const isSelectedSource = selected?.source === plot.source;

  return (
    <section
      className="market-signals-plot-panel"
      data-selected={isSelectedSource ? 'true' : 'false'}
      data-testid={`market-signals-plot-${plot.source}`}
    >
      <div className="market-signals-plot-header">
        <div>
          <h2>{meta.label}</h2>
          <p>{meta.description}</p>
        </div>
        <Badge variant="outline">{plot.points.length}d</Badge>
      </div>
      {isUnavailable ? (
        <div className="market-signals-plot-state" role="status">
          <AlertTriangle size={16} />
          <span>{plot.unavailable_reason ?? 'Source unavailable.'}</span>
        </div>
      ) : rows.length ? (
        <div className="market-signals-chart-shell">
          <ResponsiveContainer width="100%" height={160} minWidth={240} minHeight={160}>
            <ScatterChart margin={{ top: 12, right: 8, bottom: 6, left: -18 }}>
              <CartesianGrid stroke="rgba(148, 163, 184, 0.18)" vertical={false} />
              <XAxis
                dataKey="x"
                tick={false}
                axisLine={false}
                tickLine={false}
                type="number"
                domain={[0, Math.max(rows.length + 1, 2)]}
              />
              <YAxis
                dataKey="y"
                axisLine={false}
                tickLine={false}
                width={34}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                type="number"
              />
              <ZAxis dataKey="z" range={[70, 420]} />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ stroke: meta.color, strokeDasharray: '3 3' }}
              />
              <Scatter
                data={rows}
                fill={meta.color}
                onClick={(point) => onSelect(point as SignalActivityPlotPoint)}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="market-signals-plot-state" role="status">
          No daily points for the selected filters.
        </div>
      )}
    </section>
  );
}

function ActivityTape({ events, loading }: { events: SignalActivityEvent[]; loading: boolean }) {
  return (
    <section className="market-signals-tape" data-testid="signal-activity-tape">
      <div className="market-signals-tape-title">
        <h2>Signal Activity Tape</h2>
        <span>{loading ? 'Loading' : `${events.length} visible`}</span>
      </div>
      <div className="market-signals-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Source</th>
              <th>Symbol / Issuer</th>
              <th>Activity</th>
              <th>Size</th>
              <th>Mapping</th>
              <th>Quality</th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => {
              const meta = SOURCE_META[event.source];
              return (
                <tr key={event.event_id}>
                  <td>{formatDate(event.activity_date)}</td>
                  <td>
                    <span
                      className="market-signals-source-pill"
                      style={{ '--source-color': meta.color } as React.CSSProperties}
                    >
                      {meta.shortLabel}
                    </span>
                  </td>
                  <td>
                    <strong>{event.symbol ?? 'UNMAPPED'}</strong>
                    <span>{event.issuer_name ?? event.asset_name ?? event.actor_name ?? '-'}</span>
                  </td>
                  <td>{event.activity_label}</td>
                  <td>{formatSize(event.size_value, event.size_unit)}</td>
                  <td>{event.mapping_status.replaceAll('_', ' ')}</td>
                  <td>
                    {event.quality_flags.length
                      ? event.quality_flags.slice(0, 2).map(formatQualityFlag).join(', ')
                      : '-'}
                  </td>
                </tr>
              );
            })}
            {!events.length ? (
              <tr>
                <td colSpan={7}>No events match the current filters.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export const MarketSignalsPage: React.FC = () => {
  const [draftFilters, setDraftFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [response, setResponse] = useState<SignalActivityScreenResponse>(EMPTY_RESPONSE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<PlotSelection | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await MarketSignalsService.getActivity({
        sources: buildSources(appliedFilters.source),
        fromDate: appliedFilters.fromDate || undefined,
        toDate: appliedFilters.toDate || undefined,
        query: appliedFilters.query || undefined,
        activityTypes: appliedFilters.activityType ? [appliedFilters.activityType] : undefined,
        mappingStatuses: appliedFilters.mappingStatus ? [appliedFilters.mappingStatus] : undefined,
        minimumSize: appliedFilters.minimumSize ? Number(appliedFilters.minimumSize) : undefined,
        minimumCount: appliedFilters.minimumCount ? Number(appliedFilters.minimumCount) : undefined,
        limit: DEFAULT_LIMIT
      });
      setResponse(data);
    } catch (loadError) {
      setResponse(EMPTY_RESPONSE);
      setError(formatError(loadError));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity, reloadToken]);

  const plots = useMemo(() => {
    const bySource = new Map(response.plots.map((plot) => [plot.source, plot]));
    return buildSources(appliedFilters.source).map((source) => {
      const fallback: SignalActivityPlot = {
        source,
        label: SOURCE_META[source].label,
        size_unit: 'unavailable',
        points: [],
        quality_flags: ['source_unavailable'],
        unavailable_reason: 'No source payload returned.'
      };
      return bySource.get(source) ?? fallback;
    });
  }, [appliedFilters.source, response.plots]);

  const visibleEvents = useMemo(() => {
    if (!selectedPoint) return response.events;
    return response.events.filter(
      (event) =>
        event.source === selectedPoint.source &&
        event.activity_date.slice(0, 10) === selectedPoint.activityDate
    );
  }, [response.events, selectedPoint]);

  const applyFilters = () => {
    setSelectedPoint(null);
    setAppliedFilters({ ...draftFilters });
  };

  const resetFilters = () => {
    setSelectedPoint(null);
    setDraftFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
  };

  return (
    <div className="market-signals-page" data-testid="market-signals-page">
      <header className="market-signals-command-strip">
        <div className="market-signals-command-title">
          <Activity size={18} />
          <div>
            <h1>Market Signals</h1>
            <p>Congressional, insider, and WallStreetBets daily activity</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setReloadToken((value) => value + 1)}>
          <RefreshCw size={15} />
          Refresh
        </Button>
      </header>

      <details className="market-signals-filter-shell" open>
        <summary>
          <Filter size={15} />
          Filters
        </summary>
        <div className="market-signals-filters">
          <label>
            From
            <Input
              type="date"
              value={draftFilters.fromDate}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, fromDate: event.target.value }))
              }
            />
          </label>
          <label>
            To
            <Input
              type="date"
              value={draftFilters.toDate}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, toDate: event.target.value }))
              }
            />
          </label>
          <label>
            Source
            <select
              value={draftFilters.source}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  source: event.target.value as FilterState['source']
                }))
              }
            >
              <option value="all">All sources</option>
              {MARKET_SIGNAL_SOURCES.map((source) => (
                <option key={source} value={source}>
                  {SOURCE_META[source].label}
                </option>
              ))}
            </select>
          </label>
          <label className="market-signals-search">
            Search
            <span>
              <Search size={14} />
              <Input
                value={draftFilters.query}
                placeholder="Symbol, issuer, actor"
                onChange={(event) =>
                  setDraftFilters((current) => ({ ...current, query: event.target.value }))
                }
              />
            </span>
          </label>
          <label>
            Activity
            <select
              value={draftFilters.activityType}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  activityType: event.target.value as FilterState['activityType']
                }))
              }
            >
              <option value="">Any</option>
              <option value="purchase">Purchase/buy</option>
              <option value="sale">Sale/sell</option>
              <option value="mention">Mention</option>
            </select>
          </label>
          <label>
            Mapping
            <select
              value={draftFilters.mappingStatus}
              onChange={(event) =>
                setDraftFilters((current) => ({
                  ...current,
                  mappingStatus: event.target.value as FilterState['mappingStatus']
                }))
              }
            >
              <option value="">Any</option>
              <option value="mapped">Mapped</option>
              <option value="pending_review">Pending review</option>
              <option value="unmapped">Unmapped</option>
            </select>
          </label>
          <label>
            Min size
            <Input
              type="number"
              min="0"
              value={draftFilters.minimumSize}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, minimumSize: event.target.value }))
              }
            />
          </label>
          <label>
            Min count
            <Input
              type="number"
              min="0"
              value={draftFilters.minimumCount}
              onChange={(event) =>
                setDraftFilters((current) => ({ ...current, minimumCount: event.target.value }))
              }
            />
          </label>
          <div className="market-signals-filter-actions">
            <Button size="sm" onClick={applyFilters}>
              Apply
            </Button>
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset
            </Button>
          </div>
        </div>
      </details>

      {selectedPoint ? (
        <div className="market-signals-chip-row">
          <button type="button" onClick={() => setSelectedPoint(null)}>
            {SOURCE_META[selectedPoint.source].shortLabel} {selectedPoint.activityDate}
            <X size={14} />
          </button>
        </div>
      ) : null}

      {error ? <div className="market-signals-error">{error}</div> : null}

      <div className="market-signals-plot-grid">
        {plots.map((plot) => (
          <DotPlotPanel
            key={plot.source}
            plot={plot}
            selected={selectedPoint}
            onSelect={(point) =>
              setSelectedPoint({
                source: point.source,
                activityDate: point.activity_date.slice(0, 10)
              })
            }
          />
        ))}
      </div>

      <div className="market-signals-quality-row">
        {response.data_quality.map((quality) => (
          <Badge key={quality.source} variant="outline">
            {SOURCE_META[quality.source].shortLabel}: {quality.row_count} rows
            {quality.unavailable_metric_columns.length
              ? ` missing ${quality.unavailable_metric_columns.join(', ')}`
              : ''}
          </Badge>
        ))}
      </div>

      <ActivityTape events={visibleEvents} loading={loading} />
    </div>
  );
};

export default MarketSignalsPage;
