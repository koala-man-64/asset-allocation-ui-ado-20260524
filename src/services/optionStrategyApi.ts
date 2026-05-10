import { request } from '@/services/apiService';

export type OptionStrategySupportFlagsView = {
  researchBacktestSupported: boolean;
  brokerPreviewSupported: boolean;
  liveSubmitSupported: boolean;
  blockedReason?: string | null;
};

export type OptionStrategyTemplateView = {
  strategyId: string;
  displayName: string;
  payoffFamily: string;
  stage: string;
  approvalLevel: number;
  minLegs: number;
  maxLegs: number;
  usesStockOverlay?: boolean;
  requiresStockPosition?: boolean;
  requiresCashSecuring?: boolean;
  definedRisk?: boolean;
  netPremiumDirection?: string;
  lifecycleModelRequired?: boolean;
  support: OptionStrategySupportFlagsView;
  summary: string;
  notes?: string[];
};

export type OptionStrategyExclusionView = {
  strategyId: string;
  reason: string;
};

export type OptionStrategyLadderResponseView = {
  templates: OptionStrategyTemplateView[];
  exclusions: OptionStrategyExclusionView[];
};

export const optionStrategyKeys = {
  all: () => ['option-strategies'] as const,
  ladder: () => [...optionStrategyKeys.all(), 'ladder'] as const
};

export const optionStrategyApi = {
  getLadder(signal?: AbortSignal): Promise<OptionStrategyLadderResponseView> {
    return request<OptionStrategyLadderResponseView>('/option-strategies/ladder', { signal });
  }
};
