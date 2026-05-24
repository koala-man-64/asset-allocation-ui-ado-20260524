import { useMemo, useState, type ReactNode } from 'react';
import { Activity, ExternalLink } from 'lucide-react';

import { Badge } from '@/app/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/app/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { StatePanel } from '@/app/components/common/StatePanel';
import { StatusChip, statusChipToneFor } from '@/app/components/common/StatusChip';
import { cn } from '@/app/components/ui/utils';
import { JobDetailSheetActionsPanel } from '@/features/system-status/components/JobDetailSheetActionsPanel';
import { JobDetailSheetLogsPanel } from '@/features/system-status/components/JobDetailSheetLogsPanel';
import { JobExecutionHistory } from '@/features/system-status/components/JobExecutionHistory';
import {
  effectiveJobStatus,
  formatDuration,
  formatRecordCount,
  formatTimestamp,
  normalizeAzureJobName
} from '@/features/system-status/lib/SystemStatusHelpers';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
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
  pickReplicaSignal
} from '@/features/system-status/lib/resourceSignals';
import type { JobRun, ResourceSignal } from '@/types/strategy';

export interface JobDetailSheetTarget {
  kind: 'operational' | 'ingestion';
  jobName: string;
  layer?: string | null;
  domain?: string | null;
}

export type JobDetailTabKey = 'overview' | 'executions' | 'logs' | 'signals' | 'actions';

export const JOB_DETAIL_TAB_KEYS: readonly JobDetailTabKey[] = [
  'overview',
  'executions',
  'logs',
  'signals',
  'actions'
];

/** Normalise a raw tab string (e.g. from a URL) to a known JobDetailTabKey, falling back to 'overview'. */
export function normalizeJobDetailTabKey(value: string | null | undefined): JobDetailTabKey {
  const key = String(value || '').trim().toLowerCase();
  return JOB_DETAIL_TAB_KEYS.includes(key as JobDetailTabKey)
    ? (key as JobDetailTabKey)
    : 'overview';
}

export interface JobDetailSheetProps {
  target: JobDetailSheetTarget | null;
  onOpenChange: (open: boolean) => void;
  /**
   * The resolved operational job for the current `target.jobName`. Owners of
   * the Sheet (currently `SystemStatusPage`) look this up by name from the
   * operational jobs list so the Sheet itself stays stateless.
   */
  selectedJob?: OperationalJobTarget | null;
  /**
   * Recent job runs across the entire system; the Sheet filters down to
   * entries that match the active target so the Executions tab stays
   * focused on the selected job.
   */
  recentJobs?: JobRun[];
  /**
   * Resource signals for the selected job (CPU / memory / replicas).
   * `SystemStatusPage` resolves these from the live job-resource map keyed by
   * normalized job name and passes them in so the Sheet stays stateless.
   */
  signals?: ResourceSignal[] | null;
  /**
   * Optional restore-focus ref. When the sheet closes Radix returns focus to
   * the element referenced here (defaults to whatever was focused on open).
   */
  restoreFocusRef?: React.MutableRefObject<HTMLElement | null>;
  /**
   * Optional controlled active tab. When supplied, the sheet renders this tab
   * instead of its internal state — lets the page wire the active tab to a
   * URL search param so links can deep-link into a specific tab.
   */
  activeTab?: JobDetailTabKey;
  onActiveTabChange?: (next: JobDetailTabKey) => void;
}

const TAB_LABELS: Record<JobDetailTabKey, string> = {
  overview: 'Overview',
  executions: 'Executions',
  logs: 'Logs',
  signals: 'Signals',
  actions: 'Actions'
};

function azurePortalUrl(jobUrl?: string | null): string | null {
  if (!jobUrl) return null;
  const trimmed = jobUrl.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/subscriptions/')) {
    return `https://portal.azure.com/#resource${trimmed}/overview`;
  }
  return null;
}

function isContainerAppHosted(job?: OperationalJobTarget | null): boolean {
  if (!job) return false;
  return job.controlKind === 'container-app';
}

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/40 py-2 last:border-b-0">
      <span className="page-kicker text-[10px]">{label}</span>
      <span className="text-right text-sm text-foreground">{value}</span>
    </div>
  );
}

