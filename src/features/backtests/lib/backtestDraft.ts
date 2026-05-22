import type { BacktestRunRequest } from '@/services/backtestApi';
import type { StrategyConfigWithRiskPolicy } from '@/types/strategy';

type JsonRecord = Record<string, unknown>;

export interface BacktestDraft {
  runName: string;
  strategyName: string;
  strategyVersion: string;
  startTs: string;
  endTs: string;
  barSize: string;
  initialCapital: string;
  benchmarkSymbol: string;
  commissionBps: string;
  slippageBps: string;
  notes: string;
  presetConfig?: StrategyConfigWithRiskPolicy | null;
  strategyConfig?: StrategyConfigWithRiskPolicy | null;
}

export function buildDefaultBacktestDraft(strategyName = ''): BacktestDraft {
  return {
    runName: '',
    strategyName,
    strategyVersion: '',
    startTs: '',
    endTs: '',
    barSize: '5m',
    initialCapital: '1000000',
    benchmarkSymbol: 'SPY',
    commissionBps: '1',
    slippageBps: '2',
    notes: '',
    presetConfig: null,
    strategyConfig: null
  };
}

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function intOrNull(value: string): number | null {
  const parsed = numberOrNull(value);
  return parsed === null ? null : Math.trunc(parsed);
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function dateOrError(value: string, label: string): string {
  const trimmed = optionalText(value);
  if (!trimmed) {
    throw new Error(`${label} timestamp is required.`);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${label} timestamp is invalid.`);
  }

  return parsed.toISOString();
}

function stableClone<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableNormalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableNormalize);
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.keys(value as JsonRecord)
    .sort()
    .reduce<JsonRecord>((acc, key) => {
      const next = (value as JsonRecord)[key];
      if (next !== undefined) {
        acc[key] = stableNormalize(next);
      }
      return acc;
    }, {});
}

function stableStringify(value: unknown): string {
  return JSON.stringify(stableNormalize(value));
}

function sectionChanged(
  baseline: StrategyConfigWithRiskPolicy | null | undefined,
  current: StrategyConfigWithRiskPolicy | null | undefined,
  keys: Array<keyof StrategyConfigWithRiskPolicy>
): boolean {
  return keys.some((key) => stableStringify(baseline?.[key]) !== stableStringify(current?.[key]));
}

export function cloneBacktestStrategyConfig(
  config: StrategyConfigWithRiskPolicy
): StrategyConfigWithRiskPolicy {
  return stableClone(config);
}

export function getStrategyConfigDirtyPaths(draft: BacktestDraft): string[] {
  const baseline = draft.presetConfig;
  const current = draft.strategyConfig;
  if (!baseline || !current) {
    return [];
  }

  const dirty: string[] = [];
  if (
    sectionChanged(baseline, current, [
      'topN',
      'lookbackWindow',
      'holdingPeriod',
      'longOnly',
      'barSize' as keyof StrategyConfigWithRiskPolicy,
      'costModel'
    ])
  ) {
    dirty.push('strategy execution');
  }
  if (
    sectionChanged(baseline, current, [
      'componentRefs',
      'universeConfigName',
      'universeConfigVersion',
      'rankingSchemaName',
      'rankingSchemaVersion',
      'riskPolicyName',
      'riskPolicyVersion',
      'riskProfileName',
      'riskProfileVersion',
      'exitRuleSetName',
      'exitRuleSetVersion'
    ])
  ) {
    dirty.push('component pins');
  }
  if (sectionChanged(baseline, current, ['universe'])) {
    dirty.push('universe');
  }
  if (
    sectionChanged(baseline, current, [
      'positionPolicy',
      'riskPolicy',
      'strategyRiskPolicy',
      'riskRegimeGate'
    ])
  ) {
    dirty.push('risk and position');
  }
  if (sectionChanged(baseline, current, ['rebalance', 'rebalancePolicy'])) {
    dirty.push('rebalance');
  }
  if (sectionChanged(baseline, current, ['intrabarConflictPolicy', 'exits', 'exitRegimeGate'])) {
    dirty.push('exit rules');
  }
  if (
    sectionChanged(baseline, current, [
      'regimeSource',
      'regimeGates',
      'regimePolicy',
      'regimePolicyConfigName',
      'regimePolicyConfigVersion'
    ])
  ) {
    dirty.push('regime routing');
  }
  return dirty;
}

export function isStrategyConfigDirty(draft: BacktestDraft): boolean {
  return getStrategyConfigDirtyPaths(draft).length > 0;
}

function hasRankingReference(config: StrategyConfigWithRiskPolicy): boolean {
  return Boolean(config.rankingSchemaName || config.componentRefs?.ranking?.name);
}

function hasUniverseReference(config: StrategyConfigWithRiskPolicy): boolean {
  return Boolean(
    config.universeConfigName || config.componentRefs?.universe?.name || config.universe
  );
}

function hasLegacyRegimeReference(config: StrategyConfigWithRiskPolicy): boolean {
  return Boolean(
    config.regimePolicyConfigName ||
    config.regimePolicyConfigVersion ||
    config.regimePolicy ||
    config.componentRefs?.regimePolicy
  );
}

export interface BacktestDraftValidation {
  valid: boolean;
  errors: string[];
  dirtyPaths: string[];
}

export function validateBacktestDraft(draft: BacktestDraft): BacktestDraftValidation {
  const errors: string[] = [];
  const dirtyPaths = getStrategyConfigDirtyPaths(draft);
  const strategyName = optionalText(draft.strategyName);

  if (!strategyName) {
    errors.push('Strategy name is required.');
  }

  let startTs = '';
  let endTs = '';
  try {
    startTs = dateOrError(draft.startTs, 'Start');
  } catch (error) {
    errors.push((error as Error).message);
  }
  try {
    endTs = dateOrError(draft.endTs, 'End');
  } catch (error) {
    errors.push((error as Error).message);
  }
  if (startTs && endTs && new Date(startTs).getTime() >= new Date(endTs).getTime()) {
    errors.push('End timestamp must be after start timestamp.');
  }

  const capital = numberOrNull(draft.initialCapital);
  if (capital !== null && capital <= 0) {
    errors.push('Initial capital must be greater than zero.');
  }
  const commission = numberOrNull(draft.commissionBps);
  if (commission !== null && commission < 0) {
    errors.push('Commission bps cannot be negative.');
  }
  const slippage = numberOrNull(draft.slippageBps);
  if (slippage !== null && slippage < 0) {
    errors.push('Slippage bps cannot be negative.');
  }

  if (dirtyPaths.length) {
    const config = draft.strategyConfig;
    if (!config) {
      errors.push('Modified strategy configuration is missing.');
    } else {
      if ((config.costModel ?? 'default') !== 'default') {
        errors.push("Inline backtests currently require strategyConfig.costModel='default'.");
      }
      const rebalancePolicy = config.rebalancePolicy as
        | { frequency?: unknown; cadence?: unknown }
        | null
        | undefined;
      if (rebalancePolicy?.frequency === 'manual' || rebalancePolicy?.cadence === 'manual') {
        errors.push('Inline backtests do not support manual rebalance frequency.');
      }
      if (!hasRankingReference(config)) {
        errors.push('Ranking schema reference is required.');
      }
      if (!hasUniverseReference(config)) {
        errors.push('Universe reference or inline universe definition is required.');
      }
      if (!config.regimeSource && hasLegacyRegimeReference(config)) {
        errors.push('Legacy regime policy references require a normalized regimeSource.');
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    dirtyPaths
  };
}

function strategyConfigForRequest(config: StrategyConfigWithRiskPolicy): JsonRecord {
  return {
    ...stableClone(config),
    costModel: config.costModel ?? 'default'
  } as unknown as JsonRecord;
}

export function buildBacktestRunRequest(draft: BacktestDraft): BacktestRunRequest {
  const strategyName = optionalText(draft.strategyName);
  if (!strategyName) {
    throw new Error('Strategy name is required.');
  }

  const validation = validateBacktestDraft(draft);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const strategyVersion = intOrNull(draft.strategyVersion);
  const modified = validation.dirtyPaths.length > 0;
  const strategyInput = modified
    ? {
        strategyConfig: strategyConfigForRequest(draft.strategyConfig!)
      }
    : {
        strategyRef: {
          strategyName,
          strategyVersion: strategyVersion || undefined
        }
      };

  return {
    ...strategyInput,
    startTs: dateOrError(draft.startTs, 'Start'),
    endTs: dateOrError(draft.endTs, 'End'),
    barSize: optionalText(draft.barSize) || '5m',
    runName: optionalText(draft.runName) || undefined,
    executionSettings: {
      initialCapital: numberOrNull(draft.initialCapital),
      benchmarkSymbol: optionalText(draft.benchmarkSymbol),
      executionModel: 'simple_bps',
      commissionBps: numberOrNull(draft.commissionBps),
      slippageBps: numberOrNull(draft.slippageBps),
      notes: draft.notes.trim()
    }
  };
}
