import type {
  StrategyRiskExposureLimits,
  StrategyRiskStopLossBasis,
  StrategyRiskVixSpikeHaltPolicy,
  StrategyVolatilityMetric,
  VolatilityTolerance
} from '@/types/strategy';

export const POSITION_VOLATILITY_METRIC_OPTIONS: ReadonlyArray<{
  value: StrategyVolatilityMetric;
  label: string;
}> = [
  { value: 'realized_vol_20d', label: 'Realized Vol 20D' },
  { value: 'realized_vol_60d', label: 'Realized Vol 60D' },
  { value: 'atr_14d_pct_of_close', label: 'ATR 14D % Of Close' }
];

export const STRATEGY_VOLATILITY_METRIC_OPTIONS = POSITION_VOLATILITY_METRIC_OPTIONS.filter(
  (option) => option.value !== 'atr_14d_pct_of_close'
);

const VOLATILITY_METRIC_LABELS: Record<StrategyVolatilityMetric, string> = {
  realized_vol_20d: 'Realized Vol 20D',
  realized_vol_60d: 'Realized Vol 60D',
  atr_14d_pct_of_close: 'ATR 14D % Of Close'
};

export function formatRiskPercent(value?: number | null): string {
  if (value === undefined || value === null) {
    return 'Unset';
  }
  return `${value.toFixed(1)}%`;
}

export function formatVolatilityMetric(metric?: StrategyVolatilityMetric | null): string {
  return metric ? VOLATILITY_METRIC_LABELS[metric] : 'Unset';
}

export function formatVolatilityTolerance(tolerance?: VolatilityTolerance | null): string {
  if (!tolerance) {
    return 'Disabled';
  }
  return `${formatVolatilityMetric(tolerance.metric)} <= ${formatRiskPercent(tolerance.maxPct)}`;
}

export function formatVixSpikeHalt(policy?: StrategyRiskVixSpikeHaltPolicy | null): string {
  if (!policy) {
    return 'Unset';
  }

  return `VIX ${policy.threshold} / ${policy.streakBars} bars / ${policy.cooldownBars} cooldown`;
}

export function formatDrawdownStages(exposureLimits?: StrategyRiskExposureLimits | null): string {
  if (!exposureLimits) {
    return 'Disabled';
  }
  const reduce = formatRiskPercent(exposureLimits.drawdownReducePct);
  const block = formatRiskPercent(exposureLimits.drawdownBlockPct);
  if (reduce === 'Unset' && block === 'Unset') {
    return 'Disabled';
  }
  return `Reduce ${reduce} | Block ${block}`;
}

export function isNavDrawdownStopBasis(
  basis?: StrategyRiskStopLossBasis | null
): basis is StrategyRiskStopLossBasis {
  return basis === 'strategy_nav_drawdown' || basis === 'sleeve_nav_drawdown';
}
