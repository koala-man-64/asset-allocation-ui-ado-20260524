import { request } from './apiService';
import type {
  SignalActivityEvent,
  SignalActivityPlot,
  SignalActivityPlotPoint,
  SignalActivityScreenRequest,
  SignalActivityScreenResponse
} from '@asset-allocation/contracts';

export type {
  SignalActivityDataQuality,
  SignalActivityEvent,
  SignalActivityFreshness,
  SignalActivityPlot,
  SignalActivityPlotPoint,
  SignalActivityScreenResponse
} from '@asset-allocation/contracts';

export type MarketSignalSource = SignalActivityPlot['source'];
export type MarketSignalDateBasis = SignalActivityPlotPoint['date_basis'];
export type MarketSignalActivityType = SignalActivityEvent['activity_type'];
export type MarketSignalMappingStatus = SignalActivityEvent['mapping_status'];
export type MarketSignalSizeUnit = SignalActivityPlotPoint['size_unit'];
export type MarketSignalQualityFlag = SignalActivityPlotPoint['quality_flags'][number];

export interface MarketSignalsActivityRequest {
  sources?: SignalActivityScreenRequest['sources'];
  fromDate?: string;
  toDate?: string;
  symbol?: string;
  query?: string;
  activityTypes?: SignalActivityScreenRequest['activity_types'];
  mappingStatuses?: SignalActivityScreenRequest['mapping_statuses'];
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
