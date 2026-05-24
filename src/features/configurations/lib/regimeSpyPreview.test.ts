import { describe, expect, it } from 'vitest';

import {
  buildRegimeSpyPreviewRanges,
  getPreviewRegimeCodes,
  getTrailingPreviewMarketData,
  normalizePreviewDate,
  resolveDefaultPreviewRegimeCode
} from '@/features/configurations/lib/regimeSpyPreview';
import type { MarketData } from '@/types/data';
import type { RegimeSnapshot } from '@/types/regime';
import type { RegimeCode } from '@/types/strategy';

function marketRow(date: string, close = 100): MarketData {
  return {
    date,
    open: close - 1,
    high: close + 1,
    low: close - 2,
    close,
    volume: 1_000_000
  };
}

function historyRow(
  asOfDate: string,
  activeRegimes: RegimeCode[],
  effectiveFromDate = asOfDate
): RegimeSnapshot {
  return {
    model_name: 'default-regime',
    model_version: 1,
    as_of_date: asOfDate,
    effective_from_date: effectiveFromDate,
    active_regimes: activeRegimes,
    signals: [],
    halt_flag: false
  };
}

describe('regime SPY preview helpers', () => {
  it('normalizes supported preview dates', () => {
    expect(normalizePreviewDate('2026-05-01T15:30:00Z')).toBe('2026-05-01');
    expect(normalizePreviewDate('bad-date')).toBeNull();
  });

  it('sorts, normalizes, and keeps the trailing market window', () => {
    const rows = [
      marketRow('2026-05-03', 103),
      marketRow('2026-05-01T20:00:00Z', 101),
      marketRow('2026-05-02', 102)
    ];

    expect(getTrailingPreviewMarketData(rows, 2).map((row) => row.date)).toEqual([
      '2026-05-02',
      '2026-05-03'
    ]);
  });

  it('aggregates adjacent selected trading days and skips unmatched history dates', () => {
    const marketRows = [
      marketRow('2026-05-01'),
      marketRow('2026-05-02'),
      marketRow('2026-05-03'),
      marketRow('2026-05-06')
    ];
    const historyRows = [
      historyRow('2026-05-01', ['trending_up'], '2026-05-02'),
      historyRow('2026-05-02', ['trending_up'], '2026-05-03'),
      historyRow('2026-05-04', ['trending_up']),
      historyRow('2026-05-06', ['trending_up'], '2026-05-07')
    ];

    const result = buildRegimeSpyPreviewRanges(marketRows, historyRows, 'trending_up');

    expect(result.highlightedTradingDayCount).toBe(3);
    expect(result.ranges).toMatchObject([
      {
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        tradingDayCount: 2,
        effectiveStartDate: '2026-05-02',
        effectiveEndDate: '2026-05-03'
      },
      {
        startDate: '2026-05-06',
        endDate: '2026-05-06',
        tradingDayCount: 1,
        effectiveStartDate: '2026-05-07',
        effectiveEndDate: '2026-05-07'
      }
    ]);
  });

  it('recognizes multiple active regimes on the same day', () => {
    const marketRows = [marketRow('2026-05-01'), marketRow('2026-05-02')];
    const historyRows = [
      historyRow('2026-05-01', ['trending_up', 'high_volatility']),
      historyRow('2026-05-02', ['trending_down'])
    ];

    expect(getPreviewRegimeCodes(marketRows, historyRows)).toEqual([
      'trending_up',
      'trending_down',
      'high_volatility'
    ]);
    expect(
      buildRegimeSpyPreviewRanges(marketRows, historyRows, 'high_volatility')
        .highlightedTradingDayCount
    ).toBe(1);
  });

  it('prefers the current active regime, then first regime with visible history', () => {
    const available = ['high_volatility'] as const;

    expect(
      resolveDefaultPreviewRegimeCode(historyRow('2026-05-01', ['trending_up']), [...available])
    ).toBe('trending_up');
    expect(resolveDefaultPreviewRegimeCode(null, [...available])).toBe('high_volatility');
  });
});
