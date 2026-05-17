import type { ManagedContainerJob } from '@/features/system-status/types';
import type { JobLogStreamTarget } from '@/features/system-status/components/JobLogStreamPanel';
import type {
  DataLayer,
  JobCategory,
  JobMetadataSource,
  JobMetadataStatus,
  JobRun,
  ResourceSignal,
  SystemHealth
} from '@/types/strategy';

import { augmentDomainLayersWithCatalogJobs } from '@/features/system-status/lib/domainJobCatalog';
import { isDomainLayerCoverageDomainVisible } from '@/features/system-status/lib/coverageDomains';
import { normalizeDomainKey } from '@/features/system-status/components/SystemPurgeControls';
import {
  effectiveJobStatus,
  normalizeAzureJobName,
  resolveRunnableJobName
} from '@/features/system-status/lib/SystemStatusHelpers';
import {
  buildDomainJobKeySet,
  isBrokerConnectionMaintainerName as defaultIsBrokerConnectionMaintainerName,
  isExpectedOperationalJobName as defaultIsExpectedOperationalJobName,
  type OperationalJobTarget
} from '@/features/system-status/lib/operationalJobs';
import type { JobStatusEntry } from '@/hooks/useJobStatuses';

/**
 * Snapshot of a single Azure container app (or container app job) resource
 * keyed by normalized job name. The shape is identical to `ManagedContainerJob`
 * and the two types are interchangeable at use sites; this alias exists so
 * downstream consumers can describe the per-job entry of the resource map
 * without importing from the panel-facing types module.
 */
export type JobResourceSummary = {
  name: string;
  resourceType?: string | null;
  azureId?: string | null;
  jobCategory?: JobCategory | null;
  jobKey?: string | null;
  jobRole?: string | null;
  triggerOwner?: string | null;
  metadataSource?: JobMetadataSource | null;
  metadataStatus?: JobMetadataStatus | null;
  metadataErrors?: string[] | null;
  runningState?: string | null;
  lastModifiedAt?: string | null;
  signals?: ResourceSignal[] | null;
};

/**
 * Predicate set injected into `buildJobResourceMap` to identify which
 * `Microsoft.App/containerApps` resources should be treated as managed
 * operational jobs (e.g. broker connection maintainer). Defaults are wired
 * through to the existing `operationalJobs` lib in the React hook layer.
 */
export interface JobResourceExpectations {
  isExpectedOperationalJobName: (jobName: string) => boolean;
  isBrokerConnectionMaintainerName: (jobName: string) => boolean;
}

const DEFAULT_EXPECTATIONS: JobResourceExpectations = {
  isExpectedOperationalJobName: defaultIsExpectedOperationalJobName,
  isBrokerConnectionMaintainerName: defaultIsBrokerConnectionMaintainerName
};

const JOB_CATEGORY_LABELS = new Map<JobCategory, string>([
  ['data-pipeline', 'Data Pipelines'],
  ['strategy-compute', 'Strategy Compute'],
  ['operational-support', 'Operational Support']
]);

function jobKeyFor(name: string): string {
  return normalizeAzureJobName(name) || name.trim().toLowerCase();
}

/**
 * Build a deterministic map from normalized job key to a per-resource summary
 * by walking `systemHealth.resources` and retaining only Microsoft.App/jobs
 * entries plus the small set of Microsoft.App/containerApps that back known
 * operational workloads (validated through the injected `expectations`).
 *
 * First-write-wins on collisions to mirror the legacy SystemStatusPage memo.
 */
export function buildJobResourceMap(
  systemHealth: SystemHealth | undefined,
  expectations: JobResourceExpectations = DEFAULT_EXPECTATIONS
): Map<string, JobResourceSummary> {
  const resources = new Map<string, JobResourceSummary>();
  for (const resource of systemHealth?.resources || []) {
    const rawName = String(resource.name || '').trim();
    if (!rawName) continue;
    const resourceType = String(resource.resourceType || '').trim();
    const isContainerAppJob = resourceType === 'Microsoft.App/jobs';
    const isOperationalContainerApp =
      resourceType === 'Microsoft.App/containerApps' &&
      (expectations.isExpectedOperationalJobName(rawName) ||
        expectations.isBrokerConnectionMaintainerName(rawName));
    if (!isContainerAppJob && !isOperationalContainerApp) continue;
    const key = jobKeyFor(rawName);
    if (resources.has(key)) continue;
    resources.set(key, {
      name: rawName,
      resourceType: resource.resourceType || null,
      azureId: resource.azureId || null,
      jobCategory: resource.jobCategory || null,
      jobKey: resource.jobKey || null,
      jobRole: resource.jobRole || null,
      triggerOwner: resource.triggerOwner || null,
      metadataSource: resource.metadataSource || null,
      metadataStatus: resource.metadataStatus || null,
      metadataErrors: resource.metadataErrors || null,
      runningState: resource.runningState || null,
      lastModifiedAt: resource.lastModifiedAt || null,
      signals: resource.signals || null
    });
  }
  return resources;
}

