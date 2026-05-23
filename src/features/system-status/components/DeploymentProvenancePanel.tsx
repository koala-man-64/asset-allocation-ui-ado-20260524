import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleHelp,
  Clock3,
  ExternalLink,
  GitBranch,
  Monitor,
  Package,
  RefreshCw,
  Server,
  Workflow,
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
  DeploymentPackageVersion,
  DeploymentProvenanceSummary,
  DeploymentProvenanceView,
  DeploymentVersionMatrix,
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
  barClassName: string;
  icon: typeof CheckCircle2;
};

type RepoDefinition = {
  repo: string;
  shortLabel: string;
  role: string;
  icon: typeof CheckCircle2;
};

type RepoDeploymentGroup = {
  repo: string;
  rows: ResourceDeploymentVersion[];
  summary: DeploymentProvenanceSummary;
  result: ConsistencyStatus;
  environments: string[];
  resourceTypes: string[];
  packageVersions: string[];
  versionMatrix: DeploymentVersionMatrix;
  latestPackage: DeploymentPackageVersion | null;
  sourceShas: string[];
  artifactDigests: string[];
  releaseRuns: PipelineRunSummary[];
  deployRuns: PipelineRunSummary[];
  latestSuccessfulRuns: PipelineRunSummary[];
  warnings: string[];
  checkedAt: string | null;
};

type RepoFlowNode = RepoDeploymentGroup &
  RepoDefinition & {
    isMissing: boolean;
    lastDeployedAt: string | null;
    lastReleasedAt: string | null;
    latestDeployRun: PipelineRunSummary | null;
    latestReleaseRun: PipelineRunSummary | null;
  };

