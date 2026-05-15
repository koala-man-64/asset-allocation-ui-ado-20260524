import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  ExternalLink,
  GitCommit,
  GitPullRequest,
  RefreshCw,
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
  PullRequestSyncRow,
  PullRequestSyncStatus,
  PullRequestSyncView
} from '@/services/apiService';
import { formatTimeAgo } from '@/features/system-status/lib/SystemStatusHelpers';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';

type PullRequestSyncPanelProps = {
  pullRequestSync?: PullRequestSyncView | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isFetching?: boolean;
};

type ResultConfig = {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
};

const RESULT_CONFIG: Record<PullRequestSyncStatus, ResultConfig> = {
  synced: {
    label: 'Synced',
    className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700',
    icon: CheckCircle2
  },
  'target-stale': {
    label: 'Target stale',
    className: 'border-amber-500/25 bg-amber-500/10 text-amber-800',
    icon: AlertTriangle
  },
  'source-stale': {
    label: 'Source stale',
    className: 'border-amber-500/25 bg-amber-500/10 text-amber-800',
    icon: AlertTriangle
  },
  conflict: {
    label: 'Conflict',
    className: 'border-rose-500/25 bg-rose-500/10 text-rose-700',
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
    className: 'border-destructive/25 bg-destructive/10 text-destructive',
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

function ResultBadge({ result }: { result: PullRequestSyncStatus }) {
  const config = RESULT_CONFIG[result] || RESULT_CONFIG.unknown;
  const Icon = config.icon;
  return (
    <span
      className={`${StatusTypos.MONO} inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${config.className}`}
    >
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  );
}

function SummaryChip({ label, value }: { label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-mcm-walnut/12 bg-mcm-paper/70 px-2.5 py-1 text-xs text-mcm-walnut/80">
      <span className={StatusTypos.MONO}>{value}</span>
      {label}
    </span>
  );
}

function WorkItems({ row }: { row: PullRequestSyncRow }) {
  if (!row.workItems?.length) {
    return <span className="text-xs text-mcm-walnut/55">None linked</span>;
  }
  return (
    <div className="flex max-w-[220px] flex-wrap gap-1">
      {row.workItems.map((item) => {
        const href = item.links?.find((link) => link.href)?.href;
        const label = `AB#${item.id}`;
        const chip = (
          <Badge
            variant="outline"
            className="border-mcm-teal/25 bg-mcm-teal/5 text-mcm-teal"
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
  const visibleCommits = (row.commits || []).slice(0, 5);
  const hiddenCount = Math.max((row.commits?.length || 0) - visibleCommits.length, 0);
  return (
    <div className="min-w-[280px] space-y-2">
      <div
        className={`${StatusTypos.MONO} grid grid-cols-[4.5rem_1fr] gap-x-2 gap-y-1 text-xs text-mcm-walnut/82`}
      >
        <span className="text-mcm-walnut/55">source</span>
        <span title={row.sourceHeadSha || undefined}>{shortSha(row.sourceHeadSha)}</span>
        <span className="text-mcm-walnut/55">target</span>
        <span title={row.targetHeadSha || undefined}>{shortSha(row.targetHeadSha)}</span>
        <span className="text-mcm-walnut/55">merge</span>
        <span title={row.lastMergeCommit || undefined}>{shortSha(row.lastMergeCommit)}</span>
      </div>
      {visibleCommits.length ? (
        <div className="space-y-1">
          {visibleCommits.map((commit) => {
            const href = commit.links?.find((link) => link.href)?.href;
            const sha = shortSha(commit.commitId);
            return (
              <div
                key={commit.commitId}
                className="grid min-w-0 grid-cols-[5.75rem_1fr] gap-2 text-xs text-mcm-walnut/76"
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
          {hiddenCount ? (
            <div className="text-xs text-mcm-walnut/55">+{hiddenCount} more commits</div>
          ) : null}
        </div>
      ) : (
        <div className="text-xs text-mcm-walnut/55">No commit evidence returned.</div>
      )}
    </div>
  );
}

function PullRequestRow({ row }: { row: PullRequestSyncRow }) {
  const href = prHref(row);
  const branchRoute = `${branchName(row.sourceRefName)} -> ${branchName(row.targetRefName)}`;
  return (
    <TableRow>
      <TableCell className="min-w-[280px] align-top">
        <div className="flex min-w-0 items-start gap-2">
          <GitPullRequest className="mt-0.5 h-4 w-4 shrink-0 text-mcm-teal" />
          <div className="min-w-0 space-y-1">
            <div className="flex min-w-0 items-start gap-1.5">
              <a
                href={href || undefined}
                target={href ? '_blank' : undefined}
                rel={href ? 'noreferrer' : undefined}
                className="min-w-0 truncate font-semibold text-mcm-walnut hover:text-mcm-teal"
                title={row.title}
                aria-label={href ? `Open PR ${row.pullRequestId}` : undefined}
              >
                #{row.pullRequestId} {row.title}
              </a>
              {href ? <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mcm-teal" /> : null}
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{row.status}</Badge>
              {row.isDraft ? (
                <Badge variant="secondary" className="bg-mcm-mustard/15 text-mcm-walnut">
                  Draft
                </Badge>
              ) : (
                <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-700">
                  Ready
                </Badge>
              )}
            </div>
            <div className="text-xs text-mcm-walnut/60">
              {[row.createdByDisplayName, displayTime(row.updatedAt || row.createdAt)]
                .filter((item) => item && item !== 'N/A')
                .join(' / ') || 'No owner time'}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="min-w-[220px] align-top">
        <div className="space-y-2">
          <Badge variant="outline" className="max-w-[200px] truncate border-mcm-walnut/15">
            {row.repo}
          </Badge>
          <div
            className={`${StatusTypos.MONO} max-w-[240px] truncate text-xs text-mcm-walnut/76`}
            title={branchRoute}
          >
            {branchRoute}
          </div>
        </div>
      </TableCell>
      <TableCell className="align-top">
        <CommitLineage row={row} />
      </TableCell>
      <TableCell className="align-top">
        <WorkItems row={row} />
      </TableCell>
      <TableCell className="min-w-[180px] align-top">
        <div className="space-y-2">
          <ResultBadge result={row.result} />
          <div className={`${StatusTypos.MONO} text-xs text-mcm-walnut/62`}>
            merge {row.mergeStatus}
          </div>
          {row.errors?.length ? (
            <div className="max-w-[260px] text-xs text-destructive">{row.errors.join(' ')}</div>
          ) : null}
          {row.warnings?.length ? (
            <div className="max-w-[260px] text-xs text-amber-800">{row.warnings.join(' ')}</div>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="align-top">
        {href ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                asChild
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8 rounded-full"
              >
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open PR ${row.pullRequestId}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Open pull request</TooltipContent>
          </Tooltip>
        ) : (
          <span className="text-xs text-mcm-walnut/55">N/A</span>
        )}
      </TableCell>
    </TableRow>
  );
}

export function PullRequestSyncPanel({
  pullRequestSync,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: PullRequestSyncPanelProps) {
  const view = pullRequestSync || null;
  const rows = view?.pullRequests || [];
  const summary = view?.summary;
  const updatedAt = view?.checkedAt || null;
  const busy = isRefreshing || isFetching;

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitPullRequest className="h-5 w-5 text-mcm-teal" />
            Open Pull Requests
          </CardTitle>
          <div className="mt-2 flex flex-wrap gap-2">
            <SummaryChip label="open" value={summary?.totalPullRequests ?? rows.length} />
            <SummaryChip label="drafts" value={summary?.drafts ?? 0} />
            <SummaryChip label="ready" value={summary?.ready ?? 0} />
            <SummaryChip label="synced" value={summary?.synced ?? 0} />
            <SummaryChip label="target stale" value={summary?.targetStale ?? 0} />
            <SummaryChip label="source stale" value={summary?.sourceStale ?? 0} />
            <SummaryChip label="conflicts" value={summary?.conflicts ?? 0} />
            <SummaryChip
              label="unavailable"
              value={(summary?.unavailable ?? 0) + (summary?.error ?? 0)}
            />
          </div>
        </div>
        {onRefresh ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-9 w-9 rounded-full"
                onClick={onRefresh}
                disabled={busy}
                aria-label="Refresh pull requests"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh pull requests</TooltipContent>
          </Tooltip>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        {view?.errors?.length ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {view.errors.join(' ')}
          </div>
        ) : null}
        {view?.warnings?.length ? (
          <div className="rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
            {view.warnings.join(' ')}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mcm-walnut/65">
          <ResultBadge result={view?.result || 'unknown'} />
          <span>{updatedAt ? `Checked ${displayTime(updatedAt)}` : 'Checked N/A'}</span>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>PR</TableHead>
                  <TableHead>Repo / Branches</TableHead>
                  <TableHead>Commit Lineage</TableHead>
                  <TableHead>Work Items</TableHead>
                  <TableHead>Sync</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <PullRequestRow key={`${row.repo}:${row.pullRequestId}`} row={row} />
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-md border border-mcm-walnut/12 bg-mcm-paper/70 px-4 py-6 text-center text-sm text-mcm-walnut/70">
            No open pull requests.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
