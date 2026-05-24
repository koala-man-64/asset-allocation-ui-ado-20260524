import type { ChartHighlightRange } from '@/features/stocks/stockChartTypes';
import { normalizeChartDate } from '@/features/stocks/stockChartUtils';
import { formatRegimeCode, REGIME_CODE_OPTIONS } from '@/features/configurations/lib/regimeGate';
import type { MarketData } from '@/types/data';
import type { RegimeSnapshot } from '@/types/regime';
import type { RegimeCode } from '@/types/strategy';

export const SPY_PREVIEW_SYMBOL = 'SPY';
export const SPY_PREVIEW_BAR_LIMIT = 252;

export interface RegimeSpyPreviewRange extends ChartHighlightRange {
  tradingDayCount: number;
  effectiveStartDate?: string | null;
  effectiveEndDate?: string | null;
}

export interface RegimeSpyPreviewBuildResult {
  ranges: RegimeSpyPreviewRange[];
  highlightedTradingDayCount: number;
  visibleTradingDayCount: number;
  matchedHistoryCount: number;
  visibleStartDate?: string;
  visibleEndDate?: string;
}

const VALID_REGIME_CODES = new Set(REGIME_CODE_OPTIONS.map((option) => option.value));

export function normalizePreviewDate(value: unknown): string | null {
  return normalizeChartDate(value);
}

export function getTrailingPreviewMarketData(
  marketData: MarketData[],
  limit = SPY_PREVIEW_BAR_LIMIT
): MarketData[] {
  const byDate = new Map<string, MarketData>();

  marketData.forEach((row) => {
    const date = normalizePreviewDate(row.date);
    if (!date) {
      return;
    }
    byDate.set(date, { ...row, date });
  });

  return Array.from(byDate.values())
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-Math.max(1, limit));
}

export function getPreviewRegimeCodes(
  marketData: MarketData[],
  historyRows: RegimeSnapshot[]
): RegimeCode[] {
  const visibleDates = new Set(
    marketData.map((row) => normalizePreviewDate(row.date)).filter(Boolean)
  );
  const codes = new Set<RegimeCode>();

  historyRows.forEach((row) => {
    const asOfDate = normalizePreviewDate(row.as_of_date);
    if (!asOfDate || !visibleDates.has(asOfDate)) {
      return;
    }

    getActiveRegimeCodes(row).forEach((code) => codes.add(code));
  });

  return REGIME_CODE_OPTIONS.map((option) => option.value).filter((code) => codes.has(code));
}

export function resolveDefaultPreviewRegimeCode(
  currentSnapshot: RegimeSnapshot | null | undefined,
  availableRegimeCodes: RegimeCode[]
): RegimeCode {
  const currentActiveRegime = getActiveRegimeCodes(currentSnapshot).find((code) =>
    VALID_REGIME_CODES.has(code)
  );
  if (currentActiveRegime) {
    return currentActiveRegime;
  }

  return availableRegimeCodes[0] ?? 'trending_up';
}

export function buildRegimeSpyPreviewRanges(
  marketData: MarketData[],
  historyRows: RegimeSnapshot[],
  regimeCode: RegimeCode
): RegimeSpyPreviewBuildResult {
  const sortedMarketData = getTrailingPreviewMarketData(marketData, marketData.length || 1);
  const visibleDates = sortedMarketData
    .map((row) => normalizePreviewDate(row.date))
    .filter((date): date is string => date !== null);
  const visibleDateIndex = new Map(visibleDates.map((date, index) => [date, index]));
  const selectedRowsByIndex = new Map<number, RegimeSnapshot>();

  historyRows.forEach((row) => {
    const asOfDate = normalizePreviewDate(row.as_of_date);
    if (!asOfDate || !getActiveRegimeCodes(row).includes(regimeCode)) {
      return;
    }

    const index = visibleDateIndex.get(asOfDate);
    if (index === undefined || selectedRowsByIndex.has(index)) {
      return;
    }

    selectedRowsByIndex.set(index, row);
  });

  const selectedIndices = Array.from(selectedRowsByIndex.keys()).sort(
    (left, right) => left - right
  );
  const ranges: RegimeSpyPreviewRange[] = [];
  let currentRange: number[] = [];

  const pushRange = () => {
    if (!currentRange.length) {
      return;
    }

    const startIndex = currentRange[0];
    const endIndex = currentRange[currentRange.length - 1];
    const startDate = visibleDates[startIndex];
    const endDate = visibleDates[endIndex];
    if (!startDate || !endDate) {
      currentRange = [];
      return;
    }

    const firstHistoryRow = selectedRowsByIndex.get(startIndex);
    const lastHistoryRow = selectedRowsByIndex.get(endIndex);
    const effectiveStartDate = normalizePreviewDate(firstHistoryRow?.effective_from_date);
    const effectiveEndDate = normalizePreviewDate(lastHistoryRow?.effective_from_date);
    const label = `${formatRegimeCode(regimeCode)} highlighted ${startDate} to ${endDate}`;

    ranges.push({
      id: `${regimeCode}-${startDate}-${endDate}`,
      startDate,
      endDate,
      label,
      title: `${label}. Effective from ${effectiveStartDate ?? 'n/a'} to ${
        effectiveEndDate ?? 'n/a'
      }.`,
      tradingDayCount: currentRange.length,
      effectiveStartDate,
      effectiveEndDate,
      color: 'color-mix(in srgb, var(--mcm-teal) 19%, transparent)'
    });
    currentRange = [];
  };

  selectedIndices.forEach((index) => {
    const previousIndex = currentRange[currentRange.length - 1];
    if (previousIndex === undefined || index === previousIndex + 1) {
      currentRange.push(index);
      return;
    }

    pushRange();
    currentRange.push(index);
  });
  pushRange();

  return {
    ranges,
    highlightedTradingDayCount: selectedIndices.length,
    visibleTradingDayCount: visibleDates.length,
    matchedHistoryCount: selectedIndices.length,
    visibleStartDate: visibleDates[0],
    visibleEndDate: visibleDates[visibleDates.length - 1]
  };
}

function getActiveRegimeCodes(snapshot?: RegimeSnapshot | null): RegimeCode[] {
  const activeRegimes = Array.isArray(snapshot?.active_regimes) ? snapshot.active_regimes : [];
  return activeRegimes.filter((code): code is RegimeCode =>
    VALID_REGIME_CODES.has(code as RegimeCode)
  );
}
