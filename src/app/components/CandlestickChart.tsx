import type { ChartHighlightRange, ChartOverlaySeries } from '@/features/stocks/stockChartTypes';
import { formatChartDateLabel } from '@/features/stocks/stockChartUtils';

interface PricePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface CandlestickChartProps {
  data: PricePoint[];
  overlaySeries?: ChartOverlaySeries[];
  highlightRanges?: ChartHighlightRange[];
  height?: number;
  kicker?: string;
  description?: string;
}

interface ChartPoint extends PricePoint {
  x: number;
  wickTop: number;
  wickBottom: number;
  openY: number;
  closeY: number;
  volumeTop: number;
  rising: boolean;
}

interface PaneSeriesScale {
  min: number;
  max: number;
  yForValue: (value: number) => number;
  ticks: number[];
}

const PANE_GAP = 24;
const INDICATOR_PANE_HEIGHT = 112;
const PRICE_PANE_MIN_HEIGHT = 320;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function formatCurrency(value: number): string {
  return `$${value.toFixed(2)}`;
}

function formatCompactVolume(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return String(Math.round(value));
}

function createTickIndices(length: number): number[] {
  if (length <= 1) {
    return [0];
  }

  const desiredTicks = Math.min(5, length);
  const next = new Set<number>([0, length - 1]);

  for (let index = 1; index < desiredTicks - 1; index += 1) {
    next.add(Math.round((index * (length - 1)) / (desiredTicks - 1)));
  }

  return Array.from(next).sort((left, right) => left - right);
}

function createScale(
  values: number[],
  top: number,
  bottom: number,
  includeZero: boolean = false
): PaneSeriesScale | null {
  const finiteValues = values.filter((value) => Number.isFinite(value));
  if (!finiteValues.length) {
    return null;
  }

  let min = Math.min(...finiteValues);
  let max = Math.max(...finiteValues);
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }

  if (min === max) {
    const padding = Math.abs(min || 1) * 0.08;
    min -= padding;
    max += padding;
  } else {
    const padding = Math.max((max - min) * 0.08, 0.0001);
    min -= padding;
    max += padding;
  }

  const range = Math.max(max - min, 0.0001);
  const height = Math.max(bottom - top, 1);
  const step = range / 3;

  return {
    min,
    max,
    yForValue: (value: number) => top + ((max - value) / range) * height,
    ticks: [max, max - step, min + step, min]
  };
}

