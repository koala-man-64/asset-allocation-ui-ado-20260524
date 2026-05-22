import { Fragment, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  EllipsisVertical,
  ExternalLink,
  KeyRound,
  Layers3,
  Loader2,
  Orbit,
  Play,
  RefreshCw,
  ScrollText,
  Square,
  TestTubeDiagonal,
  Workflow
} from 'lucide-react';

import { Button, buttonVariants } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/app/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { HelpTooltip } from '@/app/components/common/FieldHelp';
import { MetricTile } from '@/app/components/common/WorkspacePrimitives';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { cn } from '@/app/components/ui/utils';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';
import {
  effectiveJobStatus,
  formatDuration,
  formatRecordCount,
  formatTimeAgo,
  getAzureJobExecutionsUrl,
  getAzureJobPortalUrl,
  getAzurePortalUrl,
  getStatusBadge,
  getStatusIcon,
  isSuspendedJobRunningState
} from '@/features/system-status/lib/SystemStatusHelpers';
import {
  OPERATIONAL_JOB_CATEGORIES,
  OPERATIONAL_JOB_CATEGORY_LABELS,
  type OperationalJobCategory,
  type OperationalJobTarget
} from '@/features/system-status/lib/operationalJobs';
import { getOperationalJobHelpText } from '@/features/system-status/lib/jobHelpText';
import { useJobSuspend } from '@/hooks/useJobSuspend';
import { useJobTrigger } from '@/hooks/useJobTrigger';

const CATEGORY_ICON: Record<OperationalJobCategory, typeof Activity> = {
  backtest: TestTubeDiagonal,
  ranking: Layers3,
  regime: Orbit,
  'intraday-monitoring': Activity,
  'broker-connectivity': KeyRound,
  'results-reconciliation': RefreshCw,
  'symbol-cleanup': Workflow,
  'other-operational': Workflow
};

const CATEGORY_TONE: Record<OperationalJobCategory, string> = {
  backtest: 'border-mcm-teal/55 bg-mcm-teal/10 text-mcm-walnut',
  ranking: 'border-mcm-mustard/55 bg-mcm-mustard/14 text-mcm-walnut',
  regime: 'border-mcm-olive/45 bg-mcm-olive/10 text-mcm-olive',
  'intraday-monitoring': 'border-mcm-teal/45 bg-mcm-teal/10 text-mcm-walnut',
  'broker-connectivity': 'border-sky-500/35 bg-sky-100/70 text-sky-950',
  'results-reconciliation': 'border-mcm-mustard/55 bg-mcm-mustard/12 text-mcm-walnut',
  'symbol-cleanup': 'border-destructive/35 bg-destructive/10 text-destructive',
  'other-operational': 'border-mcm-walnut/25 bg-mcm-paper text-mcm-walnut'
};

const CPU_USAGE_PERCENT_SIGNAL_NAMES = [
  'cpupercent',
  'cpupercentage',
  'cpuusagepercent',
  'cpuusage'
] as const;
const CPU_USAGE_RAW_SIGNAL_NAMES = ['usagenanocores'] as const;
const MEMORY_USAGE_PERCENT_SIGNAL_NAMES = [
  'memorypercent',
  'memoryusagepercent',
  'memoryusage'
] as const;
const MEMORY_USAGE_RAW_SIGNAL_NAMES = [
  'usagebytes',
  'memoryworkingsetbytes',
  'workingsetbytes',
  'memorybytes'
] as const;

type OperationalJobFilter = 'all' | OperationalJobCategory;

function hasFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeSignalName(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function formatMetricPercent(value: number): string {
  return (
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: value >= 10 ? 0 : 1
    }).format(value) + '%'
  );
}

function formatMetricNumber(value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits
  }).format(value);
}

function formatBinaryBytes(value: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let scaled = Math.abs(value);
  let unitIndex = 0;

  while (scaled >= 1024 && unitIndex < units.length - 1) {
    scaled /= 1024;
    unitIndex += 1;
  }

  const maximumFractionDigits = scaled >= 100 || unitIndex === 0 ? 0 : scaled >= 10 ? 1 : 2;
  const formatted = formatMetricNumber(scaled, maximumFractionDigits);
  return `${value < 0 ? '-' : ''}${formatted} ${units[unitIndex]}`;
}

