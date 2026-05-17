import { describe, expect, it } from 'vitest';

import {
  alignSeriesToDates,
  buildDefaultWindowRange,
  buildGoldSeriesPoints,
  clampWindowRange,
  inferGoldDomainDiscovery,
  nextAxisForPaneMove,
  sliceByWindow
} from '@/features/stocks/stockChartUtils';

describe('stockChartUtils', () => {
  it('discovers a usable date key and numeric columns from gold rows', () => {
    const discovery = inferGoldDomainDiscovery([
      { as_of: '2026-05-12', ticker: 'AAPL', score: 1.2, rank: '4', regime: 'up' },
      { as_of: '2026-05-13', ticker: 'AAPL', score: 1.4, rank: '3', regime: 'up' }
    ]);

    expect(discovery.dateKey).toBe('as_of');
    expect(discovery.numericColumns).toEqual(['rank', 'score']);
  });

  it('normalizes gold rows into sorted dated points', () => {
    const points = buildGoldSeriesPoints(
      [
        { as_of: '2026-05-13', score: '1.4' },
        { as_of: '2026-05-12', score: 1.2 },
        { as_of: 'invalid', score: 10 },
        { as_of: '2026-05-14', score: null }
      ],
      'as_of',
      'score'
    );

    expect(points).toEqual([
      { date: '2026-05-12', value: 1.2 },
      { date: '2026-05-13', value: 1.4 }
    ]);
  });

  it('aligns supplemental series to the silver history without filling gaps', () => {
    const aligned = alignSeriesToDates(
      ['2026-05-12', '2026-05-13', '2026-05-14'],
      [
        { date: '2026-05-12', value: 1.2 },
        { date: '2026-05-14', value: 1.8 }
      ]
    );

    expect(aligned).toEqual([
      { date: '2026-05-12', value: 1.2 },
      { date: '2026-05-13', value: null },
      { date: '2026-05-14', value: 1.8 }
    ]);
  });

  it('clamps and slices the visible date window safely', () => {
    const range = clampWindowRange({ startIndex: 4, endIndex: 2 }, 6);
    expect(range).toEqual({ startIndex: 4, endIndex: 4 });
    expect(buildDefaultWindowRange(3)).toEqual({ startIndex: 0, endIndex: 2 });
    expect(sliceByWindow(['a', 'b', 'c', 'd'], { startIndex: 1, endIndex: 2 })).toEqual([
      'b',
      'c'
    ]);
  });

  it('defaults series moved onto the price pane to the secondary axis', () => {
    expect(nextAxisForPaneMove('below', 'same', 'primary')).toBe('secondary');
    expect(nextAxisForPaneMove('same', 'below', 'secondary')).toBe('secondary');
    expect(nextAxisForPaneMove('above', 'below', 'primary')).toBe('primary');
  });
});
