import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';

export type SystemVerdictLevel = 'green' | 'yellow' | 'red';

export type SystemVerdictIssueTone = 'critical' | 'warning' | 'info';

export interface SystemVerdictIssue {
  key: string;
  label: string;
  value: string;
  tone: SystemVerdictIssueTone;
}

export interface SystemVerdict {
  level: SystemVerdictLevel;
  /** One-line at-a-glance status, suitable for a chip or banner label. */
  headline: string;
  /** Prioritised list of contributing issues — ordered red first, then yellow. */
  issues: SystemVerdictIssue[];
}

/** Below this percent, domain coverage is treated as a warning. */
export const COVERAGE_WARNING_PERCENT = 80;

const MAX_VISIBLE_ISSUES = 3;

function pluralize(noun: string, count: number): string {
  return count === 1 ? noun : `${noun}s`;
}

/**
 * Roll the existing {@link SystemStatusSummary} into a single
 * "what does this system look like right now?" verdict for the top-of-page
 * status rail. Pure function; the page passes the same summary it already
 * hands to {@link SystemStatusSummaryPanel} so the rail and KPI strip stay
 * in sync by construction.
 *
 * Severity:
 *   - red    when any job is currently failing, or a registered container app
 *            is stopped / in error.
 *   - yellow when at least one job is stuck, domain coverage is below
 *            {@link COVERAGE_WARNING_PERCENT}, or realtime telemetry is not
 *            connected.
 *   - green  otherwise.
 */
export function computeSystemVerdict(summary: SystemStatusSummary): SystemVerdict {
  const issues: SystemVerdictIssue[] = [];

  const failingCount = summary.jobsFailing.count;
  if (failingCount > 0) {
    issues.push({
      key: 'jobs-failing',
      label: `${failingCount} ${pluralize('job', failingCount)} failing`,
      value: summary.jobsFailing.worstCategory
        ? `Most failures in ${summary.jobsFailing.worstCategory}`
        : 'Failed in last run',
      tone: 'critical'
    });
  }

  const containerUnhealthy = Math.max(
    0,
    summary.containerAppsHealthy.total - summary.containerAppsHealthy.ok
  );
  if (containerUnhealthy > 0) {
    issues.push({
      key: 'container-apps-unhealthy',
      label: `${containerUnhealthy} container ${pluralize('app', containerUnhealthy)} unhealthy`,
      value: `Stopped or in error (of ${summary.containerAppsHealthy.total})`,
      tone: 'critical'
    });
  }

  const stuckCount = summary.jobsStuck.count;
  if (stuckCount > 0) {
    const thresholdMinutes = Math.max(1, Math.round(summary.jobsStuck.thresholdSeconds / 60));
    issues.push({
      key: 'jobs-stuck',
      label: `${stuckCount} ${pluralize('job', stuckCount)} stuck`,
      value: `Running > ${thresholdMinutes} ${pluralize('minute', thresholdMinutes)}`,
      tone: 'warning'
    });
  }

  const coverage = summary.domainCoverage;
  if (coverage.total > 0 && coverage.percent < COVERAGE_WARNING_PERCENT) {
    issues.push({
      key: 'domain-coverage-low',
      label: `${coverage.percent}% domain coverage`,
      value: `${coverage.green}/${coverage.total} domains healthy`,
      tone: 'warning'
    });
  }

  const realtimeTone = summary.refreshStatus.tone;
  if (realtimeTone === 'reconnecting' || realtimeTone === 'unavailable') {
    issues.push({
      key: 'realtime-degraded',
      label:
        realtimeTone === 'unavailable'
          ? 'Realtime telemetry unavailable'
          : 'Realtime telemetry reconnecting',
      value: summary.refreshStatus.detail,
      tone: 'warning'
    });
  }

  const hasCritical = issues.some((issue) => issue.tone === 'critical');
  const hasWarning = issues.some((issue) => issue.tone === 'warning');

  let level: SystemVerdictLevel = 'green';
  if (hasCritical) level = 'red';
  else if (hasWarning) level = 'yellow';

  const orderedIssues = [
    ...issues.filter((issue) => issue.tone === 'critical'),
    ...issues.filter((issue) => issue.tone === 'warning'),
    ...issues.filter((issue) => issue.tone === 'info')
  ].slice(0, MAX_VISIBLE_ISSUES);

  let headline: string;
  if (level === 'green') {
    headline = 'All systems healthy';
  } else {
    headline = orderedIssues[0]?.label ?? (level === 'red' ? 'System degraded' : 'System warning');
  }

  return {
    level,
    headline,
    issues: orderedIssues
  };
}