/**
 * Derive the per-job running-state record keyed by normalized job key.
 * Empty/missing running states are intentionally omitted.
 */
export function buildJobStates(
  jobResourcesByKey: Map<string, JobResourceSummary>
): Record<string, string> {
  const states: Record<string, string> = {};
  for (const [jobKey, resource] of jobResourcesByKey.entries()) {
    const runningState = String(resource.runningState || '').trim();
    if (runningState) {
      states[jobKey] = runningState;
    }
  }
  return states;
}

/**
 * Project the job resource map into the array shape expected by panel props.
 * The output preserves resource-map iteration order.
 */
export function buildManagedContainerJobs(
  jobResourcesByKey: Map<string, JobResourceSummary>
): ManagedContainerJob[] {
  const items: ManagedContainerJob[] = [];
  for (const resource of jobResourcesByKey.values()) {
    items.push({
      name: resource.name,
      resourceType: resource.resourceType || null,
      azureId: resource.azureId || null,
      jobCategory: resource.jobCategory || null,
      jobKey: resource.jobKey || null,
      jobRole: resource.jobRole || null,
      triggerOwner: resource.triggerOwner || null,
      metadataSource: resource.metadataSource || null,
      metadataStatus: resource.metadataStatus || null,
      metadataErrors: resource.metadataErrors || null,
      runningState: resource.runningState || null,
      lastModifiedAt: resource.lastModifiedAt || null,
      signals: resource.signals || null
    });
  }
  return items;
}

/**
 * Compose `augmentDomainLayersWithCatalogJobs` with the inputs already
 * available on the view-model. Pure pass-through that exists so SystemStatusPage
 * does not have to assemble the argument record inline.
 */
export function buildAugmentedDataLayers(input: {
  systemHealth: SystemHealth | undefined;
  managedContainerJobs: ManagedContainerJob[];
  jobStatusesByKey: Map<string, JobStatusEntry>;
}): DataLayer[] {
  return augmentDomainLayersWithCatalogJobs({
    dataLayers: input.systemHealth?.dataLayers || [],
    recentJobs: input.systemHealth?.recentJobs || [],
    managedContainerJobs: input.managedContainerJobs,
    jobStatusesByKey: input.jobStatusesByKey
  });
}

/**
 * Filter out platinum/hidden coverage domains from the augmented data layers
 * so downstream panels only render user-visible domains.
 */
export function buildDisplayDataLayers(augmentedDataLayers: DataLayer[]): DataLayer[] {
  return augmentedDataLayers.map((layer) => ({
    ...layer,
    domains: (layer.domains || []).filter((domain) => {
      const domainKey = normalizeDomainKey(String(domain?.name || ''));
      return domainKey !== 'platinum' && isDomainLayerCoverageDomainVisible(domainKey);
    })
  }));
}

/**
 * Restrict the managed container job list to jobs that back a currently
 * visible domain layer, mirroring the page's downstream-coverage filter.
 */
export function buildDomainManagedContainerJobs(
  displayDataLayers: DataLayer[],
  managedContainerJobs: ManagedContainerJob[]
): ManagedContainerJob[] {
  const domainJobKeys = buildDomainJobKeySet(displayDataLayers);
  return managedContainerJobs.filter((job) => {
    const key = jobKeyFor(String(job.name || ''));
    return key ? domainJobKeys.has(key) : false;
  });
}

/**
 * Build a job-key -> latest JobRun index from the shared job-status registry.
 * Entries without a latest run are skipped.
 */
export function buildLatestJobRunsIndex(
  jobStatusesByKey: Map<string, JobStatusEntry>
): Map<string, JobRun> {
  const index = new Map<string, JobRun>();
  for (const entry of jobStatusesByKey.values()) {
    if (entry.latestRun) {
      index.set(entry.jobKey, entry.latestRun);
    }
  }
  return index;
}

