import type { StockScreenerRequestParams } from '@/services/apiService';

export type CoverageMode = 'all' | 'complete' | 'missing-silver' | 'missing-gold';
export type BooleanFilterMode = 'all' | 'true' | 'false';
export type FilterPlacement = 'quick' | 'advanced';

export interface StockScreenerFilterState {
  sectors: string;
  industries: string;
  countries: string;
  coverageMode: CoverageMode;
  is_optionable: boolean;
  aboveSma50Mode: BooleanFilterMode;
  min_close: string;
  max_close: string;
  min_volume: string;
  max_volume: string;
  min_return_1d: string;
  max_return_1d: string;
  min_return_5d: string;
  max_return_5d: string;
  min_vol_20d: string;
  max_vol_20d: string;
  min_drawdown_1y: string;
  max_drawdown_1y: string;
  min_atr_14d: string;
  max_atr_14d: string;
  min_gap_atr: string;
  max_gap_atr: string;
  min_sma_50d: string;
  max_sma_50d: string;
  min_sma_200d: string;
  max_sma_200d: string;
  min_trend_50_200: string;
  max_trend_50_200: string;
  min_bb_width_20d: string;
  max_bb_width_20d: string;
  min_compression_score: string;
  max_compression_score: string;
  min_volume_z_20d: string;
  max_volume_z_20d: string;
  min_volume_pct_rank_252d: string;
  max_volume_pct_rank_252d: string;
}

type TextFilterKey = 'sectors' | 'industries' | 'countries';
type RangeFilterKey =
  | 'close'
  | 'volume'
  | 'return_1d'
  | 'return_5d'
  | 'vol_20d'
  | 'drawdown_1y'
  | 'atr_14d'
  | 'gap_atr'
  | 'sma_50d'
  | 'sma_200d'
  | 'trend_50_200'
  | 'bb_width_20d'
  | 'compression_score'
  | 'volume_z_20d'
  | 'volume_pct_rank_252d';
type RangeStateKey = `min_${RangeFilterKey}` | `max_${RangeFilterKey}`;
type FilterControl =
  | 'text'
  | 'coverage-select'
  | 'toggle'
  | 'boolean-select'
  | 'range';
type ValueFormatter = 'raw' | 'price' | 'integer' | 'percent' | 'decimal';

interface BaseFilterDefinition {
  id: string;
  label: string;
  shortLabel: string;
  placement: FilterPlacement;
  control: FilterControl;
}

interface TextFilterDefinition extends BaseFilterDefinition {
  control: 'text';
  key: TextFilterKey;
  placeholder: string;
}

interface CoverageFilterDefinition extends BaseFilterDefinition {
  control: 'coverage-select';
  key: 'coverageMode';
}

interface ToggleFilterDefinition extends BaseFilterDefinition {
  control: 'toggle';
  key: 'is_optionable';
}

interface BooleanSelectFilterDefinition extends BaseFilterDefinition {
  control: 'boolean-select';
  key: 'aboveSma50Mode';
}

interface RangeFilterDefinition extends BaseFilterDefinition {
  control: 'range';
  minKey: RangeStateKey;
  maxKey: RangeStateKey;
  minParam: keyof StockScreenerRequestParams;
  maxParam: keyof StockScreenerRequestParams;
  formatter: ValueFormatter;
  step?: string;
}

export type ScreenerFilterDefinition =
  | TextFilterDefinition
  | CoverageFilterDefinition
  | ToggleFilterDefinition
  | BooleanSelectFilterDefinition
  | RangeFilterDefinition;

export interface ActiveScreenerFilterChip {
  id: string;
  label: string;
  value: string;
  placement: FilterPlacement;
}

export const DEFAULT_STOCK_SCREENER_FILTER_STATE: StockScreenerFilterState = {
  sectors: '',
  industries: '',
  countries: '',
  coverageMode: 'all',
  is_optionable: false,
  aboveSma50Mode: 'all',
  min_close: '',
  max_close: '',
  min_volume: '',
  max_volume: '',
  min_return_1d: '',
  max_return_1d: '',
  min_return_5d: '',
  max_return_5d: '',
  min_vol_20d: '',
  max_vol_20d: '',
  min_drawdown_1y: '',
  max_drawdown_1y: '',
  min_atr_14d: '',
  max_atr_14d: '',
  min_gap_atr: '',
  max_gap_atr: '',
  min_sma_50d: '',
  max_sma_50d: '',
  min_sma_200d: '',
  max_sma_200d: '',
  min_trend_50_200: '',
  max_trend_50_200: '',
  min_bb_width_20d: '',
  max_bb_width_20d: '',
  min_compression_score: '',
  max_compression_score: '',
  min_volume_z_20d: '',
  max_volume_z_20d: '',
  min_volume_pct_rank_252d: '',
  max_volume_pct_rank_252d: ''
};

