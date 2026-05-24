import type { ManagedContainerJob } from '@/features/system-status/types';
import type { JobStatusEntry } from '@/hooks/useJobStatuses';
import { isDomainLayerCoverageDomainVisible } from '@/features/system-status/lib/coverageDomains';
import {
  effectiveJobStatus,
  normalizeJobStatus,
  normalizeAzureJobName,
  resolveRunnableJobName,
  selectLatestJobRun,
  type NormalizedJobStatus
} from '@/features/system-status/lib/SystemStatusHelpers';
import type { DataLayer, JobRun, ResourceSignal } from '@/types/strategy';

export const OPERATIONAL_JOB_CATEGORIES = [
  'backtest',
  'ranking',
  'regime',
  'intraday-monitoring',
  'broker-connectivity',
  'results-reconciliation',
  'symbol-cleanup',
  'other-operational'
] as const;

export type OperationalJobCategory = (typeof OPERATIONAL_JOB_CATEGORIES)[number];
export type JobCategory = 'domain-data' | OperationalJobCategory;
export type OperationalJobControlKind = 'container-app-job' | 'container-app';

export interface OperationalJobTarget {
  name: string;
  label: string;
  category: OperationalJobCategory;
  categoryLabel: string;
  jobType?: string | null;
  runningState?: string | null;
  recentStatus?: string | null;
  startTime?: string | null;
  duration?: number | null;
  recordsProcessed?: number | null;
  triggeredBy?: string | null;
  jobUrl?: string | null;
  signals?: ResourceSignal[] | null;
  controlKind?: OperationalJobControlKind;
}

export const OPERATIONAL_JOB_CATEGORY_LABELS: Record<OperationalJobCategory, string> = {
  backtest: 'Backtests',
  ranking: 'Rankings',
  regime: 'Regime',
  'intraday-monitoring': 'Intraday Monitoring',
  'broker-connectivity': 'Broker Connectivity',
  'results-reconciliation': 'Results Reconciliation',
  'symbol-cleanup': 'Symbol Cleanup',
  'other-operational': 'Other Ops'
};

const CATEGORY_ORDER: Record<OperationalJobCategory, number> = {
  backtest: 0,
  ranking: 1,
  regime: 2,
  'intraday-monitoring': 3,
  'broker-connectivity': 4,
  'results-reconciliation': 5,
  'symbol-cleanup': 6,
  'other-operational': 7
};

const DEFAULT_CONTAINER_APP_JOB_RESOURCE_BASE =
  '/subscriptions/eabd0bb1-8f36-4f27-ad86-8b33e02aaeb9/resourceGroups/AssetAllocationRG/providers/Microsoft.App/jobs';
const DEFAULT_CONTAINER_APP_RESOURCE_BASE =
  '/subscriptions/eabd0bb1-8f36-4f27-ad86-8b33e02aaeb9/resourceGroups/AssetAllocationRG/providers/Microsoft.App/containerApps';

const DEFAULT_RESOURCE_BASE_BY_CONTROL_KIND: Record<OperationalJobControlKind, string> = {
  'container-app-job': DEFAULT_CONTAINER_APP_JOB_RESOURCE_BASE,
  'container-app': DEFAULT_CONTAINER_APP_RESOURCE_BASE
};

export interface ExpectedOperationalJob {
  name: string;
  category: OperationalJobCategory;
  controlKind?: OperationalJobControlKind;
  jobKey?: string;
}

export const BROKER_CONNECTION_MAINTAINER_JOB_NAME =
  'asset-allocation-broker-connection-maintainer';

export const EXPECTED_OPERATIONAL_JOBS = [
  {
    name: 'gold-regime-job',
    category: 'regime',
    jobKey: 'regime'
  },
  {
    name: 'intraday-monitor-job',
    category: 'intraday-monitoring',
    jobKey: 'intraday-monitor'
  },
  {
    name: 'intraday-on-demand-refresh-job',
    category: 'intraday-monitoring'
  },
  {
    name: 'intraday-currency-refresh-job',
    category: 'intraday-monitoring',
    jobKey: 'intraday-currency-refresh'
  },
  {
    name: 'intraday-market-refresh-job',
    category: 'intraday-monitoring',
    jobKey: 'intraday-refresh'
  },
  {
    name: BROKER_CONNECTION_MAINTAINER_JOB_NAME,
    category: 'broker-connectivity',
    controlKind: 'container-app-job'
  },
  {
    name: 'platinum-rankings-job',
    category: 'ranking',
    jobKey: 'rankings'
  },
  {
    name: 'results-reconcile-job',
    category: 'results-reconciliation',
    jobKey: 'results-reconcile'
  },
  {
    name: 'failed-job-recovery-job',
    category: 'other-operational',
    jobKey: 'failed-job-recovery'
  },
  {
    name: 'symbol-cleanup-job',
    category: 'symbol-cleanup',
    jobKey: 'symbol-cleanup'
  }
] as const satisfies readonly ExpectedOperationalJob[];