type DomainJobLogStreamInput = {
  displayDataLayers: DataLayer[];
  jobResourcesByKey: Map<string, JobResourceSummary>;
  latestJobRuns: Map<string, JobRun>;
  jobStates: Record<string, string>;
  expectations?: JobResourceExpectations;
};

type MutableJobTarget = Omit<
  JobLogStreamTarget,
  'runningState' | 'recentStatus' | 'startTime'
> & {
  sortLayerName: string;
};

/**
 * Assemble the sorted log-stream targets surfaced to the Logs tab.
 *
 * Sources, in order: visible domain entries (first-write-wins by job key),
 * managed container job resources that carry structured metadata, then any
 * latest job runs that carry structured metadata. Operational jobs registered
 * via `isExpectedOperationalJobName` are excluded — they are appended
 * separately by `buildOperationalJobConsoleTargets`.
 *
 * Sort order: running first, then start time desc, then layer name asc,
 * then label asc.
 */
export function buildDomainJobLogStreamJobs(
  input: DomainJobLogStreamInput
): JobLogStreamTarget[] {
  const {
    displayDataLayers,
    jobResourcesByKey,
    latestJobRuns,
    jobStates,
    expectations = DEFAULT_EXPECTATIONS
  } = input;
  const items = new Map<string, MutableJobTarget>();

  for (const layer of displayDataLayers || []) {
    for (const domain of layer.domains || []) {
      const rawJobName = resolveRunnableJobName({
        jobName: domain.jobName,
        jobUrl: domain.jobUrl
      });
      if (!rawJobName) continue;
      if (expectations.isExpectedOperationalJobName(rawJobName)) continue;
      const key = jobKeyFor(rawJobName);
      if (items.has(key)) continue;
      items.set(key, {
        name: rawJobName,
        label: `${layer.name} / ${domain.name} / ${rawJobName}`,
        layerName: layer.name,
        domainName: domain.name,
        jobUrl: domain.jobUrl || null,
        sortLayerName: layer.name
      });
    }
  }

  for (const resource of jobResourcesByKey.values()) {
    const hasStructuredMetadata = Boolean(
      resource.jobCategory ||
        resource.jobKey ||
        resource.jobRole ||
        resource.metadataSource ||
        resource.metadataStatus ||
        resource.metadataErrors?.length
    );
    if (!hasStructuredMetadata) continue;
    const rawJobName = String(resource.name || '').trim();
    if (!rawJobName) continue;
    if (expectations.isExpectedOperationalJobName(rawJobName)) continue;
    const key = jobKeyFor(rawJobName);
    if (items.has(key)) continue;
    const metadataLabel = [
      resource.jobCategory ? JOB_CATEGORY_LABELS.get(resource.jobCategory) : '',
      resource.jobKey,
      resource.jobRole
    ]
      .filter(Boolean)
      .join(' / ');
    items.set(key, {
      name: rawJobName,
      label: metadataLabel ? `${rawJobName} - ${metadataLabel}` : rawJobName,
      layerName: null,
      domainName: null,
      jobUrl: null,
      sortLayerName: ''
    });
  }

  for (const run of latestJobRuns.values()) {
    const hasStructuredMetadata = Boolean(
      run.jobCategory ||
        run.jobKey ||
        run.jobRole ||
        run.metadataSource ||
        run.metadataStatus ||
        run.metadataErrors?.length
    );
    if (!hasStructuredMetadata) continue;
    const rawJobName = String(run.jobName || '').trim();
    if (!rawJobName) continue;
    if (expectations.isExpectedOperationalJobName(rawJobName)) continue;
    const key = jobKeyFor(rawJobName);
    if (items.has(key)) continue;
    items.set(key, {
      name: rawJobName,
      label: rawJobName,
      layerName: null,
      domainName: null,
      jobUrl: null,
      sortLayerName: ''
    });
  }

  return Array.from(items.entries())
    .map(([key, item]) => {
      const latestRun = latestJobRuns.get(key);
      const jobResource = jobResourcesByKey.get(key);
      return {
        ...item,
        runningState: jobStates[key] || null,
        recentStatus: latestRun?.status || null,
        startTime: latestRun?.startTime || null,
        signals: jobResource?.signals || null
      };
    })
    .sort((left, right) => {
      const leftRunning =
        effectiveJobStatus(left.recentStatus, left.runningState) === 'running' ? 1 : 0;
      const rightRunning =
        effectiveJobStatus(right.recentStatus, right.runningState) === 'running' ? 1 : 0;
      if (leftRunning !== rightRunning) {
        return rightRunning - leftRunning;
      }

      const leftStart = left.startTime ? Date.parse(left.startTime) : Number.NEGATIVE_INFINITY;
      const rightStart = right.startTime ? Date.parse(right.startTime) : Number.NEGATIVE_INFINITY;
      if (leftStart !== rightStart) {
        return rightStart - leftStart;
      }

      if (left.sortLayerName !== right.sortLayerName) {
        return left.sortLayerName.localeCompare(right.sortLayerName);
      }

      return left.label.localeCompare(right.label);
    })
    .map(({ sortLayerName: _sortLayerName, ...item }) => item);
}

