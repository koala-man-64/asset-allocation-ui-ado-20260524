import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Clock3,
  ExternalLink,
  GitCommit,
  RefreshCw,
  XCircle
} from 'lucide-react';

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
  ConsistencyStatus,
  DeploymentProvenanceView,
  PipelineRunSummary,
  ResourceDeploymentVersion
} from '@/services/apiService';
import { formatTimeAgo } from '@/features/system-status/lib/SystemStatusHelpers';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';

type DeploymentProvenancePanelProps = {
  deploymentProvenance?: DeploymentProvenanceView | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isFetching?: boolean;
};

type ResultConfig = {
  label: string;
  className: string;
  icon: typeof CheckCircle2;
};

const RESULT_CONFIG: Record<ConsistencyStatus, ResultConfig> = {
  consistent: {
    label: 'Consistent',
    className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700',
    icon: CheckCircle2
  },
  stale: {
    label: 'Stale',
    className: 'border-amber-500/25 bg-amber-500/10 text-amber-800',
    icon: AlertTriangle
  },
  mismatch: {
    label: 'Mismatch',
    className: 'border-rose-500/25 bg-rose-500/10 text-rose-700',
    icon: XCircle
  },
  running: {
    label: 'Running',
    className: 'border-sky-500/25 bg-sky-500/10 text-sky-700',
    icon: Clock3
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

function shortDigest(value?: string | null): string {
  const text = String(value || '').trim();
  if (!text) return 'N/A';
  const digest = text.includes('@') ? text.split('@').at(-1) || text : text;
  return digest.length > 20 ? `${digest.slice(0, 18)}...` : digest;
}

function displayTime(value?: string | null): string {
  if (!value) return 'N/A';
  return formatTimeAgo(value);
}

function runLabel(run?: PipelineRunSummary | null): string {
  if (!run) return 'N/A';
  const number = run.runNumber || (run.runId ? `#${run.runId}` : '');
  return [run.pipelineName, number].filter(Boolean).join(' ');
}

function pipelineLink(run?: PipelineRunSummary | null) {
  const href = run?.links?.find((link) => link.href)?.href;
  if (!href) return null;
  return (
    <a
      className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80"
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${runLabel(run)}`}
    >
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

function ResultBadge({ result }: { result: ConsistencyStatus }) {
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

function ResourceLink({ row }: { row: ResourceDeploymentVersion }) {
  const href = row.links?.find((link) => link.href)?.href;
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80"
      aria-label={`Open ${row.resourceName} in Azure`}
    >
      <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

function ResourceRow({ row }: { row: ResourceDeploymentVersion }) {
  return (
    <TableRow>
      <TableCell className="min-w-[220px] align-top">
        <div className="flex min-w-0 items-start gap-2">
          <GitCommit className="mt-0.5 h-4 w-4 shrink-0 text-mcm-walnut/55" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-semibold text-mcm-walnut" title={row.resourceName}>
                {row.resourceName}
              </span>
              <ResourceLink row={row} />
            </div>
            <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-mcm-walnut/65">
              <span>{row.repo}</span>
              <span>{row.environment}</span>
              <span>{row.resourceType}</span>
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className={`${StatusTypos.MONO} space-y-1 text-xs text-mcm-walnut/82`}>
          <div title={row.sourceSha || undefined}>sha {shortSha(row.sourceSha)}</div>
          <div title={row.artifactDigest || undefined}>img {shortDigest(row.artifactDigest)}</div>
        </div>
      </TableCell>
      <TableCell className="min-w-[260px] align-top">
        <div className="space-y-1 text-xs text-mcm-walnut/82">
          <div className="flex min-w-0 items-center gap-1">
            <span className="w-14 shrink-0 text-mcm-walnut/55">release</span>
            <span className="min-w-0 truncate" title={runLabel(row.releaseRun)}>
              {runLabel(row.releaseRun)}
            </span>
            {pipelineLink(row.releaseRun)}
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <span className="w-14 shrink-0 text-mcm-walnut/55">deploy</span>
            <span className="min-w-0 truncate" title={runLabel(row.deployRun)}>
              {runLabel(row.deployRun)}
            </span>
            {pipelineLink(row.deployRun)}
          </div>
          <div className="flex min-w-0 items-center gap-1">
            <span className="w-14 shrink-0 text-mcm-walnut/55">latest</span>
            <span className="min-w-0 truncate" title={runLabel(row.latestSuccessfulRun)}>
              {runLabel(row.latestSuccessfulRun)}
            </span>
            {pipelineLink(row.latestSuccessfulRun)}
          </div>
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className="space-y-2">
          <ResultBadge result={row.result} />
          <div className="text-xs text-mcm-walnut/65">{displayTime(row.checkedAt)}</div>
          {row.warnings?.length ? (
            <div className="max-w-[320px] text-xs text-amber-800">{row.warnings.join(' ')}</div>
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}

export function DeploymentProvenancePanel({
  deploymentProvenance,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: DeploymentProvenancePanelProps) {
  const view = deploymentProvenance || null;
  const rows = view?.resources || [];
  const summary = view?.summary;
  const updatedAt = view?.checkedAt || null;
  const busy = isRefreshing || isFetching;

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitCommit className="h-5 w-5 text-mcm-teal" />
            Deployed Versions
          </CardTitle>
          <div className="mt-2 flex flex-wrap gap-2">
            <SummaryChip label="resources" value={summary?.totalResources ?? rows.length} />
            <SummaryChip label="consistent" value={summary?.consistent ?? 0} />
            <SummaryChip label="stale" value={summary?.stale ?? 0} />
            <SummaryChip label="mismatch" value={summary?.mismatch ?? 0} />
            <SummaryChip label="running" value={summary?.running ?? 0} />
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
                aria-label="Refresh deployed versions"
              >
                <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh deployed versions</TooltipContent>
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
                  <TableHead>Resource</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Pipeline runs</TableHead>
                  <TableHead>Consistency</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <ResourceRow key={`${row.resourceType}:${row.resourceName}`} row={row} />
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-md border border-mcm-walnut/12 bg-mcm-paper/70 px-4 py-6 text-center text-sm text-mcm-walnut/70">
            No deployed resource provenance available.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
