import type {
  AxisPreference,
  ChartWindowRange,
  GoldDomain,
  GoldDomainDiscovery,
  GoldSeriesPoint,
  PanePlacement,
  ResolvedSeriesPoint
} from '@/features/stocks/stockChartTypes';

const DATE_FIELD_PRIORITY = [
  'date',
  'as_of',
  'asOf',
  'session_date',
  'trade_date',
  'filing_date',
  'target_date',
  'published_at',
  'updated_at',
  'timestamp'
] as const;

const NON_NUMERIC_FIELD_NAMES = new Set([
  'id',
  'ticker',
  'symbol',
  'name',
  'sub_domain',
  'domain',
  'sector',
  'industry',
  'currency',
  'exchange',
  'country',
  'status'
]);

export const GOLD_DOMAIN_OPTIONS: Array<{ value: GoldDomain; label: string }> = [
  { value: 'market', label: 'Gold Market' },
  { value: 'finance', label: 'Gold Finance' },
  { value: 'earnings', label: 'Gold Earnings' },
  { value: 'price-target', label: 'Gold Price Target' }
];

export function formatChartDateLabel(value: string): string {
  if (!value) {
    return '--';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric'
  });
}

export function formatFieldLabel(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function formatDomainLabel(domain: GoldDomain): string {
  return GOLD_DOMAIN_OPTIONS.find((option) => option.value === domain)?.label ?? formatFieldLabel(domain);
}

export function createSeriesId(domain: GoldDomain, column: string): string {
  return `${domain}:${column}`;
}

export function normalizeChartDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed.toISOString().slice(0, 10);
  }

  if (typeof value === 'number' || value instanceof Date) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed.toISOString().slice(0, 10);
  }

  return null;
}

export function coerceFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed.replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

export function inferGoldDomainDiscovery(rows: Record<string, unknown>[]): GoldDomainDiscovery {
  if (!rows.length) {
    return {
      dateKey: null,
      numericColumns: []
    };
  }

  const keys = Array.from(
    rows.reduce((next, row) => {
      Object.keys(row).forEach((key) => next.add(key));
      return next;
    }, new Set<string>())
  );

  const dateKey = inferDateKey(rows, keys);
  const numericColumns = inferNumericColumns(rows, keys, dateKey);

  return {
    dateKey,
    numericColumns
  };
}

function inferDateKey(rows: Record<string, unknown>[], keys: string[]): string | null {
  const prioritizedKeys = [...keys].sort((left, right) => {
    const leftPriority = dateFieldRank(left);
    const rightPriority = dateFieldRank(right);
    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }
    return left.localeCompare(right);
  });

  for (const key of prioritizedKeys) {
    const parseableCount = rows.reduce((count, row) => {
      return normalizeChartDate(row[key]) ? count + 1 : count;
    }, 0);
    if (parseableCount >= Math.min(2, rows.length)) {
      return key;
    }
  }

  return null;
}

function inferNumericColumns(
  rows: Record<string, unknown>[],
  keys: string[],
  dateKey: string | null
): string[] {
  return keys
    .filter((key) => {
      if (key === dateKey || NON_NUMERIC_FIELD_NAMES.has(key)) {
        return false;
      }

      let numericCount = 0;
      let invalidCount = 0;

      for (const row of rows) {
        const value = row[key];
        if (value === null || value === undefined || value === '') {
          continue;
        }

        if (coerceFiniteNumber(value) === null) {
          invalidCount += 1;
          continue;
        }

        numericCount += 1;
      }

      return numericCount > 0 && invalidCount === 0;
    })
    .sort((left, right) => left.localeCompare(right));
}

function dateFieldRank(value: string): number {
  const directMatch = DATE_FIELD_PRIORITY.indexOf(value as (typeof DATE_FIELD_PRIORITY)[number]);
  if (directMatch >= 0) {
    return directMatch;
  }

  if (value.toLowerCase().includes('date')) {
    return DATE_FIELD_PRIORITY.length + 1;
  }

  if (value.toLowerCase().includes('time')) {
    return DATE_FIELD_PRIORITY.length + 2;
  }

  return DATE_FIELD_PRIORITY.length + 10;
}

export function buildGoldSeriesPoints(
  rows: Record<string, unknown>[],
  dateKey: string,
  column: string
): GoldSeriesPoint[] {
  return rows
    .map((row) => {
      const date = normalizeChartDate(row[dateKey]);
      const value = coerceFiniteNumber(row[column]);
      if (!date || value === null) {
        return null;
      }

      return {
        date,
        value
      };
    })
    .filter((row): row is GoldSeriesPoint => row !== null)
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function alignSeriesToDates(
  dates: string[],
  points: GoldSeriesPoint[]
): ResolvedSeriesPoint[] {
  const valueByDate = new Map(points.map((point) => [point.date, point.value]));

  return dates.map((date) => ({
    date,
    value: valueByDate.has(date) ? valueByDate.get(date) ?? null : null
  }));
}

export function clampWindowRange(
  range: ChartWindowRange,
  length: number
): ChartWindowRange {
  const safeMax = Math.max(0, length - 1);
  const startIndex = clamp(range.startIndex, 0, safeMax);
  const endIndex = clamp(Math.max(range.endIndex, startIndex), startIndex, safeMax);

  return {
    startIndex,
    endIndex
  };
}

export function buildDefaultWindowRange(length: number): ChartWindowRange {
  return {
    startIndex: 0,
    endIndex: Math.max(0, length - 1)
  };
}

export function sliceByWindow<T>(rows: readonly T[], range: ChartWindowRange): T[] {
  if (!rows.length) {
    return [];
  }

  const nextRange = clampWindowRange(range, rows.length);
  return rows.slice(nextRange.startIndex, nextRange.endIndex + 1);
}

export function nextAxisForPaneMove(
  currentPane: PanePlacement,
  nextPane: PanePlacement,
  currentAxis: AxisPreference
): AxisPreference {
  if (currentPane !== 'same' && nextPane === 'same') {
    return 'secondary';
  }

  return currentAxis;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
