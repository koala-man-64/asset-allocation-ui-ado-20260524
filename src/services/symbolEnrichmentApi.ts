import type {
  SymbolCleanupRunReviewResponse as ContractSymbolCleanupRunReviewResponse,
  SymbolCleanupRunSummary as ContractSymbolCleanupRunSummary,
  SymbolCleanupWorkReviewItem as ContractSymbolCleanupWorkReviewItem,
  SymbolProfileValues as ContractSymbolProfileValues
} from '@asset-allocation/contracts';

import { request } from '@/services/apiService';

export type SymbolCleanupStatus = ContractSymbolCleanupRunSummary['status'];
export type SymbolWorkStatus = ContractSymbolCleanupWorkReviewItem['status'];
export type SymbolSourceKind = 'provider' | 'ai' | 'derived' | 'override';
export type SymbolValidationStatus = 'accepted' | 'rejected' | 'pending' | 'locked';
export type SymbolOverwriteMode = 'fill_missing' | 'full_reconcile';
export type SymbolEnrichmentField = ContractSymbolCleanupWorkReviewItem['requestedFields'][number];
export type SymbolProfileValues = ContractSymbolProfileValues;
export type SymbolCleanupRunSummary = ContractSymbolCleanupRunSummary;
export type SymbolEnrichmentResolveResult = NonNullable<
  ContractSymbolCleanupWorkReviewItem['result']
>;
export type SymbolCleanupWorkReviewItem = ContractSymbolCleanupWorkReviewItem;
export type SymbolCleanupRunReviewResponse = ContractSymbolCleanupRunReviewResponse;

export interface SymbolEnrichmentSummary {
  backlogCount: number;
  lastRun?: SymbolCleanupRunSummary | null;
  activeRun?: SymbolCleanupRunSummary | null;
  validationFailureCount: number;
  lockCount: number;
}

export interface SymbolEnrichmentSymbolListItem {
  symbol: string;
  name?: string | null;
  status: SymbolValidationStatus;
  sourceKind: SymbolSourceKind;
  updatedAt?: string | null;
  missingFieldCount: number;
  lockedFieldCount: number;
  dataCompletenessScore?: number | null;
}

export interface SymbolProviderFacts {
  symbol: string;
  name?: string | null;
  description?: string | null;
  sector?: string | null;
  industry?: string | null;
  industry2?: string | null;
  country?: string | null;
  exchange?: string | null;
  assetType?: string | null;
  ipoDate?: string | null;
  delistingDate?: string | null;
  status?: string | null;
  isOptionable?: boolean | null;
  sourceNasdaq?: boolean | null;
  sourceMassive?: boolean | null;
  sourceAlphaVantage?: boolean | null;
}

export interface SymbolProfileCurrent extends SymbolProfileValues {
  symbol: string;
  sourceKind: SymbolSourceKind;
  sourceFingerprint?: string | null;
  aiModel?: string | null;
  aiConfidence?: number | null;
  validationStatus: SymbolValidationStatus;
  marketCapUsd?: number | null;
  marketCapBucket?: string | null;
  avgDollarVolume20d?: number | null;
  liquidityBucket?: string | null;
  isTradeableCommonEquity?: boolean | null;
  dataCompletenessScore?: number | null;
  updatedAt?: string | null;
}

export interface SymbolProfileHistoryEntry {
  historyId: string;
  symbol: string;
  fieldName: SymbolEnrichmentField;
  previousValue?: string | number | boolean | null;
  newValue?: string | number | boolean | null;
  sourceKind: SymbolSourceKind;
  aiModel?: string | null;
  aiConfidence?: number | null;
  changeReason?: string | null;
  runId?: string | null;
  updatedAt: string;
}

export interface SymbolProfileOverride {
  symbol: string;
  fieldName: SymbolEnrichmentField;
  value?: string | number | boolean | null;
  isLocked: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface SymbolEnrichmentSymbolDetail {
  providerFacts: SymbolProviderFacts;
  currentProfile?: SymbolProfileCurrent | null;
  overrides: SymbolProfileOverride[];
  history: SymbolProfileHistoryEntry[];
}

export interface SymbolEnrichmentEnqueueRequest {
  symbols?: string[];
  fullScan?: boolean;
  overwriteMode?: SymbolOverwriteMode;
  maxSymbols?: number | null;
}

export const symbolEnrichmentApi = {
  async getSummary(signal?: AbortSignal): Promise<SymbolEnrichmentSummary> {
    return request<SymbolEnrichmentSummary>('/system/symbol-enrichment/summary', { signal });
  },

  async listRuns(params: { limit?: number; offset?: number } = {}, signal?: AbortSignal) {
    return request<SymbolCleanupRunSummary[]>('/system/symbol-enrichment/runs', {
      params,
      signal
    });
  },

  async getRunWorkItems(
    runId: string,
    params: { status?: SymbolWorkStatus; limit?: number; offset?: number } = {},
    signal?: AbortSignal
  ) {
    return request<SymbolCleanupRunReviewResponse>(
      `/system/symbol-enrichment/runs/${encodeURIComponent(runId)}/work`,
      {
        params,
        signal
      }
    );
  },

  async listSymbols(
    params: { q?: string; limit?: number; offset?: number } = {},
    signal?: AbortSignal
  ) {
    return request<SymbolEnrichmentSymbolListItem[]>('/system/symbol-enrichment/symbols', {
      params,
      signal
    });
  },

  async getSymbolDetail(symbol: string, signal?: AbortSignal) {
    return request<SymbolEnrichmentSymbolDetail>(
      `/system/symbol-enrichment/symbols/${encodeURIComponent(symbol)}`,
      { signal }
    );
  },

  async enqueue(payload: SymbolEnrichmentEnqueueRequest, signal?: AbortSignal) {
    return request<SymbolCleanupRunSummary>('/system/symbol-enrichment/enqueue', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  async saveOverrides(symbol: string, overrides: SymbolProfileOverride[], signal?: AbortSignal) {
    return request<SymbolProfileOverride[]>(
      `/system/symbol-enrichment/overrides/${encodeURIComponent(symbol)}`,
      {
        method: 'PUT',
        body: JSON.stringify(overrides),
        signal
      }
    );
  }
};
