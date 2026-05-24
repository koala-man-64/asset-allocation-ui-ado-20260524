import type {
  DataDomain,
  DataLayer,
  DomainMetadata,
  JobRun,
  ResourceSignal
} from '@/types/strategy';
import { normalizeDomainKey } from '@/features/system-status/components/SystemPurgeControls';
import { normalizeLayerKey } from '@/features/system-status/components/SystemPurgeControls';
import {
  DOMAIN_OPTIONS_BY_LAYER,
  normalizeExplorerDomainQuery
} from '@/features/data-explorer/lib/dataExplorer';
import {
  effectiveJobStatus,
  formatDuration,
  formatSchedule,
  formatTimeAgo,
  getStatusConfig,
  getAzureJobExecutionsUrl,
  getAzureJobPortalUrl,
  hasActiveJobRunningState,
  normalizeAzureJobName,
  normalizeAzurePortalUrl,
  resolveRunnableJobName,
  isSuspendedJobRunningState,
  toJobStatusLabel
} from '@/features/system-status/lib/SystemStatusHelpers';
import { formatMetadataTimestamp } from '@/features/system-status/lib/systemStatusClock';
import { getCoverageJobHelpText } from '@/features/system-status/lib/jobHelpText';
import {
  CPU_USAGE_PERCENT_SIGNAL_NAMES,
  CPU_USAGE_RAW_SIGNAL_NAMES,
  MEMORY_USAGE_PERCENT_SIGNAL_NAMES,
  MEMORY_USAGE_RAW_SIGNAL_NAMES,
  findSignal,
  normalizeSignalName as normalizeResourceSignalName
} from '@/features/system-status/lib/resourceSignals';
import type { ManagedContainerJob } from '@/features/system-status/types';

export const LAYER_ORDER = ['bronze', 'silver', 'gold', 'platinum'] as const;
export type LayerKey = (typeof LAYER_ORDER)[number];
export const CHECKPOINT_RESET_LAYERS = new Set<LayerKey>(['silver', 'gold']);
export const DOMAIN_COLUMN_WIDTH_PX = 280;
export const PURGE_POLL_INTERVAL_MS = 1000;
export const PURGE_POLL_TIMEOUT_MS = 5 * 60_000;
export const STALE_METADATA_AUTO_REFRESH_MS = 5 * 60_000;
export const METADATA_TIMESTAMP_SKEW_MS = 60_000;

export {
  CPU_USAGE_PERCENT_SIGNAL_NAMES,
  CPU_USAGE_RAW_SIGNAL_NAMES,
  MEMORY_USAGE_PERCENT_SIGNAL_NAMES,
  MEMORY_USAGE_RAW_SIGNAL_NAMES
} from '@/features/system-status/lib/resourceSignals';

export type LayerVisualConfig = {
  accent: string;
  softBg: string;
  strongBg: string;
  chipBg: string;
  cellBg: string;
  border: string;
  mutedText: string;
};

export type LayerColumn = {
  key: LayerKey;
  label: string;
};

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

export const FINANCE_SUBFOLDER_ITEMS = [
  { key: 'balance_sheet', label: 'Balance Sheet' },
  { key: 'income_statement', label: 'Income Statement' },
  { key: 'cash_flow', label: 'Cash Flow' },
  { key: 'valuation', label: 'Valuation' }
] as const;

export const ROW_PRIMARY_METADATA_DOMAINS = new Set(['economic-catalyst', 'quiver', 'quiver-data']);

export function buildDataExplorerLink(layerKey: LayerKey, domainKey: string): string | null {
  const normalizedDomain = normalizeExplorerDomainQuery(normalizeDomainKey(domainKey));
  const supportsDomain = (DOMAIN_OPTIONS_BY_LAYER[layerKey] || []).some(
    (option) => option.value === normalizedDomain
  );
  if (!supportsDomain) {
    return null;
  }
  const params = new URLSearchParams({
    layer: layerKey,
    domain: normalizedDomain
  });
  return `/data-explorer?${params.toString()}`;
}

