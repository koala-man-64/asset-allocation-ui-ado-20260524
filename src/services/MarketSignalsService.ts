import { request } from './apiService';

export type MarketSignalSource = 'congressional_trading' | 'insider_trading' | 'wall_street_bets';
export type MarketSignalDateBasis =
  | 'filed_at'
  | 'notified_at'
  | 'uploaded'
  | 'event_time'
  | 'as_of_date'
  | 'unknown';
export type MarketSignalActivityType =
  | 'purchase'
  | 'sale'
  | 'mixed'
  | 'mention'
  | 'filing'
  | 'unavailable'
  | 'unknown';
export type MarketSignalMappingStatus =
  | 'mapped'
  | 'pending_review'
  | 'ignored'
  | 'unmapped'
  | 'unknown';
export type MarketSignalSizeUnit =
  | 'usd_midpoint_proxy'
  | 'usd_notional_proxy'
  | 'mentions'
  | 'activity_count'
  | 'unavailable';
export type MarketSignalQualityFlag =
  | 'stale_source'
  | 'missing_daily_measure'
  | 'missing_symbol'
  | 'unmapped_symbol'
  | 'low_confidence_mapping'
  | 'missing_amount_proxy'
  | 'amount_range_midpoint_proxy'
  | 'notional_proxy'
  | 'mentions_not_dollars'
  | 'source_unavailable';

export interface SignalActivityPlotPoint {
  source: MarketSignalSource;
  activity_date: string;
  date_basis: MarketSignalDateBasis;
  activity_count: number;
  size_value?: number | null;
  size_unit: MarketSignalSizeUnit;
  active_symbol_count: number;
  mapped_symbol_count: number;
  missing_symbol_count: number;
  buy_count: number;
  sell_count: number;
  mention_count: number;
  amount_lower_usd_sum?: number | null;
  amount_upper_usd_sum?: number | null;
  amount_midpoint_proxy_usd_sum?: number | null;
  net_amount_midpoint_proxy_usd?: number | null;
  notional_proxy_usd?: number | null;
  quality_flags: MarketSignalQualityFlag[];
}

export interface SignalActivityPlot {
  source: MarketSignalSource;
  label: string;
  size_unit: MarketSignalSizeUnit;
  points: SignalActivityPlotPoint[];
  unavailable_reason?: string | null;
  quality_flags: MarketSignalQualityFlag[];
}

export interface SignalActivityEvent {
  event_id: string;
  source: MarketSignalSource;
  activity_date: string;
  date_basis: MarketSignalDateBasis;
  event_time?: string | null;
  symbol?: string | null;
  issuer_name?: string | null;
  actor_name?: string | null;
  asset_name?: string | null;
  activity_type: MarketSignalActivityType;
  activity_label: string;
  size_value?: number | null;
  size_unit: MarketSignalSizeUnit;
  amount_lower_usd?: number | null;
  amount_upper_usd?: number | null;
  amount_bucket_label?: string | null;
  source_detail?: string | null;
  mapping_status: MarketSignalMappingStatus;
  confidence?: number | null;
  late_filing_days?: number | null;
  quality_flags: MarketSignalQualityFlag[];
  updated_at?: string | null;
}

export interface SignalActivityFreshness {
  source: MarketSignalSource;
  latest_activity_date?: string | null;
  latest_updated_at?: string | null;
  stale: boolean;
  stale_after_date?: string | null;
  unavailable_reason?: string | null;
}

export interface SignalActivityDataQuality {
  source: MarketSignalSource;
  row_count: number;
  mapped_symbol_count: number;
  missing_symbol_count: number;
  unmapped_symbol_count: number;
  unavailable_metric_columns: string[];
  excluded_tables: string[];
  quality_flags: MarketSignalQualityFlag[];
}

export interface SignalActivityScreenResponse {
  plots: SignalActivityPlot[];
  events: SignalActivityEvent[];
  freshness: SignalActivityFreshness[];
  data_quality: SignalActivityDataQuality[];
  total_events: number;
  limit: number;
  offset: number;
}

export interface MarketSignalsActivityRequest {
  sources?: MarketSignalSource[];
  fromDate?: string;
  toDate?: string;
  symbol?: string;
  query?: string;
  activityTypes?: string[];
  mappingStatuses?: string[];
  minimumSize?: number;
  minimumCount?: number;
  limit?: number;
  offset?: number;
}

export const MARKET_SIGNAL_SOURCES: MarketSignalSource[] = [
  'congressional_trading',
  'insider_trading',
  'wall_street_bets'
];

export const MarketSignalsService = {
  getActivity(filters: MarketSignalsActivityRequest = {}): Promise<SignalActivityScreenResponse> {
    return request<SignalActivityScreenResponse>('/market-signals/activity', {
      params: {
        sources: filters.sources?.length ? filters.sources : undefined,
        from: filters.fromDate || undefined,
        to_date: filters.toDate || undefined,
        symbol: filters.symbol || undefined,
        query: filters.query || undefined,
        activity_types: filters.activityTypes?.length ? filters.activityTypes : undefined,
        mapping_statuses: filters.mappingStatuses?.length ? filters.mappingStatuses : undefined,
        minimum_size: filters.minimumSize,
        minimum_count: filters.minimumCount,
        limit: filters.limit,
        offset: filters.offset
      }
    });
  }
};
