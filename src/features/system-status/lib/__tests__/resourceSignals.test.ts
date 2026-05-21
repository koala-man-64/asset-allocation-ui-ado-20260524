import { describe, expect, it } from 'vitest';

import {
  CPU_USAGE_PERCENT_SIGNAL_NAMES,
  CPU_USAGE_RAW_SIGNAL_NAMES,
  MEMORY_USAGE_PERCENT_SIGNAL_NAMES,
  MEMORY_USAGE_RAW_SIGNAL_NAMES,
  REPLICA_COUNT_SIGNAL_NAMES,
  findSignal,
  formatCpuPercent,
  formatCpuRaw,
  formatMemoryBytes,
  formatMemoryPercent,
  normalizeSignalName,
  pickReplicaSignal
} from '@/features/system-status/lib/resourceSignals';
import type { ResourceSignal } from '@/types/strategy';

const buildSignal = (overrides: Partial<ResourceSignal>): ResourceSignal => ({
  name: overrides.name ?? '',
  value: overrides.value ?? null,
  unit: overrides.unit ?? '',
  timestamp: overrides.timestamp ?? '',
  status: overrides.status ?? 'unknown',
  source: overrides.source
});

describe('resourceSignals constants', () => {
  it('exports stable CPU percent name candidates', () => {
    expect(CPU_USAGE_PERCENT_SIGNAL_NAMES).toEqual([
      'cpupercent',
      'cpupercentage',
      'cpuusagepercent',
      'cpuusage'
    ]);
  });

  it('exports stable CPU raw name candidates', () => {
    expect(CPU_USAGE_RAW_SIGNAL_NAMES).toEqual(['usagenanocores']);
  });

  it('exports stable Memory percent name candidates', () => {
    expect(MEMORY_USAGE_PERCENT_SIGNAL_NAMES).toEqual([
      'memorypercent',
      'memoryusagepercent',
      'memoryusage'
    ]);
  });

  it('exports stable Memory raw name candidates', () => {
    expect(MEMORY_USAGE_RAW_SIGNAL_NAMES).toEqual([
      'usagebytes',
      'memoryworkingsetbytes',
      'workingsetbytes',
      'memorybytes'
    ]);
  });

  it('exports replica-count name candidates', () => {
    expect(REPLICA_COUNT_SIGNAL_NAMES.length).toBeGreaterThan(0);
    expect(REPLICA_COUNT_SIGNAL_NAMES).toContain('replicas');
  });
});

describe('normalizeSignalName', () => {
  it('lowercases and strips non-alphanumeric characters', () => {
    expect(normalizeSignalName('Cpu_Percent')).toBe('cpupercent');
    expect(normalizeSignalName('  CPU-Percent  ')).toBe('cpupercent');
    expect(normalizeSignalName('memory.working.set.bytes')).toBe('memoryworkingsetbytes');
  });

  it('returns empty string for nullish inputs', () => {
    expect(normalizeSignalName(null)).toBe('');
    expect(normalizeSignalName(undefined)).toBe('');
    expect(normalizeSignalName('')).toBe('');
  });
});

describe('findSignal', () => {
  it('returns null for empty or non-array inputs', () => {
    expect(findSignal(null, CPU_USAGE_PERCENT_SIGNAL_NAMES)).toBeNull();
    expect(findSignal(undefined, CPU_USAGE_PERCENT_SIGNAL_NAMES)).toBeNull();
    expect(findSignal([], CPU_USAGE_PERCENT_SIGNAL_NAMES)).toBeNull();
  });

  it('finds an exact normalized match', () => {
    const signals = [
      buildSignal({ name: 'CpuPercent', value: 42 }),
      buildSignal({ name: 'MemoryBytes', value: 1024 })
    ];
    const found = findSignal(signals, CPU_USAGE_PERCENT_SIGNAL_NAMES);
    expect(found?.name).toBe('CpuPercent');
  });

  it('falls back to substring matches', () => {
    const signals = [buildSignal({ name: 'memory_working_set_bytes', value: 12 })];
    const found = findSignal(signals, MEMORY_USAGE_RAW_SIGNAL_NAMES);
    expect(found?.name).toBe('memory_working_set_bytes');
  });

  it('returns null when no candidate matches', () => {
    const signals = [buildSignal({ name: 'GcPauseMs', value: 5 })];
    expect(findSignal(signals, CPU_USAGE_PERCENT_SIGNAL_NAMES)).toBeNull();
  });
});

