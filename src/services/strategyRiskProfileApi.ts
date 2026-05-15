import { request } from '@/services/apiService';
import type {
  ConfigMutationResponse,
  ConfigSaveResponse,
  StrategyRiskProfileDetail,
  StrategyRiskProfileSummary,
  StrategyRiskProfileUpsertRequest
} from '@/types/strategy';

export const strategyRiskProfileApi = {
  async listStrategyRiskProfiles(signal?: AbortSignal): Promise<StrategyRiskProfileSummary[]> {
    return request<StrategyRiskProfileSummary[]>('/strategy-risk-profiles/', { signal });
  },

  async getStrategyRiskProfileDetail(
    name: string,
    signal?: AbortSignal
  ): Promise<StrategyRiskProfileDetail> {
    return request<StrategyRiskProfileDetail>(
      `/strategy-risk-profiles/${encodeURIComponent(name)}/detail`,
      { signal }
    );
  },

  async saveStrategyRiskProfile(
    payload: StrategyRiskProfileUpsertRequest,
    signal?: AbortSignal
  ): Promise<ConfigSaveResponse> {
    return request<ConfigSaveResponse>('/strategy-risk-profiles/', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  async deleteStrategyRiskProfile(
    name: string,
    signal?: AbortSignal
  ): Promise<ConfigMutationResponse> {
    return request<ConfigMutationResponse>(`/strategy-risk-profiles/${encodeURIComponent(name)}`, {
      method: 'DELETE',
      signal
    });
  }
};