function OverviewPanel({
  target,
  selectedJob,
  latestRun
}: {
  target: JobDetailSheetTarget;
  selectedJob?: OperationalJobTarget | null;
  latestRun?: JobRun | null;
}) {
  const status = selectedJob?.recentStatus ?? latestRun?.status ?? null;
  const runningState = selectedJob?.runningState ?? null;
  const effective = effectiveJobStatus(status, runningState);
  const tone = statusChipToneFor(effective);
  const startTime = selectedJob?.startTime ?? latestRun?.startTime ?? null;
  const duration = selectedJob?.duration ?? latestRun?.duration ?? null;
  const records = selectedJob?.recordsProcessed ?? latestRun?.recordsProcessed ?? null;
  const triggeredBy = selectedJob?.triggeredBy ?? latestRun?.triggeredBy ?? null;
  const exitReason =
    (latestRun?.errors && latestRun.errors[0]) ||
    (latestRun?.warnings && latestRun.warnings[0]) ||
    null;
  const lastModified = (selectedJob as { lastModifiedAt?: string | null } | null | undefined)
    ?.lastModifiedAt;
  const portalUrl = azurePortalUrl(selectedJob?.jobUrl);
  const showHostedOn = isContainerAppHosted(selectedJob);

  return (
    <div className="space-y-4 px-4 pb-4">
      <header className="space-y-2" data-testid="job-sheet-overview-header">
        <div className="flex items-center gap-2">
          <StatusChip tone={tone} label={effective || status || 'unknown'} />
          {selectedJob?.categoryLabel ? (
            <Badge variant="outline" data-testid="job-sheet-overview-category">
              {selectedJob.categoryLabel}
            </Badge>
          ) : null}
        </div>
        <h2 className="font-display text-xl text-foreground" data-testid="job-sheet-overview-name">
          {target.jobName}
        </h2>
        {selectedJob?.label && selectedJob.label !== target.jobName ? (
          <p className="text-sm text-muted-foreground">{selectedJob.label}</p>
        ) : null}
      </header>

      {showHostedOn ? (
        <section
          className="rounded-md border border-border bg-card/60 p-3"
          data-testid="job-sheet-hosted-on"
        >
          <p className="page-kicker text-[10px]">Hosted On</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-foreground">
            <span className="font-mono">{selectedJob?.name}</span>
            {portalUrl ? (
              <a
                className="inline-flex items-center gap-1 text-primary hover:underline"
                href={portalUrl}
                target="_blank"
                rel="noreferrer"
              >
                Azure portal <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Container App</p>
        </section>
      ) : null}

      <section
        className="rounded-md border border-border bg-card/60 p-3"
        data-testid="job-sheet-latest-run"
      >
        <p className="page-kicker text-[10px]">Latest Run</p>
        <div className="mt-1 divide-y divide-border/40">
          <MetaRow label="Started" value={formatTimestamp(startTime)} />
          <MetaRow label="Duration" value={formatDuration(duration)} />
          <MetaRow label="Records" value={formatRecordCount(records)} />
          <MetaRow label="Triggered By" value={triggeredBy || 'Schedule'} />
          {exitReason ? <MetaRow label="Exit Reason" value={exitReason} /> : null}
        </div>
      </section>

      {lastModified ? (
        <section
          className="rounded-md border border-border bg-card/60 p-3"
          data-testid="job-sheet-last-modified"
        >
          <p className="page-kicker text-[10px]">Last Modified</p>
          <p className="mt-1 text-sm text-foreground">{formatTimestamp(lastModified)}</p>
        </section>
      ) : null}
    </div>
  );
}

function ExecutionsPanel({
  target,
  recentJobs
}: {
  target: JobDetailSheetTarget;
  recentJobs?: JobRun[];
}) {
  const targetKey = useMemo(
    () => normalizeAzureJobName(target.jobName) || target.jobName.trim().toLowerCase(),
    [target.jobName]
  );
  const filtered = useMemo(() => {
    if (!Array.isArray(recentJobs) || recentJobs.length === 0) return [] as JobRun[];
    return recentJobs.filter((run) => {
      const key =
        normalizeAzureJobName(run.jobName) ||
        String(run.jobName || '')
          .trim()
          .toLowerCase();
      return key === targetKey;
    });
  }, [recentJobs, targetKey]);

  if (filtered.length === 0) {
    return (
      <div className="px-4 pb-4">
        <StatePanel
          tone="empty"
          title="No executions"
          message="No executions recorded for this job."
        />
      </div>
    );
  }

  return (
    <div className="px-4 pb-4" data-testid="job-sheet-executions-list">
      <JobExecutionHistory recentJobs={filtered} />
    </div>
  );
}

interface SignalRowSpec {
  key: string;
  label: string;
  signal: ResourceSignal | null;
  formatted: string;
}

function buildSignalRows(signals: ResourceSignal[] | null | undefined): SignalRowSpec[] {
  const cpuPercent = findSignal(signals, CPU_USAGE_PERCENT_SIGNAL_NAMES);
  const cpuRaw = findSignal(signals, CPU_USAGE_RAW_SIGNAL_NAMES);
  const memPercent = findSignal(signals, MEMORY_USAGE_PERCENT_SIGNAL_NAMES);
  const memRaw = findSignal(signals, MEMORY_USAGE_RAW_SIGNAL_NAMES);
  const replicas = pickReplicaSignal(signals, REPLICA_COUNT_SIGNAL_NAMES);
  return [
    {
      key: 'cpu',
      label: 'CPU %',
      signal: cpuPercent,
      formatted: formatCpuPercent(cpuPercent?.value ?? null)
    },
    {
      key: 'cpu-raw',
      label: 'CPU (raw)',
      signal: cpuRaw,
      formatted: formatCpuRaw(cpuRaw?.value ?? null, cpuRaw?.unit ?? null)
    },
    {
      key: 'memory-percent',
      label: 'Memory %',
      signal: memPercent,
      formatted: formatMemoryPercent(memPercent?.value ?? null)
    },
    {
      key: 'memory',
      label: 'Memory',
      signal: memRaw,
      formatted: formatMemoryBytes(memRaw?.value ?? null, memRaw?.unit ?? null)
    },
    {
      key: 'replicas',
      label: 'Replicas',
      signal: replicas,
      formatted: replicas?.value != null ? String(replicas.value) : '-'
    }
  ];
}

function SignalsPanel({ signals }: { signals: ResourceSignal[] | null | undefined }) {
  const rows = useMemo(() => buildSignalRows(signals), [signals]);
  const hasAnyValue = rows.some((row) => row.signal !== null);

  if (!hasAnyValue) {
    return (
      <div className="px-4 pb-4">
        <StatePanel
          tone="empty"
          title="No signal data"
          message="No CPU, memory, or replica signals are currently reported for this job."
        />
      </div>
    );
  }

  return (
    <div className="px-4 pb-4">
      <div
        className="rounded-md border border-border bg-card"
        data-testid="job-sheet-signals-table"
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/60">
              <th className="px-3 py-2 text-left label-caps text-[10px] uppercase text-muted-foreground">
                Metric
              </th>
              <th className="px-3 py-2 text-right label-caps text-[10px] uppercase text-muted-foreground">
                Current
              </th>
              <th className="px-3 py-2 text-left label-caps text-[10px] uppercase text-muted-foreground">
                Status
              </th>
              <th className="px-3 py-2 text-left label-caps text-[10px] uppercase text-muted-foreground">
                Updated
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                className="border-b border-border/40 last:border-b-0"
                data-testid={`job-sheet-signals-row-${row.key}`}
              >
                <td className="px-3 py-2 text-foreground">{row.label}</td>
                <td className="px-3 py-2 text-right font-mono num-cell text-foreground">
                  {row.formatted}
                </td>
                <td className="px-3 py-2">
                  {row.signal ? (
                    <StatusChip
                      tone={statusChipToneFor(row.signal.status)}
                      label={String(row.signal.status || 'unknown').toUpperCase()}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {row.signal?.timestamp ? formatTimestamp(row.signal.timestamp) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Shared drilldown Sheet for the System Status surface.
 *
 * Stories C1 (AB#757), C2 (AB#766/AB#767), and C3 (AB#768) ship the full
 * 5-tab shell with real Overview, Executions, Signals, Logs, and Actions
 * content.
 *
 * The Sheet is rendered with controlled `open` state — when `target` is
 * `null`, the dialog is closed. The page owns the target state.
 */
export function JobDetailSheet({
  target,
  onOpenChange,
  selectedJob,
  recentJobs,
  signals,
  restoreFocusRef,
  activeTab: controlledActiveTab,
  onActiveTabChange
}: JobDetailSheetProps) {
  const open = target !== null;
  const isTabControlled = controlledActiveTab !== undefined;
  const [internalActiveTab, setInternalActiveTab] = useState<JobDetailTabKey>('overview');
  const activeTab = isTabControlled ? controlledActiveTab : internalActiveTab;
  const setActiveTab = (next: JobDetailTabKey) => {
    if (!isTabControlled) setInternalActiveTab(next);
    onActiveTabChange?.(next);
  };

  // Latest run for the Overview pane — pick the most recent matching run.
  const latestRun = useMemo<JobRun | null>(() => {
    if (!target || !Array.isArray(recentJobs) || recentJobs.length === 0) return null;
    const targetKey = normalizeAzureJobName(target.jobName) || target.jobName.trim().toLowerCase();
    let best: JobRun | null = null;
    let bestTs = Number.NEGATIVE_INFINITY;
    for (const run of recentJobs) {
      const key =
        normalizeAzureJobName(run.jobName) ||
        String(run.jobName || '')
          .trim()
          .toLowerCase();
      if (key !== targetKey) continue;
      const parsed = run.startTime ? Date.parse(run.startTime) : NaN;
      const ts = Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
      if (!best || ts > bestTs) {
        best = run;
        bestTs = ts;
      }
    }
    return best;
  }, [recentJobs, target]);

  const ariaLabel = target ? `Job details for ${target.jobName}` : 'Job details';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        data-testid="job-sheet"
        role="dialog"
        aria-label={ariaLabel}
        className={cn(
          'w-full sm:max-w-xl flex h-full flex-col gap-0 p-0',
          'data-[state=open]:animate-in data-[state=closed]:animate-out'
        )}
        onCloseAutoFocus={(event) => {
          const node = restoreFocusRef?.current;
          if (node && typeof node.focus === 'function') {
            event.preventDefault();
            node.focus();
          }
        }}
      >
        <SheetHeader className="border-b border-border/40 px-4 py-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <SheetTitle data-testid="job-sheet-title">
              {target ? target.jobName : 'Job details'}
            </SheetTitle>
          </div>
          <SheetDescription>
            Drilldown for the selected job: overview, executions, logs, signals, and actions.
          </SheetDescription>
        </SheetHeader>

        {target ? (
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as JobDetailTabKey)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="px-4 pt-3">
              <TabsList
                aria-label="Job detail sections"
                className="h-9 w-full"
                data-testid="job-sheet-tablist"
              >
                {JOB_DETAIL_TAB_KEYS.map((key) => (
                  <TabsTrigger key={key} value={key} data-testid={`job-sheet-tab-trigger-${key}`}>
                    {TAB_LABELS[key]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pt-3">
              <TabsContent value="overview" data-testid="job-sheet-tab-overview" className="mt-0">
                {activeTab === 'overview' ? (
                  <OverviewPanel target={target} selectedJob={selectedJob} latestRun={latestRun} />
                ) : null}
              </TabsContent>

              <TabsContent
                value="executions"
                data-testid="job-sheet-tab-executions"
                className="mt-0"
              >
                {activeTab === 'executions' ? (
                  <ExecutionsPanel target={target} recentJobs={recentJobs} />
                ) : null}
              </TabsContent>

              <TabsContent value="logs" data-testid="job-sheet-tab-logs" className="mt-0">
                {activeTab === 'logs' ? (
                  <JobDetailSheetLogsPanel
                    jobName={target.jobName}
                    startTime={selectedJob?.startTime ?? latestRun?.startTime ?? null}
                    jobStatus={effectiveJobStatus(
                      selectedJob?.recentStatus ?? latestRun?.status ?? null,
                      selectedJob?.runningState ?? null
                    )}
                  />
                ) : null}
              </TabsContent>

              <TabsContent value="signals" data-testid="job-sheet-tab-signals" className="mt-0">
                {activeTab === 'signals' ? <SignalsPanel signals={signals} /> : null}
              </TabsContent>

              <TabsContent value="actions" data-testid="job-sheet-tab-actions" className="mt-0">
                {activeTab === 'actions' ? (
                  <JobDetailSheetActionsPanel
                    jobName={target.jobName}
                    selectedJob={selectedJob}
                  />
                ) : null}
              </TabsContent>
            </div>
          </Tabs>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