const rangeFilter = (
  key: RangeFilterKey,
  label: string,
  shortLabel: string,
  placement: FilterPlacement,
  formatter: ValueFormatter,
  step = '0.01'
): RangeFilterDefinition => ({
  id: key,
  label,
  shortLabel,
  placement,
  control: 'range',
  minKey: `min_${key}` as RangeStateKey,
  maxKey: `max_${key}` as RangeStateKey,
  minParam: `min_${key}` as keyof StockScreenerRequestParams,
  maxParam: `max_${key}` as keyof StockScreenerRequestParams,
  formatter,
  step
});

export const STOCK_SCREENER_FILTER_DEFINITIONS: ScreenerFilterDefinition[] = [
  {
    id: 'sectors',
    label: 'Sector',
    shortLabel: 'Sector',
    placement: 'quick',
    control: 'text',
    key: 'sectors',
    placeholder: 'Sector'
  },
  {
    id: 'industries',
    label: 'Industry',
    shortLabel: 'Industry',
    placement: 'quick',
    control: 'text',
    key: 'industries',
    placeholder: 'Industry'
  },
  {
    id: 'countries',
    label: 'Country',
    shortLabel: 'Country',
    placement: 'quick',
    control: 'text',
    key: 'countries',
    placeholder: 'Country'
  },
  {
    id: 'coverageMode',
    label: 'Coverage',
    shortLabel: 'Coverage',
    placement: 'quick',
    control: 'coverage-select',
    key: 'coverageMode'
  },
  {
    id: 'is_optionable',
    label: 'Optionable',
    shortLabel: 'Optionable',
    placement: 'quick',
    control: 'toggle',
    key: 'is_optionable'
  },
  {
    id: 'above_sma_50',
    label: 'Above SMA50',
    shortLabel: 'SMA50',
    placement: 'quick',
    control: 'boolean-select',
    key: 'aboveSma50Mode'
  },
  rangeFilter('close', 'Close', 'Close', 'quick', 'price'),
  rangeFilter('return_5d', '5D Return', '5D', 'quick', 'percent'),
  rangeFilter('compression_score', 'Compression', 'Comp', 'quick', 'decimal'),
  rangeFilter('volume_pct_rank_252d', 'Volume Percentile', 'Vol Pct', 'quick', 'percent'),
  rangeFilter('volume', 'Volume', 'Volume', 'advanced', 'integer', '1'),
  rangeFilter('return_1d', '1D Return', '1D', 'advanced', 'percent'),
  rangeFilter('vol_20d', '20D Volatility', 'Vol20', 'advanced', 'percent'),
  rangeFilter('drawdown_1y', '1Y Drawdown', 'DD1Y', 'advanced', 'percent'),
  rangeFilter('atr_14d', 'ATR 14D', 'ATR14', 'advanced', 'decimal'),
  rangeFilter('gap_atr', 'Gap ATR', 'Gap ATR', 'advanced', 'decimal'),
  rangeFilter('sma_50d', 'SMA 50D', 'SMA50', 'advanced', 'price'),
  rangeFilter('sma_200d', 'SMA 200D', 'SMA200', 'advanced', 'price'),
  rangeFilter('trend_50_200', 'Trend 50/200', 'Trend', 'advanced', 'percent'),
  rangeFilter('bb_width_20d', 'BB Width 20D', 'BB Width', 'advanced', 'decimal'),
  rangeFilter('volume_z_20d', 'Volume Z 20D', 'Vol Z', 'advanced', 'decimal')
];

export const QUICK_STOCK_SCREENER_FILTERS = STOCK_SCREENER_FILTER_DEFINITIONS.filter(
  (filter) => filter.placement === 'quick'
);
export const ADVANCED_STOCK_SCREENER_FILTERS = STOCK_SCREENER_FILTER_DEFINITIONS.filter(
  (filter) => filter.placement === 'advanced'
);

function parseOptionalNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function applyCoverageMode(mode: CoverageMode): Partial<StockScreenerRequestParams> {
  if (mode === 'complete') {
    return { has_silver: true, has_gold: true };
  }
  if (mode === 'missing-silver') {
    return { has_silver: false };
  }
  if (mode === 'missing-gold') {
    return { has_gold: false };
  }
  return {};
}

