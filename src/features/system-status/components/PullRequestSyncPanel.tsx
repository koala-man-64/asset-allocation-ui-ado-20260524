import { useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  GitCommit,
  GitPullRequest,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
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
  PullRequestCommitSummary,
  PullRequestPipelineStage,
  PullRequestSyncAction,
  PullRequestSyncRow,
  PullRequestSyncStatus,
  PullRequestSyncView
} from '@/services/apiService';
import { DataService } from '@/services/DataService';
import { formatTimeAgo } from '@/features/system-status/lib/SystemStatusHelpers';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

type PullRequestSyncPanelProps = {
  pullRequestSync?: PullRequestSyncView | null;
  onRefresh?: () => void | Promise<unknown>;
  isRefreshing?: boolean;
  isFetching?: boolean;
};

type ResultConfig = {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
};

type RetryTarget = {
  key: string;
  label: string;
  href: string;
  runId?: number | null;
  disabledReason?: string | null;
};

type PipelineApprovalActionItem = {
  key: string;
  repositoryId: string;
  pullRequestId: number;
  runId?: number | null;
  approvalId?: string | null;
  label: string;
  href: string;
  disabledReason?: string | null;
};

type ApprovalActionItem = {
  key: string;
  repositoryId: string;
  pullRequestId: number;
  reviewerUniqueName?: string | null;
  label: string;
  href: string;
  disabledReason?: string | null;
};

type RetryActionItem = RetryTarget & {
  repositoryId: string;
  pullRequestId: number;
};

type RowSeverity = 'stop' | 'blocked' | 'action' | 'review' | 'governance' | 'ready' | 'unknown';

type PullRequestSortKey = 'pr' | 'state' | 'evidence' | 'actions';

type PullRequestSortDirection = 'asc' | 'desc';

type PullRequestSortState = {
  key: PullRequestSortKey;
  direction: PullRequestSortDirection;
};

type PullRequestRowView = {
  row: PullRequestSyncRow;
  rowKey: string;
  detailsId: string;
  href: string;
  branchRoute: string;
  result: PullRequestSyncStatus;
  failedStages: PullRequestPipelineStage[];
  failedStageCount: number;
  hasFailedStageFallback: boolean;
  approvalAction?: PullRequestSyncAction | null;
  approvalActionHref: string;
  pipelineApprovalTargets: PipelineApprovalActionItem[];
  pipelineApprovalCount: number;
  retryTargets: RetryTarget[];
  latestCommit?: PullRequestCommitSummary;
  hiddenCommitCount: number;
  blockerLabel: string;
  nextAction: string;
  severity: RowSeverity;
  sortRank: number;
  primaryMessage: string;
  isMissingWorkItem: boolean;
};

const DEFAULT_SORT_STATE: PullRequestSortState = {
  key: 'state',
  direction: 'asc'
};
const EMPTY_PULL_REQUEST_ROWS: PullRequestSyncRow[] = [];