/**
 * Map operational job targets (excluding container-app-only entries) into the
 * `JobLogStreamTarget` shape consumed by the Logs tab. The container-app
 * filter exists because those workloads do not surface a log stream.
 */
// ===========================================================================
// Summary rollup for the KPI strip (AB#737)
// ===========================================================================

export type RefreshTone = 'connected' | 'degraded' | 'reconnecting' | 'unavailable' | 'unknown';

export interface SystemStatusSummary {
  jobsHealthy: { ok: number; total: number };
  jobsFailing: { count: number; worstCategory: string | null };
  jobsStuck: { count: number; thresholdSeconds: number };
  domainCoverage: { green: number; total: number; percent: number };
  containerAppsHealthy: { ok: number; total: number };
  refreshStatus: { label: string; detail: string; tone: RefreshTone };
}

const STUCK_THRESHOLD_SECONDS = 30 * 60;

function categoryDisplayLabel(category: JobCategory | null | undefined): string | null {
  if (!category) return null;
  return JOB_CATEGORY_LABELS.get(category) || String(category);
}

function isStuckRun(run: JobRun, nowMs: number, thresholdSeconds: number): boolean {
  if (effectiveJobStatus(run.status, null) !== 'running') return false;
  if (!run.startTime) return false;
  const startedAt = Date.parse(run.startTime);
  if (!Number.isFinite(startedAt)) return false;
  return (nowMs - startedAt) / 1000 >= thresholdSeconds;
}