function formatNumericTick(value: number): string {
  if (Math.abs(value) >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`;
  }
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  if (Math.abs(value) >= 100) {
    return value.toFixed(1);
  }
  return value.toFixed(2);
}

function buildSeriesPath(
  series: ChartOverlaySeries,
  xAccessor: (index: number) => number,
  yAccessor: (value: number) => number
): string[] {
  const segments: string[] = [];
  let currentSegment = '';

  series.points.forEach((point, index) => {
    if (point.value === null) {
      if (currentSegment) {
        segments.push(currentSegment.trim());
        currentSegment = '';
      }
      return;
    }

    const command = currentSegment ? 'L' : 'M';
    currentSegment += `${command}${xAccessor(index)} ${yAccessor(point.value)} `;
  });

  if (currentSegment) {
    segments.push(currentSegment.trim());
  }

  return segments;
}

export function CandlestickChart({
  data,
  overlaySeries = [],
  highlightRanges = [],
  height = 420,
  kicker = 'Market Tape',
  description = 'Daily price candles with gold overlays and shared indicator panes.'
}: CandlestickChartProps) {
  if (!data.length) {
    return null;
  }

  const pricePaneSeries = overlaySeries.filter((series) => series.pane === 'same');
  const abovePaneSeries = overlaySeries.filter((series) => series.pane === 'above');
  const belowPaneSeries = overlaySeries.filter((series) => series.pane === 'below');

  const hasAbovePane = abovePaneSeries.length > 0;
  const hasBelowPane = belowPaneSeries.length > 0;

  const chartWidth = 960;
  const marginTop = 20;
  const marginRight = 64;
  const marginBottom = 52;
  const marginLeft = 64;
  const pricePaneHeight = Math.max(height, PRICE_PANE_MIN_HEIGHT);
  const pricePlotHeight = pricePaneHeight - marginBottom;
  const volumeBandHeight = 78;

  const aboveTop = marginTop;
  const aboveBottom = hasAbovePane ? aboveTop + INDICATOR_PANE_HEIGHT : marginTop;
  const priceTop = hasAbovePane ? aboveBottom + PANE_GAP : marginTop;
  const priceBottom = priceTop + pricePlotHeight;
  const belowTop = hasBelowPane ? priceBottom + PANE_GAP : priceBottom;
  const belowBottom = hasBelowPane ? belowTop + INDICATOR_PANE_HEIGHT : belowTop;
  const chartHeight = (hasBelowPane ? belowBottom : priceBottom) + marginBottom;

  const volumeTop = priceBottom - volumeBandHeight + 10;
  const volumeBottom = priceBottom;
  const priceAxisBottom = priceBottom - volumeBandHeight - 10;
  const plotWidth = chartWidth - marginLeft - marginRight;
  const xStep = data.length === 1 ? 0 : plotWidth / (data.length - 1);
  const candleWidth = clamp(plotWidth / Math.max(data.length * 2.8, 1), 5, 16);
  const xTickIndices = createTickIndices(data.length);

  const pricePrimaryScale = createScale(
    [
      ...data.flatMap((point) => [point.low, point.high]),
      ...pricePaneSeries
        .filter((series) => series.axis === 'primary')
        .flatMap((series) =>
          series.points
            .map((point) => point.value)
            .filter((value): value is number => value !== null)
        )
    ],
    priceTop,
    priceAxisBottom
  );

  if (!pricePrimaryScale) {
    return null;
  }

  const priceSecondaryScale = createScale(
    pricePaneSeries
      .filter((series) => series.axis === 'secondary')
      .flatMap((series) =>
        series.points.map((point) => point.value).filter((value): value is number => value !== null)
      ),
    priceTop,
    priceAxisBottom
  );

  const maxVolume = Math.max(...data.map((point) => point.volume), 1);
  const volumeToY = (value: number): number =>
    volumeBottom - (value / maxVolume) * Math.max(volumeBottom - volumeTop, 1);

  const chartPoints: ChartPoint[] = data.map((point, index) => ({
    ...point,
    x: marginLeft + xStep * index,
    wickTop: pricePrimaryScale.yForValue(point.high),
    wickBottom: pricePrimaryScale.yForValue(point.low),
    openY: pricePrimaryScale.yForValue(point.open),
    closeY: pricePrimaryScale.yForValue(point.close),
    volumeTop: volumeToY(point.volume),
    rising: point.close >= point.open
  }));

  const abovePrimaryScale = createScale(
    abovePaneSeries
      .filter((series) => series.axis === 'primary')
      .flatMap((series) =>
        series.points.map((point) => point.value).filter((value): value is number => value !== null)
      ),
    aboveTop,
    aboveBottom,
    true
  );
  const aboveSecondaryScale = createScale(
    abovePaneSeries
      .filter((series) => series.axis === 'secondary')
      .flatMap((series) =>
        series.points.map((point) => point.value).filter((value): value is number => value !== null)
      ),
    aboveTop,
    aboveBottom,
    true
  );
  const belowPrimaryScale = createScale(
    belowPaneSeries
      .filter((series) => series.axis === 'primary')
      .flatMap((series) =>
        series.points.map((point) => point.value).filter((value): value is number => value !== null)
      ),
    belowTop,
    belowBottom,
    true
  );
  const belowSecondaryScale = createScale(
    belowPaneSeries
      .filter((series) => series.axis === 'secondary')
      .flatMap((series) =>
        series.points.map((point) => point.value).filter((value): value is number => value !== null)
      ),
    belowTop,
    belowBottom,
    true
  );

  const firstClose = data[0]?.close ?? 0;
  const lastPoint = data[data.length - 1];
  const priceDelta = lastPoint.close - firstClose;
  const percentDelta = firstClose ? (priceDelta / firstClose) * 100 : 0;
  const chartTitleId = `candlestick-chart-title-${data.length}-${lastPoint.date}`;
  const chartDescriptionId = `candlestick-chart-description-${data.length}-${lastPoint.date}`;
  const rangeByStartEnd = highlightRanges
    .map((range) => {
      const startIndex = chartPoints.findIndex((point) => point.date === range.startDate);
      const endIndex = chartPoints.findIndex((point) => point.date === range.endDate);
      if (startIndex < 0 || endIndex < 0) {
        return null;
      }

      const normalizedStartIndex = Math.min(startIndex, endIndex);
      const normalizedEndIndex = Math.max(startIndex, endIndex);
      const startPoint = chartPoints[normalizedStartIndex];
      const endPoint = chartPoints[normalizedEndIndex];
      if (!startPoint || !endPoint) {
        return null;
      }

      const halfStep = data.length === 1 ? candleWidth / 2 : xStep / 2;
      const x = Math.max(marginLeft, startPoint.x - halfStep);
      const right = Math.min(chartWidth - marginRight, endPoint.x + halfStep);

      return {
        ...range,
        x,
        width: Math.max(right - x, candleWidth)
      };
    })
    .filter((range): range is ChartHighlightRange & { x: number; width: number } => range !== null);

  const renderAxisTicks = (
    scale: PaneSeriesScale | null,
    orientation: 'left' | 'right',
    formatter: (value: number) => string
  ) => {
    if (!scale) {
      return null;
    }

    const x = orientation === 'left' ? marginLeft - 8 : chartWidth - marginRight + 8;
    const anchor = orientation === 'left' ? 'end' : 'start';

    return scale.ticks.map((tick) => {
      const y = scale.yForValue(tick);
      return (
        <text
          key={`${orientation}-${tick}-${y}`}
          x={x}
          y={y + 4}
          textAnchor={anchor}
          fill="var(--muted-foreground)"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize="11"
        >
          {formatter(tick)}
        </text>
      );
    });
  };

  const renderGridLines = (scale: PaneSeriesScale | null, dashed: boolean = true) => {
    if (!scale) {
      return null;
    }

    return scale.ticks.map((tick) => {
      const y = scale.yForValue(tick);
      return (
        <line
          key={`grid-${tick}-${y}`}
          x1={marginLeft}
          x2={chartWidth - marginRight}
          y1={y}
          y2={y}
          stroke="color-mix(in srgb, var(--mcm-walnut) 18%, transparent)"
          strokeDasharray={dashed ? '6 6' : undefined}
        />
      );
    });
  };

  const renderOverlaySeries = (
    series: ChartOverlaySeries[],
    primaryScale: PaneSeriesScale | null,
    secondaryScale: PaneSeriesScale | null
  ) =>
    series.flatMap((overlay) => {
      const scale = overlay.axis === 'secondary' ? secondaryScale : primaryScale;
      if (!scale) {
        return [];
      }

      return buildSeriesPath(overlay, (index) => marginLeft + xStep * index, scale.yForValue).map(
        (segment, segmentIndex) => (
          <path
            key={`${overlay.id}-${segmentIndex}`}
            d={segment}
            fill="none"
            stroke={overlay.color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      );
    });

  return (
    <figure
      className="terminal-grid-bg flex w-full min-w-0 max-w-full flex-col overflow-hidden rounded-sm border border-border bg-card p-3"
      style={{ minHeight: chartHeight + 88 }}
      data-testid="candlestick-chart"
      data-chart-height={chartHeight}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-2">
        <div>
          <div className="page-kicker">{kicker}</div>
          <div className="text-sm text-muted-foreground">{description}</div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 text-xs">
          <span className="rounded-sm border border-border bg-[#10172b] px-2 py-1 font-mono text-foreground">
            Last {formatCurrency(lastPoint.close)}
          </span>
          <span
            className={`rounded-sm border px-2 py-1 font-mono ${
              priceDelta >= 0
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            {priceDelta >= 0 ? '+' : ''}
            {formatCurrency(priceDelta)} ({priceDelta >= 0 ? '+' : ''}
            {percentDelta.toFixed(2)}%)
          </span>
          <span className="rounded-sm border border-border bg-[#10172b] px-2 py-1 font-mono text-foreground">
            Vol {formatCompactVolume(lastPoint.volume)}
          </span>
          {overlaySeries.map((series) => (
            <span
              key={series.id}
              className="rounded-sm border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em]"
              style={{
                borderColor: series.color,
                color: series.color,
                backgroundColor: 'color-mix(in srgb, var(--card) 92%, transparent)'
              }}
            >
              {series.label}
            </span>
          ))}
          {rangeByStartEnd.length ? (
            <span className="rounded-sm border border-primary/35 bg-primary/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
              {rangeByStartEnd.length} highlights
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-4 min-w-0 max-w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-auto min-w-[48rem] max-w-none w-full"
          role="img"
          aria-labelledby={chartTitleId}
          aria-describedby={chartDescriptionId}
        >
          <title id={chartTitleId}>Daily price, volume, and supplemental gold-series chart</title>
          <desc id={chartDescriptionId}>
            Candlestick chart showing daily open, high, low, close, volume, and optional
            ticker-scoped overlays or highlighted ranges aligned to the loaded silver history.
          </desc>

          {hasAbovePane ? (
            <>
              {renderGridLines(abovePrimaryScale ?? aboveSecondaryScale)}
              <text
                x={marginLeft}
                y={aboveTop - 8}
                fill="var(--muted-foreground)"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize="11"
              >
                Above Pane
              </text>
              {renderOverlaySeries(abovePaneSeries, abovePrimaryScale, aboveSecondaryScale)}
              {renderAxisTicks(abovePrimaryScale, 'left', formatNumericTick)}
              {renderAxisTicks(aboveSecondaryScale, 'right', formatNumericTick)}
              <line
                x1={marginLeft}
                x2={chartWidth - marginRight}
                y1={aboveBottom}
                y2={aboveBottom}
                stroke="color-mix(in srgb, var(--mcm-walnut) 26%, transparent)"
              />
            </>
          ) : null}

          {rangeByStartEnd.map((range) => (
            <rect
              key={range.id}
              x={range.x}
              y={priceTop}
              width={range.width}
              height={Math.max(priceBottom - priceTop, 1)}
              rx="4"
              fill={range.color ?? 'color-mix(in srgb, var(--mcm-teal) 18%, transparent)'}
              stroke="color-mix(in srgb, var(--mcm-teal) 36%, transparent)"
              strokeWidth="1"
              data-testid="chart-highlight-range"
              data-highlight-id={range.id}
              aria-label={range.label}
            >
              {range.title ? <title>{range.title}</title> : null}
            </rect>
          ))}

          {renderGridLines(pricePrimaryScale)}
          {priceSecondaryScale ? renderGridLines(priceSecondaryScale, false) : null}

          <text
            x={marginLeft}
            y={priceTop - 8}
            fill="var(--muted-foreground)"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
            fontSize="11"
          >
            Price Pane
          </text>

          <line
            x1={marginLeft}
            x2={chartWidth - marginRight}
            y1={priceAxisBottom}
            y2={priceAxisBottom}
            stroke="color-mix(in srgb, var(--mcm-walnut) 28%, transparent)"
          />

          <line
            x1={marginLeft}
            x2={chartWidth - marginRight}
            y1={volumeTop}
            y2={volumeTop}
            stroke="color-mix(in srgb, var(--mcm-walnut) 18%, transparent)"
            strokeDasharray="4 6"
          />

          {chartPoints.map((point) => {
            const bodyTop = Math.min(point.openY, point.closeY);
            const bodyHeight = Math.max(Math.abs(point.openY - point.closeY), 2);
            const candleColor = point.rising ? 'var(--terminal-green)' : 'var(--terminal-red)';
            const candleFill = point.rising
              ? 'color-mix(in srgb, var(--terminal-green) 26%, transparent)'
              : 'color-mix(in srgb, var(--terminal-red) 26%, transparent)';

            return (
              <g key={`${point.date}-${point.x}`}>
                <rect
                  x={point.x - candleWidth / 2}
                  y={point.volumeTop}
                  width={candleWidth}
                  height={Math.max(volumeBottom - point.volumeTop, 2)}
                  rx={Math.min(candleWidth / 3, 4)}
                  fill="color-mix(in srgb, var(--mcm-mustard) 52%, transparent)"
                />
                <line
                  x1={point.x}
                  x2={point.x}
                  y1={point.wickTop}
                  y2={point.wickBottom}
                  stroke={candleColor}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <rect
                  x={point.x - candleWidth / 2}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyHeight}
                  rx={Math.min(candleWidth / 3, 4)}
                  fill={candleFill}
                  stroke={candleColor}
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {renderOverlaySeries(pricePaneSeries, pricePrimaryScale, priceSecondaryScale)}
          {renderAxisTicks(pricePrimaryScale, 'left', formatCurrency)}
          {renderAxisTicks(priceSecondaryScale, 'right', formatNumericTick)}

          {hasBelowPane ? (
            <>
              <line
                x1={marginLeft}
                x2={chartWidth - marginRight}
                y1={belowTop}
                y2={belowTop}
                stroke="color-mix(in srgb, var(--mcm-walnut) 26%, transparent)"
              />
              {renderGridLines(belowPrimaryScale ?? belowSecondaryScale)}
              <text
                x={marginLeft}
                y={belowTop - 8}
                fill="var(--muted-foreground)"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize="11"
              >
                Below Pane
              </text>
              {renderOverlaySeries(belowPaneSeries, belowPrimaryScale, belowSecondaryScale)}
              {renderAxisTicks(belowPrimaryScale, 'left', formatNumericTick)}
              {renderAxisTicks(belowSecondaryScale, 'right', formatNumericTick)}
            </>
          ) : null}

          {xTickIndices.map((index) => {
            const point = chartPoints[index];
            if (!point) {
              return null;
            }

            return (
              <text
                key={`${point.date}-${index}`}
                x={point.x}
                y={chartHeight - 20}
                textAnchor="middle"
                fill="var(--muted-foreground)"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize="11"
              >
                {formatChartDateLabel(point.date)}
              </text>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}