const RESULT_CONFIG: Record<PullRequestSyncStatus, ResultConfig> = {
  synced: {
    label: 'Synced',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    icon: CheckCircle2
  },
  'target-stale': {
    label: 'Target stale',
    className: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
    icon: AlertTriangle
  },
  'source-stale': {
    label: 'Source stale',
    className: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
    icon: AlertTriangle
  },
  conflict: {
    label: 'Conflict',
    className: 'border-rose-400/35 bg-rose-500/10 text-rose-200',
    icon: XCircle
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

function shortSha(value?: string | null): string {
  const text = String(value || '').trim();
  return text ? text.slice(0, 12) : 'N/A';
}

function branchName(value?: string | null): string {
  const text = String(value || '').trim();
  return text.replace(/^refs\/heads\//, '') || 'N/A';
}

function displayTime(value?: string | null): string {
  if (!value) return 'N/A';
  return formatTimeAgo(value);
}

function prHref(row: PullRequestSyncRow): string {
  return row.links?.find((link) => link.href)?.href || '';
}

function actionHref(action?: PullRequestSyncAction | null): string {
  return action?.href || action?.links?.find((link) => link.href)?.href || '';
}

function stageHref(stage?: PullRequestPipelineStage | null): string {
  return stage?.links?.find((link) => link.href)?.href || actionHref(stage?.action);
}

function retryTargetKey(stage: PullRequestPipelineStage): string {
  return `${stage.pipelineName || 'pipeline'}:${stage.name}:${stage.runId || 'run'}`;
}

function pipelineApprovalTargetKey(stage: PullRequestPipelineStage): string {
  return `${stage.pipelineName || 'pipeline'}:${stage.name}:${stage.runId || 'run'}:${stage.approval?.approvalId || 'approval'}`;
}

function pipelineApprovalAction(stage: PullRequestPipelineStage): PullRequestSyncAction | null {
  if (stage.approval?.action?.kind === 'approve-check') {
    return stage.approval.action;
  }
  return stage.action?.kind === 'approve-check' ? stage.action : null;
}

function requeueJobLabel(value?: string | null): string {
  const text = String(value || '').trim();
  if (!text) return 'Requeue failed job';
  return text.replace(/^retry\b/i, 'Requeue');
}

function failedStages(row: PullRequestSyncRow): PullRequestPipelineStage[] {
  const failedValues = new Set(['failed', 'canceled']);
  return (row.stages || []).filter(
    (stage) => failedValues.has(stage.status) || failedValues.has(stage.result || '')
  );
}

function pipelineApprovalStages(row: PullRequestSyncRow): PullRequestPipelineStage[] {
  return (row.stages || []).filter((stage) => {
    const action = pipelineApprovalAction(stage);
    if (!action) return false;
    return !stage.approval?.status || stage.approval.status === 'pending';
  });
}

function hasFailedStageFallback(row: PullRequestSyncRow): boolean {
  return row.mergeStatus === 'failure' || row.mergeStatus === 'rejectedByPolicy';
}

function rowPrimaryMessage(row: PullRequestSyncRow): string {
  return row.errors?.[0] || row.warnings?.[0] || '';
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

function pluralizePullRequests(count: number): string {
  return `${count} pull request${count === 1 ? '' : 's'}`;
}

function pluralizeFailedJobs(count: number): string {
  return `${count} failed job${count === 1 ? '' : 's'}`;
}

function responseMessage(message: string | null | undefined, fallback: string): string {
  const text = String(message || '').trim();
  return text || fallback;
}

function rowUpdatedAt(row: PullRequestSyncRow): number {
  return new Date(row.updatedAt || row.createdAt || 0).getTime();
}

function severityClass(severity: RowSeverity): string {
  const classes: Record<RowSeverity, string> = {
    stop: 'border-l-rose-400/80',
    blocked: 'border-l-destructive/80',
    action: 'border-l-amber-400/80',
    review: 'border-l-sky-400/75',
    governance: 'border-l-mcm-mustard/90',
    ready: 'border-l-emerald-400/70',
    unknown: 'border-l-mcm-walnut/35'
  };
  return classes[severity];
}

function actionSortRank(view: PullRequestRowView): number {
  if (view.pipelineApprovalTargets.length) return 0;
  if (view.approvalActionHref) return 1;
  if (view.retryTargets.length) return 2;
  if (view.href) return 3;
  return 4;
}

function compareRowViewsBySortKey(
  left: PullRequestRowView,
  right: PullRequestRowView,
  sortKey: PullRequestSortKey
): number {
  if (sortKey === 'pr') {
    return (
      compareNumbers(left.row.pullRequestId, right.row.pullRequestId) ||
      compareText(left.row.title, right.row.title)
    );
  }

  if (sortKey === 'state') {
    return (
      compareNumbers(left.sortRank, right.sortRank) ||
      compareText(left.blockerLabel, right.blockerLabel) ||
      compareText(left.row.mergeStatus, right.row.mergeStatus)
    );
  }

  if (sortKey === 'evidence') {
    return (
      compareText(left.row.repo, right.row.repo) ||
      compareText(left.branchRoute, right.branchRoute) ||
      compareText(left.row.sourceHeadSha, right.row.sourceHeadSha)
    );
  }

  return (
    compareNumbers(actionSortRank(left), actionSortRank(right)) ||
    compareText(left.nextAction, right.nextAction) ||
    compareNumbers(right.pipelineApprovalTargets.length, left.pipelineApprovalTargets.length) ||
    compareNumbers(right.retryTargets.length, left.retryTargets.length)
  );
}

function compareRowViews(
  left: PullRequestRowView,
  right: PullRequestRowView,
  sortState: PullRequestSortState
): number {
  const sortResult = compareRowViewsBySortKey(left, right, sortState.key);
  if (sortResult !== 0) {
    return sortState.direction === 'asc' ? sortResult : -sortResult;
  }

  return (
    compareNumbers(rowUpdatedAt(right.row), rowUpdatedAt(left.row)) ||
    compareNumbers(left.row.pullRequestId, right.row.pullRequestId)
  );
}

function uniqueApprovalActionItems(targets: ApprovalActionItem[]): ApprovalActionItem[] {
  const seen = new Set<string>();
  const uniqueTargets: ApprovalActionItem[] = [];
  targets.forEach((target) => {
    const dedupeKey = `${target.repositoryId}:${target.pullRequestId}:${target.reviewerUniqueName || ''}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    uniqueTargets.push(target);
  });
  return uniqueTargets;
}

function approvalActionItem(rowView: PullRequestRowView): ApprovalActionItem | null {
  if (
    !rowView.row.repositoryId ||
    !rowView.row.approval?.requiresUserApproval ||
    !rowView.approvalAction
  ) {
    return null;
  }

  return {
    key: rowView.rowKey,
    repositoryId: String(rowView.row.repositoryId),
    pullRequestId: rowView.row.pullRequestId,
    reviewerUniqueName: rowView.row.approval?.reviewerUniqueName,
    label: `Approve pull request #${rowView.row.pullRequestId}`,
    href: rowView.approvalActionHref,
    disabledReason: rowView.approvalAction?.disabledReason
  };
}

function approvalActionItems(rowViews: PullRequestRowView[]): ApprovalActionItem[] {
  return uniqueApprovalActionItems(
    rowViews
      .map(approvalActionItem)
      .filter((target): target is ApprovalActionItem => Boolean(target))
  );
}

function toRetryActionItem(rowView: PullRequestRowView, target: RetryTarget): RetryActionItem {
  return {
    ...target,
    key: `${String(rowView.row.repositoryId)}:${rowView.row.pullRequestId}:${target.runId || target.key}`,
    repositoryId: String(rowView.row.repositoryId),
    pullRequestId: rowView.row.pullRequestId,
    label: `${target.label} for pull request #${rowView.row.pullRequestId}`
  };
}

function primaryRetryActionItem(rowView: PullRequestRowView): RetryActionItem | null {
  if (!rowView.row.repositoryId || !rowView.retryTargets.length) {
    return null;
  }

  const target = rowView.retryTargets.find((item) => item.runId) || rowView.retryTargets[0];
  return target ? toRetryActionItem(rowView, target) : null;
}

function retryActionItems(rowViews: PullRequestRowView[]): RetryActionItem[] {
  const seen = new Set<string>();
  const items: RetryActionItem[] = [];
  rowViews.forEach((rowView) => {
    if (!rowView.row.repositoryId) return;
    rowView.retryTargets.forEach((target) => {
      const runId = Number(target.runId || 0);
      if (!runId) return;
      const item = toRetryActionItem(rowView, target);
      const key = item.key;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(item);
    });
  });
  return items;
}

function primaryPipelineApprovalActionItem(
  rowView: PullRequestRowView
): PipelineApprovalActionItem | null {
  return rowView.pipelineApprovalTargets[0] || null;
}

function deriveRowView(row: PullRequestSyncRow): PullRequestRowView {
  const href = prHref(row);
  const stages = failedStages(row);
  const pipelineApprovalTargets = row.repositoryId
    ? pipelineApprovalStages(row).map((stage) => {
        const action = pipelineApprovalAction(stage);
        const approvalId = stage.approval?.approvalId || null;
        return {
          key: `${String(row.repositoryId)}:${row.pullRequestId}:${pipelineApprovalTargetKey(stage)}`,
          repositoryId: String(row.repositoryId),
          pullRequestId: row.pullRequestId,
          runId: stage.runId || null,
          approvalId,
          label: 'Approve pipeline gate',
          href: actionHref(action) || stageHref(stage) || href,
          disabledReason:
            action?.disabledReason ||
            (!stage.runId
              ? 'Pipeline run id unavailable.'
              : !approvalId
                ? 'Pipeline approval id unavailable.'
                : null)
        };
      })
    : [];
  const pipelineApprovalCount = pipelineApprovalTargets.length;
  const hasFallback = hasFailedStageFallback(row);
  const failedStageCount = stages.length + (hasFallback ? 1 : 0);
  const approvalAction = row.approval?.action || null;
  const approvalActionHref = row.approval?.requiresUserApproval
    ? actionHref(approvalAction) || href
    : '';
  const retryTargets = stages.length
    ? stages
        .map((stage) => ({
          key: retryTargetKey(stage),
          label: requeueJobLabel(stage.action?.label || `Requeue ${stage.name}`),
          href: actionHref(stage.action) || stageHref(stage) || href,
          runId: stage.runId || null,
          disabledReason:
            stage.action?.disabledReason || (!stage.runId ? 'Validation run id unavailable.' : null)
        }))
        .filter((target) => Boolean(target.href))
    : hasFallback && href
      ? [
          {
            key: 'failed-policy-stage',
            label: 'Requeue failed job',
            href,
            runId: null,
            disabledReason: 'Validation run id unavailable.'
          }
        ]
      : [];
  const latestCommit = row.commits?.[0];
  const hiddenCommitCount = Math.max((row.commits?.length || 0) - (latestCommit ? 1 : 0), 0);
  const isMissingWorkItem = !row.workItems?.length;
  let blockerLabel = 'Ready';
  let nextAction = 'Review policy gate';
  let severity: RowSeverity = 'ready';
  let sortRank = 70;

  if (row.result === 'conflict' || row.mergeStatus === 'conflicts') {
    blockerLabel = 'Resolve conflicts';
    nextAction = 'Resolve merge conflicts';
    severity = 'stop';
    sortRank = 0;
  } else if (row.result === 'unavailable' || (row.result === 'error' && row.errors?.length)) {
    blockerLabel = row.result === 'error' ? 'Collector error' : 'Collector unavailable';
    nextAction = 'Restore Azure DevOps sync evidence';
    severity = 'blocked';
    sortRank = 10;
  } else if (row.result === 'target-stale') {
    blockerLabel = 'Target moved';
    nextAction = 'Rebase or re-evaluate merge';
    severity = 'action';
    sortRank = 20;
  } else if (failedStageCount) {
    blockerLabel = failedStageCount === 1 ? 'Failed stage' : `${failedStageCount} failed stages`;
    nextAction = 'Requeue failed job';
    severity = 'blocked';
    sortRank = 30;
  } else if (pipelineApprovalCount) {
    blockerLabel = pipelineApprovalCount === 1 ? 'Pipeline approval' : 'Pipeline approvals';
    nextAction = 'Approve pipeline gate';
    severity = 'review';
    sortRank = 35;
  } else if (row.approval?.requiresUserApproval) {
    blockerLabel = 'Approval needed';
    nextAction = 'Approve pull request';
    severity = 'review';
    sortRank = 40;
  } else if (isMissingWorkItem) {
    blockerLabel = 'No work item';
    nextAction = 'Link Azure Boards item';
    severity = 'governance';
    sortRank = 50;
  } else if (row.result === 'source-stale') {
    blockerLabel = 'Source moved';
    nextAction = 'Refresh source branch evidence';
    severity = 'action';
    sortRank = 60;
  } else if (row.result === 'synced') {
    blockerLabel = 'Synced';
    nextAction = 'Review policy gate';
  } else {
    blockerLabel = 'Unknown';
    nextAction = 'Inspect PR evidence';
    severity = 'unknown';
    sortRank = 65;
  }

  return {
    row,
    rowKey: `${row.repo}:${row.pullRequestId}`,
    detailsId: `pull-request-sync-${row.repo}-${row.pullRequestId}-details`,
    href,
    branchRoute: `${branchName(row.sourceRefName)} -> ${branchName(row.targetRefName)}`,
    result: row.result || 'unknown',
    failedStages: stages,
    failedStageCount,
    hasFailedStageFallback: hasFallback,
    approvalAction,
    approvalActionHref,
    pipelineApprovalTargets,
    pipelineApprovalCount,
    retryTargets,
    latestCommit,
    hiddenCommitCount,
    blockerLabel,
    nextAction,
    severity,
    sortRank,
    primaryMessage: rowPrimaryMessage(row),
    isMissingWorkItem
  };
}

function ResultBadge({ result }: { result: PullRequestSyncStatus }) {
  const config = RESULT_CONFIG[result] || RESULT_CONFIG.unknown;
  const Icon = config.icon;
  return (
    <span
      className={`${StatusTypos.MONO} inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] font-black uppercase ${config.className}`}
    >
      <Icon className="h-3 w-3" />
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
  tone?: 'neutral' | 'action' | 'ready';
}) {
  const toneClass =
    tone === 'action'
      ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
      : tone === 'ready'
        ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100'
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

function WorkItems({ row, compact = false }: { row: PullRequestSyncRow; compact?: boolean }) {
  if (!row.workItems?.length) {
    return (
      <Badge
        variant="outline"
        className="border-amber-400/35 bg-amber-500/10 text-amber-200"
        title="No linked Azure Boards work item"
      >
        No WI
      </Badge>
    );
  }
  return (
    <div className={`flex flex-wrap gap-1 ${compact ? 'max-w-[180px]' : 'max-w-[360px]'}`}>
      {row.workItems.map((item) => {
        const href = item.links?.find((link) => link.href)?.href;
        const label = `AB#${item.id}`;
        const chip = (
          <Badge
            variant="outline"
            className="border-mcm-teal/30 bg-mcm-teal/10 text-mcm-teal"
            title={item.title || undefined}
          >
            {label}
          </Badge>
        );
        return href ? (
          <a
            key={item.id}
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${label}`}
            className="inline-flex"
          >
            {chip}
          </a>
        ) : (
          <span key={item.id}>{chip}</span>
        );
      })}
    </div>
  );
}

function CommitLineage({ row }: { row: PullRequestSyncRow }) {
  const visibleCommits = row.commits || [];
  return (
    <div className="space-y-2">
      <div
        className={`${StatusTypos.MONO} grid gap-x-4 gap-y-1 text-xs text-mcm-walnut/82 sm:grid-cols-3`}
      >
        <span title={row.sourceHeadSha || undefined}>source {shortSha(row.sourceHeadSha)}</span>
        <span title={row.targetHeadSha || undefined}>target {shortSha(row.targetHeadSha)}</span>
        <span title={row.lastMergeCommit || undefined}>merge {shortSha(row.lastMergeCommit)}</span>
      </div>
      {visibleCommits.length ? (
        <div className="grid gap-1">
          {visibleCommits.map((commit) => {
            const href = commit.links?.find((link) => link.href)?.href;
            const sha = shortSha(commit.commitId);
            return (
              <div
                key={commit.commitId}
                className="grid min-w-0 gap-2 text-xs text-mcm-walnut/76 sm:grid-cols-[6rem_1fr]"
              >
                <a
                  className={`${StatusTypos.MONO} inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80`}
                  href={href || undefined}
                  target={href ? '_blank' : undefined}
                  rel={href ? 'noreferrer' : undefined}
                  aria-label={href ? `Open commit ${sha}` : undefined}
                  title={commit.commitId}
                >
                  <GitCommit className="h-3 w-3" />
                  {sha}
                </a>
                <div className="min-w-0">
                  <div className="truncate" title={commit.comment || undefined}>
                    {commit.comment || 'No commit message'}
                  </div>
                  <div className="truncate text-[11px] text-mcm-walnut/55">
                    {[commit.authorName, displayTime(commit.authoredAt)]
                      .filter((item) => item && item !== 'N/A')
                      .join(' / ') || 'No author time'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-xs text-mcm-walnut/55">No commit evidence returned.</div>
      )}
    </div>
  );
}

function ApprovalAndStages({ view }: { view: PullRequestRowView }) {
  const { row, failedStages: stages } = view;
  const approval = row.approval;
  const approvalStages = pipelineApprovalStages(row);
  const approvalLabel = approval
    ? approval.requiresUserApproval
      ? 'Your approval required'
      : 'Approval clear'
    : 'Approval not reported';
  const approvalClass = approval?.requiresUserApproval
    ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
    : approval
      ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
      : 'border-mcm-walnut/12 bg-mcm-paper/70 text-mcm-walnut/62';
  const approvalTitle = [
    approval?.reviewerDisplayName,
    approval?.vote ? `vote ${approval.vote}` : null,
    approval?.reason
  ]
    .filter(Boolean)
    .join(' / ');

  return (
    <div className="space-y-2">
      <span
        className={`${StatusTypos.MONO} inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[10px] font-black uppercase ${approvalClass}`}
        title={approvalTitle || undefined}
      >
        {approval?.requiresUserApproval ? (
          <AlertTriangle className="h-3 w-3" />
        ) : approval ? (
          <ShieldCheck className="h-3 w-3" />
        ) : (
          <CircleHelp className="h-3 w-3" />
        )}
        {approvalLabel}
      </span>
      {approvalTitle ? <div className="text-xs text-mcm-walnut/65">{approvalTitle}</div> : null}
      {approvalStages.length ? (
        <div className="space-y-1">
          <div className={`${StatusTypos.MONO} text-xs text-sky-700`}>
            {approvalStages.length} pipeline approval{approvalStages.length === 1 ? '' : 's'}
          </div>
          {approvalStages.map((stage) => {
            const target = view.pipelineApprovalTargets.find(
              (item) => item.key.includes(pipelineApprovalTargetKey(stage))
            );
            const title = [
              stage.pipelineName,
              stage.runName,
              stage.approval?.approverDisplayName,
              stage.approval?.instructions || stage.approval?.reason
            ]
              .filter(Boolean)
              .join(' / ');
            return (
              <div
                key={pipelineApprovalTargetKey(stage)}
                className="text-xs text-mcm-walnut/75"
                title={title || undefined}
              >
                {target?.href ? (
                  <a
                    className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80"
                    href={target.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open pipeline approval ${stage.name} for pull request #${row.pullRequestId}`}
                  >
                    {stage.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  stage.name
                )}
                {stage.approval?.reason ? (
                  <span className="ml-2 text-sky-700">{stage.approval.reason}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {stages.length ? (
        <div className="space-y-1">
          <div className={`${StatusTypos.MONO} text-xs text-destructive`}>
            {stages.length} failed stage{stages.length === 1 ? '' : 's'}
          </div>
          {stages.map((stage) => {
            const target = view.retryTargets.find((item) => item.key === retryTargetKey(stage));
            return (
              <div
                key={retryTargetKey(stage)}
                className="text-xs text-mcm-walnut/75"
                title={[stage.pipelineName, stage.runName, stage.name].filter(Boolean).join(' / ')}
              >
                {target?.href ? (
                  <a
                    className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80"
                    href={target.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open failed stage ${stage.name} for pull request #${row.pullRequestId}`}
                  >
                    {stage.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  stage.name
                )}
                {stage.warnings?.length ? (
                  <span className="ml-2 text-amber-200">{stage.warnings.join(' ')}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : view.hasFailedStageFallback ? (
        <div className={`${StatusTypos.MONO} text-xs text-destructive`}>failed policy stage</div>
      ) : (
        <div className="text-xs text-mcm-walnut/55">No failed stages reported.</div>
      )}
    </div>
  );
}

function PullRequestActions({
  view,
  onApprovePipelineCheck,
  onApprove,
  onRetry,
  isMutating,
  isPipelineApprovalBusy,
  isApprovalBusy,
  isRetryBusy
}: {
  view: PullRequestRowView;
  onApprovePipelineCheck: (item: PipelineApprovalActionItem) => void;
  onApprove: (item: ApprovalActionItem) => void;
  onRetry: (item: RetryActionItem) => void;
  isMutating: boolean;
  isPipelineApprovalBusy: boolean;
  isApprovalBusy: boolean;
  isRetryBusy: boolean;
}) {
  const { row, href } = view;
  const pipelineApprovalItem = primaryPipelineApprovalActionItem(view);
  const approvalItem = approvalActionItem(view);
  const retryItem = primaryRetryActionItem(view);
  const pipelineApprovalDisabled =
    !pipelineApprovalItem ||
    Boolean(pipelineApprovalItem.disabledReason) ||
    isMutating ||
    !pipelineApprovalItem.runId ||
    !pipelineApprovalItem.approvalId;
  const approveDisabled = !approvalItem || Boolean(approvalItem.disabledReason) || isMutating;
  const retryDisabled =
    !retryItem || Boolean(retryItem.disabledReason) || isMutating || !retryItem.runId;
  const pipelineApprovalTooltip = isPipelineApprovalBusy
    ? 'Approving pipeline gate'
    : pipelineApprovalItem?.disabledReason || 'Approve pipeline gate';
  const approveTooltip = isApprovalBusy
    ? 'Approving pull request'
    : approvalItem?.disabledReason ||
      (approvalItem ? 'Approve pull request' : 'No approval required');
  const retryTooltip = isRetryBusy
    ? 'Requeueing validation job'
    : retryItem?.disabledReason || retryItem?.label || 'No failed validation job to requeue';
  const approvalButtonClass = approvalItem
    ? 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
    : 'border-mcm-walnut/15 text-mcm-walnut/45';
  const retryButtonClass = retryItem
    ? 'border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/15'
    : 'border-mcm-walnut/15 text-mcm-walnut/45';

  return (
    <div className="flex items-center justify-end gap-1">
      {pipelineApprovalItem ? (
        <Tooltip key={pipelineApprovalItem.key}>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8 border-sky-400/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/15"
                onClick={() => onApprovePipelineCheck(pipelineApprovalItem)}
                disabled={pipelineApprovalDisabled}
                aria-label={`Approve pipeline gate for pull request #${row.pullRequestId}`}
              >
                {isPipelineApprovalBusy ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <BadgeCheck className="h-4 w-4" />
                )}
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>{pipelineApprovalTooltip}</TooltipContent>
        </Tooltip>
      ) : null}
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className={`h-8 w-8 ${approvalButtonClass}`}
              onClick={() => {
                if (approvalItem) onApprove(approvalItem);
              }}
              disabled={approveDisabled}
              aria-label={`Approve pull request #${row.pullRequestId}`}
            >
              {isApprovalBusy ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{approveTooltip}</TooltipContent>
      </Tooltip>
      <Tooltip key={retryItem?.key || `${view.rowKey}:requeue-job`}>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className={`h-8 w-8 ${retryButtonClass}`}
              onClick={() => {
                if (retryItem) onRetry(retryItem);
              }}
              disabled={retryDisabled}
              aria-label={`Requeue failed job for pull request #${row.pullRequestId}`}
            >
              {isRetryBusy ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{retryTooltip}</TooltipContent>
      </Tooltip>
      {href ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild type="button" size="icon" variant="outline" className="h-8 w-8">
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open pull request #${row.pullRequestId} in Azure Repos`}
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open pull request</TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

function PullRequestEvidenceDetails({ view }: { view: PullRequestRowView }) {
  const { row } = view;
  return (
    <div className="grid gap-4 rounded-sm border border-mcm-walnut/12 bg-background/35 p-3 md:grid-cols-[1.1fr_0.9fr]">
      <div className="space-y-3">
        <div>
          <div className={StatusTypos.HEADER}>Commit Lineage</div>
          <CommitLineage row={row} />
        </div>
        {row.errors?.length ? (
          <div className="rounded-sm border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {row.errors.join(' ')}
          </div>
        ) : null}
        {row.warnings?.length ? (
          <div className="rounded-sm border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {row.warnings.join(' ')}
          </div>
        ) : null}
      </div>
      <div className="space-y-3">
        <div>
          <div className={StatusTypos.HEADER}>Branch Route</div>
          <div className={`${StatusTypos.MONO} text-xs text-mcm-walnut/80`}>{view.branchRoute}</div>
        </div>
        <div>
          <div className={StatusTypos.HEADER}>Work Items</div>
          <WorkItems row={row} />
        </div>
        <div>
          <div className={StatusTypos.HEADER}>Review / Stages</div>
          <ApprovalAndStages view={view} />
        </div>
      </div>
    </div>
  );
}

function SortablePullRequestHead({
  label,
  sortKey,
  sortState,
  onToggleSort,
  className = '',
  align = 'left'
}: {
  label: string;
  sortKey: PullRequestSortKey;
  sortState: PullRequestSortState;
  onToggleSort: (sortKey: PullRequestSortKey) => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  const isActive = sortState.key === sortKey;
  const Icon = isActive ? (sortState.direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  const nextDirection = isActive && sortState.direction === 'asc' ? 'descending' : 'ascending';

  return (
    <TableHead
      className={className}
      aria-sort={isActive ? (sortState.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        className={`inline-flex w-full items-center gap-1 rounded-sm py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 ${
          align === 'right' ? 'justify-end' : 'justify-start'
        }`}
        onClick={() => onToggleSort(sortKey)}
        aria-label={`Sort pull requests by ${label} ${nextDirection}`}
      >
        <span>{label}</span>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </TableHead>
  );
}

function PullRequestCompactRow({
  view,
  isExpanded,
  onToggle,
  actions
}: {
  view: PullRequestRowView;
  isExpanded: boolean;
  onToggle: () => void;
  actions: ReactNode;
}) {
  const { row } = view;
  const latestSha = shortSha(view.latestCommit?.commitId || row.sourceHeadSha);
  const detailsId = `${view.detailsId}-desktop`;
  return (
    <>
      <TableRow
        data-testid="pull-request-row"
        data-pr-id={row.pullRequestId}
        className={`border-l-4 ${severityClass(view.severity)}`}
      >
        <TableCell className="w-[38%] whitespace-normal align-top">
          <div className="flex min-w-0 items-start gap-2">
            <GitPullRequest className="mt-0.5 h-4 w-4 shrink-0 text-mcm-teal" />
            <div className="min-w-0 space-y-1">
              <a
                href={view.href || undefined}
                target={view.href ? '_blank' : undefined}
                rel={view.href ? 'noreferrer' : undefined}
                className="block truncate font-semibold text-mcm-walnut hover:text-mcm-teal"
                title={row.title}
                aria-label={view.href ? `Open pull request #${row.pullRequestId}` : undefined}
              >
                #{row.pullRequestId} {row.title}
              </a>
              <div className="flex flex-wrap items-center gap-1">
                <Badge variant="outline">{row.status}</Badge>
                <Badge
                  variant="secondary"
                  className={
                    row.isDraft
                      ? 'bg-mcm-mustard/15 text-mcm-walnut'
                      : 'bg-emerald-500/10 text-emerald-200'
                  }
                >
                  {row.isDraft ? 'Draft' : 'Ready'}
                </Badge>
                <span className="text-xs text-mcm-walnut/60">
                  {[row.createdByDisplayName, displayTime(row.updatedAt || row.createdAt)]
                    .filter((item) => item && item !== 'N/A')
                    .join(' / ') || 'No owner time'}
                </span>
              </div>
            </div>
          </div>
        </TableCell>
        <TableCell className="w-[20%] whitespace-normal align-top">
          <div className="space-y-1">
            <ResultBadge result={view.result} />
            <div className="font-semibold text-mcm-walnut">{view.blockerLabel}</div>
            <div className="text-xs text-mcm-walnut/60">merge {row.mergeStatus}</div>
          </div>
        </TableCell>
        <TableCell className="w-[30%] whitespace-normal align-top">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <Badge variant="outline" className="max-w-[180px] truncate border-mcm-walnut/15">
                {row.repo}
              </Badge>
              <WorkItems row={row} compact />
            </div>
            <div
              className={`${StatusTypos.MONO} truncate text-xs text-mcm-walnut/74`}
              title={view.branchRoute}
            >
              {view.branchRoute}
            </div>
            <div className={`${StatusTypos.MONO} truncate text-xs text-mcm-walnut/62`}>
              source {shortSha(row.sourceHeadSha)} / target {shortSha(row.targetHeadSha)} / latest{' '}
              {latestSha}
              {view.hiddenCommitCount ? ` +${view.hiddenCommitCount}` : ''}
            </div>
            {view.primaryMessage ? (
              <div
                className={`truncate text-xs ${row.errors?.length ? 'text-destructive' : 'text-amber-200'}`}
                title={view.primaryMessage}
              >
                {view.primaryMessage}
              </div>
            ) : null}
          </div>
        </TableCell>
        <TableCell className="w-[12%] whitespace-normal align-top">
          <div className="flex items-start justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-8 w-8"
                  aria-label={`${isExpanded ? 'Hide' : 'Show'} evidence for pull request #${row.pullRequestId}`}
                  aria-expanded={isExpanded}
                  aria-controls={detailsId}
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
          <TableCell id={detailsId} colSpan={4} className="whitespace-normal p-2 align-top">
            <PullRequestEvidenceDetails view={view} />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function PullRequestMobileCard({
  view,
  isExpanded,
  onToggle,
  actions
}: {
  view: PullRequestRowView;
  isExpanded: boolean;
  onToggle: () => void;
  actions: ReactNode;
}) {
  const { row } = view;
  const detailsId = `${view.detailsId}-mobile`;
  return (
    <div
      data-testid="pull-request-row"
      data-pr-id={row.pullRequestId}
      className={`space-y-3 rounded-sm border border-mcm-walnut/12 border-l-4 bg-card p-3 ${severityClass(view.severity)}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <a
            href={view.href || undefined}
            target={view.href ? '_blank' : undefined}
            rel={view.href ? 'noreferrer' : undefined}
            className="block truncate font-semibold text-mcm-walnut"
            aria-label={view.href ? `Open pull request #${row.pullRequestId}` : undefined}
            title={row.title}
          >
            #{row.pullRequestId} {row.title}
          </a>
          <div className="text-xs text-mcm-walnut/60">
            {[row.createdByDisplayName, displayTime(row.updatedAt || row.createdAt)]
              .filter((item) => item && item !== 'N/A')
              .join(' / ') || 'No owner time'}
          </div>
        </div>
        <ResultBadge result={view.result} />
      </div>
      <div className="grid gap-2 text-xs text-mcm-walnut/76">
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline">{row.repo}</Badge>
          <WorkItems row={row} compact />
        </div>
        <div className={StatusTypos.MONO}>{view.branchRoute}</div>
        <div>
          <span className="font-semibold text-mcm-walnut">{view.blockerLabel}</span>
          <span className="mx-2 text-mcm-walnut/35">|</span>
          {view.nextAction}
        </div>
        {view.primaryMessage ? (
          <div className={row.errors?.length ? 'text-destructive' : 'text-amber-200'}>
            {view.primaryMessage}
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`${isExpanded ? 'Hide' : 'Show'} evidence for pull request #${row.pullRequestId}`}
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
          <PullRequestEvidenceDetails view={view} />
        </div>
      ) : null}
    </div>
  );
}

export function PullRequestSyncPanel({
  pullRequestSync,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: PullRequestSyncPanelProps) {
  const view = pullRequestSync || null;
  const rows = view?.pullRequests ?? EMPTY_PULL_REQUEST_ROWS;
  const summary = view?.summary;
  const updatedAt = view?.checkedAt || null;
  const busy = isRefreshing || isFetching;
  const [expandedRows, setExpandedRows] = useState<Set<string>>(() => new Set());
  const [pendingActionKeys, setPendingActionKeys] = useState<Set<string>>(() => new Set());
  const [sortState, setSortState] = useState<PullRequestSortState>(DEFAULT_SORT_STATE);
  const rowViews = useMemo(
    () => rows.map(deriveRowView).sort((left, right) => compareRowViews(left, right, sortState)),
    [rows, sortState]
  );
  const pendingApprovalTargets = useMemo(() => approvalActionItems(rowViews), [rowViews]);
  const failedRunTargets = useMemo(() => retryActionItems(rowViews), [rowViews]);
  const actionableApprovalTargets = useMemo(
    () => pendingApprovalTargets.filter((target) => !target.disabledReason),
    [pendingApprovalTargets]
  );
  const actionableRetryTargets = useMemo(
    () => failedRunTargets.filter((target) => target.runId && !target.disabledReason),
    [failedRunTargets]
  );
  const hasPendingActions = pendingActionKeys.size > 0;
  const controlsBusy = busy || hasPendingActions;
  const approvalRequiredCount =
    summary?.approvalRequired ?? rows.filter((row) => row.approval?.requiresUserApproval).length;
  const failedStageCount =
    summary?.failedStages ??
    rows.reduce(
      (count, row) => count + failedStages(row).length + (hasFailedStageFallback(row) ? 1 : 0),
      0
    );
  const pendingPipelineApprovalCount =
    summary?.pendingApprovals ??
    rowViews.reduce((count, rowView) => count + rowView.pipelineApprovalCount, 0);
  const totalPullRequestCount = summary?.totalPullRequests ?? rows.length;
  const draftCount = summary?.drafts ?? rows.filter((row) => row.isDraft).length;
  const syncedCount =
    summary?.synced ?? rowViews.filter((rowView) => rowView.result === 'synced').length;
  const conflictCount =
    summary?.conflicts ??
    rowViews.filter(
      (rowView) => rowView.result === 'conflict' || rowView.row.mergeStatus === 'conflicts'
    ).length;
  const targetStaleCount =
    summary?.targetStale ?? rowViews.filter((rowView) => rowView.result === 'target-stale').length;
  const missingWorkItemCount = rowViews.filter((rowView) => rowView.isMissingWorkItem).length;
  const needsActionCount = rowViews.filter((rowView) => rowView.severity !== 'ready').length;
  const unavailableCount = (summary?.unavailable ?? 0) + (summary?.error ?? 0);

  const toggleExpanded = (rowKey: string) => {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });
  };
  const toggleSort = (sortKey: PullRequestSortKey) => {
    setSortState((current) =>
      current.key === sortKey
        ? { key: sortKey, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key: sortKey, direction: 'asc' }
    );
  };
  const setActionBusy = (keys: string[], active: boolean) => {
    if (!keys.length) return;
    setPendingActionKeys((current) => {
      const next = new Set(current);
      keys.forEach((key) => {
        if (active) next.add(key);
        else next.delete(key);
      });
      return next;
    });
  };
  const refreshAfterMutation = async (actionLabel: string) => {
    if (!onRefresh) return;
    try {
      await onRefresh();
    } catch (error) {
      toast.error(
        `${actionLabel} completed, but refreshing pull requests failed: ${formatSystemStatusText(error)}`
      );
    }
  };
  const handleApprove = async (item: ApprovalActionItem) => {
    if (item.disabledReason || hasPendingActions) return;
    setActionBusy([item.key], true);
    try {
      const response = await DataService.approvePullRequest(item.repositoryId, item.pullRequestId, {
        reviewerUniqueName: item.reviewerUniqueName || undefined
      });
      toast.success(
        responseMessage(response.message, `Approved pull request #${item.pullRequestId}.`)
      );
      await refreshAfterMutation('Approval');
    } catch (error) {
      toast.error(`Failed to approve pull request: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy([item.key], false);
    }
  };
  const handleRetry = async (item: RetryActionItem) => {
    if (item.disabledReason || !item.runId || hasPendingActions) return;
    setActionBusy([item.key], true);
    try {
      const response = await DataService.retryPullRequestValidation(
        item.repositoryId,
        item.pullRequestId,
        { runId: item.runId }
      );
      toast.success(
        responseMessage(
          response.message,
          `Requeued validation for pull request #${item.pullRequestId}.`
        )
      );
      await refreshAfterMutation('Requeue');
    } catch (error) {
      toast.error(`Failed to requeue validation job: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy([item.key], false);
    }
  };
  const handleApprovePipelineCheck = async (item: PipelineApprovalActionItem) => {
    if (
      item.disabledReason ||
      !item.runId ||
      !item.approvalId ||
      hasPendingActions
    ) {
      return;
    }
    setActionBusy([item.key], true);
    try {
      const response = await DataService.approvePullRequestPipelineCheck(
        item.repositoryId,
        item.pullRequestId,
        {
          runId: item.runId,
          approvalId: item.approvalId
        }
      );
      toast.success(
        responseMessage(
          response.message,
          `Approved pipeline gate for pull request #${item.pullRequestId}.`
        )
      );
      await refreshAfterMutation('Pipeline gate approval');
    } catch (error) {
      toast.error(`Failed to approve pipeline gate: ${formatSystemStatusText(error)}`);
    } finally {
      setActionBusy([item.key], false);
    }
  };
  const handleBulkApprove = async () => {
    if (!actionableApprovalTargets.length || hasPendingActions) return;
    const keys = actionableApprovalTargets.map((item) => item.key);
    setActionBusy(keys, true);
    try {
      const results = await Promise.allSettled(
        actionableApprovalTargets.map((item) =>
          DataService.approvePullRequest(item.repositoryId, item.pullRequestId, {
            reviewerUniqueName: item.reviewerUniqueName || undefined
          })
        )
      );
      const succeeded = results.filter((result) => result.status === 'fulfilled');
      const failed = results.filter((result) => result.status === 'rejected');

      if (succeeded.length) {
        const firstMessage = succeeded[0]?.status === 'fulfilled' ? succeeded[0].value.message : '';
        toast.success(
          succeeded.length === 1
            ? responseMessage(firstMessage, 'Approved 1 pull request.')
            : `Approved ${pluralizePullRequests(succeeded.length)}.`
        );
        await refreshAfterMutation('Bulk approval');
      }

      if (failed.length) {
        const failure = failed[0];
        toast.error(
          `Failed to approve ${pluralizePullRequests(failed.length)}: ${formatSystemStatusText(
            failure.status === 'rejected' ? failure.reason : ''
          )}`
        );
      }
    } finally {
      setActionBusy(keys, false);
    }
  };
  const handleBulkRetry = async () => {
    if (!actionableRetryTargets.length || hasPendingActions) return;
    const keys = actionableRetryTargets.map((item) => item.key);
    setActionBusy(keys, true);
    try {
      const results = await Promise.allSettled(
        actionableRetryTargets.map((item) =>
          DataService.retryPullRequestValidation(item.repositoryId, item.pullRequestId, {
            runId: Number(item.runId)
          })
        )
      );
      const succeeded = results.filter((result) => result.status === 'fulfilled');
      const failed = results.filter((result) => result.status === 'rejected');

      if (succeeded.length) {
        const firstMessage = succeeded[0]?.status === 'fulfilled' ? succeeded[0].value.message : '';
        toast.success(
          succeeded.length === 1
            ? responseMessage(firstMessage, 'Requeued 1 failed job.')
            : `Requeued ${pluralizeFailedJobs(succeeded.length)}.`
        );
        await refreshAfterMutation('Bulk requeue');
      }

      if (failed.length) {
        const failure = failed[0];
        toast.error(
          `Failed to requeue ${pluralizeFailedJobs(failed.length)}: ${formatSystemStatusText(
            failure.status === 'rejected' ? failure.reason : ''
          )}`
        );
      }
    } finally {
      setActionBusy(keys, false);
    }
  };

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitPullRequest className="h-5 w-5 text-mcm-teal" />
            Open Pull Requests
          </CardTitle>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <SummaryMetric label="open" value={totalPullRequestCount} />
            {needsActionCount ? (
              <SummaryMetric label="needs action" value={needsActionCount} tone="action" />
            ) : null}
            {conflictCount ? (
              <SummaryMetric label="conflicts" value={conflictCount} tone="action" />
            ) : null}
            {targetStaleCount ? (
              <SummaryMetric label="target stale" value={targetStaleCount} tone="action" />
            ) : null}
            {approvalRequiredCount ? (
              <SummaryMetric label="approval" value={approvalRequiredCount} tone="action" />
            ) : null}
            {pendingPipelineApprovalCount ? (
              <SummaryMetric
                label="pipeline gates"
                value={pendingPipelineApprovalCount}
                tone="action"
              />
            ) : null}
            {failedStageCount ? (
              <SummaryMetric label="failed stages" value={failedStageCount} tone="action" />
            ) : null}
            {missingWorkItemCount ? (
              <SummaryMetric label="missing WI" value={missingWorkItemCount} tone="action" />
            ) : null}
            <SummaryMetric label="synced" value={syncedCount} tone="ready" />
            {draftCount ? <SummaryMetric label="drafts" value={draftCount} /> : null}
            {unavailableCount ? (
              <SummaryMetric label="unavailable" value={unavailableCount} tone="action" />
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15"
            disabled={!actionableApprovalTargets.length || controlsBusy}
            onClick={() => {
              void handleBulkApprove();
            }}
            aria-label={
              actionableApprovalTargets.length
                ? `Approve ${pluralizePullRequests(actionableApprovalTargets.length)}`
                : 'No pull requests ready for approval'
            }
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Approve Ready
            {actionableApprovalTargets.length ? (
              <span className={StatusTypos.MONO}>{actionableApprovalTargets.length}</span>
            ) : null}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive/15"
            disabled={!actionableRetryTargets.length || controlsBusy}
            onClick={() => {
              void handleBulkRetry();
            }}
            aria-label={
              actionableRetryTargets.length
                ? `Requeue ${pluralizeFailedJobs(actionableRetryTargets.length)}`
                : 'No failed validation jobs to requeue'
            }
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Requeue Jobs
            {actionableRetryTargets.length ? (
              <span className={StatusTypos.MONO}>{actionableRetryTargets.length}</span>
            ) : null}
          </Button>
          {onRefresh ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-9 w-9"
                  onClick={() => {
                    void onRefresh();
                  }}
                  disabled={controlsBusy}
                  aria-label="Refresh pull requests"
                >
                  <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh pull requests</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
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
            <div className="hidden lg:block" data-testid="pull-request-desktop-list">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <SortablePullRequestHead
                      className="w-[38%]"
                      label="PR"
                      sortKey="pr"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePullRequestHead
                      className="w-[20%]"
                      label="State"
                      sortKey="state"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePullRequestHead
                      className="w-[30%]"
                      label="Evidence"
                      sortKey="evidence"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                    />
                    <SortablePullRequestHead
                      className="w-[12%] text-right"
                      label="Actions"
                      sortKey="actions"
                      sortState={sortState}
                      onToggleSort={toggleSort}
                      align="right"
                    />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rowViews.map((rowView) => {
                    const retryItem = primaryRetryActionItem(rowView);
                    const pipelineApprovalItem = primaryPipelineApprovalActionItem(rowView);
                    return (
                      <PullRequestCompactRow
                        key={rowView.rowKey}
                        view={rowView}
                        isExpanded={expandedRows.has(rowView.rowKey)}
                        onToggle={() => toggleExpanded(rowView.rowKey)}
                        actions={
                          <PullRequestActions
                            view={rowView}
                            onApprovePipelineCheck={(item) => {
                              void handleApprovePipelineCheck(item);
                            }}
                            onApprove={(item) => {
                              void handleApprove(item);
                            }}
                            onRetry={(item) => {
                              void handleRetry(item);
                            }}
                            isMutating={hasPendingActions}
                            isPipelineApprovalBusy={
                              pipelineApprovalItem
                                ? pendingActionKeys.has(pipelineApprovalItem.key)
                                : false
                            }
                            isApprovalBusy={pendingActionKeys.has(rowView.rowKey)}
                            isRetryBusy={retryItem ? pendingActionKeys.has(retryItem.key) : false}
                          />
                        }
                      />
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-2 lg:hidden" data-testid="pull-request-mobile-list">
              {rowViews.map((rowView) => {
                const retryItem = primaryRetryActionItem(rowView);
                const pipelineApprovalItem = primaryPipelineApprovalActionItem(rowView);
                return (
                  <PullRequestMobileCard
                    key={rowView.rowKey}
                    view={rowView}
                    isExpanded={expandedRows.has(rowView.rowKey)}
                    onToggle={() => toggleExpanded(rowView.rowKey)}
                    actions={
                      <PullRequestActions
                        view={rowView}
                        onApprovePipelineCheck={(item) => {
                          void handleApprovePipelineCheck(item);
                        }}
                        onApprove={(item) => {
                          void handleApprove(item);
                        }}
                        onRetry={(item) => {
                          void handleRetry(item);
                        }}
                        isMutating={hasPendingActions}
                        isPipelineApprovalBusy={
                          pipelineApprovalItem ? pendingActionKeys.has(pipelineApprovalItem.key) : false
                        }
                        isApprovalBusy={pendingActionKeys.has(rowView.rowKey)}
                        isRetryBusy={retryItem ? pendingActionKeys.has(retryItem.key) : false}
                      />
                    }
                  />
                );
              })}
            </div>
          </>
        ) : (
          <div className="rounded-sm border border-mcm-walnut/12 bg-mcm-paper/70 px-4 py-6 text-center text-sm text-mcm-walnut/70">
            {view?.status === 'unavailable' ||
            view?.result === 'unavailable' ||
            view?.result === 'error'
              ? 'Pull request sync state unavailable.'
              : 'No open pull requests.'}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
