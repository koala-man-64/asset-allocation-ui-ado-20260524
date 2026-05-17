import { request } from '@/services/apiService';
import type { TradeMetricFeedResponse } from '@asset-allocation/contracts';

export const tradeMetricsKeys = {
  all: () => ['trade-metrics'] as const,
  global: () => [...tradeMetricsKeys.all(), 'global'] as const
};

export const tradeMetricsApi = {
  getGlobal(signal?: AbortSignal): Promise<TradeMetricFeedResponse> {
    return request<TradeMetricFeedResponse>('/trade-metrics/global', { signal });
  }
};