function formatTimeAgoShort(timestamp: string | null | undefined, nowMs: number): string {
  if (!timestamp) return '--';
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return '--';
  const elapsedSeconds = Math.max(0, Math.round((nowMs - parsed) / 1000));
  if (elapsedSeconds < 60) return `${elapsedSeconds}s ago`;
  const minutes = Math.round(elapsedSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export interface BuildSummaryInput {
  systemHealth: SystemHealth | undefined;
  jobResourcesByKey: Map<string, JobResourceSummary>;
  displayDataLayers: DataLayer[];
  latestJobRuns: Map<string, JobRun>;
  jobStatesByKey: Record<string, string>;
  realtimeStatus: 'connected' | 'reconnecting' | 'unavailable' | null;
  lastRefreshedAt: string | null;
  /** Override the "now" instant for deterministic snapshot testing. */
  nowMs?: number;
  /** Override the stuck-job threshold for tests. Defaults to 30 minutes. */
  stuckThresholdSeconds?: number;
}

/**
 * Compute the 6-tile KPI rollup surfaced at the top of the System Status page.
 *
 * Pure function: all clock and realtime inputs are passed in by the caller so
 * the rollup is fully deterministic under unit test.
 */
export function buildSummary(input: BuildSummaryInput): SystemStatusSummary {
  const nowMs = input.nowMs ?? Date.now();
  const thresholdSeconds = input.stuckThresholdSeconds ?? STUCK_THRESHOLD_SECONDS;
  const resources = Array.from(input.jobResourcesByKey.values());
  const latestRuns = Array.from(input.latestJobRuns.values());

  // Jobs Healthy: count operational/managed jobs whose latest completed run is
  // not failed. A new in-progress run does not "rescue" a failed prior run -
  // the KPI tile should keep flagging the issue until a successful run lands.
  let healthyCount = 0;
  for (const [jobKey] of input.jobResourcesByKey.entries()) {
    const latestRun = input.latestJobRuns.get(jobKey);
    if (latestRun?.status !== 'failed') {
      healthyCount += 1;
    }
  }

  // Failing: jobs whose latest run failed. Track the worst category by count.
  const failingByCategory = new Map<string, number>();
  let failingCount = 0;
  for (const run of latestRuns) {
    if (effectiveJobStatus(run.status, null) === 'failed') {
      failingCount += 1;
      const label = categoryDisplayLabel(run.jobCategory) || 'Other';
      failingByCategory.set(label, (failingByCategory.get(label) || 0) + 1);
    }
  }
  let worstCategory: string | null = null;
  let worstCategoryCount = 0;
  for (const [label, count] of failingByCategory.entries()) {
    if (count > worstCategoryCount) {
      worstCategory = label;
      worstCategoryCount = count;
    }
  }

  // Stuck: runs that are currently running past the threshold.
  const stuckCount = latestRuns.filter((run) => isStuckRun(run, nowMs, thresholdSeconds)).length;

  // Domain coverage: count "green" domains across the visible display layers.
  // A domain is green when its derived status is healthy/up (status === 'success'
  // or 'up') AND it has at least one row from coverage.
  let greenDomains = 0;
  let totalDomains = 0;
  for (const layer of input.displayDataLayers) {
    for (const domain of layer.domains || []) {
      totalDomains += 1;
      const status = String(domain.status || '')
        .trim()
        .toLowerCase();
      if (status === 'healthy' || status === 'success' || status === 'up' || status === 'ok') {
        greenDomains += 1;
      }
    }
  }
  const coveragePercent =
    totalDomains > 0 ? Math.round((greenDomains / totalDomains) * 100) : 0;

  // Container apps: count Microsoft.App/containerApps registered. Healthy
  // means the running-state is not stopped/failed.
  let containerAppsTotal = 0;
  let containerAppsHealthy = 0;
  for (const resource of resources) {
    if (resource.resourceType !== 'Microsoft.App/containerApps') continue;
    containerAppsTotal += 1;
    const runningState = String(resource.runningState || '')
      .trim()
      .toLowerCase();
    const isUnhealthy =
      runningState.includes('stop') ||
      runningState.includes('fail') ||
      runningState.includes('error');
    if (!isUnhealthy) {
      containerAppsHealthy += 1;
    }
  }

  // Refresh status: prefer realtime, fall back to last refresh timestamp.
  let refreshTone: RefreshTone;
  let refreshLabel: string;
  let refreshDetail: string;
  if (input.realtimeStatus === 'reconnecting') {
    refreshTone = 'reconnecting';
    refreshLabel = 'Reconnecting';
    refreshDetail = `Last refresh ${formatTimeAgoShort(input.lastRefreshedAt, nowMs)}`;
  } else if (input.realtimeStatus === 'unavailable') {
    refreshTone = 'unavailable';
    refreshLabel = 'Polling';
    refreshDetail = `Realtime unavailable; last refresh ${formatTimeAgoShort(input.lastRefreshedAt, nowMs)}`;
  } else if (input.realtimeStatus === 'connected') {
    refreshTone = 'connected';
    refreshLabel = formatTimeAgoShort(input.lastRefreshedAt, nowMs);
    refreshDetail = 'Realtime feed connected';
  } else {
    refreshTone = 'unknown';
    refreshLabel = formatTimeAgoShort(input.lastRefreshedAt, nowMs);
    refreshDetail = 'Realtime feed status unknown';
  }
  // Job-states map is currently informational; reading it forces a stable
  // dependency identity for hook memos without changing the output.
  void input.jobStatesByKey;
  void input.systemHealth;

  return {
    jobsHealthy: { ok: healthyCount, total: input.jobResourcesByKey.size },
    jobsFailing: { count: failingCount, worstCategory },
    jobsStuck: { count: stuckCount, thresholdSeconds },
    domainCoverage: { green: greenDomains, total: totalDomains, percent: coveragePercent },
    containerAppsHealthy: { ok: containerAppsHealthy, total: containerAppsTotal },
    refreshStatus: { label: refreshLabel, detail: refreshDetail, tone: refreshTone }
  };
}

export function buildOperationalJobConsoleTargets(
  operationalJobs: OperationalJobTarget[]
): JobLogStreamTarget[] {
  return operationalJobs
    .filter((job) => job.controlKind !== 'container-app')
    .map((job) => ({
      name: job.name,
      label: job.label,
      layerName: null,
      domainName: job.categoryLabel,
      jobUrl: job.jobUrl || null,
      runningState: job.runningState || null,
      recentStatus: job.recentStatus || null,
      startTime: job.startTime || null,
      signals: job.signals || null
    }));
}
