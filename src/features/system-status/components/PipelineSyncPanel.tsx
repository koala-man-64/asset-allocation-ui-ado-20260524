import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  GitBranch,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  XCircle
} from 'lucide-react';

import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import type {
  PipelineApproval,
  PipelineStageSummary,
  PipelineSyncAction,
  PipelineSyncResult,
  PipelineSyncRow,
  PipelineSyncRunSummary,
  PipelineSyncView
} from '@/services/apiService';
import { DataService } from '@/services/DataService';
import { formatTimeAgo } from '@/features/system-status/lib/SystemStatusHelpers';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

type PipelineSyncPanelProps = {
  pipelineSync?: PipelineSyncView | null;
  onRefresh?: () => void | Promise<unknown>;
  isRefreshing?: boolean;
  isFetching?: boolean;
};

type PipelineSortKey = 'pipeline' | 'state' | 'evidence' | 'actions';
type PipelineSortDirection = 'asc' | 'desc';
type PipelineSortState = {
  key: PipelineSortKey;
  direction: PipelineSortDirection;
};

type RowSeverity = 'blocked' | 'action' | 'running' | 'ready' | 'unknown';

type ActionTarget = {
  key: string;
  action: PipelineSyncAction;
  label: string;
  disabledReason?: string | null;
};

type PipelineRowView = {
  row: PipelineSyncRow;
  rowKey: string;
  detailsId: string;
  href: string;
  result: PipelineSyncResult;
  severity: RowSeverity;
  sortRank: number;
  stateLabel: string;
  nextAction: string;
  latestRun?: PipelineSyncRunSummary | null;
  activeRunCount: number;
  failedStageCount: number;
  pendingApprovalCount: number;
  queueTarget?: ActionTarget | null;
  cancelTarget?: ActionTarget | null;
  retryTarget?: ActionTarget | null;
  approvalTarget?: ActionTarget | null;
  primaryMessage: string;
};

type ResultConfig = {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
};

const DEFAULT_SORT_STATE: PipelineSortState = {
  key: 'state',
  direction: 'asc'
};

const EMPTY_PIPELINE_ROWS: PipelineSyncRow[] = [];
const ACTIVE_RUN_STATUSES = new Set(['notStarted', 'inProgress', 'cancelling', 'postponed']);
const FAILED_RUN_RESULTS = new Set(['failed', 'canceled', 'partiallySucceeded']);

const RESULT_CONFIG: Record<PipelineSyncResult, ResultConfig> = {
  healthy: {
    label: 'Healthy',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    icon: CheckCircle2
  },
  attention: {
    label: 'Attention',
    className: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
    icon: AlertTriangle
  },
  blocked: {
    label: 'Blocked',
    className: 'border-destructive/35 bg-destructive/10 text-destructive',
    icon: XCircle
  },
  running: {
    label: 'Running',
    className: 'border-sky-400/35 bg-sky-500/10 text-sky-200',
    icon: RefreshCw
  },
  unknown: {
    label: 'Unknown',
    className: 'border-mcm-walnut/20 bg-mcm-paper/70 text-mcm-walnut/80',
    icon: CircleHelp
  },
  unavailable: {
    label: 'Unavailable',
    className: 'border-mcm-walnut/20 bg-mcm-paper/70 text-mcm-walnut/80',
    icon: CircleHelp
  },
  error: {
    label: 'Error',
    className: 'border-destructive/35 bg-destructive/10 text-destructive',
    icon: XCircle
  }
};

function displayTime(value?: string | null): string {
  if (!value) return 'N/A';
  return formatTimeAgo(value);
}