export const LAYER_VISUALS: Record<LayerKey, LayerVisualConfig> = {
  bronze: {
    accent: '#ffbf86',
    softBg: 'rgba(255, 184, 108, 0.1)',
    strongBg: 'rgba(74, 46, 31, 0.72)',
    chipBg: 'rgba(24, 18, 16, 0.78)',
    cellBg: 'rgba(17, 18, 28, 0.98)',
    border: 'rgba(255, 184, 108, 0.5)',
    mutedText: '#ffd9b3'
  },
  silver: {
    accent: '#dbe7ff',
    softBg: 'rgba(142, 166, 214, 0.12)',
    strongBg: 'rgba(55, 68, 96, 0.72)',
    chipBg: 'rgba(11, 18, 35, 0.82)',
    cellBg: 'rgba(15, 21, 36, 0.98)',
    border: 'rgba(219, 231, 255, 0.42)',
    mutedText: '#e4ecff'
  },
  gold: {
    accent: '#ffe46e',
    softBg: 'rgba(242, 211, 79, 0.1)',
    strongBg: 'rgba(68, 60, 25, 0.72)',
    chipBg: 'rgba(23, 21, 12, 0.8)',
    cellBg: 'rgba(18, 20, 23, 0.98)',
    border: 'rgba(242, 211, 79, 0.5)',
    mutedText: '#fff0a6'
  },
  platinum: {
    accent: '#18d4ff',
    softBg: 'rgba(24, 212, 255, 0.1)',
    strongBg: 'rgba(18, 79, 98, 0.72)',
    chipBg: 'rgba(7, 22, 32, 0.82)',
    cellBg: 'rgba(11, 22, 32, 0.98)',
    border: 'rgba(24, 212, 255, 0.55)',
    mutedText: '#9eeeff'
  }
};

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function getPurgeDeletedCount(result: unknown): number {
  if (typeof result !== 'object' || result === null) {
    return 0;
  }
  const totalDeleted = (result as { totalDeleted?: unknown }).totalDeleted;
  return typeof totalDeleted === 'number' && Number.isFinite(totalDeleted) ? totalDeleted : 0;
}

export function toLayerKey(value: string): LayerKey | null {
  const normalized = normalizeLayerKey(value);
  if (!LAYER_ORDER.includes(normalized as LayerKey)) return null;
  return normalized as LayerKey;
}

export function getLayerVisual(layerKey: LayerKey): LayerVisualConfig {
  return LAYER_VISUALS[layerKey];
}

export function hasFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function parseTimestampMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function isStaleDataStatus(status: string | null | undefined): boolean {
  const normalized = String(status || '')
    .trim()
    .toLowerCase();
  return normalized === 'stale' || normalized === 'warning' || normalized === 'degraded';
}

export function shouldAutoRefreshCellMetadata({
  metadata,
  domainConfig,
  snapshotUpdatedAt,
  nowMs
}: {
  metadata?: DomainMetadata | null;
  domainConfig?: DataDomain | null;
  snapshotUpdatedAt?: string | null;
  nowMs: number;
}): boolean {
  if (!metadata) {
    return true;
  }

  const metadataTimestamp =
    parseTimestampMs(metadata.cachedAt) ??
    parseTimestampMs(metadata.computedAt) ??
    parseTimestampMs(snapshotUpdatedAt);
  const domainUpdatedAt = parseTimestampMs(domainConfig?.lastUpdated);

  if (
    domainUpdatedAt !== null &&
    (metadataTimestamp === null || metadataTimestamp + METADATA_TIMESTAMP_SKEW_MS < domainUpdatedAt)
  ) {
    return true;
  }

  return (
    isStaleDataStatus(domainConfig?.status) &&
    (metadataTimestamp === null || nowMs - metadataTimestamp >= STALE_METADATA_AUTO_REFRESH_MS)
  );
}

export function makeCellKey(layerKey: LayerKey, domainKey: string): string {
  return `${layerKey}:${domainKey}`;
}

export function makeSnapshotKey(layerKey: LayerKey, domainKey: string): string {
  return `${layerKey}/${domainKey}`;
}

export type JobRuntimeSummary = {
  latestDurationSeconds: number;
  latestStartTime?: string;
};

export function formatInt(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'N/A';
  return numberFormatter.format(value);
}

export function formatSymbolCount(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'N/A';
  return `${numberFormatter.format(value)} symbols`;
}

export function formatRowCount(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'rows n/a';
  return `${numberFormatter.format(value)} ${value === 1 ? 'row' : 'rows'}`;
}

export function formatFileCount(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'files n/a';
  return `${numberFormatter.format(value)} ${value === 1 ? 'file' : 'files'}`;
}

