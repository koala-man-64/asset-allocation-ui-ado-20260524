import { Activity, AlertTriangle, Hourglass, Layers, RefreshCw, Server } from 'lucide-react';

import { SummaryMetric } from '@/app/components/common/SummaryMetric';
import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';

interface SystemStatusSummaryPanelProps {
  summary: SystemStatusSummary;
}

function failingDetail(summary: SystemStatusSummary): string {
  if (summary.jobsFailing.count === 0) return 'All tracked jobs green';
  if (summary.jobsFailing.worstCategory) {
    return `Most failures in ${summary.jobsFailing.worstCategory}`;
  }
  return `${summary.jobsFailing.count} failed in last run`;
}

function stuckDetail(summary: SystemStatusSummary): string {
  if (summary.jobsStuck.count === 0) return 'No long-running jobs';
  const minutes = Math.round(summary.jobsStuck.thresholdSeconds / 60);
  return `Running > ${minutes} minutes`;
}

function coverageDetail(summary: SystemStatusSummary): string {
  if (summary.domainCoverage.total === 0) return 'No domains in coverage matrix';
  return `${summary.domainCoverage.percent}% coverage across ${summary.domainCoverage.total} domains`;
}

function containerDetail(summary: SystemStatusSummary): string {
  if (summary.containerAppsHealthy.total === 0) return 'No container apps registered';
  const unhealthy = summary.containerAppsHealthy.total - summary.containerAppsHealthy.ok;
  return unhealthy === 0
    ? 'All container apps healthy'
    : `${unhealthy} stopped or in error`;
}

function refreshToneClass(tone: SystemStatusSummary['refreshStatus']['tone']): string {
  switch (tone) {
    case 'connected':
      return 'text-mcm-teal';
    case 'reconnecting':
      return 'text-mcm-mustard';
    case 'unavailable':
      return 'text-mcm-rust';
    default:
      return 'text-muted-foreground';
  }
}

export function SystemStatusSummaryPanel({ summary }: SystemStatusSummaryPanelProps) {
  return (
    <section
      aria-label="System status summary"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
      data-testid="system-status-kpi-strip"
    >
      <SummaryMetric
        data-testid="kpi-jobs-healthy"
        label="Jobs Healthy"
        value={`${summary.jobsHealthy.ok}/${summary.jobsHealthy.total}`}
        detail="Total tracked operational and managed jobs"
        icon={<Activity className="h-4 w-4 text-mcm-teal" />}
      />
      <SummaryMetric
        data-testid="kpi-jobs-failing"
        label="Jobs Failing"
        value={String(summary.jobsFailing.count)}
        detail={failingDetail(summary)}
        icon={<AlertTriangle className="h-4 w-4 text-mcm-rust" />}
      />
      <SummaryMetric
        data-testid="kpi-jobs-stuck"
        label="Jobs Stuck"
        value={String(summary.jobsStuck.count)}
        detail={stuckDetail(summary)}
        icon={<Hourglass className="h-4 w-4 text-mcm-mustard" />}
      />
      <SummaryMetric
        data-testid="kpi-domain-coverage"
        label="Domain Coverage"
        value={`${summary.domainCoverage.green}/${summary.domainCoverage.total}`}
        detail={coverageDetail(summary)}
        icon={<Layers className="h-4 w-4 text-mcm-olive" />}
      />
      <SummaryMetric
        data-testid="kpi-container-apps"
        label="Container Apps"
        value={`${summary.containerAppsHealthy.ok}/${summary.containerAppsHealthy.total}`}
        detail={containerDetail(summary)}
        icon={<Server className="h-4 w-4 text-mcm-teal" />}
      />
      <SummaryMetric
        data-testid="kpi-refresh-status"
        label="Last Refresh"
        value={summary.refreshStatus.label}
        detail={summary.refreshStatus.detail}
        icon={
          <RefreshCw
            className={`h-4 w-4 ${refreshToneClass(summary.refreshStatus.tone)}`}
          />
        }
      />
    </section>
  );
}