function branchName(value?: string | null): string {
  const text = String(value || '').trim();
  return text.replace(/^refs\/heads\//, '') || 'N/A';
}

function shortSha(value?: string | null): string {
  const text = String(value || '').trim();
  return text ? text.slice(0, 12) : 'N/A';
}

function actionHref(action?: PipelineSyncAction | null): string {
  return action?.href || action?.links?.find((link) => link.href)?.href || '';
}

function rowHref(row: PipelineSyncRow): string {
  return row.links?.find((link) => link.href)?.href || actionHref(row.actions?.find((a) => a.kind === 'open'));
}

function runHref(run?: PipelineSyncRunSummary | null): string {
  return run?.links?.find((link) => link.href)?.href || '';
}

function stageHref(stage?: PipelineStageSummary | null): string {
  return stage?.links?.find((link) => link.href)?.href || actionHref(stage?.action);
}

function approvalHref(approval?: PipelineApproval | null): string {
  return approval?.links?.find((link) => link.href)?.href || actionHref(approval?.action);
}

function responseMessage(message: string | null | undefined, fallback: string): string {
  const text = String(message || '').trim();
  return text || fallback;
}

function actionTarget(
  row: PipelineSyncRow,
  action: PipelineSyncAction | undefined,
  fallbackLabel: string
): ActionTarget | null {
  if (!action) return null;
  const pipelineId = action.pipelineId || row.pipelineId;
  return {
    key: `${row.pipelineName}:${action.kind}:${pipelineId || 'pipeline'}:${action.runId || ''}:${action.stageName || ''}:${action.approvalId || ''}`,
    action: {
      ...action,
      pipelineId
    },
    label: action.label || fallbackLabel,
    disabledReason:
      action.disabledReason || (!pipelineId ? 'Pipeline id unavailable.' : null)
  };
}

function firstAction(row: PipelineSyncRow, kind: PipelineSyncAction['kind']): PipelineSyncAction | undefined {
  return row.actions?.find((action) => action.kind === kind);
}

function failedStages(row: PipelineSyncRow): PipelineStageSummary[] {
  return (row.failedStages || []).filter((stage) => {
    const state = stage.result || stage.status;
    return state === 'failed' || state === 'canceled';
  });
}

function activeRuns(row: PipelineSyncRow): PipelineSyncRunSummary[] {
  return (row.activeRuns || []).filter((run) => ACTIVE_RUN_STATUSES.has(run.status));
}

function resultForRow(row: PipelineSyncRow): PipelineSyncResult {
  if (row.errors?.length) return 'error';
  if (row.pendingApprovals?.length) return 'blocked';
  if (failedStages(row).length) return 'attention';
  if (activeRuns(row).length) return 'running';
  if (!row.latestRun) return 'unknown';
  if (row.latestRun.status === 'completed' && row.latestRun.result === 'succeeded') return 'healthy';
  if (ACTIVE_RUN_STATUSES.has(row.latestRun.status)) return 'running';
  if (FAILED_RUN_RESULTS.has(row.latestRun.result)) return 'attention';
  return 'unknown';
}

function severityForResult(result: PipelineSyncResult): RowSeverity {
  if (result === 'error' || result === 'blocked' || result === 'unavailable') return 'blocked';
  if (result === 'attention') return 'action';
  if (result === 'running') return 'running';
  if (result === 'healthy') return 'ready';
  return 'unknown';
}

function severityClass(severity: RowSeverity): string {
  const classes: Record<RowSeverity, string> = {
    blocked: 'border-l-destructive/80',
    action: 'border-l-amber-400/80',
    running: 'border-l-sky-400/75',
    ready: 'border-l-emerald-400/70',
    unknown: 'border-l-mcm-walnut/35'
  };
  return classes[severity];
}

function sortRankForResult(result: PipelineSyncResult): number {
  if (result === 'error' || result === 'unavailable') return 0;
  if (result === 'blocked') return 10;
  if (result === 'attention') return 20;
  if (result === 'running') return 30;
  if (result === 'unknown') return 50;
  return 70;
}

function primaryMessage(row: PipelineSyncRow): string {
  return row.errors?.[0] || row.warnings?.[0] || row.latestRun?.warnings?.[0] || '';
}

function deriveRowView(row: PipelineSyncRow): PipelineRowView {
  const result = resultForRow(row);
  const severity = severityForResult(result);
  const failed = failedStages(row);
  const active = activeRuns(row);
  const approval = row.pendingApprovals?.[0] || null;
  const failedStage = failed[0] || null;
  const retryAction = firstAction(row, 'retry-stage') || firstAction(row, 'retry-run');
  const cancelAction = firstAction(row, 'cancel');
  const approvalAction = approval?.action || firstAction(row, 'approve-check');
  let stateLabel = 'Ready';
  let nextAction = 'Monitor next run';

  if (result === 'error' || result === 'unavailable') {
    stateLabel = result === 'error' ? 'Collector error' : 'Collector unavailable';
    nextAction = 'Restore Azure DevOps evidence';
  } else if (approval) {
    stateLabel = 'Approval waiting';
    nextAction = 'Approve pipeline gate';
  } else if (failed.length) {
    stateLabel = failed.length === 1 ? 'Failed stage' : `${failed.length} failed stages`;
    nextAction = 'Retry failed stage';
  } else if (row.latestRun?.result && FAILED_RUN_RESULTS.has(row.latestRun.result)) {
    stateLabel = 'Failed run';
    nextAction = 'Retry run';
  } else if (active.length) {
    stateLabel = active.length === 1 ? 'Active run' : `${active.length} active runs`;
    nextAction = 'Watch or cancel';
  } else if (!row.latestRun) {
    stateLabel = 'No run evidence';
    nextAction = 'Queue pipeline or inspect definition';
  } else if (result === 'healthy') {
    stateLabel = 'Healthy';
  } else {
    stateLabel = 'Unknown';
    nextAction = 'Inspect pipeline evidence';
  }

  return {
    row,
    rowKey: `${row.pipelineName}:${row.pipelineId || 'pipeline'}`,
    detailsId: `pipeline-sync-${row.pipelineId || row.pipelineName}-details`,
    href: rowHref(row),
    result,
    severity,
    sortRank: sortRankForResult(result),
    stateLabel,
    nextAction,
    latestRun: row.latestRun || null,
    activeRunCount: active.length,
    failedStageCount: failed.length,
    pendingApprovalCount: row.pendingApprovals?.length || 0,
    queueTarget: actionTarget(row, firstAction(row, 'queue'), 'Queue pipeline'),
    cancelTarget: actionTarget(row, cancelAction, 'Cancel active run'),
    retryTarget: actionTarget(row, retryAction, failedStage ? 'Retry failed stage' : 'Retry run'),
    approvalTarget: actionTarget(row, approvalAction || undefined, 'Approve check'),
    primaryMessage: primaryMessage(row)
  };
}

function compareText(left?: string | null, right?: string | null): number {
  return String(left || '').localeCompare(String(right || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function compareNumbers(left: number, right: number): number {
  return left - right;
}

function rowActionRank(view: PipelineRowView): number {
  if (view.approvalTarget && !view.approvalTarget.disabledReason) return 0;
  if (view.retryTarget && !view.retryTarget.disabledReason) return 1;
  if (view.cancelTarget && !view.cancelTarget.disabledReason) return 2;
  if (view.queueTarget && !view.queueTarget.disabledReason) return 3;
  return 4;
}

function compareRowsBySortKey(
  left: PipelineRowView,
  right: PipelineRowView,
  sortKey: PipelineSortKey
): number {
  if (sortKey === 'pipeline') {
    return (
      compareText(left.row.repo, right.row.repo) ||
      compareText(left.row.pipelineName, right.row.pipelineName)
    );
  }
  if (sortKey === 'state') {
    return (
      compareNumbers(left.sortRank, right.sortRank) ||
      compareText(left.stateLabel, right.stateLabel) ||
      compareText(left.row.pipelineName, right.row.pipelineName)
    );
  }
  if (sortKey === 'evidence') {
    return (
      compareText(left.latestRun?.sourceBranch, right.latestRun?.sourceBranch) ||
      compareText(left.latestRun?.sourceSha, right.latestRun?.sourceSha) ||
      compareText(left.latestRun?.runNumber, right.latestRun?.runNumber)
    );
  }
  return (
    compareNumbers(rowActionRank(left), rowActionRank(right)) ||
    compareText(left.nextAction, right.nextAction)
  );
}

function compareRows(
  left: PipelineRowView,
  right: PipelineRowView,
  sortState: PipelineSortState
): number {
  const sortResult = compareRowsBySortKey(left, right, sortState.key);
  if (sortResult !== 0) {
    return sortState.direction === 'asc' ? sortResult : -sortResult;
  }
  return compareText(left.row.pipelineName, right.row.pipelineName);
}

function ResultBadge({ result }: { result: PipelineSyncResult }) {
  const config = RESULT_CONFIG[result] || RESULT_CONFIG.unknown;
  const Icon = config.icon;
  return (
    <span
      className={`${StatusTypos.MONO} inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] font-black uppercase ${config.className}`}
    >
      <Icon className={`h-3 w-3 ${result === 'running' ? 'animate-spin' : ''}`} />
      {config.label}
    </span>
  );
}

function SummaryMetric({
  label,
  value,
  tone = 'neutral'
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'action' | 'ready' | 'running';
}) {
  const toneClass =
    tone === 'action'
      ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
      : tone === 'ready'
        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100'
        : tone === 'running'
          ? 'border-sky-400/25 bg-sky-500/10 text-sky-100'
          : 'border-mcm-walnut/12 bg-mcm-paper/70 text-mcm-walnut/80';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs ${toneClass}`}
    >
      <span className={StatusTypos.MONO}>{value}</span>
      {label}
    </span>
  );
}

function SortIcon({
  sortState,
  sortKey
}: {
  sortState: PipelineSortState;
  sortKey: PipelineSortKey;
}) {
  if (sortState.key !== sortKey) return <ArrowUpDown className="h-3.5 w-3.5" />;
  return sortState.direction === 'asc' ? (
    <ArrowUp className="h-3.5 w-3.5" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5" />
  );
}

function SortablePipelineHead({
  label,
  sortKey,
  sortState,
  onToggleSort,
  className = '',
  align = 'left'
}: {
  label: string;
  sortKey: PipelineSortKey;
  sortState: PipelineSortState;
  onToggleSort: (sortKey: PipelineSortKey) => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  const nextDirection =
    sortState.key === sortKey && sortState.direction === 'asc' ? 'descending' : 'ascending';
  return (
    <TableHead className={className}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={`h-7 px-1 text-xs font-semibold uppercase tracking-normal text-mcm-walnut/70 hover:text-mcm-walnut ${
          align === 'right' ? 'ml-auto' : ''
        }`}
        onClick={() => onToggleSort(sortKey)}
        aria-label={`Sort pipelines by ${label} ${nextDirection}`}
      >
        {label}
        <SortIcon sortState={sortState} sortKey={sortKey} />
      </Button>
    </TableHead>
  );
}

function RunLine({ run }: { run?: PipelineSyncRunSummary | null }) {
  if (!run) {
    return <span className="text-mcm-walnut/45">No run evidence</span>;
  }
  const href = runHref(run);
  const label = run.runNumber || (run.runId ? `Run ${run.runId}` : run.pipelineName);
  const content = (
    <>
      <span className={StatusTypos.MONO}>{label}</span>
      <span className="text-mcm-walnut/40"> / </span>
      <span>{run.status}</span>
      <span className="text-mcm-walnut/40"> / </span>
      <span>{run.result}</span>
    </>
  );
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-w-0 items-center gap-1 text-mcm-teal hover:underline"
      aria-label={`Open pipeline run ${label}`}
    >
      <span className="truncate">{content}</span>
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  ) : (
    <span>{content}</span>
  );
}

function EvidenceSummary({ view }: { view: PipelineRowView }) {
  const run = view.latestRun;
  return (
    <div className="min-w-0 space-y-1 text-xs text-mcm-walnut/72">
      <div className="truncate">
        <RunLine run={run} />
      </div>
      <div className={StatusTypos.MONO}>
        {branchName(run?.sourceBranch)} / {shortSha(run?.sourceSha)}
      </div>
      <div>
        {view.failedStageCount ? `${view.failedStageCount} failed stage` : 'No failed stages'}
        {view.failedStageCount === 1 ? '' : 's'}
        <span className="mx-2 text-mcm-walnut/35">|</span>
        {view.pendingApprovalCount ? `${view.pendingApprovalCount} approval` : 'No approvals'}
        {view.pendingApprovalCount === 1 ? '' : 's'}
      </div>
    </div>
  );
}

function PipelineEvidenceDetails({ view }: { view: PipelineRowView }) {
  const { row } = view;
  return (
    <div className="space-y-4 rounded-sm border border-mcm-walnut/10 bg-mcm-paper/55 p-3 text-sm text-mcm-walnut/78">
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <div className="text-xs uppercase text-mcm-walnut/50">Definition</div>
          <div className="font-semibold text-mcm-walnut">{row.pipelineName}</div>
          <div className="text-xs text-mcm-walnut/60">
            {row.definitionPath || 'No path'} / {row.pipelineType}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase text-mcm-walnut/50">Default Branch</div>
          <div className={StatusTypos.MONO}>{branchName(row.defaultBranch)}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-mcm-walnut/50">Latest Run</div>
          <RunLine run={row.latestRun} />
        </div>
      </div>

      {row.activeRuns.length ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-mcm-walnut/55">Active Runs</div>
          <div className="grid gap-1">
            {row.activeRuns.map((run) => (
              <div key={`${run.runId || run.runNumber}`} className="flex flex-wrap gap-2 text-xs">
                <RunLine run={run} />
                <span>{displayTime(run.startedAt || run.queuedAt)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {row.failedStages.length ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-mcm-walnut/55">Failed Stages</div>
          <div className="grid gap-1">
            {row.failedStages.map((stage) => {
              const href = stageHref(stage);
              return (
                <div key={`${stage.runId || ''}:${stage.name}`} className="flex flex-wrap gap-2 text-xs">
                  <span className="font-semibold text-mcm-walnut">{stage.name}</span>
                  <span>{stage.result || stage.status}</span>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-mcm-teal hover:underline"
                      aria-label={`Open failed stage ${stage.name} for ${row.pipelineName}`}
                    >
                      Open run
                    </a>
                  ) : null}
                  {stage.warnings.map((warning) => (
                    <span key={warning} className="text-amber-200">
                      {warning}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {row.pendingApprovals.length ? (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase text-mcm-walnut/55">Pending Approvals</div>
          <div className="grid gap-1">
            {row.pendingApprovals.map((approval) => {
              const href = approvalHref(approval);
              return (
                <div key={approval.approvalId} className="flex flex-wrap gap-2 text-xs">
                  <span className={StatusTypos.MONO}>{approval.approvalId}</span>
                  <span>{approval.approverDisplayName || approval.approverUniqueName || 'Unassigned'}</span>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-mcm-teal hover:underline"
                      aria-label={`Open approval ${approval.approvalId} for ${row.pipelineName}`}
                    >
                      Open gate
                    </a>
                  ) : null}
                  {approval.reason ? <span className="text-amber-200">{approval.reason}</span> : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {row.errors.length || row.warnings.length ? (
        <div className="grid gap-1 text-xs">
          {row.errors.map((error) => (
            <div key={error} className="text-destructive">
              {error}
            </div>
          ))}
          {row.warnings.map((warning) => (
            <div key={warning} className="text-amber-200">
              {warning}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ActionIcon({ kind }: { kind: PipelineSyncAction['kind'] }) {
  if (kind === 'queue') return <Play className="h-3.5 w-3.5" />;
  if (kind === 'cancel') return <Square className="h-3.5 w-3.5" />;
  if (kind === 'approve-check') return <ShieldCheck className="h-3.5 w-3.5" />;
  if (kind === 'open') return <ExternalLink className="h-3.5 w-3.5" />;
  return <RotateCcw className="h-3.5 w-3.5" />;
}

function PipelineActionButton({
  target,
  kind,
  label,
  disabled,
  onClick,
  variant = 'outline'
}: {
  target?: ActionTarget | null;
  kind: PipelineSyncAction['kind'];
  label: string;
  disabled: boolean;
  onClick: () => void;
  variant?: 'outline' | 'ghost';
}) {
  if (!target) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant={variant}
          className="h-8 w-8"
          disabled={disabled || Boolean(target.disabledReason)}
          onClick={onClick}
          aria-label={label}
        >
          <ActionIcon kind={kind} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{target.disabledReason || label}</TooltipContent>
    </Tooltip>
  );
}

function PipelineActions({
  view,
  isMutating,
  isActionBusy,
  onQueue,
  onCancel,
  onRetry,
  onApprove,
  onOpen
}: {
  view: PipelineRowView;
  isMutating: boolean;
  isActionBusy: (target?: ActionTarget | null) => boolean;
  onQueue: (target: ActionTarget) => void;
  onCancel: (target: ActionTarget) => void;
  onRetry: (target: ActionTarget) => void;
  onApprove: (target: ActionTarget) => void;
  onOpen: () => void;
}) {
  const { row } = view;
  return (
    <div className="flex items-center justify-end gap-1">
      <PipelineActionButton
        target={view.approvalTarget}
        kind="approve-check"
        label={`Approve check for ${row.pipelineName}`}
        disabled={isMutating || isActionBusy(view.approvalTarget)}
        onClick={() => view.approvalTarget && onApprove(view.approvalTarget)}
      />
      <PipelineActionButton
        target={view.retryTarget}
        kind={view.retryTarget?.action.kind === 'retry-run' ? 'retry-run' : 'retry-stage'}
        label={
          view.retryTarget?.action.kind === 'retry-run'
            ? `Retry run ${view.retryTarget.action.runId || ''} for ${row.pipelineName}`.trim()
            : `Retry stage ${view.retryTarget?.action.stageName || ''} for ${row.pipelineName}`.trim()
        }
        disabled={isMutating || isActionBusy(view.retryTarget)}
        onClick={() => view.retryTarget && onRetry(view.retryTarget)}
      />
      <PipelineActionButton
        target={view.cancelTarget}
        kind="cancel"
        label={`Cancel run ${view.cancelTarget?.action.runId || ''} for ${row.pipelineName}`.trim()}
        disabled={isMutating || isActionBusy(view.cancelTarget)}
        onClick={() => view.cancelTarget && onCancel(view.cancelTarget)}
      />
      <PipelineActionButton
        target={view.queueTarget}
        kind="queue"
        label={`Queue ${row.pipelineName}`}
        disabled={isMutating || isActionBusy(view.queueTarget)}
        onClick={() => view.queueTarget && onQueue(view.queueTarget)}
      />
      {view.href ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={onOpen}
              aria-label={`Open ${row.pipelineName} in Azure Pipelines`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open in Azure Pipelines</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

function PipelineCompactRow({
  view,
  isExpanded,
  onToggle,
  actions
}: {
  view: PipelineRowView;
  isExpanded: boolean;
  onToggle: () => void;
  actions: ReactNode;
}) {
  const { row } = view;
  return (
    <>
      <TableRow
        data-testid="pipeline-sync-row"
        data-pipeline-id={row.pipelineId || ''}
        className={`border-l-4 ${severityClass(view.severity)}`}
      >
        <TableCell className="min-w-0 align-top">
          <div className="min-w-0 space-y-1">
            <a
              href={view.href || undefined}
              target={view.href ? '_blank' : undefined}
              rel={view.href ? 'noreferrer' : undefined}
              className="block truncate font-semibold text-mcm-walnut"
              aria-label={view.href ? `Open ${row.pipelineName} in Azure Pipelines` : undefined}
              title={row.pipelineName}
            >
              {row.pipelineName}
            </a>
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{row.repo}</Badge>
              <Badge variant="outline">{row.pipelineType}</Badge>
            </div>
          </div>
        </TableCell>
        <TableCell className="align-top">
          <div className="space-y-1">
            <ResultBadge result={view.result} />
            <div className="text-xs font-semibold text-mcm-walnut">{view.stateLabel}</div>
            <div className="text-xs text-mcm-walnut/60">{view.nextAction}</div>
          </div>
        </TableCell>
        <TableCell className="align-top">
          <EvidenceSummary view={view} />
          {view.primaryMessage ? (
            <div className={row.errors.length ? 'mt-1 text-xs text-destructive' : 'mt-1 text-xs text-amber-200'}>
              {view.primaryMessage}
            </div>
          ) : null}
        </TableCell>
        <TableCell className="align-top">
          <div className="flex justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  aria-label={`${isExpanded ? 'Hide' : 'Show'} evidence for ${row.pipelineName}`}
                  aria-expanded={isExpanded}
                  aria-controls={view.detailsId}
                  onClick={onToggle}
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isExpanded ? 'Hide evidence' : 'Show evidence'}</TooltipContent>
            </Tooltip>
            {actions}
          </div>
        </TableCell>
      </TableRow>
      {isExpanded ? (
        <TableRow className="border-l-4 border-l-mcm-walnut/20 hover:[&>td]:bg-card">
          <TableCell id={view.detailsId} colSpan={4} className="whitespace-normal p-2 align-top">
            <PipelineEvidenceDetails view={view} />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function PipelineMobileCard({
  view,
  isExpanded,
  onToggle,
  actions
}: {
  view: PipelineRowView;
  isExpanded: boolean;
  onToggle: () => void;
  actions: ReactNode;
}) {
  const { row } = view;
  const detailsId = `${view.detailsId}-mobile`;
  return (
    <div
      data-testid="pipeline-sync-row"
      data-pipeline-id={row.pipelineId || ''}
      className={`space-y-3 rounded-sm border border-mcm-walnut/12 border-l-4 bg-card p-3 ${severityClass(view.severity)}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <a
            href={view.href || undefined}
            target={view.href ? '_blank' : undefined}
            rel={view.href ? 'noreferrer' : undefined}
            className="block truncate font-semibold text-mcm-walnut"
            aria-label={view.href ? `Open ${row.pipelineName} in Azure Pipelines` : undefined}
            title={row.pipelineName}
          >
            {row.pipelineName}
          </a>
          <div className="flex flex-wrap gap-1">
            <Badge variant="outline">{row.repo}</Badge>
            <Badge variant="outline">{row.pipelineType}</Badge>
          </div>
        </div>
        <ResultBadge result={view.result} />
      </div>
      <EvidenceSummary view={view} />
      {view.primaryMessage ? (
        <div className={row.errors.length ? 'text-sm text-destructive' : 'text-sm text-amber-200'}>
          {view.primaryMessage}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`${isExpanded ? 'Hide' : 'Show'} evidence for ${row.pipelineName}`}
          aria-expanded={isExpanded}
          aria-controls={detailsId}
          onClick={onToggle}
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          />
          Evidence
        </Button>
        {actions}
      </div>
      {isExpanded ? (
        <div id={detailsId}>
          <PipelineEvidenceDetails view={view} />
        </div>
      ) : null}
    </div>
  );
}

export function PipelineSyncPanel({
  pipelineSync,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: PipelineSyncPanelProps) {
  const view = pipelineSync || null;
  const rows = view?.pipelines ?? EMPTY_PIPELINE_ROWS;
  const summary = view?.summary;
  const updatedAt = view?.checkedAt || null;
  const busy = isRefreshing || isFetching;
  const [expandedRows, setExpandedRows] = useState<Set<string>>(() => new Set());
  const [pendingActionKeys, setPendingActionKeys] = useState<Set<string>>(() => new Set());
  const [sortState, setSortState] = useState<PipelineSortState>(DEFAULT_SORT_STATE);
  const rowViews = useMemo(
    () => rows.map(deriveRowView).sort((left, right) => compareRows(left, right, sortState)),
    [rows, sortState]
  );
  const hasPendingActions = pendingActionKeys.size > 0;
  const controlsBusy = busy || hasPendingActions;
  const totalPipelines = summary?.totalPipelines ?? rows.length;
  const runningCount = summary?.running ?? rowViews.filter((row) => row.result === 'running').length;
  const failedCount =
    summary?.failed ?? rowViews.filter((row) => row.result === 'attention').length;
  const pendingApprovalCount =
    summary?.pendingApprovals ??
    rowViews.reduce((count, row) => count + row.pendingApprovalCount, 0);
  const blockedCount =
    summary?.blocked ?? rowViews.filter((row) => row.result === 'blocked').length;
  const healthyCount = summary?.healthy ?? rowViews.filter((row) => row.result === 'healthy').length;
  const unavailableCount = (summary?.unavailable ?? 0) + (summary?.error ?? 0);
  const needsActionCount = rowViews.filter((row) =>
    ['blocked', 'attention', 'error', 'unavailable'].includes(row.result)
  ).length;

  const toggleExpanded = (rowKey: string) => {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };

  const toggleSort = (sortKey: PipelineSortKey) => {
    setSortState((current) =>
      current.key === sortKey
        ? { key: sortKey, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key: sortKey, direction: 'asc' }
    );
  };

  const setActionBusy = (key: string, active: boolean) => {
    setPendingActionKeys((current) => {
      const next = new Set(current);
      if (active) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const isActionBusy = (target?: ActionTarget | null) => Boolean(target && pendingActionKeys.has(target.key));

  const refreshAfterMutation = async (actionLabel: string) => {
    if (!onRefresh) return;
    try {
      await onRefresh();
    } catch (error) {
      toast.error(
        `${actionLabel} completed, but refreshing pipelines failed: ${formatSystemStatusText(error)}`
      );
    }
  };

  const handleQueue = async (target: ActionTarget) => {
    const pipelineId = target.action.pipelineId;
    if (!pipelineId || target.disabledReason || hasPendingActions) return;
    setActionBusy(target.key, true);
    try {
      const response = await DataService.queuePipeline({ pipelineId });
      toast.success(responseMessage(response.message, 'Queued the pipeline run.'));
      await refreshAfterMutation('Queue');
    } catch (error) {
      toast.error(`Failed to queue pipeline: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy(target.key, false);
    }
  };

  const handleCancel = async (target: ActionTarget) => {
    const pipelineId = target.action.pipelineId;
    const runId = target.action.runId;
    if (!pipelineId || !runId || target.disabledReason || hasPendingActions) return;
    setActionBusy(target.key, true);
    try {
      const response = await DataService.cancelPipelineRun({ pipelineId, runId });
      toast.success(responseMessage(response.message, 'Requested pipeline cancellation.'));
      await refreshAfterMutation('Cancel');
    } catch (error) {
      toast.error(`Failed to cancel pipeline run: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy(target.key, false);
    }
  };

  const handleRetry = async (target: ActionTarget) => {
    const pipelineId = target.action.pipelineId;
    const runId = target.action.runId;
    if (!pipelineId || !runId || target.disabledReason || hasPendingActions) return;
    setActionBusy(target.key, true);
    try {
      const response =
        target.action.kind === 'retry-stage'
          ? await DataService.retryPipelineStage({
              pipelineId,
              runId,
              stageName: target.action.stageName || undefined
            })
          : await DataService.retryPipelineRun({ pipelineId, runId });
      toast.success(responseMessage(response.message, 'Queued a replacement pipeline run.'));
      await refreshAfterMutation('Retry');
    } catch (error) {
      toast.error(`Failed to retry pipeline: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy(target.key, false);
    }
  };

  const handleApprove = async (target: ActionTarget) => {
    const pipelineId = target.action.pipelineId;
    const runId = target.action.runId;
    const approvalId = target.action.approvalId;
    if (!pipelineId || !runId || !approvalId || target.disabledReason || hasPendingActions) return;
    setActionBusy(target.key, true);
    try {
      const response = await DataService.approvePipelineCheck({ pipelineId, runId, approvalId });
      toast.success(responseMessage(response.message, 'Approved the pipeline gate.'));
      await refreshAfterMutation('Approval');
    } catch (error) {
      toast.error(`Failed to approve pipeline gate: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy(target.key, false);
    }
  };

  const openPipeline = (href: string) => {
    if (!href) return;
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitBranch className="h-5 w-5 text-mcm-teal" />
            Pipelines
          </CardTitle>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <SummaryMetric label="pipelines" value={totalPipelines} />
            {needsActionCount ? (
              <SummaryMetric label="needs action" value={needsActionCount} tone="action" />
            ) : null}
            {blockedCount ? <SummaryMetric label="blocked" value={blockedCount} tone="action" /> : null}
            {pendingApprovalCount ? (
              <SummaryMetric label="approvals" value={pendingApprovalCount} tone="action" />
            ) : null}
            {failedCount ? <SummaryMetric label="failed" value={failedCount} tone="action" /> : null}
            {runningCount ? (
              <SummaryMetric label="running" value={runningCount} tone="running" />
            ) : null}
            <SummaryMetric label="healthy" value={healthyCount} tone="ready" />
            {unavailableCount ? (
              <SummaryMetric label="unavailable" value={unavailableCount} tone="action" />
            ) : null}
          </div>
        </div>
        {onRefresh ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-9 w-9 shrink-0"
                onClick={() => {
                  void onRefresh();
                }}
                disabled={controlsBusy}
                aria-label="Refresh pipelines"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh pipelines</TooltipContent>
          </Tooltip>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        {view?.errors?.length ? (
          <div className="rounded-sm border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {view.errors.join(' ')}
          </div>
        ) : null}
        {view?.warnings?.length ? (
          <div className="rounded-sm border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            {view.warnings.join(' ')}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mcm-walnut/65">
          <ResultBadge result={view?.result || 'unknown'} />
          <span>{updatedAt ? `Checked ${displayTime(updatedAt)}` : 'Checked N/A'}</span>
        </div>

        {rowViews.length ? (
          <>
            <div className="hidden lg:block" data-testid="pipeline-sync-desktop-list">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <SortablePipelineHead
                      className="w-[34%]"
                      label="Pipeline"
                      sortKey="pipeline"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePipelineHead
                      className="w-[18%]"
                      label="State"
                      sortKey="state"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePipelineHead
                      className="w-[32%]"
                      label="Evidence"
                      sortKey="evidence"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePipelineHead
                      className="w-[16%] text-right"
                      label="Actions"
                      sortKey="actions"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                      align="right"
                    />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rowViews.map((rowView) => (
                    <PipelineCompactRow
                      key={rowView.rowKey}
                      view={rowView}
                      isExpanded={expandedRows.has(rowView.rowKey)}
                      onToggle={() => toggleExpanded(rowView.rowKey)}
                      actions={
                        <PipelineActions
                          view={rowView}
                          isMutating={hasPendingActions}
                          isActionBusy={isActionBusy}
                          onQueue={(target) => {
                            void handleQueue(target);
                          }}
                          onCancel={(target) => {
                            void handleCancel(target);
                          }}
                          onRetry={(target) => {
                            void handleRetry(target);
                          }}
                          onApprove={(target) => {
                            void handleApprove(target);
                          }}
                          onOpen={() => openPipeline(rowView.href)}
                        />
                      }
                    />
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="grid gap-3 lg:hidden" data-testid="pipeline-sync-mobile-list">
              {rowViews.map((rowView) => (
                <PipelineMobileCard
                  key={rowView.rowKey}
                  view={rowView}
                  isExpanded={expandedRows.has(`${rowView.rowKey}:mobile`)}
                  onToggle={() => toggleExpanded(`${rowView.rowKey}:mobile`)}
                  actions={
                    <PipelineActions
                      view={rowView}
                      isMutating={hasPendingActions}
                      isActionBusy={isActionBusy}
                      onQueue={(target) => {
                        void handleQueue(target);
                      }}
                      onCancel={(target) => {
                        void handleCancel(target);
                      }}
                      onRetry={(target) => {
                        void handleRetry(target);
                      }}
                      onApprove={(target) => {
                        void handleApprove(target);
                      }}
                      onOpen={() => openPipeline(rowView.href)}
                    />
                  }
                />
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-sm border border-dashed border-mcm-walnut/18 bg-mcm-paper/60 p-6 text-center text-sm text-mcm-walnut/65">
            {view?.status === 'unavailable' || view?.errors?.length
              ? 'Pipeline sync state unavailable.'
              : 'No asset-allocation pipelines discovered.'}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