function formatCpuCoresFromNanocores(value: number): string {
  const cores = value / 1_000_000_000;
  const maximumFractionDigits = cores >= 10 ? 1 : cores >= 1 ? 2 : 3;
  return `${formatMetricNumber(cores, maximumFractionDigits)} cores`;
}

function formatUsageSignal(
  signal: { value: number | null; unit: string } | null | undefined,
  metric: 'cpu' | 'memory'
): string {
  if (!signal || !hasFiniteNumber(signal.value)) {
    return 'N/A';
  }

  const unit = normalizeSignalName(signal.unit);
  if (unit.includes('percent')) {
    return formatMetricPercent(signal.value);
  }

  if (metric === 'cpu' && unit.includes('nanocore')) {
    return formatCpuCoresFromNanocores(signal.value);
  }

  if (metric === 'memory' && unit.includes('byte')) {
    return formatBinaryBytes(signal.value);
  }

  const suffix = String(signal.unit || '').trim();
  const valueText = formatMetricNumber(signal.value);
  return suffix ? `${valueText} ${suffix}` : valueText;
}

function findPreferredSignal(
  signals: OperationalJobTarget['signals'],
  preferredNames: readonly string[]
) {
  if (!Array.isArray(signals) || signals.length === 0) {
    return null;
  }

  const normalizedSignals = signals.map((signal) => ({
    signal,
    name: normalizeSignalName(signal?.name)
  }));

  for (const preferredName of preferredNames) {
    const normalizedPreferredName = normalizeSignalName(preferredName);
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

function buildRunningUsageDisplay(signals: OperationalJobTarget['signals']) {
  if (!Array.isArray(signals) || signals.length === 0) {
    return null;
  }

  const cpuDisplay = formatUsageSignal(
    findPreferredSignal(signals, [
      ...CPU_USAGE_RAW_SIGNAL_NAMES,
      ...CPU_USAGE_PERCENT_SIGNAL_NAMES
    ]),
    'cpu'
  );
  const memoryDisplay = formatUsageSignal(
    findPreferredSignal(signals, [
      ...MEMORY_USAGE_RAW_SIGNAL_NAMES,
      ...MEMORY_USAGE_PERCENT_SIGNAL_NAMES
    ]),
    'memory'
  );
  const compactParts = [
    cpuDisplay !== 'N/A' ? `cpu ${cpuDisplay}` : null,
    memoryDisplay !== 'N/A' ? `mem ${memoryDisplay}` : null
  ].filter((value): value is string => Boolean(value));

  return {
    cpuDisplay,
    memoryDisplay,
    compactText: compactParts.length > 0 ? compactParts.join(' | ') : null
  };
}

function formatLastStart(value?: string | null): string {
  if (!value) return 'NO RUN';
  return `${formatTimeAgo(value)} ago`;
}

function formatPrimaryStatusDetail(
  job: OperationalJobTarget,
  status: ReturnType<typeof effectiveJobStatus>
): string {
  if (status === 'running') {
    return job.controlKind === 'container-app' ? 'Long-running app' : 'Active execution';
  }
  if (status === 'failed') {
    return 'Latest execution failed';
  }
  if (status === 'stopped') {
    return 'Latest execution stopped before completion';
  }
  if (status === 'warning') {
    return 'Latest execution finished with warnings';
  }
  if (status === 'success') {
    return 'Latest execution completed successfully';
  }
  return job.startTime ? 'Awaiting next execution' : 'No execution recorded yet';
}

function CategoryBadge({ category }: { category: OperationalJobCategory }) {
  const Icon = CATEGORY_ICON[category];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em]',
        CATEGORY_TONE[category]
      )}
    >
      <Icon className="h-3 w-3" />
      {OPERATIONAL_JOB_CATEGORY_LABELS[category]}
    </span>
  );
}

function OperatorMetricChip({
  children,
  title,
  className
}: {
  children: string;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        `${StatusTypos.MONO} inline-flex max-w-full items-center rounded-full border border-mcm-walnut/12 bg-mcm-paper/70 px-2 py-1 text-[10px] leading-none text-mcm-walnut/72`,
        className
      )}
    >
      <span className="max-w-full truncate">{children}</span>
    </span>
  );
}