const RESULT_CONFIG: Record<ConsistencyStatus, ResultConfig> = {
  consistent: {
    label: 'Consistent',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
    barClassName: 'bg-emerald-500',
    icon: CheckCircle2
  },
  stale: {
    label: 'Stale',
    className: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
    barClassName: 'bg-amber-500',
    icon: AlertTriangle
  },
  mismatch: {
    label: 'Mismatch',
    className: 'border-rose-500/35 bg-rose-500/10 text-rose-200',
    barClassName: 'bg-rose-500',
    icon: XCircle
  },
  running: {
    label: 'Running',
    className: 'border-sky-500/35 bg-sky-500/10 text-sky-200',
    barClassName: 'bg-sky-500',
    icon: Clock3
  },
  unknown: {
    label: 'Unknown',
    className: 'border-mcm-walnut/20 bg-mcm-paper/70 text-mcm-walnut/80',
    barClassName: 'bg-mcm-walnut/35',
    icon: CircleHelp
  },
  unavailable: {
    label: 'Unavailable',
    className: 'border-mcm-walnut/20 bg-mcm-paper/70 text-mcm-walnut/80',
    barClassName: 'bg-mcm-walnut/35',
    icon: CircleHelp
  },
  error: {
    label: 'Error',
    className: 'border-destructive/35 bg-destructive/10 text-destructive',
    barClassName: 'bg-destructive',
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

const REPO_FLOW: RepoDefinition[] = [
  {
    repo: 'asset-allocation-contracts',
    shortLabel: 'contracts',
    role: 'Shared schemas',
    icon: Package
  },
  {
    repo: 'asset-allocation-runtime-common',
    shortLabel: 'runtime-common',
    role: 'Runtime helpers',
    icon: Workflow
  },
  {
    repo: 'asset-allocation-control-plane',
    shortLabel: 'control-plane',
    role: 'API and operators',
    icon: Server
  },
  {
    repo: 'asset-allocation-jobs',
    shortLabel: 'jobs',
    role: 'Batch execution',
    icon: Workflow
  },
  {
    repo: 'asset-allocation-ui',
    shortLabel: 'ui',
    role: 'Operator console',
    icon: Monitor
  }
];

const DEFAULT_SELECTED_REPO = 'asset-allocation-ui';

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

function displayVersion(value?: string | null): string {
  const text = String(value || '').trim();
  return text || 'N/A';
}

function emptyVersionMatrix(): DeploymentVersionMatrix {
  return {
    contracts: null,
    runtimeCommon: null,
    controlPlane: null,
    jobs: null,
    ui: null
  };
}

function mergeVersionMatrices(values: Array<DeploymentVersionMatrix | null | undefined>) {
  return values.reduce<DeploymentVersionMatrix>((merged, value) => {
    if (!value) return merged;
    return {
      contracts: merged.contracts || value.contracts || null,
      runtimeCommon: merged.runtimeCommon || value.runtimeCommon || null,
      controlPlane: merged.controlPlane || value.controlPlane || null,
      jobs: merged.jobs || value.jobs || null,
      ui: merged.ui || value.ui || null
    };
  }, emptyVersionMatrix());
}

function packageVersionForRepo(
  repo: string,
  matrix: DeploymentVersionMatrix,
  fallback?: string | null
): string | null {
  const keyByRepo: Record<string, keyof DeploymentVersionMatrix> = {
    'asset-allocation-contracts': 'contracts',
    'asset-allocation-runtime-common': 'runtimeCommon',
    'asset-allocation-control-plane': 'controlPlane',
    'asset-allocation-jobs': 'jobs',
    'asset-allocation-ui': 'ui'
  };
  const key = keyByRepo[repo];
  return (key ? matrix[key] : null) || fallback || null;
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

function runTimestamp(run?: PipelineRunSummary | null): string | null {
  return run?.finishedAt || run?.startedAt || run?.queuedAt || null;
}

function timestampMs(value?: string | null): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

function pipelineLink(run?: PipelineRunSummary | null) {
  const href = run?.links?.find((link) => link.href)?.href;
  if (!href) return null;
  return (
    <a
      className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mcm-teal/40"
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

function VersionBadge({ label, value }: { label: string; value?: string | null }) {
  const version = displayVersion(value);
  return (
    <span
      className={`${StatusTypos.MONO} inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-mcm-walnut/12 bg-mcm-paper/75 px-1.5 py-0.5 text-[10px] text-mcm-walnut/78`}
      title={`${label} ${version}`}
      aria-label={`${label} version ${version}`}
    >
      <span className="shrink-0 text-mcm-walnut/50">{label}</span>
      <span className="min-w-0 truncate font-semibold text-mcm-walnut/88">{version}</span>
    </span>
  );
}

function VersionBadgeStack({
  items,
  compact = false
}: {
  items: Array<{ label: string; value?: string | null }>;
  compact?: boolean;
}) {
  return (
    <div className={`flex min-w-0 flex-wrap gap-1 ${compact ? 'max-h-11 overflow-hidden' : ''}`}>
      {items.map((item) => (
        <VersionBadge key={item.label} label={item.label} value={item.value} />
      ))}
    </div>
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
      className="inline-flex items-center gap-1 text-mcm-teal hover:text-mcm-teal/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mcm-teal/40"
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

function shortRepoLabel(repo: string): string {
  return repo.replace(/^asset-allocation-/, '');
}

function compareText(left?: string | null, right?: string | null): number {
  return String(left || '').localeCompare(String(right || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function maxTimestamp(values: Array<string | null | undefined>): string | null {
  const timestamps = values
    .map((value) => timestampMs(value))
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

function dedupeRuns(runs: PipelineRunSummary[]): PipelineRunSummary[] {
  const seen = new Set<string>();
  const unique: PipelineRunSummary[] = [];
  runs.forEach((run) => {
    const key = runKey(run);
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(run);
  });
  return unique;
}

function uniqueRuns(
  rows: ResourceDeploymentVersion[],
  selector: (row: ResourceDeploymentVersion) => PipelineRunSummary | null | undefined
): PipelineRunSummary[] {
  return dedupeRuns(
    rows.flatMap((row) => {
      const run = selector(row);
      return run ? [run] : [];
    })
  );
}

function latestRun(runs: PipelineRunSummary[]): PipelineRunSummary | null {
  return (
    [...runs].sort(
      (left, right) => timestampMs(runTimestamp(right)) - timestampMs(runTimestamp(left))
    )[0] ?? null
  );
}

function latestDeployRun(group: RepoDeploymentGroup): PipelineRunSummary | null {
  const candidates = group.rows.flatMap((row) =>
    [row.deployRun, row.latestSuccessfulRun].filter(
      (run): run is PipelineRunSummary =>
        run !== null && run !== undefined && run.result === 'succeeded'
    )
  );
  return latestRun(dedupeRuns(candidates));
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

function emptySummary(): DeploymentProvenanceSummary {
  return {
    totalResources: 0,
    consistent: 0,
    stale: 0,
    mismatch: 0,
    running: 0,
    unknown: 0,
    unavailable: 0,
    error: 0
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
      packageVersions: dedupeValues(repoRows.map((row) => row.packageVersion)),
      versionMatrix: mergeVersionMatrices(repoRows.map((row) => row.versionMatrix)),
      latestPackage: null,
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

function definitionForRepo(repo: string): RepoDefinition {
  return (
    REPO_FLOW.find((definition) => definition.repo === repo) || {
      repo,
      shortLabel: shortRepoLabel(repo),
      role: 'Additional source',
      icon: GitBranch
    }
  );
}

function versionItemsForNode(node: RepoFlowNode): Array<{ label: string; value?: string | null }> {
  if (node.repo === 'asset-allocation-contracts') {
    return [{ label: 'contracts', value: node.latestPackage?.version || node.versionMatrix.contracts }];
  }
  if (node.repo === 'asset-allocation-runtime-common') {
    return [
      {
        label: 'runtime-common',
        value: node.latestPackage?.version || node.versionMatrix.runtimeCommon
      },
      { label: 'contracts', value: node.versionMatrix.contracts }
    ];
  }
  return [
    { label: 'contracts', value: node.versionMatrix.contracts },
    { label: 'runtime-common', value: node.versionMatrix.runtimeCommon }
  ];
}

function inspectorVersionItems(node: RepoFlowNode): Array<{ label: string; value?: string | null }> {
  return [
    { label: 'package', value: node.packageVersions[0] || node.latestPackage?.version },
    { label: 'contracts', value: node.versionMatrix.contracts },
    { label: 'runtime-common', value: node.versionMatrix.runtimeCommon },
    { label: 'control-plane', value: node.versionMatrix.controlPlane },
    { label: 'jobs', value: node.versionMatrix.jobs },
    { label: 'ui', value: node.versionMatrix.ui }
  ];
}

function emptyGroup(
  definition: RepoDefinition,
  latestPackage: DeploymentPackageVersion | null = null
): RepoDeploymentGroup {
  const versionMatrix = mergeVersionMatrices([latestPackage?.versionMatrix]);
  const packageVersion = packageVersionForRepo(definition.repo, versionMatrix, latestPackage?.version);
  return {
    repo: definition.repo,
    rows: [],
    summary: emptySummary(),
    result: 'unknown',
    environments: [],
    resourceTypes: [],
    packageVersions: packageVersion ? [packageVersion] : [],
    versionMatrix,
    latestPackage,
    sourceShas: [],
    artifactDigests: [],
    releaseRuns: [],
    deployRuns: [],
    latestSuccessfulRuns: [],
    warnings: [],
    checkedAt: latestPackage?.checkedAt || null
  };
}

function toFlowNode(
  definition: RepoDefinition,
  group?: RepoDeploymentGroup,
  latestPackage: DeploymentPackageVersion | null = null
): RepoFlowNode {
  const resolvedGroup = group || emptyGroup(definition, latestPackage);
  const versionMatrix = mergeVersionMatrices([resolvedGroup.versionMatrix, latestPackage?.versionMatrix]);
  const packageVersion = packageVersionForRepo(
    definition.repo,
    versionMatrix,
    latestPackage?.version
  );
  const selectedDeployRun = latestDeployRun(resolvedGroup);
  const selectedReleaseRun = latestRun([
    ...resolvedGroup.releaseRuns,
    ...(latestPackage?.releaseRun ? [latestPackage.releaseRun] : [])
  ]);
  return {
    ...resolvedGroup,
    ...definition,
    packageVersions: dedupeValues([
      ...resolvedGroup.packageVersions,
      packageVersion,
      latestPackage?.version
    ]),
    versionMatrix,
    latestPackage: latestPackage || resolvedGroup.latestPackage,
    warnings: dedupeValues([
      ...resolvedGroup.warnings,
      ...(latestPackage?.warnings || [])
    ]),
    isMissing: resolvedGroup.rows.length === 0,
    lastDeployedAt: runTimestamp(selectedDeployRun),
    lastReleasedAt: runTimestamp(selectedReleaseRun),
    latestDeployRun: selectedDeployRun,
    latestReleaseRun: selectedReleaseRun
  };
}

function buildRepoFlow(
  rows: ResourceDeploymentVersion[],
  latestPackages: DeploymentPackageVersion[]
): RepoFlowNode[] {
  const grouped = groupResourcesByRepo(rows);
  const groupsByRepo = new Map(grouped.map((group) => [group.repo, group]));
  const packagesByRepo = new Map(latestPackages.map((item) => [item.repo, item]));
  const expectedRepos = new Set(REPO_FLOW.map((definition) => definition.repo));
  const expectedNodes = REPO_FLOW.map((definition) =>
    toFlowNode(
      definition,
      groupsByRepo.get(definition.repo),
      packagesByRepo.get(definition.repo) ?? null
    )
  );
  const extraNodes = grouped
    .filter((group) => !expectedRepos.has(group.repo))
    .map((group) => toFlowNode(definitionForRepo(group.repo), group))
    .sort((left, right) => compareText(left.repo, right.repo));

  return [...expectedNodes, ...extraNodes];
}

function requiresAttention(node: RepoFlowNode): boolean {
  return !node.isMissing && node.result !== 'consistent';
}

function summarizeRepoOutcomes(nodes: RepoFlowNode[]) {
  return {
    totalRepos: nodes.length,
    healthyRepos: nodes.filter((node) => !node.isMissing && node.result === 'consistent').length,
    attentionRepos: nodes.filter(requiresAttention).length,
    missingRepos: nodes.filter((node) => node.isMissing).length
  };
}

function defaultSelectedRepo(nodes: RepoFlowNode[]): string {
  return (
    nodes.find(requiresAttention)?.repo ||
    nodes.find((node) => node.repo === DEFAULT_SELECTED_REPO)?.repo ||
    nodes[0]?.repo ||
    DEFAULT_SELECTED_REPO
  );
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

function RepoFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <div
        className={`${StatusTypos.MONO} text-[10px] uppercase tracking-[0.16em] text-mcm-walnut/45`}
      >
        {label}
      </div>
      <div className="min-w-0 text-sm text-mcm-walnut/82">{children}</div>
    </div>
  );
}

function PipelineRunFact({ label, run }: { label: string; run?: PipelineRunSummary | null }) {
  return (
    <RepoFact label={label}>
      {run ? (
        <div className="space-y-1">
          <div className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 truncate font-medium" title={runLabel(run)}>
              {runLabel(run)}
            </span>
            {pipelineLink(run)}
          </div>
          <div className={`${StatusTypos.MONO} text-xs text-mcm-walnut/75`}>
            {runTimestamp(run) ? displayTime(runTimestamp(run)) : 'Time N/A'}
          </div>
        </div>
      ) : (
        <span className="text-mcm-walnut/45">N/A</span>
      )}
    </RepoFact>
  );
}

function InspectorSection({
  title,
  eyebrow,
  children
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border border-mcm-walnut/12 bg-background/35 p-3">
      <div
        className={`${StatusTypos.MONO} text-[10px] uppercase tracking-[0.18em] text-mcm-walnut/45`}
      >
        {eyebrow}
      </div>
      <h4 className="mt-1 text-sm font-semibold text-mcm-walnut">{title}</h4>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function nodeEvidenceLabel(node: RepoFlowNode): string {
  if (node.isMissing) return 'No live resource reported';
  if (node.lastDeployedAt) return `Last deploy ${displayTime(node.lastDeployedAt)}`;
  return 'No deploy evidence';
}

function RepoFlowButton({
  node,
  selected,
  step,
  isLast,
  onSelect
}: {
  node: RepoFlowNode;
  selected: boolean;
  step: number;
  isLast: boolean;
  onSelect: (repo: string) => void;
}) {
  const config = RESULT_CONFIG[node.result] || RESULT_CONFIG.unknown;
  const Icon = node.icon;
  return (
    <div className="relative min-w-0">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`Show ${node.repo} deployment evidence, ${nodeEvidenceLabel(node)}`}
        className={`relative flex h-full min-h-[144px] w-full min-w-0 flex-col overflow-hidden rounded-lg border bg-background/35 p-3 text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mcm-teal/45 ${
          selected
            ? 'border-mcm-teal/55 shadow-md shadow-mcm-teal/10'
            : 'border-mcm-walnut/12 hover:border-mcm-teal/30'
        }`}
        onClick={() => onSelect(node.repo)}
      >
        <span
          className={`absolute inset-y-0 left-0 w-1 ${node.isMissing ? 'bg-mcm-walnut/20' : config.barClassName}`}
        />
        <span className="flex items-start justify-between gap-2 pl-1">
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={`${StatusTypos.MONO} flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-mcm-walnut/12 bg-mcm-paper text-[10px] text-mcm-walnut/70`}
            >
              {step}
            </span>
            <Icon className="h-4 w-4 shrink-0 text-mcm-teal" />
            <span className="min-w-0">
              <span
                className="block truncate text-sm font-semibold text-mcm-walnut"
                title={node.repo}
              >
                {node.shortLabel}
              </span>
              <span className="block truncate text-[11px] text-mcm-walnut/75">{node.role}</span>
            </span>
          </span>
          {node.warnings.length ? (
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-600"
              aria-label="Warnings reported"
            />
          ) : null}
        </span>
        <span className="mt-3 pl-1">
          <ResultBadge result={node.result} />
        </span>
        <span className="mt-2 block pl-1">
          <VersionBadgeStack items={versionItemsForNode(node)} compact />
        </span>
        <span className="mt-auto space-y-1.5 pl-1 pt-4 text-xs text-mcm-walnut/80">
          <span className="block">{nodeEvidenceLabel(node)}</span>
          <span
            className={`${StatusTypos.MONO} block truncate`}
            title={runLabel(node.latestDeployRun)}
          >
            {node.latestDeployRun ? runLabel(node.latestDeployRun) : 'deploy N/A'}
          </span>
          <span className="block">
            {node.summary.totalResources} resource{node.summary.totalResources === 1 ? '' : 's'}
          </span>
        </span>
      </button>
      {!isLast ? (
        <span
          aria-hidden="true"
          className="absolute left-[calc(100%-0.25rem)] top-10 z-10 hidden h-px w-4 bg-mcm-walnut/20 lg:block"
        />
      ) : null}
    </div>
  );
}

function AttentionStrip({ nodes }: { nodes: RepoFlowNode[] }) {
  const attention = nodes.filter(requiresAttention);
  if (!attention.length) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
      data-testid="deployment-attention-strip"
    >
      <span className="font-semibold">
        {attention.length} repo{attention.length === 1 ? '' : 's'} need attention
      </span>
      {attention.map((node) => (
        <Badge
          key={node.repo}
          variant="outline"
          className="border-amber-500/35 bg-background/35 text-[11px] text-amber-200"
        >
          {node.shortLabel}: {RESULT_CONFIG[node.result].label}
        </Badge>
      ))}
    </div>
  );
}

function MissingRepoState({ node }: { node: RepoFlowNode }) {
  return (
    <div className="rounded-lg border border-mcm-walnut/12 bg-mcm-paper/80 px-4 py-6 text-sm text-mcm-walnut/82">
      <div className="font-semibold text-mcm-walnut">{node.repo}</div>
      <div className="mt-1">
        No live resource reported for this repo in the current deployment payload.
      </div>
    </div>
  );
}

function WarningList({ warnings }: { warnings: string[] }) {
  if (!warnings.length) {
    return <span className="text-sm text-mcm-walnut/45">No repo warnings reported.</span>;
  }
  if (warnings.length <= 2) {
    return (
      <div className="space-y-2 text-sm text-amber-200">
        {warnings.map((warning) => (
          <div
            key={warning}
            className="rounded-md border border-amber-500/20 bg-amber-500/10 px-3 py-2"
          >
            {warning}
          </div>
        ))}
      </div>
    );
  }
  return (
    <details className="rounded-md border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
      <summary className="cursor-pointer font-semibold">Show {warnings.length} warnings</summary>
      <div className="mt-2 space-y-2">
        {warnings.map((warning) => (
          <div key={warning}>{warning}</div>
        ))}
      </div>
    </details>
  );
}

function ResourceRow({ row }: { row: ResourceDeploymentVersion }) {
  return (
    <TableRow>
      <TableCell className="min-w-[220px] align-top">
        <div className="flex min-w-0 items-start gap-2">
          <Server className="mt-0.5 h-4 w-4 shrink-0 text-mcm-walnut/75" />
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-semibold text-mcm-walnut" title={row.resourceName}>
                {row.resourceName}
              </span>
              <ResourceLink row={row} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="outline" className="border-mcm-walnut/15 bg-mcm-paper/75 text-[10px]">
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
        <div className="space-y-2">
          <VersionBadgeStack
            items={[
              { label: 'pkg', value: row.packageVersion },
              { label: 'contracts', value: row.versionMatrix?.contracts },
              { label: 'runtime-common', value: row.versionMatrix?.runtimeCommon }
            ]}
          />
          <div className={`${StatusTypos.MONO} space-y-1 text-xs text-mcm-walnut/82`}>
            <div title={row.sourceSha || undefined}>sha {shortSha(row.sourceSha)}</div>
            <div title={row.artifactDigest || undefined}>
              img {shortDigest(row.artifactDigest)}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className="space-y-2">
          <ResultBadge result={row.result} />
          <div className="text-xs text-mcm-walnut/65">{displayTime(row.checkedAt)}</div>
        </div>
      </TableCell>
    </TableRow>
  );
}

function RepoInspector({ node }: { node: RepoFlowNode }) {
  return (
    <section
      aria-label={`${node.repo} deployment evidence`}
      className="rounded-xl border border-mcm-walnut/12 bg-background/35 shadow-sm"
      data-testid="deployment-repo-inspector"
    >
      <div className="flex flex-col gap-3 border-b border-mcm-walnut/10 px-4 py-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-semibold text-mcm-walnut" title={node.repo}>
              {node.repo}
            </h3>
            <ResultBadge result={node.result} />
            {node.isMissing ? (
              <Badge variant="outline" className="border-mcm-walnut/15 bg-mcm-paper/80 text-[10px]">
                No live resource reported
              </Badge>
            ) : (
              <Badge variant="outline" className="border-mcm-walnut/15 bg-mcm-paper/80 text-[10px]">
                {node.summary.totalResources} resource{node.summary.totalResources === 1 ? '' : 's'}
              </Badge>
            )}
          </div>
          <div className="text-sm text-mcm-walnut/80">{nodeEvidenceLabel(node)}</div>
        </div>
        <div className="text-xs text-mcm-walnut/60">
          {node.checkedAt ? `Checked ${displayTime(node.checkedAt)}` : 'Checked N/A'}
        </div>
      </div>

      <div className="space-y-4 p-4">
        {node.isMissing ? <MissingRepoState node={node} /> : null}
        <div className="grid gap-3 xl:grid-cols-4">
          <InspectorSection title="Package Versions" eyebrow="version matrix">
            <VersionBadgeStack items={inspectorVersionItems(node)} />
          </InspectorSection>

          <InspectorSection title="Lineage" eyebrow="source">
            <RepoFact label="Source SHAs">
              <ValueBadgeList values={node.sourceShas} formatter={shortSha} />
            </RepoFact>
            <RepoFact label="Artifacts">
              <ValueBadgeList values={node.artifactDigests} formatter={shortDigest} />
            </RepoFact>
          </InspectorSection>

          <InspectorSection title="Pipeline Runs" eyebrow="release to deploy">
            <PipelineRunFact label="Release run" run={node.latestReleaseRun} />
            <PipelineRunFact label="Deploy run" run={node.latestDeployRun} />
          </InspectorSection>

          <InspectorSection title="Warnings" eyebrow="operator notes">
            <WarningList warnings={node.warnings} />
          </InspectorSection>
        </div>

        <InspectorSection title="Live Resources" eyebrow="azure footprint">
          {node.rows.length ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Azure resource</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Consistency</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {node.rows.map((row) => (
                    <ResourceRow key={`${row.resourceType}:${row.resourceName}`} row={row} />
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="rounded-md border border-mcm-walnut/12 bg-mcm-paper/80 px-4 py-6 text-center text-sm text-mcm-walnut/82">
              No deployed resource provenance available.
            </div>
          )}
        </InspectorSection>
      </div>
    </section>
  );
}

export function DeploymentProvenancePanel({
  deploymentProvenance,
  onRefresh,
  isRefreshing = false,
  isFetching = false
}: DeploymentProvenancePanelProps) {
  const view = deploymentProvenance || null;
  const rows = useMemo(
    () => deploymentProvenance?.resources ?? [],
    [deploymentProvenance?.resources]
  );
  const latestPackages = useMemo(
    () => deploymentProvenance?.latestPackages ?? [],
    [deploymentProvenance?.latestPackages]
  );
  const summary = view?.summary;
  const updatedAt = view?.checkedAt || null;
  const busy = isRefreshing || isFetching;
  const repoFlow = useMemo(() => buildRepoFlow(rows, latestPackages), [latestPackages, rows]);
  const repoSummary = summarizeRepoOutcomes(repoFlow);
  const initialRepo = defaultSelectedRepo(repoFlow);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const activeRepoKey =
    selectedRepo && repoFlow.some((node) => node.repo === selectedRepo)
      ? selectedRepo
      : initialRepo;
  const activeNode = repoFlow.find((node) => node.repo === activeRepoKey) || repoFlow[0];

  return (
    <Card className="overflow-hidden border-mcm-walnut/12 bg-mcm-paper/92 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-mcm-walnut/10">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-lg text-mcm-walnut">
            <GitBranch className="h-5 w-5 text-mcm-teal" />
            Deployments
          </CardTitle>
          <div className="mt-3 flex flex-wrap gap-2">
            <SummaryChip label="repos" value={repoSummary.totalRepos} />
            <SummaryChip label="resources" value={summary?.totalResources ?? rows.length} />
            <SummaryChip label="healthy" value={repoSummary.healthyRepos} />
            <SummaryChip label="attention" value={repoSummary.attentionRepos} />
            <SummaryChip label="no live resource" value={repoSummary.missingRepos} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden text-xs text-mcm-walnut/60 sm:block">
            {updatedAt ? `Checked ${displayTime(updatedAt)}` : 'Checked N/A'}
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
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        {view?.errors?.length ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {view.errors.join(' ')}
          </div>
        ) : null}
        {view?.warnings?.length ? (
          <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            {view.warnings.join(' ')}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mcm-walnut/65">
          <ResultBadge result={view?.result || 'unknown'} />
          <span className="sm:hidden">
            {updatedAt ? `Checked ${displayTime(updatedAt)}` : 'Checked N/A'}
          </span>
        </div>
        <div
          className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-5"
          role="group"
          aria-label="Repository deployment flow"
          data-testid="deployment-repo-rail"
        >
          {repoFlow.map((node, index) => (
            <RepoFlowButton
              key={node.repo}
              node={node}
              selected={activeRepoKey === node.repo}
              step={index + 1}
              isLast={index === repoFlow.length - 1}
              onSelect={setSelectedRepo}
            />
          ))}
        </div>
        <AttentionStrip nodes={repoFlow} />
        {rows.length ? null : (
          <div className="rounded-md border border-mcm-walnut/12 bg-mcm-paper/80 px-4 py-4 text-center text-sm text-mcm-walnut/82">
            No deployed resource provenance available.
          </div>
        )}
        {activeNode ? <RepoInspector node={activeNode} /> : null}
      </CardContent>
    </Card>
  );
}