function normalizeJobKey(value?: string | null): string {
  return (
    normalizeAzureJobName(value) ||
    String(value || '')
      .trim()
      .toLowerCase()
  );
}

const EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY = new Map(
  EXPECTED_OPERATIONAL_JOBS.map((job) => [normalizeJobKey(job.name), job.category])
);
const EXPECTED_OPERATIONAL_JOBS_BY_METADATA_KEY = new Map(
  EXPECTED_OPERATIONAL_JOBS.flatMap((job) => {
    const metadataKey = normalizeJobKey('jobKey' in job ? job.jobKey : undefined);
    return metadataKey ? [[metadataKey, job] as const] : [];
  })
);

function stripExecutionSuffixKey(value: string): string {
  const match = value.match(/^(.*)-\d{6,}$/);
  return match?.[1] || '';
}

function toJobKey(value?: string | null, canonicalBaseKeys?: Set<string>): string {
  const exactKey = normalizeJobKey(value);
  if (!exactKey) {
    return '';
  }

  if (EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY.has(exactKey)) {
    return exactKey;
  }

  const strippedExecutionKey = stripExecutionSuffixKey(exactKey);
  if (
    strippedExecutionKey &&
    (EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY.has(strippedExecutionKey) ||
      canonicalBaseKeys?.has(strippedExecutionKey))
  ) {
    return strippedExecutionKey;
  }

  return exactKey;
}

function canonicalizeExpectedOperationalName(
  value: string,
  expectedJob: ExpectedOperationalJob | null
): string {
  const trimmed = String(value || '').trim();
  if (!trimmed || !expectedJob) {
    return trimmed;
  }

  const expectedKey = normalizeJobKey(expectedJob.name);
  const actualKey = normalizeJobKey(trimmed);
  if (!expectedKey || actualKey === expectedKey) {
    return trimmed;
  }

  return stripExecutionSuffixKey(actualKey) === expectedKey ? expectedJob.name : trimmed;
}

function getExpectedOperationalJob(args: {
  jobName?: string | null;
  jobKey?: string | null;
}): ExpectedOperationalJob | null {
  const nameKey = toJobKey(args.jobName);
  if (nameKey) {
    const nameMatch = EXPECTED_OPERATIONAL_JOBS.find((job) => toJobKey(job.name) === nameKey);
    if (nameMatch) {
      return nameMatch;
    }
  }

  const metadataKey = toJobKey(args.jobKey);
  if (!metadataKey) {
    return null;
  }

  return EXPECTED_OPERATIONAL_JOBS_BY_METADATA_KEY.get(metadataKey) ?? null;
}

export function getExpectedOperationalJobCategory(
  jobName?: string | null
): OperationalJobCategory | null {
  const key = toJobKey(jobName);
  return key ? (EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY.get(key) ?? null) : null;
}

export function isExpectedOperationalJobName(jobName?: string | null): boolean {
  return getExpectedOperationalJobCategory(jobName) !== null;
}

export function isBrokerConnectionMaintainerName(jobName?: string | null): boolean {
  const text = normalizeClassifierText(jobName);
  return text.includes('broker-connection-maintainer');
}

function controlKindFromResourceType(
  resourceType?: string | null
): OperationalJobControlKind | null {
  const normalized = String(resourceType || '')
    .trim()
    .toLowerCase();

  if (normalized === 'microsoft.app/containerapps') {
    return 'container-app';
  }
  if (normalized === 'microsoft.app/jobs') {
    return 'container-app-job';
  }
  return null;
}