export function OperationalJobMonitorPanel({
  jobs,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: {
  jobs: OperationalJobTarget[];
  onRefresh?: () => Promise<void> | void;
  isRefreshing?: boolean;
  isFetching?: boolean;
}) {
  const { triggeringJob, triggerJob } = useJobTrigger();
  const { jobControl, setJobSuspended } = useJobSuspend();
  const [activeFilter, setActiveFilter] = useState<OperationalJobFilter>('all');
  const [expandedJobName, setExpandedJobName] = useState<string | null>(null);

  const categoryOptions = useMemo(
    () =>
      OPERATIONAL_JOB_CATEGORIES.filter((category) =>
        jobs.some((job) => job.category === category)
      ).map((category) => ({
        value: category,
        label: OPERATIONAL_JOB_CATEGORY_LABELS[category],
        count: jobs.filter((job) => job.category === category).length
      })),
    [jobs]
  );

  const visibleJobs = useMemo(() => {
    if (activeFilter === 'all') return jobs;
    return jobs.filter((job) => job.category === activeFilter);
  }, [activeFilter, jobs]);

  const latestVisibleStart = useMemo(() => {
    return visibleJobs.reduce<string | null>((latest, job) => {
      if (!job.startTime) return latest;
      if (!latest) return job.startTime;
      return Date.parse(job.startTime) > Date.parse(latest) ? job.startTime : latest;
    }, null);
  }, [visibleJobs]);

  const summary = useMemo(() => {
    let runningCount = 0;
    let successCount = 0;
    let warningCount = 0;
    let failedCount = 0;
    let stoppedCount = 0;
    let pendingCount = 0;
    let noRunCount = 0;
    let liveUsageCount = 0;

    for (const job of visibleJobs) {
      const status = effectiveJobStatus(job.recentStatus, job.runningState);
      if (status === 'running') runningCount += 1;
      if (status === 'success') successCount += 1;
      if (status === 'warning') warningCount += 1;
      if (status === 'failed') failedCount += 1;
      if (status === 'stopped') stoppedCount += 1;
      if (status === 'pending') pendingCount += 1;
      if (!job.startTime) noRunCount += 1;
      if (buildRunningUsageDisplay(job.signals)?.compactText) liveUsageCount += 1;
    }

    return {
      runningCount,
      successCount,
      warningCount,
      failedCount,
      stoppedCount,
      pendingCount,
      noRunCount,
      attentionCount: failedCount + warningCount,
      liveUsageCount
    };
  }, [visibleJobs]);

  const handleRefresh = () => {
    void onRefresh?.();
  };

  const metrics = [
    {
      label: 'Visible Jobs',
      value: String(visibleJobs.length),
      detail: latestVisibleStart
        ? `Latest start ${formatLastStart(latestVisibleStart)}`
        : 'No runs in view',
      tone: 'focus' as const
    },
    {
      label: 'Running Now',
      value: String(summary.runningCount),
      detail:
        summary.liveUsageCount > 0
          ? `${summary.liveUsageCount} with live cpu / mem telemetry`
          : 'No live resource telemetry in view',
      tone: summary.runningCount > 0 ? ('focus' as const) : ('default' as const)
    },
    {
      label: 'Completed OK',
      value: String(summary.successCount),
      detail: 'Latest execution settled successfully',
      tone: summary.successCount > 0 ? ('success' as const) : ('default' as const)
    },
    {
      label: 'Need Attention',
      value: String(summary.attentionCount),
      detail: `${summary.failedCount} failed / ${summary.warningCount} warning`,
      tone: summary.attentionCount > 0 ? ('danger' as const) : ('success' as const)
    },
    {
      label: 'No Recent Run',
      value: String(summary.noRunCount),
      detail: `${summary.pendingCount} pending / ${summary.stoppedCount} stopped`,
      tone:
        summary.noRunCount > 0 || summary.pendingCount > 0
          ? ('warning' as const)
          : ('default' as const)
    }
  ];

  return (
    <section className="mcm-panel overflow-hidden" aria-labelledby="operational-jobs-heading">
      <div className="border-b border-border/40 px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
              Operational Jobs
            </p>
            <h2 id="operational-jobs-heading" className="font-display text-xl text-foreground">
              Operational Workflows and Control Jobs
            </h2>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Coverage-style operator board for ranking, regime, intraday, broker auth,
              reconciliation, and cleanup workflows. Keep the list one-dimensional, but surface the
              same density of runtime evidence and controls.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isRefreshing}>
            <RefreshCw
              className={cn('h-4 w-4', isRefreshing || isFetching ? 'animate-spin' : '')}
            />
            Refresh Ops
          </Button>
        </div>
      </div>

      <div className="border-b border-border/30 px-6 py-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {metrics.map((metric) => (
            <MetricTile
              key={metric.label}
              label={metric.label}
              value={metric.value}
              detail={metric.detail}
              tone={metric.tone}
            />
          ))}
        </div>

        {categoryOptions.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={activeFilter === 'all'}
              className={cn(
                'h-8 rounded-full px-3 text-[11px] font-semibold',
                activeFilter === 'all' &&
                  'border-mcm-walnut bg-mcm-walnut text-mcm-paper hover:bg-mcm-walnut/90 hover:text-mcm-paper'
              )}
              onClick={() => setActiveFilter('all')}
            >
              All
              <span className={`${StatusTypos.MONO} ml-2 text-[10px] opacity-80`}>
                {jobs.length}
              </span>
            </Button>
            {categoryOptions.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={activeFilter === option.value}
                className={cn(
                  'h-8 rounded-full px-3 text-[11px] font-semibold',
                  activeFilter === option.value &&
                    'border-mcm-walnut bg-mcm-walnut text-mcm-paper hover:bg-mcm-walnut/90 hover:text-mcm-paper'
                )}
                onClick={() => setActiveFilter(option.value)}
              >
                {option.label}
                <span className={`${StatusTypos.MONO} ml-2 text-[10px] opacity-80`}>
                  {option.count}
                </span>
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {visibleJobs.length === 0 ? (
        <div className="p-6">
          <div className="rounded-[1.2rem] border border-dashed border-mcm-walnut/30 bg-mcm-paper/70 p-6 text-sm text-muted-foreground">
            No operational jobs are currently visible. Domain ingestion jobs remain available in the
            domain data panels.
          </div>
        </div>
      ) : (
        <div className="p-6">
          <div className="overflow-x-auto rounded-[1.2rem] border border-mcm-walnut/18 bg-mcm-paper/72">
            <Table className="[&_[data-slot=table-head]]:bg-mcm-paper/70 [&_[data-slot=table-head]]:px-5 [&_[data-slot=table-head]]:text-[10px] [&_[data-slot=table-head]]:font-black [&_[data-slot=table-head]]:uppercase [&_[data-slot=table-head]]:tracking-[0.18em] [&_[data-slot=table-cell]]:px-5">
              <TableHeader>
                <TableRow>
                  <TableHead>Job / Workflow</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Start</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Trigger / Source</TableHead>
                  <TableHead>Records / Output</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleJobs.map((job) => {
                  const status = effectiveJobStatus(job.recentStatus, job.runningState);
                  const isContainerApp = job.controlKind === 'container-app';
                  const isSuspended = isSuspendedJobRunningState(job.runningState);
                  const isRunning = status === 'running';
                  const isBusy =
                    triggeringJob === job.name ||
                    (jobControl?.jobName === job.name &&
                      (jobControl.action === 'stop' ||
                        jobControl.action === 'suspend' ||
                        jobControl.action === 'resume'));
                  const controlsDisabled =
                    isContainerApp || Boolean(triggeringJob) || Boolean(jobControl);
                  const jobPortalUrl = isContainerApp
                    ? getAzurePortalUrl(job.jobUrl)
                    : getAzureJobPortalUrl(job.jobUrl);
                  const executionsUrl = isContainerApp ? '' : getAzureJobExecutionsUrl(job.jobUrl);
                  const resourceLabel = isContainerApp ? 'Azure container app' : 'Azure job';
                  const managedLabel = isContainerApp ? 'Managed Container App' : 'Managed job';
                  const jobHelpText = getOperationalJobHelpText(job);
                  const liveUsageDisplay = buildRunningUsageDisplay(job.signals);
                  const isExpanded = expandedJobName === job.name;

                  const primaryControlLabel = isContainerApp
                    ? `No run control for ${job.name}`
                    : isSuspended
                      ? `Resume ${job.name}`
                      : isRunning
                        ? `Stop ${job.name}`
                        : `Run ${job.name}`;
                  const primaryControlTooltip = isContainerApp
                    ? 'Long-running Container App'
                    : isSuspended
                      ? 'Resume job'
                      : isRunning
                        ? 'Stop job'
                        : 'Run job';

                  const handlePrimaryAction = () => {
                    if (isContainerApp) return;
                    if (isSuspended) {
                      void setJobSuspended(job.name, false);
                      return;
                    }
                    if (isRunning) {
                      void setJobSuspended(job.name, true);
                      return;
                    }
                    void triggerJob(job.name);
                  };

                  return (
                    <Fragment key={job.name}>
                      <TableRow key={job.name} data-state={isExpanded ? 'expanded' : 'collapsed'}>
                        <TableCell>
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-start gap-3">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="mt-0.5 h-7 w-7 shrink-0 rounded-full"
                                aria-label={`Toggle details for ${job.name}`}
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedJobName((current) =>
                                    current === job.name ? null : job.name
                                  )
                                }
                              >
                                <ChevronDown
                                  className={cn(
                                    'h-4 w-4 transition-transform',
                                    isExpanded && 'rotate-180'
                                  )}
                                />
                              </Button>

                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <div className="truncate font-medium text-foreground">
                                    {job.name}
                                  </div>
                                  <HelpTooltip label={job.name} side="right">
                                    {jobHelpText}
                                  </HelpTooltip>
                                </div>
                                <div className="mt-1 text-xs capitalize text-muted-foreground">
                                  {job.jobType ? job.jobType.replaceAll('-', ' ') : managedLabel}
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {job.duration !== null && job.duration !== undefined ? (
                                    <OperatorMetricChip title="Latest completed runtime">
                                      {`runtime ${formatDuration(job.duration)}`}
                                    </OperatorMetricChip>
                                  ) : null}
                                  {hasFiniteNumber(job.recordsProcessed) ? (
                                    <OperatorMetricChip title="Records or output reported by the latest run">
                                      {`output ${formatRecordCount(job.recordsProcessed)}`}
                                    </OperatorMetricChip>
                                  ) : null}
                                  {job.triggeredBy ? (
                                    <OperatorMetricChip title="Latest trigger source">
                                      {`source ${job.triggeredBy}`}
                                    </OperatorMetricChip>
                                  ) : null}
                                  {isRunning && liveUsageDisplay?.compactText ? (
                                    <OperatorMetricChip title="Live job resource usage">
                                      {liveUsageDisplay.compactText}
                                    </OperatorMetricChip>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <CategoryBadge category={job.category} />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getStatusIcon(status)}
                            {getStatusBadge(status)}
                          </div>
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            {formatPrimaryStatusDetail(job, status)}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {formatLastStart(job.startTime)}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {formatDuration(job.duration)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {job.triggeredBy || job.runningState || '-'}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {formatRecordCount(job.recordsProcessed)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                {jobPortalUrl ? (
                                  <a
                                    href={jobPortalUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={cn(
                                      buttonVariants({ variant: 'ghost', size: 'icon' }),
                                      'h-8 w-8'
                                    )}
                                    aria-label={`Open ${job.name} in Azure`}
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </a>
                                ) : (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    disabled
                                    aria-label={`No Azure job link for ${job.name}`}
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </Button>
                                )}
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                {jobPortalUrl ? `Open ${resourceLabel}` : 'Azure link unavailable'}
                              </TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  disabled={controlsDisabled}
                                  onClick={handlePrimaryAction}
                                  aria-label={primaryControlLabel}
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : isRunning ? (
                                    <Square className="h-4 w-4" />
                                  ) : (
                                    <Play className="h-4 w-4" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="left">{primaryControlTooltip}</TooltipContent>
                            </Tooltip>

                            <DropdownMenu>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label={`More actions for ${job.name}`}
                                    >
                                      <EllipsisVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                </TooltipTrigger>
                                <TooltipContent side="left">More workflow actions</TooltipContent>
                              </Tooltip>
                              <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuLabel>{job.name}</DropdownMenuLabel>
                                {jobPortalUrl ? (
                                  <DropdownMenuItem asChild>
                                    <a
                                      href={jobPortalUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                      Open in Azure
                                    </a>
                                  </DropdownMenuItem>
                                ) : null}
                                {executionsUrl ? (
                                  <DropdownMenuItem asChild>
                                    <a
                                      href={executionsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <ScrollText className="h-4 w-4" />
                                      Execution history
                                    </a>
                                  </DropdownMenuItem>
                                ) : null}
                                {!isContainerApp ? (
                                  <DropdownMenuItem
                                    disabled={controlsDisabled}
                                    onSelect={(event) => {
                                      event.preventDefault();
                                      if (isSuspended) {
                                        void setJobSuspended(job.name, false);
                                        return;
                                      }
                                      void setJobSuspended(job.name, true);
                                    }}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : isSuspended ? (
                                      <Play className="h-4 w-4" />
                                    ) : (
                                      <Square className="h-4 w-4" />
                                    )}
                                    {isSuspended ? 'Resume job' : 'Stop or suspend job'}
                                  </DropdownMenuItem>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>

                      {isExpanded ? (
                        <TableRow key={`${job.name}-details`} className="bg-mcm-paper/35">
                          <TableCell colSpan={8} className="pb-5 pt-0">
                            <div className="mt-3 rounded-[0.95rem] border border-mcm-walnut/12 bg-mcm-paper/70 p-4">
                              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
                                <div className="space-y-3">
                                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-mcm-walnut/58">
                                    Job state
                                  </div>
                                  <dl
                                    className={`${StatusTypos.MONO} grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[10.5px]`}
                                  >
                                    <dt className="text-mcm-walnut/70">status:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {formatPrimaryStatusDetail(job, status)}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">last start:</dt>
                                    <dd
                                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                                      title={job.startTime || undefined}
                                    >
                                      {formatLastStart(job.startTime)}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">latest runtime:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {formatDuration(job.duration)}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">records / output:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {formatRecordCount(job.recordsProcessed)}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">trigger / source:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {job.triggeredBy || '-'}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">running state:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {job.runningState || 'Idle'}
                                    </dd>
                                    <dt className="text-mcm-walnut/70">resource:</dt>
                                    <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                      {managedLabel}
                                    </dd>
                                    {isRunning ? (
                                      <>
                                        <dt className="text-mcm-walnut/70">cpu usage:</dt>
                                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                          {liveUsageDisplay?.cpuDisplay || 'N/A'}
                                        </dd>
                                        <dt className="text-mcm-walnut/70">memory usage:</dt>
                                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                                          {liveUsageDisplay?.memoryDisplay || 'N/A'}
                                        </dd>
                                      </>
                                    ) : null}
                                  </dl>
                                </div>

                                <div className="flex flex-wrap items-start gap-2 xl:w-[18rem] xl:justify-end">
                                  {jobPortalUrl ? (
                                    <a
                                      href={jobPortalUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={cn(
                                        buttonVariants({ variant: 'outline', size: 'sm' }),
                                        'h-8 rounded-full px-3 text-[11px]'
                                      )}
                                    >
                                      <ExternalLink className="mr-1 h-3.5 w-3.5" />
                                      Open Azure
                                    </a>
                                  ) : null}
                                  {executionsUrl ? (
                                    <a
                                      href={executionsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={cn(
                                        buttonVariants({ variant: 'outline', size: 'sm' }),
                                        'h-8 rounded-full px-3 text-[11px]'
                                      )}
                                    >
                                      <ScrollText className="mr-1 h-3.5 w-3.5" />
                                      Execution History
                                    </a>
                                  ) : null}
                                  {!isContainerApp ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-8 rounded-full px-3 text-[11px]"
                                      disabled={controlsDisabled}
                                      onClick={handlePrimaryAction}
                                    >
                                      {isBusy ? (
                                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                                      ) : isRunning ? (
                                        <Square className="mr-1 h-3.5 w-3.5" />
                                      ) : (
                                        <Play className="mr-1 h-3.5 w-3.5" />
                                      )}
                                      {isSuspended
                                        ? 'Resume Job'
                                        : isRunning
                                          ? 'Stop Job'
                                          : 'Run Job'}
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </section>
  );
}