function compactParams(params: StockScreenerRequestParams): StockScreenerRequestParams {
  const compacted: StockScreenerRequestParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    (compacted as Record<string, unknown>)[key] = value;
  });
  return compacted;
}

export function buildStockScreenerFilterParams(
  values: StockScreenerFilterState
): StockScreenerRequestParams {
  const params: Partial<StockScreenerRequestParams> = {
    ...applyCoverageMode(values.coverageMode),
    sectors: values.sectors.trim() || undefined,
    industries: values.industries.trim() || undefined,
    countries: values.countries.trim() || undefined,
    is_optionable: values.is_optionable ? true : undefined
  };

  if (values.aboveSma50Mode === 'true') {
    params.above_sma_50 = true;
  } else if (values.aboveSma50Mode === 'false') {
    params.above_sma_50 = false;
  }

  STOCK_SCREENER_FILTER_DEFINITIONS.forEach((filter) => {
    if (filter.control !== 'range') {
      return;
    }
    const minimum = parseOptionalNumber(values[filter.minKey]);
    const maximum = parseOptionalNumber(values[filter.maxKey]);
    if (minimum !== undefined) {
      (params as Record<string, unknown>)[String(filter.minParam)] = minimum;
    }
    if (maximum !== undefined) {
      (params as Record<string, unknown>)[String(filter.maxParam)] = maximum;
    }
  });

  return compactParams(params as StockScreenerRequestParams);
}

function formatChipNumber(value: string, formatter: ValueFormatter): string {
  const parsed = parseOptionalNumber(value);
  if (parsed === undefined) {
    return value;
  }
  switch (formatter) {
    case 'price':
      return `$${parsed.toFixed(2)}`;
    case 'percent':
      return `${(parsed * 100).toFixed(1)}%`;
    case 'integer':
      return parsed.toLocaleString();
    case 'decimal':
      return parsed.toFixed(2);
    case 'raw':
    default:
      return String(parsed);
  }
}

function formatRangeChip(filter: RangeFilterDefinition, values: StockScreenerFilterState): string | null {
  const minimum = values[filter.minKey].trim();
  const maximum = values[filter.maxKey].trim();
  if (!minimum && !maximum) {
    return null;
  }
  if (minimum && maximum) {
    return `${formatChipNumber(minimum, filter.formatter)} to ${formatChipNumber(maximum, filter.formatter)}`;
  }
  if (minimum) {
    return `>= ${formatChipNumber(minimum, filter.formatter)}`;
  }
  return `<= ${formatChipNumber(maximum, filter.formatter)}`;
}

export function getActiveStockScreenerFilterChips(
  values: StockScreenerFilterState
): ActiveScreenerFilterChip[] {
  const chips: ActiveScreenerFilterChip[] = [];

  STOCK_SCREENER_FILTER_DEFINITIONS.forEach((filter) => {
    if (filter.control === 'text') {
      const rawValue = values[filter.key].trim();
      if (!rawValue) {
        return;
      }
      chips.push({
        id: filter.id,
        label: filter.shortLabel,
        value: rawValue,
        placement: filter.placement
      });
      return;
    }

    if (filter.control === 'coverage-select') {
      if (values.coverageMode === 'all') {
        return;
      }
      const coverageLabel =
        values.coverageMode === 'complete'
          ? 'Complete'
          : values.coverageMode === 'missing-silver'
            ? 'Missing Silver'
            : 'Missing Gold';
      chips.push({
        id: filter.id,
        label: filter.shortLabel,
        value: coverageLabel,
        placement: filter.placement
      });
      return;
    }

    if (filter.control === 'toggle') {
      if (!values.is_optionable) {
        return;
      }
      chips.push({
        id: filter.id,
        label: filter.shortLabel,
        value: 'Yes',
        placement: filter.placement
      });
      return;
    }

    if (filter.control === 'boolean-select') {
      if (values.aboveSma50Mode === 'all') {
        return;
      }
      chips.push({
        id: filter.id,
        label: filter.shortLabel,
        value: values.aboveSma50Mode === 'true' ? 'Above' : 'Below',
        placement: filter.placement
      });
      return;
    }

    const rangeValue = formatRangeChip(filter, values);
    if (!rangeValue) {
      return;
    }
    chips.push({
      id: filter.id,
      label: filter.shortLabel,
      value: rangeValue,
      placement: filter.placement
    });
  });

  return chips;
}

export function countActiveStockScreenerFilters(values: StockScreenerFilterState): number {
  return getActiveStockScreenerFilterChips(values).length;
}