export function formatPrimaryMetadataCount(metadata?: DomainMetadata | null): {
  text: string;
  title?: string;
} {
  if (!metadata) {
    return { text: 'N/A' };
  }
  const domainKey = normalizeDomainKey(metadata.domain);
  const prefersRows = ROW_PRIMARY_METADATA_DOMAINS.has(domainKey);
  if (prefersRows && hasFiniteNumber(metadata.totalRows)) {
    return {
      text: formatRowCount(metadata.totalRows),
      title: 'Total rows'
    };
  }
  if (prefersRows && hasFiniteNumber(metadata.fileCount)) {
    return {
      text: formatFileCount(metadata.fileCount),
      title: 'Storage files'
    };
  }
  if (hasFiniteNumber(metadata.symbolCount)) {
    return {
      text: formatSymbolCount(metadata.symbolCount),
      title: 'Distinct symbols'
    };
  }
  if (hasFiniteNumber(metadata.totalRows)) {
    return {
      text: formatRowCount(metadata.totalRows),
      title: 'Total rows'
    };
  }
  if (hasFiniteNumber(metadata.fileCount)) {
    return {
      text: formatFileCount(metadata.fileCount),
      title: 'Storage files'
    };
  }
  return { text: 'N/A' };
}

export function resolveColumnCount(metadata?: DomainMetadata | null): number | null {
  if (!metadata) return null;
  if (hasFiniteNumber(metadata.columnCount)) return metadata.columnCount;
  if (Array.isArray(metadata.columns)) return metadata.columns.length;
  return null;
}

export function formatColumnCount(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'cols n/a';
  return `${numberFormatter.format(value)} cols`;
}

export function buildJobRuntimeSummaryIndex(
  recentJobs: JobRun[] = []
): Map<string, JobRuntimeSummary> {
  const latestByJob = new Map<
    string,
    JobRuntimeSummary & {
      latestStartMs: number;
    }
  >();

  for (const job of recentJobs) {
    const jobKey = normalizeAzureJobName(job?.jobName);
    const duration = job?.duration;
    if (!jobKey || !hasFiniteNumber(duration) || duration < 0) {
      continue;
    }

    const startTime = typeof job?.startTime === 'string' ? job.startTime : '';
    const parsedStartMs = Date.parse(startTime);
    const latestStartMs = Number.isFinite(parsedStartMs) ? parsedStartMs : Number.NEGATIVE_INFINITY;
    const current = latestByJob.get(jobKey);
    if (current && current.latestStartMs >= latestStartMs) {
      continue;
    }
    latestByJob.set(jobKey, {
      latestDurationSeconds: duration,
      latestStartTime: startTime || undefined,
      latestStartMs
    });
  }

  const summary = new Map<string, JobRuntimeSummary>();
  for (const [jobKey, current] of latestByJob) {
    summary.set(jobKey, {
      latestDurationSeconds: current.latestDurationSeconds,
      latestStartTime: current.latestStartTime
    });
  }

  return summary;
}

export function mergeRecentJobsForActiveRefresh(
  current: JobRun[] = [],
  previous: JobRun[] = []
): JobRun[] {
  if (current.length === 0) {
    return previous;
  }

  const currentJobKeys = new Set(
    current.map((job) => normalizeAzureJobName(job?.jobName)).filter(Boolean)
  );
  if (currentJobKeys.size === 0) {
    return previous;
  }

  return [
    ...current,
    ...previous.filter((job) => {
      const key = normalizeAzureJobName(job?.jobName);
      return key && !currentJobKeys.has(key);
    })
  ];
}

export function formatStorageBytes(value: number | null | undefined): string {
  if (!hasFiniteNumber(value)) return 'size n/a';
  if (value === 0) return '0 B';
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB', 'PB'] as const;
  let size = value / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export function normalizeSignalName(value?: string | null): string {
  return normalizeResourceSignalName(value);
}

export function formatMetricPercent(value: number): string {
  return (
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: value >= 10 ? 0 : 1
    }).format(value) + '%'
  );
}

export function formatMetricNumber(value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits
  }).format(value);
}

