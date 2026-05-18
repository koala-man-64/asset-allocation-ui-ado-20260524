import type { ReactNode } from 'react';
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
  ConsistencyStatus,
  DeploymentProvenanceSummary,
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

type RepoDeploymentGroup = {
  repo: string;
  rows: ResourceDeploymentVersion[];
  summary: DeploymentProvenanceSummary;
  result: ConsistencyStatus;
  environments: string[];
  resourceTypes: string[];
  sourceShas: string[];
  artifactDigests: string[];
  releaseRuns: PipelineRunSummary[];
  deployRuns: PipelineRunSummary[];
  latestSuccessfulRuns: PipelineRunSummary[];
  warnings: string[];
  checkedAt: string | null;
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

const RESULT_PRIORITY: Record<ConsistencyStatus, number> = {
  consistent: 0,
  running: 1,
  unknown: 2,
  stale: 3,
  mismatch: 4,
  unavailable: 5,
  error: 6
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

function normalizeRepo(value?: string | null): string {
  const repo = String(value || '').trim();
  return repo || 'Unmapped repo';
}

function compareText(left?: string | null, right?: string | null): number {
  return String(left || '').localeCompare(String(right || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function maxTimestamp(values: Array<string | null | undefined>): string | null {
  const timestamps = values
    .map((value) => {
      if (!value) return Number.NaN;
      return new Date(value).getTime();
    })
    .filter((value) => Number.isFinite(value));
  if (!timestamps.length) return null;
  return new Date(Math.max(...timestamps)).toISOString();
}

function dedupeValues(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  values.forEach((value) => {
    const normalized = String(value || '').trim();
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    unique.push(normalized);
  });
  return unique;
}

function runKey(run: PipelineRunSummary): string {
  return [run.pipelineName, run.runId || '', run.runNumber || '', run.sourceSha || ''].join('|');
}

function uniqueRuns(
  rows: ResourceDeploymentVersion[],
  selector: (row: ResourceDeploymentVersion) => PipelineRunSummary | null | undefined
): PipelineRunSummary[] {
  const seen = new Set<string>();
  const runs: PipelineRunSummary[] = [];
  rows.forEach((row) => {
    const run = selector(row);
    if (!run) return;
    const key = runKey(run);
    if (seen.has(key)) return;
    seen.add(key);
    runs.push(run);
  });
  return runs;
}

function summarizeRows(rows: ResourceDeploymentVersion[]): DeploymentProvenanceSummary {
  return {
    totalResources: rows.length,
    consistent: rows.filter((row) => row.result === 'consistent').length,
    stale: rows.filter((row) => row.result === 'stale').length,
    mismatch: rows.filter((row) => row.result === 'mismatch').length,
    running: rows.filter((row) => row.result === 'running').length,
    unknown: rows.filter((row) => row.result === 'unknown').length,
    unavailable: rows.filter((row) => row.result === 'unavailable').length,
    error: rows.filter((row) => row.result === 'error').length
  };
}

function summarizeGroupResult(rows: ResourceDeploymentVersion[]): ConsistencyStatus {
  if (!rows.length) return 'unknown';
  return rows.reduce<ConsistencyStatus>((current, row) => {
    return RESULT_PRIORITY[row.result] > RESULT_PRIORITY[current] ? row.result : current;
  }, 'consistent');
}

function groupResourcesByRepo(rows: ResourceDeploymentVersion[]): RepoDeploymentGroup[] {
  const groups = new Map<string, ResourceDeploymentVersion[]>();
  rows.forEach((row) => {
    const repo = normalizeRepo(row.repo);
    const current = groups.get(repo);
    if (current) {
      current.push(row);
      return;
    }
    groups.set(repo, [row]);
  });

  return Array.from(groups.entries())
    .map(([repo, repoRows]) => ({
      repo,
      rows: [...repoRows].sort(
        (left, right) =>
          RESULT_PRIORITY[right.result] - RESULT_PRIORITY[left.result] ||
          compareText(left.resourceName, right.resourceName)
      ),
      summary: summarizeRows(repoRows),
      result: summarizeGroupResult(repoRows),
      environments: dedupeValues(repoRows.map((row) => row.environment)).sort(compareText),
      resourceTypes: dedupeValues(repoRows.map((row) => row.resourceType)).sort(compareText),
      sourceShas: dedupeValues(repoRows.map((row) => row.sourceSha)),
      artifactDigests: dedupeValues(repoRows.map((row) => row.artifactDigest)),
      releaseRuns: uniqueRuns(repoRows, (row) => row.releaseRun),
      deployRuns: uniqueRuns(repoRows, (row) => row.deployRun),
      latestSuccessfulRuns: uniqueRuns(repoRows, (row) => row.latestSuccessfulRun),
      warnings: dedupeValues(repoRows.flatMap((row) => row.warnings || [])),
      checkedAt: maxTimestamp(repoRows.map((row) => row.checkedAt))
    }))
    .sort(
      (left, right) =>
        RESULT_PRIORITY[right.result] - RESULT_PRIORITY[left.result] ||
        compareText(left.repo, right.repo)
    );
}

function summarizeRepoOutcomes(groups: RepoDeploymentGroup[]) {
  return {
    totalRepos: groups.length,
    healthyRepos: groups.filter((group) => group.result === 'consistent').length,
    attentionRepos: groups.filter((group) => group.result !== 'consistent').length
  };
}

function resourceTypeLabel(value: string): string {
  const text = String(value || '').trim();
  if (!text) return 'unknown';
  return text.split('/').at(-1) || text;
}

function ValueBadgeList({
  values,
  formatter
}: {
  values: string[];
  formatter: (value: string) => string;
}) {
  if (!values.length) {
    return <span className="text-mcm-walnut/45">N/A</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {values.map((value) => (
        <Badge
          key={value}
          variant="outline"
          className={`${StatusTypos.MONO} border-mcm-walnut/15 bg-mcm-paper/75 text-[10px] normal-case tracking-normal text-mcm-walnut/80`}
          title={value}
        >
          {formatter(value)}
        </Badge>
      ))}
    </div>
  );
}

function RunList({ runs }: { runs: PipelineRunSummary[] }) {
  if (!runs.length) {
    return <span className="text-mcm-walnut/45">N/A</span>;
  }

  return (
    <div className="space-y-1.5">
      {runs.map((run) => (
        <div key={runKey(run)} className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 truncate" title={runLabel(run)}>
            {runLabel(run)}
          </span>
          {pipelineLink(run)}
        </div>
      ))}
    </div>
  );
}

function RepoEvidenceCard({
  title,
  eyebrow,
  children
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-mcm-walnut/12 bg-mcm-paper/72 p-3">
      <div className={`${StatusTypos.MONO} text-[10px] uppercase tracking-[0.18em] text-mcm-walnut/45`}>
        {eyebrow}
      </div>
      <div className="mt-2 text-sm font-semibold text-mcm-walnut">{title}</div>
      <div className="mt-3 space-y-3 text-xs text-mcm-walnut/80">{children}</div>
    </div>
  );
}

function RepoEvidenceRow({
  label,
  children
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className={`${StatusTypos.MONO} text-[10px] uppercase tracking-[0.16em] text-mcm-walnut/45`}>
        {label}
      </div>
      <div className="text-xs text-mcm-walnut/82">{children}</div>
    </div>
  );
}

function RepoDeploymentFlow({ group }: { group: RepoDeploymentGroup }) {
  return (
    <section
      aria-label={`${group.repo} deployment flow`}
      className="rounded-xl border border-mcm-walnut/12 bg-white/55 shadow-sm"
    >
      <div className="border-b border-mcm-walnut/10 px-4 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <GitCommit className="h-4 w-4 text-mcm-teal" />
              <h3 className="text-base font-semibold text-mcm-walnut">{group.repo}</h3>
              <ResultBadge result={group.result} />
              <Badge variant="outline" className="border-mcm-walnut/15 bg-mcm-paper/80 text-[10px]">
                {group.summary.totalResources} resource{group.summary.totalResources === 1 ? '' : 's'}
              </Badge>
              {group.environments.map((environment) => (
                <Badge
                  key={`${group.repo}:${environment}`}
                  variant="outline"
                  className="border-mcm-walnut/15 bg-mcm-paper/80 text-[10px]"
                >
                  {environment}
                </Badge>
              ))}
            </div>
            <p className="max-w-3xl text-sm text-mcm-walnut/70">
              Development starts in this repo. Release and deploy evidence stays attached here, and
              the Azure resources below show where that repo currently lands in production.
            </p>
          </div>
          <div className="text-xs text-mcm-walnut/60">
            {group.checkedAt ? `Checked ${displayTime(group.checkedAt)}` : 'Checked N/A'}
          </div>
        </div>
        <div className="mt-4 grid gap-3 xl:grid-cols-3">
          <RepoEvidenceCard title="Source evidence" eyebrow="repo origin">
            <RepoEvidenceRow label="Source SHAs">
              <ValueBadgeList values={group.sourceShas} formatter={shortSha} />
            </RepoEvidenceRow>
            <RepoEvidenceRow label="Artifacts">
              <ValueBadgeList values={group.artifactDigests} formatter={shortDigest} />
            </RepoEvidenceRow>
          </RepoEvidenceCard>
          <RepoEvidenceCard title="Pipeline handoff" eyebrow="release to deploy">
            <RepoEvidenceRow label="Release">
              <RunList runs={group.releaseRuns} />
            </RepoEvidenceRow>
            <RepoEvidenceRow label="Deploy">
              <RunList runs={group.deployRuns} />
            </RepoEvidenceRow>
            <RepoEvidenceRow label="Latest success">
              <RunList runs={group.latestSuccessfulRuns} />
            </RepoEvidenceRow>
          </RepoEvidenceCard>
          <RepoEvidenceCard title="Azure footprint" eyebrow="live destinations">
            <RepoEvidenceRow label="Resource types">
              <div className="flex flex-wrap gap-1.5">
                {group.resourceTypes.length ? (
                  group.resourceTypes.map((resourceType) => (
                    <Badge
                      key={`${group.repo}:${resourceType}`}
                      variant="outline"
                      className="border-mcm-walnut/15 bg-mcm-paper/75 text-[10px]"
                      title={resourceType}
                    >
                      {resourceTypeLabel(resourceType)}
                    </Badge>
                  ))
                ) : (
                  <span className="text-mcm-walnut/45">N/A</span>
                )}
              </div>
            </RepoEvidenceRow>
            <RepoEvidenceRow label="Consistency">
              <div className="flex flex-wrap gap-1.5">
                <SummaryChip label="consistent" value={group.summary.consistent} />
                <SummaryChip label="stale" value={group.summary.stale} />
                <SummaryChip label="mismatch" value={group.summary.mismatch} />
                <SummaryChip
                  label="attention"
                  value={
                    group.summary.running +
                    group.summary.unknown +
                    group.summary.unavailable +
                    group.summary.error
                  }
                />
              </div>
            </RepoEvidenceRow>
          </RepoEvidenceCard>
        </div>
        {group.warnings.length ? (
          <div className="mt-4 rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
            {group.warnings.join(' ')}
          </div>
        ) : null}
      </div>
      <div className="overflow-x-auto px-4 py-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Azure resource</TableHead>
              <TableHead>Version</TableHead>
              <TableHead>Pipeline runs</TableHead>
              <TableHead>Consistency</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {group.rows.map((row) => (
              <ResourceRow key={`${row.resourceType}:${row.resourceName}`} row={row} />
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

function ResourceRow({ row }: { row: ResourceDeploymentVersion }) {
  return (
    <TableRow>
      <TableCell className="min-w-[240px] align-top">
        <div className="flex min-w-0 items-start gap-2">
          <GitCommit className="mt-0.5 h-4 w-4 shrink-0 text-mcm-walnut/55" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-semibold text-mcm-walnut" title={row.resourceName}>
                {row.resourceName}
              </span>
              <ResourceLink row={row} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge
                variant="outline"
                className="border-mcm-walnut/15 bg-mcm-paper/75 text-[10px]"
              >
                {row.environment}
              </Badge>
              <Badge
                variant="outline"
                className="border-mcm-walnut/15 bg-mcm-paper/75 text-[10px]"
                title={row.resourceType}
              >
                {resourceTypeLabel(row.resourceType)}
              </Badge>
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
  const repoGroups = groupResourcesByRepo(rows);
  const repoSummary = summarizeRepoOutcomes(repoGroups);

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitCommit className="h-5 w-5 text-mcm-teal" />
            Deployments by Repo
          </CardTitle>
          <p className="mt-2 max-w-3xl text-sm text-mcm-walnut/68">
            Development originates in the repos. This view follows that path first, then shows the
            release and deploy evidence, and finally the Azure resources each repo owns.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <SummaryChip label="repos" value={repoSummary.totalRepos} />
            <SummaryChip label="resources" value={summary?.totalResources ?? rows.length} />
            <SummaryChip label="healthy repos" value={repoSummary.healthyRepos} />
            <SummaryChip label="attention" value={repoSummary.attentionRepos} />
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
        {repoGroups.length ? (
          <div className="space-y-4">
            {repoGroups.map((group) => (
              <RepoDeploymentFlow key={group.repo} group={group} />
            ))}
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
