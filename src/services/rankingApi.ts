import { request } from '@/services/apiService';
import type {
  RankingCatalogResponse,
  RankingMaterializationSummary,
  RankingPreviewResponse,
  RankingSchemaConfig,
  RankingSchemaDraftGenerationRequest,
  RankingSchemaDraftGenerationResponse,
  RankingSchemaLibraryDetail,
  RankingSchemaDetail,
  RankingSchemaRevision,
  RankingSchemaSummary
} from '@/types/strategy';

export const rankingApi = {
  async listRankingSchemas(signal?: AbortSignal): Promise<RankingSchemaSummary[]> {
    return request<RankingSchemaSummary[]>('/rankings/', { signal });
  },

  async getRankingSchemaDetail(
    name: string,
    signal?: AbortSignal
  ): Promise<RankingSchemaLibraryDetail> {
    return request<RankingSchemaLibraryDetail>(`/rankings/${encodeURIComponent(name)}/detail`, {
      signal
    });
  },

  async getRankingSchemaRevision(
    name: string,
    version: number,
    signal?: AbortSignal
  ): Promise<RankingSchemaRevision> {
    return request<RankingSchemaRevision>(
      `/rankings/${encodeURIComponent(name)}/revisions/${encodeURIComponent(String(version))}`,
      { signal }
    );
  },

  async getRankingCatalog(signal?: AbortSignal): Promise<RankingCatalogResponse> {
    return request<RankingCatalogResponse>('/rankings/catalog', { signal });
  },

  async saveRankingSchema(
    payload: RankingSchemaDetail,
    signal?: AbortSignal
  ): Promise<{ status: string; message: string; version: number }> {
    const { regimeGate: _legacyRegimeGate, ...config } = payload.config as RankingSchemaDetail['config'] & {
      regimeGate?: unknown;
    };

    return request<{ status: string; message: string; version: number }>('/rankings/', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        description: payload.description || '',
        status: payload.status || 'draft',
        intendedUse: payload.intendedUse || 'research',
        thesis: payload.thesis || '',
        whatToMonitor: payload.whatToMonitor || [],
        config
      }),
      signal
    });
  },

  async deleteRankingSchema(
    name: string,
    signal?: AbortSignal
  ): Promise<{ status: string; message: string }> {
    return request<{ status: string; message: string }>(`/rankings/${encodeURIComponent(name)}`, {
      method: 'DELETE',
      signal
    });
  },

  async previewRanking(
    payload: {
      strategyName: string;
      asOfDate: string;
      limit?: number;
      schemaName?: string;
      schema?: RankingSchemaConfig;
    },
    signal?: AbortSignal
  ): Promise<RankingPreviewResponse> {
    return request<RankingPreviewResponse>('/rankings/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  async generateDraft(
    payload: RankingSchemaDraftGenerationRequest,
    signal?: AbortSignal
  ): Promise<RankingSchemaDraftGenerationResponse> {
    return request<RankingSchemaDraftGenerationResponse>('/rankings/generate-draft', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  async materializeRankings(
    payload: {
      strategyName: string;
      startDate?: string;
      endDate?: string;
    },
    signal?: AbortSignal
  ): Promise<RankingMaterializationSummary> {
    return request<RankingMaterializationSummary>('/rankings/materialize', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  }
};
