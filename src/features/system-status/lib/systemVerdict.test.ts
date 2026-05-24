import { describe, expect, it } from 'vitest';

import type { SystemStatusSummary } from './systemStatusViewModel';
import { COVERAGE_WARNING_PERCENT, computeSystemVerdict } from './systemVerdict';

function makeSummary(overrides: Partial<SystemStatusSummary> = {}): SystemStatusSummary {
  return {
    jobsHealthy: { ok: 10, total: 10 },
    jobsFailing: { count: 0, worstCategory: null },
    jobsStuck: { count: 0, thresholdSeconds: 30 * 60 },
    domainCoverage: { green: 8, total: 8, percent: 100 },
    containerAppsHealthy: { ok: 3, total: 3 },
    refreshStatus: { label: 'Just now', detail: 'Connected', tone: 'connected' },
    ...overrides
  };
}

describe('computeSystemVerdict', () => {
  it('returns green with an all-clear headline when nothing is wrong', () => {
    const verdict = computeSystemVerdict(makeSummary());

    expect(verdict.level).toBe('green');
    expect(verdict.headline).toBe('All systems healthy');
    expect(verdict.issues).toEqual([]);
  });

  it('returns red and surfaces failing jobs as the headline', () => {
    const verdict = computeSystemVerdict(
      makeSummary({
        jobsFailing: { count: 3, worstCategory: 'Ingestion' }
      })
    );

    expect(verdict.level).toBe('red');
    expect(verdict.headline).toBe('3 jobs failing');
    expect(verdict.issues[0]).toMatchObject({
      key: 'jobs-failing',
      tone: 'critical',
      value: 'Most failures in Ingestion'
    });
  });

  it('treats unhealthy container apps as critical', () => {
    const verdict = computeSystemVerdict(
      makeSummary({ containerAppsHealthy: { ok: 2, total: 5 } })
    );

    expect(verdict.level).toBe('red');
    expect(verdict.issues.some((issue) => issue.key === 'container-apps-unhealthy')).toBe(true);
  });

  it('returns yellow for stuck jobs without any failures', () => {
    const verdict = computeSystemVerdict(
      makeSummary({ jobsStuck: { count: 2, thresholdSeconds: 30 * 60 } })
    );

    expect(verdict.level).toBe('yellow');
    expect(verdict.headline).toBe('2 jobs stuck');
    expect(verdict.issues[0]).toMatchObject({
      key: 'jobs-stuck',
      tone: 'warning',
      value: 'Running > 30 minutes'
    });
  });

  it('returns yellow for low domain coverage', () => {
    const verdict = computeSystemVerdict(
      makeSummary({ domainCoverage: { green: 5, total: 10, percent: 50 } })
    );

    expect(verdict.level).toBe('yellow');
    expect(verdict.issues[0]).toMatchObject({
      key: 'domain-coverage-low',
      tone: 'warning'
    });
  });

  it('ignores domain coverage when at or above the warning threshold', () => {
    const verdict = computeSystemVerdict(
      makeSummary({
        domainCoverage: { green: 8, total: 10, percent: COVERAGE_WARNING_PERCENT }
      })
    );

    expect(verdict.level).toBe('green');
    expect(verdict.issues).toEqual([]);
  });

  it('returns yellow when realtime is reconnecting', () => {
    const verdict = computeSystemVerdict(
      makeSummary({
        refreshStatus: { label: 'Reconnecting…', detail: 'retrying', tone: 'reconnecting' }
      })
    );

    expect(verdict.level).toBe('yellow');
    expect(verdict.issues[0]).toMatchObject({
      key: 'realtime-degraded',
      label: 'Realtime telemetry reconnecting'
    });
  });

  it('orders critical issues before warnings and caps at 3 visible issues', () => {
    const verdict = computeSystemVerdict(
      makeSummary({
        jobsFailing: { count: 1, worstCategory: null },
        containerAppsHealthy: { ok: 0, total: 2 },
        jobsStuck: { count: 1, thresholdSeconds: 30 * 60 },
        domainCoverage: { green: 4, total: 10, percent: 40 },
        refreshStatus: { label: 'down', detail: 'down', tone: 'unavailable' }
      })
    );

    expect(verdict.level).toBe('red');
    expect(verdict.issues).toHaveLength(3);
    expect(verdict.issues[0].tone).toBe('critical');
    expect(verdict.issues[1].tone).toBe('critical');
    expect(verdict.issues[2].tone).toBe('warning');
  });
});