export function formatBinaryBytes(value: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const sign = value < 0 ? -1 : 1;
  let scaled = Math.abs(value);
  let unitIndex = 0;

  while (scaled >= 1024 && unitIndex < units.length - 1) {
    scaled /= 1024;
    unitIndex += 1;
  }

  const maximumFractionDigits = scaled >= 100 || unitIndex === 0 ? 0 : scaled >= 10 ? 1 : 2;
  return `${formatMetricNumber(sign * scaled, maximumFractionDigits)} ${units[unitIndex]}`;
}

export function formatCpuCoresFromNanocores(value: number): string {
  const cores = value / 1_000_000_000;
  const maximumFractionDigits = cores >= 10 ? 1 : cores >= 1 ? 2 : 3;
  return `${formatMetricNumber(cores, maximumFractionDigits)} cores`;
}

export function formatUsageSignal(
  signal: ResourceSignal | null | undefined,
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

export function findPreferredSignal(
  signals: ResourceSignal[] | null | undefined,
  preferredNames: readonly string[]
): ResourceSignal | null {
  return findSignal(signals, preferredNames);
}

export type RunningUsageDisplay = {
  cpuDisplay: string;
  memoryDisplay: string;
  compactText: string | null;
};

export function buildRunningUsageDisplay(
  signals: ResourceSignal[] | null | undefined
): RunningUsageDisplay | null {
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

export function formatDateRangeBoundary(value: string | null | undefined): string {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toISOString().slice(0, 10);
}

export function formatMetadataDateRange(metadata?: DomainMetadata | null): string | null {
  const min = metadata?.dateRange?.min;
  const max = metadata?.dateRange?.max;
  if (!min && !max) return null;

  const formattedMin = formatDateRangeBoundary(min);
  const formattedMax = formatDateRangeBoundary(max);
  if (min && max && formattedMin === formattedMax) {
    return formattedMin;
  }
  return `${formattedMin} → ${formattedMax}`;
}

export function describeMetadataDateRange(metadata?: DomainMetadata | null): string | null {
  const fragments = [
    metadata?.dateRange?.column ? `column=${metadata.dateRange.column}` : null,
    metadata?.dateRange?.source ? `source=${metadata.dateRange.source}` : null
  ].filter((fragment): fragment is string => Boolean(fragment));

  return fragments.length > 0 ? fragments.join(' • ') : null;
}

export function compareSymbols(
  current: DomainMetadata,
  previous: DomainMetadata
): {
  text: string;
  className: string;
} {
  if (!hasFiniteNumber(current.symbolCount) || !hasFiniteNumber(previous.symbolCount)) {
    return { text: 'symbols n/a', className: 'text-mcm-walnut/70' };
  }

  const delta = current.symbolCount - previous.symbolCount;
  if (delta === 0) {
    return { text: 'symbols match', className: 'text-mcm-teal' };
  }

  const prefix = delta > 0 ? '+' : '';
  return {
    text: `${prefix}${numberFormatter.format(delta)} symbols`,
    className: delta > 0 ? 'text-mcm-olive' : 'text-destructive'
  };
}

export function summarizeBlacklistCount(metadata: DomainMetadata): {
  text: string;
  className: string;
} {
  if (!hasFiniteNumber(metadata.blacklistedSymbolCount)) {
    return { text: 'blacklist n/a', className: 'text-mcm-walnut/70' };
  }
  if (metadata.blacklistedSymbolCount === 0) {
    return { text: '0 blacklisted', className: 'text-mcm-teal' };
  }
  return {
    text: `${numberFormatter.format(metadata.blacklistedSymbolCount)} blacklisted`,
    className: 'text-mcm-walnut/85'
  };
}

export function summarizeRetrySymbols(run?: JobRun | null): {
  text: string;
  title?: string;
} | null {
  const metadata = run?.metadata;
  if (!metadata) return null;

  const previewSymbols = Array.isArray(metadata.retrySymbols)
    ? metadata.retrySymbols
        .map((value) => String(value || '').trim())
        .filter((value): value is string => Boolean(value))
    : [];
  const totalCount = hasFiniteNumber(metadata.retrySymbolCount)
    ? metadata.retrySymbolCount
    : previewSymbols.length;
  if (totalCount <= 0 && previewSymbols.length === 0) {
    return null;
  }

  const preview = previewSymbols.join(', ');
  const isTruncated = Boolean(metadata.retrySymbolsTruncated);
  const hiddenCount = Math.max(totalCount - previewSymbols.length, 0);

  if (preview && hiddenCount === 0 && !isTruncated) {
    return {
      text: preview,
      title: preview
    };
  }

  const fragments = [`${numberFormatter.format(totalCount)} total`];
  if (preview) {
    fragments.push(preview);
  }
  if (hiddenCount > 0) {
    fragments.push(`+${numberFormatter.format(hiddenCount)} more`);
  }

  const titleFragments = [preview || null, isTruncated ? 'job log preview truncated' : null].filter(
    (value): value is string => Boolean(value)
  );

  return {
    text: fragments.join(' â€¢ '),
    title: titleFragments.join(' â€¢ ') || undefined
  };
}

export function toDataStatusLabel(statusKey: string): string {
  const key = String(statusKey || '')
    .trim()
    .toLowerCase();
  if (key === 'healthy' || key === 'success') return 'OK';
  if (key === 'stale' || key === 'warning' || key === 'degraded') return 'STALE';
  if (key === 'error' || key === 'failed' || key === 'critical') return 'ERR';
  if (key === 'pending') return 'PENDING';
  return key.toUpperCase();
}

// ----------------------------------------------------------------------------
// View-model assembly
// ----------------------------------------------------------------------------

export type LayerAggregateCounts = {
  ok: number;
  warn: number;
  fail: number;
};

export type DomainRowCoverage = {
  /** Layers where this domain is configured and the data status is healthy. */
  healthy: number;
  /** Layers where this domain is configured at all (denominator). */
  configured: number;
  /** Total layers in the comparison (4 for bronze/silver/gold/platinum). */
  total: number;
  /**
   * Healthy / configured as 0-100. `null` when nothing is configured, so the
   * UI can distinguish "no layers configured" from "0% healthy".
   */
  percent: number | null;
};

const HEALTHY_DATA_STATUS_KEYS = new Set(['healthy', 'success', 'ok']);

/**
 * Roll a single domain row's per-layer cells into a Coverage % summary
 * (healthy layers / configured layers). Used by the row header chip and by
 * the panel-wide Coverage Matrix strip.
 *
 * `cells` may include unconfigured entries (rendered as dashes in the UI) —
 * those are excluded from both numerator and denominator so the percentage
 * reflects only the layers that are actually expected to carry data.
 */
export function computeDomainRowCoverage(
  cells: ReadonlyArray<Pick<CoverageCellViewModel, 'isConfigured' | 'dataStatusKey'>>
): DomainRowCoverage {
  let healthy = 0;
  let configured = 0;
  for (const cell of cells) {
    if (!cell?.isConfigured) continue;
    configured += 1;
    if (HEALTHY_DATA_STATUS_KEYS.has(String(cell.dataStatusKey || '').toLowerCase())) {
      healthy += 1;
    }
  }
  const total = cells.length;
  const percent = configured === 0 ? null : Math.round((healthy / configured) * 100);
  return { healthy, configured, total, percent };
}

export type CoverageCellViewModel = ReturnType<typeof buildCoverageCellViewModel>;

export type LayerTriggerGroup = {
  layerLabel: string;
  jobNames: string[];
};

export function buildLayerView(dataLayers: DataLayer[]): Map<LayerKey, DataLayer> {
  const index = new Map<LayerKey, DataLayer>();
  for (const layer of dataLayers || []) {
    const key = toLayerKey(String(layer?.name || ''));
    if (!key || index.has(key)) continue;
    index.set(key, layer);
  }
  return index;
}

export function buildManagedJobIndex(
  managedContainerJobs: ManagedContainerJob[]
): Map<string, ManagedContainerJob> {
  const index = new Map<string, ManagedContainerJob>();
  for (const job of managedContainerJobs) {
    const key = normalizeAzureJobName(String(job?.name || ''));
    if (!key || index.has(key)) continue;
    index.set(key, job);
  }
  return index;
}

export type CoverageCellInput = {
  layerColumn: LayerColumn;
  layerIndex: number;
  rowKey: string;
  rowLabel: string;
  isConfigured: boolean;
  metadata: DomainMetadata | undefined;
  error: string | undefined;
  isPending: boolean;
  isCellRefreshing: boolean;
  isResettingThisCell: boolean;
  isResettingThisCheckpointCell: boolean;
  isClearingThisLock: boolean;
  domainConfig: DataDomain | undefined;
  run: JobRun | null | undefined;
  runtimeSummary: JobRuntimeSummary | null | undefined;
  managedJob: ManagedContainerJob | null | undefined;
  jobName: string;
  jobKey: string;
  jobStatusKey: string;
  jobStatusCode: string | null;
  jobLabel: string;
  hasLiveJobState: boolean;
  runningState: string | undefined;
  isControlling: boolean;
  isTriggeringThisJob: boolean;
  isJobControlBlocked: boolean;
  isPurgingThisTarget: boolean;
  layersByKey: Map<LayerKey, DataLayer>;
  previousMetadata: DomainMetadata | null;
  previousLabel: string;
};

/**
 * Pure builder for a single layer/domain cell view-model. All inputs are plain
 * values; no React hooks or closure-captured state are touched here so this
 * function can be unit-tested and reused.
 */
export function buildCoverageCellViewModel(input: CoverageCellInput) {
  const {
    layerColumn,
    layerIndex,
    rowKey,
    rowLabel,
    isConfigured,
    metadata,
    error,
    isPending,
    isCellRefreshing,
    isResettingThisCell,
    isResettingThisCheckpointCell,
    isClearingThisLock,
    domainConfig,
    run,
    runtimeSummary,
    managedJob,
    jobName,
    jobStatusKey,
    jobStatusCode,
    jobLabel,
    isControlling,
    isTriggeringThisJob,
    isJobControlBlocked,
    isPurgingThisTarget,
    layersByKey,
    previousMetadata,
    previousLabel,
    runningState
  } = input;

  const isCellBusy = isCellRefreshing || isPending;

  const cellKey = makeCellKey(layerColumn.key, rowKey);

  const baseFolderUrl = normalizeAzurePortalUrl(domainConfig?.portalUrl) || '';
  const dataExplorerUrl = buildDataExplorerLink(layerColumn.key, rowKey);
  const liveUsageDisplay = buildRunningUsageDisplay(managedJob?.signals);

  const lastStartDisplay = (() => {
    if (!jobName) return 'N/A';
    if (!run?.startTime) return 'NO RUN';
    return formatTimeAgo(run.startTime);
  })();
  const latestRuntimeSummary = runtimeSummary
    ? `Latest runtime ${formatDuration(runtimeSummary.latestDurationSeconds)}`
    : null;
  const latestRuntimeDetail = runtimeSummary
    ? formatDuration(runtimeSummary.latestDurationSeconds)
    : 'N/A';
  const latestRuntimeTitle = runtimeSummary
    ? runtimeSummary.latestStartTime
      ? `Latest completed execution duration, started ${runtimeSummary.latestStartTime}`
      : 'Latest completed execution duration'
    : undefined;
  const jobUpdatedAt = managedJob?.lastModifiedAt || null;
  const jobUpdatedDisplay = jobUpdatedAt ? formatTimeAgo(jobUpdatedAt) : 'N/A';
  const scheduleRaw = String(
    domainConfig?.cron ||
      domainConfig?.frequency ||
      layersByKey.get(layerColumn.key)?.refreshFrequency ||
      ''
  ).trim();
  const scheduleDisplay = scheduleRaw ? formatSchedule(scheduleRaw) : '-';
  const jobHelpText = getCoverageJobHelpText({
    jobName,
    layerLabel: layerColumn.label,
    domainLabel: rowLabel,
    description: domainConfig?.description,
    dataType: domainConfig?.type,
    path: domainConfig?.path,
    schedule: scheduleRaw ? scheduleDisplay : null
  });

  const dataStatusKey =
    String(domainConfig?.status || '')
      .trim()
      .toLowerCase() || 'pending';
  const dataConfig = getStatusConfig(dataStatusKey);
  const dataLabel = toDataStatusLabel(dataStatusKey);

  const jobConfig = getStatusConfig(jobStatusKey);

  const actionJobName = String(run?.jobName || jobName).trim();
  const isSuspended = isSuspendedJobRunningState(runningState);
  const isRunning = jobStatusKey === 'running';

  const jobLinkSource = domainConfig?.jobUrl || managedJob?.azureId || '';
  const executionsUrl = getAzureJobExecutionsUrl(jobLinkSource);
  const jobPortalUrl = getAzureJobPortalUrl(jobLinkSource);
  const updatedAgo = domainConfig?.lastUpdated ? formatTimeAgo(domainConfig.lastUpdated) : '--';
  const updatedLabel = domainConfig?.lastUpdated ? `${updatedAgo} ago` : 'unknown';
  const metadataUpdatedAt = metadata?.computedAt || null;
  const adlsModifiedAt = metadata?.folderLastModified || null;
  const adlsModifiedDisplay = adlsModifiedAt ? formatTimeAgo(adlsModifiedAt) : 'N/A';

  const symbolComparison =
    metadata && previousMetadata ? compareSymbols(metadata, previousMetadata) : null;
  const blacklistSummary = metadata
    ? summarizeBlacklistCount(metadata)
    : { text: 'blacklist n/a', className: 'text-mcm-walnut/70' };
  const retrySymbolsSummary = summarizeRetrySymbols(run);
  const columnCount = resolveColumnCount(metadata);
  const primaryMetadataSummary = formatPrimaryMetadataCount(metadata);
  const fileCount = metadata?.fileCount;
  const totalRows = metadata?.totalRows;
  const storageBytes = metadata?.totalBytes;
  const dateRangeDisplay = formatMetadataDateRange(metadata);
  const dateRangeTooltip = describeMetadataDateRange(metadata);
  const columnStorageSummary =
    [
      columnCount !== null ? formatColumnCount(columnCount) : null,
      hasFiniteNumber(fileCount) ? formatFileCount(fileCount) : null,
      hasFiniteNumber(storageBytes) ? formatStorageBytes(storageBytes) : null
    ]
      .filter((value): value is string => Boolean(value))
      .join(' • ') || null;
  const financeSubfolderCounts =
    rowKey === 'finance' && metadata
      ? FINANCE_SUBFOLDER_ITEMS.map((item) => ({
          ...item,
          count: metadata.financeSubfolderSymbolCounts?.[item.key]
        }))
      : [];
  const showFinanceSubfolders =
    financeSubfolderCounts.length > 0 &&
    financeSubfolderCounts.some((item) => hasFiniteNumber(item.count));
  const layerVisual = getLayerVisual(layerColumn.key);
  const supportsCheckpointReset = CHECKPOINT_RESET_LAYERS.has(layerColumn.key);

  return {
    key: cellKey,
    layerColumn,
    layerIndex,
    isConfigured,
    metadata,
    error,
    isPending,
    isCellRefreshing,
    isCellBusy,
    isResettingThisCell,
    isResettingThisCheckpointCell,
    isClearingThisLock,
    domainConfig,
    baseFolderUrl,
    dataExplorerUrl,
    jobName,
    run,
    dataStatusKey,
    dataConfig,
    dataLabel,
    jobStatusKey,
    jobConfig,
    jobLabel,
    jobStatusCode,
    jobHelpText,
    lastStartDisplay,
    latestRuntimeSummary,
    latestRuntimeDetail,
    latestRuntimeTitle,
    jobUpdatedAt,
    jobUpdatedDisplay,
    scheduleRaw,
    scheduleDisplay,
    actionJobName,
    isSuspended,
    isRunning,
    isControlling,
    isTriggeringThisJob,
    isJobControlBlocked,
    executionsUrl,
    jobPortalUrl,
    updatedLabel,
    metadataUpdatedAt,
    adlsModifiedAt,
    adlsModifiedDisplay,
    isPurgingThisTarget,
    symbolComparison,
    columnCount,
    columnStorageSummary,
    dateRangeDisplay,
    dateRangeTooltip,
    previousLabel,
    blacklistSummary,
    retrySymbolsSummary,
    primaryMetadataSummary,
    liveUsageDisplay,
    totalRows,
    fileCount,
    financeSubfolderCounts,
    showFinanceSubfolders,
    layerVisual,
    supportsCheckpointReset
  };
}

/**
 * Re-exports of helpers from SystemStatusHelpers that callers of this adapter
 * may want to reach for. Keeping these centralised means downstream files only
 * need to import from the adapter.
 */
export {
  effectiveJobStatus,
  formatDuration,
  formatSchedule,
  formatTimeAgo,
  getStatusConfig,
  getAzureJobExecutionsUrl,
  getAzureJobPortalUrl,
  hasActiveJobRunningState,
  normalizeAzureJobName,
  normalizeAzurePortalUrl,
  resolveRunnableJobName,
  isSuspendedJobRunningState,
  toJobStatusLabel,
  formatMetadataTimestamp
};