describe('formatCpuPercent', () => {
  it('returns dash for null/undefined/NaN', () => {
    expect(formatCpuPercent(null)).toBe('-');
    expect(formatCpuPercent(undefined)).toBe('-');
    expect(formatCpuPercent(Number.NaN)).toBe('-');
  });

  it('drops fractional digits for >= 10', () => {
    expect(formatCpuPercent(42)).toBe('42%');
  });

  it('keeps one fractional digit for < 10', () => {
    expect(formatCpuPercent(3.45)).toBe('3.5%');
  });
});

describe('formatCpuRaw', () => {
  it('returns cores when unit is nanocores', () => {
    expect(formatCpuRaw(1_500_000_000, 'nanoCores')).toBe('1.5 cores');
  });

  it('falls back to percent when unit is percent', () => {
    expect(formatCpuRaw(12.5, 'Percent')).toBe('13%');
  });

  it('uses raw number when unit is unknown', () => {
    expect(formatCpuRaw(7, 'millicores')).toBe('7 millicores');
  });

  it('returns dash for invalid inputs', () => {
    expect(formatCpuRaw(null)).toBe('-');
    expect(formatCpuRaw(Number.NaN, 'nanoCores')).toBe('-');
  });
});

describe('formatMemoryPercent', () => {
  it('returns dash for invalid inputs', () => {
    expect(formatMemoryPercent(null)).toBe('-');
  });

  it('formats integer values without fractions', () => {
    expect(formatMemoryPercent(63)).toBe('63%');
  });
});

describe('formatMemoryBytes', () => {
  it('returns dash for invalid inputs', () => {
    expect(formatMemoryBytes(null)).toBe('-');
  });

  it('scales bytes into the most readable binary unit', () => {
    expect(formatMemoryBytes(512)).toBe('512 B');
    expect(formatMemoryBytes(2 * 1024)).toBe('2 KiB');
    expect(formatMemoryBytes(5.5 * 1024 * 1024)).toBe('5.5 MiB');
    expect(formatMemoryBytes(2.25 * 1024 * 1024 * 1024)).toBe('2.25 GiB');
  });

  it('respects explicit byte units', () => {
    expect(formatMemoryBytes(1048576, 'Bytes')).toBe('1 MiB');
  });

  it('falls back to percent when unit indicates percent', () => {
    expect(formatMemoryBytes(40, 'percent')).toBe('40%');
  });
});

describe('pickReplicaSignal', () => {
  it('returns null when nothing matches', () => {
    expect(pickReplicaSignal(null, REPLICA_COUNT_SIGNAL_NAMES)).toBeNull();
    expect(pickReplicaSignal([], REPLICA_COUNT_SIGNAL_NAMES)).toBeNull();
  });

  it('picks the most-recent matching replica signal by timestamp', () => {
    const older = buildSignal({
      name: 'Replicas',
      value: 1,
      timestamp: '2026-05-01T00:00:00Z'
    });
    const newer = buildSignal({
      name: 'Replicas',
      value: 3,
      timestamp: '2026-05-02T00:00:00Z'
    });
    const picked = pickReplicaSignal([older, newer], REPLICA_COUNT_SIGNAL_NAMES);
    expect(picked?.value).toBe(3);
  });

  it('falls back to findSignal when no candidate is replica-named', () => {
    const signals = [buildSignal({ name: 'DesiredReplicaCount', value: 5 })];
    const picked = pickReplicaSignal(signals, REPLICA_COUNT_SIGNAL_NAMES);
    expect(picked?.name).toBe('DesiredReplicaCount');
  });
});
