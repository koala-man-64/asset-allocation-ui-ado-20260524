import type { BacktestRunRequest } from '@/services/backtestApi';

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
    notes: ''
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

export function buildBacktestRunRequest(draft: BacktestDraft): BacktestRunRequest {
  const strategyName = optionalText(draft.strategyName);
  if (!strategyName) {
    throw new Error('Strategy name is required.');
  }

  const startTs = optionalText(draft.startTs);
  const endTs = optionalText(draft.endTs);
  if (!startTs || !endTs) {
    throw new Error('Start and end timestamps are required.');
  }

  const strategyVersion = intOrNull(draft.strategyVersion);

  return {
    strategyRef: {
      strategyName,
      strategyVersion: strategyVersion || undefined
    },
    startTs: new Date(startTs).toISOString(),
    endTs: new Date(endTs).toISOString(),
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

