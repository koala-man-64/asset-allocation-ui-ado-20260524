import type { RegimeSnapshot } from '@/types/regime';
import type { RegimeCode, RegimeGateConfig } from '@/types/strategy';

export const REGIME_CODE_OPTIONS: Array<{ value: RegimeCode; label: string }> = [
  { value: 'trending_up', label: 'Trending Up' },
  { value: 'trending_down', label: 'Trending Down' },
  { value: 'mean_reverting', label: 'Mean Reverting' },
  { value: 'low_volatility', label: 'Low Volatility' },
  { value: 'high_volatility', label: 'High Volatility' },
  { value: 'liquidity_stress', label: 'Liquidity Stress' },
  { value: 'macro_alignment', label: 'Macro Alignment' },
  { value: 'unclassified', label: 'Unclassified' }
];

export type RegimeGateSnapshotState = 'checking' | 'available' | 'unavailable';
export type RegimeGateLiveState = 'checking' | 'active' | 'inactive' | 'unavailable';

export function formatRegimeCode(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function normalizeRegimeGate(gate?: RegimeGateConfig | null): RegimeGateConfig {
  return {
    blockedRegimes: Array.from(new Set(gate?.blockedRegimes || []))
  };
}

export function coerceRegimeGate(gate: unknown): RegimeGateConfig {
  const candidate = gate as { blockedRegimes?: unknown } | null | undefined;
  const blockedRegimes = Array.isArray(candidate?.blockedRegimes)
    ? candidate.blockedRegimes.filter((value): value is string => typeof value === 'string')
    : [];

  return normalizeRegimeGate({
    blockedRegimes: blockedRegimes as RegimeCode[]
  });
}

export function getBlockedRegimes(gate?: RegimeGateConfig | null): RegimeCode[] {
  return normalizeRegimeGate(gate).blockedRegimes;
}

export function summarizeBlockedRegimes(gate?: RegimeGateConfig | null): string {
  const blockedRegimes = getBlockedRegimes(gate);
  if (!blockedRegimes.length) {
    return 'No blocked regimes.';
  }
  return blockedRegimes.map(formatRegimeCode).join(', ');
}

export function getActiveRegimeCodes(snapshot?: RegimeSnapshot | null): RegimeCode[] {
  const candidate = snapshot as
    | (RegimeSnapshot & { active_regimes?: RegimeCode[] })
    | null
    | undefined;
  const activeRegimes = candidate?.active_regimes || [];
  return Array.isArray(activeRegimes) ? Array.from(new Set(activeRegimes)) : [];
}

export function getRegimeGateLiveState(
  gate: RegimeGateConfig | null | undefined,
  snapshotState: RegimeGateSnapshotState,
  currentSnapshot?: RegimeSnapshot | null
): RegimeGateLiveState {
  const blockedRegimes = getBlockedRegimes(gate);
  if (!blockedRegimes.length) {
    return 'active';
  }

  if (snapshotState === 'checking') {
    return 'checking';
  }

  if (snapshotState === 'unavailable') {
    return 'unavailable';
  }

  const activeRegimes = getActiveRegimeCodes(currentSnapshot);
  if (!activeRegimes.length) {
    return 'unavailable';
  }

  return activeRegimes.some((code) => blockedRegimes.includes(code)) ? 'inactive' : 'active';
}
