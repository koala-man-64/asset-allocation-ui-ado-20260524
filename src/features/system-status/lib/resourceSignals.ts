import type { ResourceSignal } from '@/types/strategy';

/**
 * Canonical signal-name lookup tables for CPU / memory metrics emitted by
 * Container Apps + Container App Jobs. Centralised so the System Status
 * surfaces (`DomainLayerComparisonPanel`, `JobLogStreamPanel`, and the new
 * `JobDetailSheetSignalsTab`) all agree on which raw signal names map to
 * percent vs. raw (nanocores / bytes) representations.
 */
export const CPU_USAGE_PERCENT_SIGNAL_NAMES = [
  'cpupercent',
  'cpupercentage',
  'cpuusagepercent',
  'cpuusage'
] as const;

export const CPU_USAGE_RAW_SIGNAL_NAMES = ['usagenanocores'] as const;

export const MEMORY_USAGE_PERCENT_SIGNAL_NAMES = [
  'memorypercent',
  'memoryusagepercent',
  'memoryusage'
] as const;

export const MEMORY_USAGE_RAW_SIGNAL_NAMES = [
  'usagebytes',
  'memoryworkingsetbytes',
  'workingsetbytes',
  'memorybytes'
] as const;

export const REPLICA_COUNT_SIGNAL_NAMES = [
  'replicas',
  'replicacount',
  'desiredreplicas',
  'currentreplicas',
  'runningreplicas',
  'replicacurrent'
] as const;

/**
 * Lowercase + strip everything except alphanumerics. Lets fuzzy comparisons
 * treat `Cpu_Percent`, `cpu.percent`, and `CPUPercent` as the same key.
 */
export function normalizeSignalName(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Locate the first signal whose normalized name matches one of the preferred
 * names. Falls back to substring matching so callers can supply both broad
 * (`usagebytes`) and narrow (`memoryworkingsetbytes`) name candidates without
 * worrying about ordering.
 */
export function findSignal(
  signals: ResourceSignal[] | null | undefined,
  preferredNames: readonly string[]
): ResourceSignal | null {
  if (!Array.isArray(signals) || signals.length === 0) {
    return null;
  }

  const normalizedSignals = signals.map((signal) => ({
    signal,
    name: normalizeSignalName(signal?.name)
  }));

  for (const preferredName of preferredNames) {
    const normalizedPreferredName = normalizeSignalName(preferredName);
    if (!normalizedPreferredName) continue;

    const exactMatch = normalizedSignals.find((entry) => entry.name === normalizedPreferredName);
    if (exactMatch) {
      return exactMatch.signal;
    }

    const broadMatch = normalizedSignals.find(
      (entry) =>
        entry.name &&
        (entry.name.includes(normalizedPreferredName) ||
          normalizedPreferredName.includes(entry.name))
    );
    if (broadMatch) {
      return broadMatch.signal;
    }
  }

  return null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatMetricNumber(value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits
  }).format(value);
}

/**
 * Format a CPU percent value (0-100). Returns `'-'` when the input is null or
 * NaN. Used by tabular surfaces where consistent fractional precision matters.
 */
export function formatCpuPercent(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '-';
  return `${formatMetricNumber(value, value >= 10 ? 0 : 1)}%`;
}

/**
 * Format a raw CPU value (usually in nanocores). Returns `'-'` when invalid.
 * Falls back to formatting the number when units cannot be inferred.
 */
export function formatCpuRaw(value: number | null | undefined, unit?: string | null): string {
  if (!isFiniteNumber(value)) return '-';
  const normalizedUnit = normalizeSignalName(unit);
  if (normalizedUnit.includes('nanocore')) {
    const cores = value / 1_000_000_000;
    const maximumFractionDigits = cores >= 10 ? 1 : cores >= 1 ? 2 : 3;
    return `${formatMetricNumber(cores, maximumFractionDigits)} cores`;
  }
  if (normalizedUnit.includes('percent')) {
    return formatCpuPercent(value);
  }
  const suffix = String(unit || '').trim();
  const text = formatMetricNumber(value, 1);
  return suffix ? `${text} ${suffix}` : text;
}

/**
 * Format a memory percent value (0-100). Returns `'-'` when invalid.
 */
export function formatMemoryPercent(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '-';
  return `${formatMetricNumber(value, value >= 10 ? 0 : 1)}%`;
}

/**
 * Format a memory bytes value into the most readable binary unit. Returns
 * `'-'` when invalid. Falls back to a unit-prefixed number when the value is
 * already in a non-byte unit (e.g. `MiB`).
 */
export function formatMemoryBytes(value: number | null | undefined, unit?: string | null): string {
  if (!isFiniteNumber(value)) return '-';
  const normalizedUnit = normalizeSignalName(unit);
  if (normalizedUnit.includes('percent')) {
    return formatMemoryPercent(value);
  }
  if (!normalizedUnit || normalizedUnit.includes('byte')) {
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    const sign = value < 0 ? -1 : 1;
    let scaled = Math.abs(value);
    let unitIndex = 0;

    while (scaled >= 1024 && unitIndex < units.length - 1) {
      scaled /= 1024;
      unitIndex += 1;
    }

    const maximumFractionDigits = scaled >= 100 || unitIndex === 0 ? 0 : scaled >= 10 ? 1 : 2;
    return `${formatMetricNumber(sign * scaled, maximumFractionDigits)} ${units[unitIndex]}`;
  }
  const suffix = String(unit || '').trim();
  const text = formatMetricNumber(value, 1);
  return suffix ? `${text} ${suffix}` : text;
}

/**
 * When multiple replicas emit the same signal, callers usually want the one
 * whose name matches the preferred candidate AND whose timestamp is most
 * recent. This is intentionally tolerant of missing timestamps — signals
 * without parseable timestamps are kept as a fallback when nothing else is
 * available.
 */
export function pickReplicaSignal(
  signals: ResourceSignal[] | null | undefined,
  preferredNames: readonly string[]
): ResourceSignal | null {
  if (!Array.isArray(signals) || signals.length === 0) return null;

  const candidates = signals.filter((signal) => {
    if (!signal) return false;
    const name = normalizeSignalName(signal.name);
    return preferredNames.some((preferred) => {
      const target = normalizeSignalName(preferred);
      if (!target) return false;
      return name === target || name.includes(target) || target.includes(name);
    });
  });

  if (candidates.length === 0) {
    return findSignal(signals, preferredNames);
  }

  let best: ResourceSignal | null = null;
  let bestTs = Number.NEGATIVE_INFINITY;
  for (const candidate of candidates) {
    const parsed = candidate.timestamp ? Date.parse(candidate.timestamp) : NaN;
    const ts = Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
    if (!best || ts > bestTs) {
      best = candidate;
      bestTs = ts;
    }
  }

  return best;
}