function controlKindFromResourceUrl(value?: string | null): OperationalJobControlKind | null {
  const text = String(value || '').trim();
  if (!text) return null;
  if (/\/providers\/Microsoft\.App\/containerApps\//i.test(text)) return 'container-app';
  if (/\/providers\/Microsoft\.App\/jobs\//i.test(text)) return 'container-app-job';
  return null;
}

function resourceSegmentForControlKind(controlKind: OperationalJobControlKind): string {
  return controlKind === 'container-app' ? 'containerApps' : 'jobs';
}

function extractAzureResourceBase(
  value: string | null | undefined,
  controlKind: OperationalJobControlKind
): string {
  const text = String(value || '').trim();
  if (!text) return '';

  const segment = resourceSegmentForControlKind(controlKind);
  const match = text.match(
    new RegExp(
      `^(.*\\/providers\\/Microsoft\\.App\\/${segment})\\/[^/?#]+(?:\\/(?:overview|executions))?(?:[?#].*)?$`,
      'i'
    )
  );
  return match?.[1] || '';
}

function buildOperationalResourceBases(
  managedContainerJobs: ManagedContainerJob[],
  operationalJobUrlsByKey: Map<string, string>
): Map<OperationalJobControlKind, string> {
  const bases = new Map<OperationalJobControlKind, string>();
  const remember = (controlKind: OperationalJobControlKind | null, value?: string | null) => {
    if (!controlKind || bases.has(controlKind)) return;
    const base = extractAzureResourceBase(value, controlKind);
    if (base) {
      bases.set(controlKind, base);
    }
  };

  for (const url of operationalJobUrlsByKey.values()) {
    remember('container-app-job', url);
  }

  for (const resource of managedContainerJobs) {
    const controlKind =
      controlKindFromResourceType(resource.resourceType) ||
      controlKindFromResourceUrl(resource.azureId);
    remember(controlKind, resource.azureId);
  }

  return bases;
}

function buildOperationalResourceUrl(
  name: string | null | undefined,
  controlKind: OperationalJobControlKind,
  resourceBases: Map<OperationalJobControlKind, string>
): string | null {
  const resourceName = String(name || '').trim();
  if (!resourceName) return null;

  const resourceBase =
    resourceBases.get(controlKind) || DEFAULT_RESOURCE_BASE_BY_CONTROL_KIND[controlKind];
  const trimmedBase = resourceBase.replace(/\/+$/g, '');
  if (!trimmedBase) return null;

  return `${trimmedBase}/${encodeURIComponent(resourceName)}`;
}

function resolveOperationalJobUrl({
  explicitUrl,
  name,
  controlKind,
  resourceBases
}: {
  explicitUrl?: string | null;
  name: string;
  controlKind: OperationalJobControlKind;
  resourceBases: Map<OperationalJobControlKind, string>;
}): string | null {
  const explicit = String(explicitUrl || '').trim();
  return explicit || buildOperationalResourceUrl(name, controlKind, resourceBases);
}

function normalizeClassifierText(value?: string | null): string {
  return toJobKey(value).replace(/[^a-z0-9]+/g, '-');
}

function hasJobType(jobType: string | null | undefined, expected: string): boolean {
  return (
    String(jobType || '')
      .trim()
      .toLowerCase() === expected
  );
}

export function buildDomainJobKeySet(dataLayers: DataLayer[] = []): Set<string> {
  const keys = new Set<string>();

  for (const layer of dataLayers) {
    for (const domain of layer.domains || []) {
      if (!isDomainLayerCoverageDomainVisible(domain?.name)) continue;
      const jobName = resolveRunnableJobName({
        jobName: domain.jobName,
        jobUrl: domain.jobUrl
      });
      const key = toJobKey(jobName);
      if (EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY.has(key)) continue;
      if (key) {
        keys.add(key);
      }
    }
  }

  return keys;
}

export function classifyJobCategory(input: {
  jobName?: string | null;
  jobType?: string | null;
  domainJobKeys?: Set<string>;
}): JobCategory {
  const key = toJobKey(input.jobName);
  const expectedCategory = EXPECTED_OPERATIONAL_JOB_CATEGORIES_BY_KEY.get(key);
  if (expectedCategory) {
    return expectedCategory;
  }

  const text = normalizeClassifierText(input.jobName);

  if (isBrokerConnectionMaintainerName(text)) {
    return 'broker-connectivity';
  }

  if (key && input.domainJobKeys?.has(key)) {
    return 'domain-data';
  }

  if (hasJobType(input.jobType, 'backtest')) {
    return 'backtest';
  }

  if (/(^|-)backtests?(-|$)/.test(text) || text.includes('strategy-backtest')) {
    return 'backtest';
  }

  if (/(^|-)rankings?(-|$)/.test(text) || text.includes('ranking') || text.includes('materializ')) {
    return 'ranking';
  }

  if (/(^|-)regimes?(-|$)/.test(text) || text.includes('regime-model')) {
    return 'regime';
  }

  if (/(^|-)intraday(-|$)/.test(text) || text.includes('market-refresh')) {
    return 'intraday-monitoring';
  }

  if (text.includes('results-reconcile') || text.includes('reconciliation')) {
    return 'results-reconciliation';
  }

  if (text.includes('symbol-cleanup') || (text.includes('symbol') && text.includes('cleanup'))) {
    return 'symbol-cleanup';
  }

  return 'other-operational';
}

function buildOperationalJobUrlIndex(
  dataLayers: DataLayer[] = [],
  domainJobKeys: Set<string>
): Map<string, string> {
  const urls = new Map<string, string>();

  for (const layer of dataLayers) {
    for (const domain of layer.domains || []) {
      const jobName = resolveRunnableJobName({
        jobName: domain.jobName,
        jobUrl: domain.jobUrl
      });
      const key = toJobKey(jobName);
      const jobUrl = String(domain.jobUrl || '').trim();
      if (!key || !jobUrl || urls.has(key)) continue;

      const category = classifyJobCategory({
        jobName,
        domainJobKeys
      });
      if (category === 'domain-data') continue;

      urls.set(key, jobUrl);
    }
  }

  return urls;
}

function buildOperationalCanonicalBaseKeys(
  managedContainerJobs: ManagedContainerJob[],
  operationalJobUrlsByKey: Map<string, string>
): Set<string> {
  const keys = new Set<string>(EXPECTED_OPERATIONAL_JOBS.map((job) => normalizeJobKey(job.name)));

  for (const key of operationalJobUrlsByKey.keys()) {
    if (key) keys.add(key);
  }

  for (const resource of managedContainerJobs) {
    const nameKey = normalizeJobKey(resource.name);
    if (nameKey) keys.add(nameKey);
  }

  return keys;
}

function resolveOperationalRunKey(run: JobRun, canonicalBaseKeys: Set<string>): string {
  const expectedJob = getExpectedOperationalJob({
    jobName: run.jobName,
    jobKey: run.jobKey
  });
  if (expectedJob) {
    return normalizeJobKey(expectedJob.name);
  }

  return toJobKey(run.jobName, canonicalBaseKeys);
}

function buildOperationalLatestJobRunIndex(
  recentJobs: JobRun[],
  canonicalBaseKeys: Set<string>
): Map<string, JobRun> {
  const index = new Map<string, JobRun>();

  for (const job of recentJobs) {
    const key = resolveOperationalRunKey(job, canonicalBaseKeys);
    if (!key) continue;

    const existing = index.get(key);
    const selected = selectLatestJobRun(existing ? [existing, job] : [job]);
    if (selected) {
      index.set(key, selected);
    }
  }

  return index;
}

function applyRunFields(target: OperationalJobTarget, run?: JobRun | null): OperationalJobTarget {
  if (!run) {
    return target;
  }

  return {
    ...target,
    jobType: run.jobType || target.jobType || null,
    recentStatus: run.status || target.recentStatus || null,
    startTime: run.startTime || target.startTime || null,
    duration: run.duration ?? target.duration ?? null,
    recordsProcessed: run.recordsProcessed ?? target.recordsProcessed ?? null,
    triggeredBy: run.triggeredBy || target.triggeredBy || null
  };
}

const TERMINAL_JOB_STATUSES = new Set<NormalizedJobStatus>([
  'success',
  'warning',
  'failed',
  'stopped'
]);

function terminalJobStatus(value?: string | null): NormalizedJobStatus | null {
  if (!String(value || '').trim()) {
    return null;
  }

  const normalized = normalizeJobStatus(value);
  return TERMINAL_JOB_STATUSES.has(normalized) ? normalized : null;
}

function resolveRecentStatus(run?: JobRun | null, fallbackStatus?: string | null): string | null {
  return terminalJobStatus(run?.statusCode) || run?.status || fallbackStatus || null;
}

export function effectiveOperationalJobStatus(job: {
  controlKind?: OperationalJobControlKind;
  recentStatus?: string | null;
  runningState?: string | null;
}): NormalizedJobStatus {
  if (job.controlKind === 'container-app') {
    return effectiveJobStatus(job.recentStatus, job.runningState);
  }

  const hasRecentStatus = Boolean(String(job.recentStatus || '').trim());
  if (hasRecentStatus) {
    const normalizedRecentStatus = normalizeJobStatus(job.recentStatus);
    if (normalizedRecentStatus !== 'pending') {
      return normalizedRecentStatus;
    }
  }

  return effectiveJobStatus(job.recentStatus, job.runningState);
}

function buildLabel(name: string, category: OperationalJobCategory, run?: JobRun | null): string {
  const source = run?.jobType ? String(run.jobType).replaceAll('-', ' ') : null;
  return source ? `${OPERATIONAL_JOB_CATEGORY_LABELS[category]} / ${source} / ${name}` : name;
}

function statusRank(job: OperationalJobTarget): number {
  const status = effectiveOperationalJobStatus(job);
  if (status === 'running') return 0;
  if (status === 'failed') return 1;
  if (status === 'warning') return 2;
  if (status === 'stopped') return 3;
  if (status === 'pending') return 4;
  return 5;
}

function timestampRank(value?: string | null): number {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

function buildConfiguredJobTarget(
  job: ExpectedOperationalJob,
  jobUrl: string | null | undefined,
  resourceBases: Map<OperationalJobControlKind, string>
): OperationalJobTarget {
  const controlKind = job.controlKind || 'container-app-job';
  return {
    name: job.name,
    label: job.name,
    category: job.category,
    categoryLabel: OPERATIONAL_JOB_CATEGORY_LABELS[job.category],
    jobType: null,
    runningState: null,
    recentStatus: null,
    startTime: null,
    duration: null,
    recordsProcessed: null,
    triggeredBy: null,
    jobUrl: resolveOperationalJobUrl({
      explicitUrl: jobUrl,
      name: job.name,
      controlKind,
      resourceBases
    }),
    signals: null,
    controlKind
  };
}

export function sortOperationalJobs(jobs: OperationalJobTarget[]): OperationalJobTarget[] {
  return [...jobs].sort((left, right) => {
    const statusDiff = statusRank(left) - statusRank(right);
    if (statusDiff !== 0) return statusDiff;

    const timeDiff = timestampRank(right.startTime) - timestampRank(left.startTime);
    if (timeDiff !== 0) return timeDiff;

    const categoryDiff = CATEGORY_ORDER[left.category] - CATEGORY_ORDER[right.category];
    if (categoryDiff !== 0) return categoryDiff;

    return left.name.localeCompare(right.name, undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  });
}

export function buildOperationalJobTargets({
  dataLayers = [],
  recentJobs = [],
  managedContainerJobs = [],
  jobStates = {},
  jobStatusesByKey
}: {
  dataLayers?: DataLayer[];
  recentJobs?: JobRun[];
  managedContainerJobs?: ManagedContainerJob[];
  jobStates?: Record<string, string>;
  jobStatusesByKey?: Map<string, JobStatusEntry>;
}): OperationalJobTarget[] {
  const domainJobKeys = buildDomainJobKeySet(dataLayers);
  const operationalJobUrlsByKey = buildOperationalJobUrlIndex(dataLayers, domainJobKeys);
  const operationalResourceBases = buildOperationalResourceBases(
    managedContainerJobs,
    operationalJobUrlsByKey
  );
  const canonicalBaseKeys = buildOperationalCanonicalBaseKeys(
    managedContainerJobs,
    operationalJobUrlsByKey
  );
  const runByKey =
    jobStatusesByKey ??
    new Map(
      Array.from(buildOperationalLatestJobRunIndex(recentJobs, canonicalBaseKeys)).map(
        ([key, run]) => [
          key,
          {
            latestRun: run,
            runningState: jobStates[key] || null,
            status: effectiveJobStatus(run.status, jobStates[key])
          } as JobStatusEntry
        ]
      )
    );
  const targets = new Map<string, OperationalJobTarget>();

  for (const job of EXPECTED_OPERATIONAL_JOBS) {
    const key = toJobKey(job.name);
    if (key) {
      targets.set(
        key,
        buildConfiguredJobTarget(job, operationalJobUrlsByKey.get(key), operationalResourceBases)
      );
    }
  }

  for (const resource of managedContainerJobs) {
    const name = String(resource.name || '').trim();
    const expectedJob = getExpectedOperationalJob({
      jobName: name,
      jobKey: resource.jobKey
    });
    const displayName = canonicalizeExpectedOperationalName(name, expectedJob);
    const key = toJobKey(expectedJob?.name || name);
    if (!name || !key) continue;

    const statusEntry = runByKey.get(key) ?? null;
    const run = statusEntry?.latestRun ?? null;
    const category =
      expectedJob?.category ??
      classifyJobCategory({
        jobName: name,
        jobType: run?.jobType,
        domainJobKeys
      });
    if (category === 'domain-data') continue;
    const existing = targets.get(key);
    const controlKind =
      controlKindFromResourceType(resource.resourceType) ||
      existing?.controlKind ||
      'container-app-job';

    targets.set(key, {
      name: displayName,
      label: buildLabel(displayName, category, run),
      category,
      categoryLabel: OPERATIONAL_JOB_CATEGORY_LABELS[category],
      jobType: run?.jobType ?? null,
      runningState: statusEntry?.runningState || jobStates[key] || resource.runningState || null,
      recentStatus: resolveRecentStatus(run, existing?.recentStatus),
      startTime: run?.startTime || resource.lastModifiedAt || null,
      duration: run?.duration ?? null,
      recordsProcessed: run?.recordsProcessed ?? null,
      triggeredBy: run?.triggeredBy ?? null,
      jobUrl:
        resolveOperationalJobUrl({
          explicitUrl: resource.azureId || operationalJobUrlsByKey.get(key),
          name: displayName,
          controlKind,
          resourceBases: operationalResourceBases
        }) ||
        existing?.jobUrl ||
        null,
      signals: resource.signals || null,
      controlKind
    });
  }

  for (const [key, statusEntry] of runByKey.entries()) {
    const run = statusEntry.latestRun;
    if (!run) continue;
    const name = String(run.jobName || '').trim();
    const expectedJob = getExpectedOperationalJob({
      jobName: name,
      jobKey: run.jobKey
    });
    const displayName = canonicalizeExpectedOperationalName(name, expectedJob);
    const targetKey = toJobKey(expectedJob?.name || key);
    if (!name || !targetKey) continue;

    const category =
      expectedJob?.category ??
      classifyJobCategory({
        jobName: name,
        jobType: run.jobType,
        domainJobKeys
      });
    if (category === 'domain-data') continue;

    const existing = targets.get(targetKey);
    if (existing) {
      targets.set(targetKey, {
        ...applyRunFields(existing, run),
        label: buildLabel(existing.name, category, run),
        category,
        categoryLabel: OPERATIONAL_JOB_CATEGORY_LABELS[category],
        runningState:
          statusEntry.runningState || jobStates[targetKey] || existing.runningState || null,
        recentStatus: resolveRecentStatus(run, existing.recentStatus),
        jobUrl:
          existing.jobUrl ||
          resolveOperationalJobUrl({
            explicitUrl: operationalJobUrlsByKey.get(key),
            name: existing.name,
            controlKind:
              existing.controlKind ||
              'container-app-job',
            resourceBases: operationalResourceBases
          }),
        controlKind:
          existing.controlKind ||
          'container-app-job'
      });
      continue;
    }

    targets.set(targetKey, {
      name: displayName,
      label: buildLabel(displayName, category, run),
      category,
      categoryLabel: OPERATIONAL_JOB_CATEGORY_LABELS[category],
      jobType: run.jobType || null,
      runningState: statusEntry.runningState || jobStates[targetKey] || null,
      recentStatus: resolveRecentStatus(run),
      startTime: run.startTime || null,
      duration: run.duration ?? null,
      recordsProcessed: run.recordsProcessed ?? null,
      triggeredBy: run.triggeredBy || null,
      jobUrl: resolveOperationalJobUrl({
        explicitUrl: operationalJobUrlsByKey.get(key),
        name: displayName,
        controlKind: 'container-app-job',
        resourceBases: operationalResourceBases
      }),
      signals: null,
      controlKind: 'container-app-job'
    });
  }

  return sortOperationalJobs(Array.from(targets.values()));
}
