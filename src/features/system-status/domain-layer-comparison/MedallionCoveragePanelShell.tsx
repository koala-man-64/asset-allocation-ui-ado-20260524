import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  EllipsisVertical,
  Loader2,
  Play,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/app/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/app/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { toast } from 'sonner';
import { queryKeys } from '@/hooks/useDataQueries';
import { DataService } from '@/services/DataService';
import type { DomainMetadataSnapshotResponse } from '@/services/apiService';
import type { DataDomain, DomainMetadata, JobRun } from '@/types/strategy';
import { normalizeDomainKey } from '@/features/system-status/components/SystemPurgeControls';
import { getDomainOrderEntries } from '@/features/system-status/lib/domainOrdering';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';
import {
  DomainListViewerSheet,
  type DomainListViewerTarget
} from '@/features/system-status/components/DomainListViewerSheet';
import type { ManagedContainerJob } from '@/features/system-status/types';
import { useJobStatuses } from '@/hooks/useJobStatuses';
import { useJobSuspend } from '@/hooks/useJobSuspend';
import { useJobTrigger } from '@/hooks/useJobTrigger';
import { buildLatestJobRunIndex } from '@/features/system-status/lib/SystemStatusHelpers';
import { isDomainLayerCoverageDomainVisible } from '@/features/system-status/lib/coverageDomains';
import { CoverageMatrixStrip } from './CoverageMatrixStrip';
import {
  CoverageMetricChip,
  MedallionCoverageRow,
  type MedallionCoverageRowHandlers
} from './MedallionCoverageRow';
import {
  buildCoverageCellViewModel,
  buildJobRuntimeSummaryIndex,
  buildLayerView,
  buildManagedJobIndex,
  DOMAIN_COLUMN_WIDTH_PX,
  effectiveJobStatus,
  formatMetadataTimestamp,
  getLayerVisual,
  getPurgeDeletedCount,
  hasActiveJobRunningState,
  isSuspendedJobRunningState,
  LAYER_ORDER,
  makeCellKey,
  makeSnapshotKey,
  mergeRecentJobsForActiveRefresh,
  normalizeAzureJobName,
  PURGE_POLL_INTERVAL_MS,
  PURGE_POLL_TIMEOUT_MS,
  resolveRunnableJobName,
  shouldAutoRefreshCellMetadata,
  sleep,
  toJobStatusLabel,
  toLayerKey,
  type LayerColumn,
  type LayerKey
} from './lib/medallionCoverageAdapter';
import type { DataLayer } from '@/types/strategy';

export interface MedallionCoveragePanelShellProps {
  overall?: string;
  dataLayers: DataLayer[];
  recentJobs?: JobRun[];
  jobStates?: Record<string, string>;
  managedContainerJobs?: ManagedContainerJob[];
  metadataSnapshot?: DomainMetadataSnapshotResponse;
  metadataUpdatedAt?: string | null;
  metadataSource?: string | null;
  onMetadataSnapshotChange?: (
    updater: (
      previous: DomainMetadataSnapshotResponse | undefined
    ) => DomainMetadataSnapshotResponse | undefined
  ) => void;
  onRefresh?: () => Promise<void> | void;
  isRefreshing?: boolean;
  isFetching?: boolean;
  autoRefreshStaleMetadata?: boolean;
  /**
   * Optional callback so the page can open {@link JobDetailSheet} when a user
   * clicks the per-row drilldown affordance. Receives the resolved job name
   * for the row's primary configured cell.
   */
  onSelectJob?: (target: { jobName: string }) => void;
}

export function MedallionCoveragePanelShell({
  overall: _overall = 'unknown',
  dataLayers,
  recentJobs = [],
  jobStates,
  managedContainerJobs = [],
  metadataSnapshot,
  metadataUpdatedAt,
  onMetadataSnapshotChange,
  onRefresh,
  isRefreshing,
  isFetching,
  autoRefreshStaleMetadata = false,
  onSelectJob
}: MedallionCoveragePanelShellProps) {
  const queryClient = useQueryClient();
  const { triggeringJob, triggerJob } = useJobTrigger();
  const { jobControl, setJobSuspended, stopJob } = useJobSuspend();
  const jobStatuses = useJobStatuses({ autoRefresh: false });
  const jobStatusesByKey = jobStatuses.byKey;
  const lastSettledRecentJobsRef = useRef<JobRun[]>(recentJobs);
  const autoRefreshSignatureRef = useRef<string>('');
  const [localMetadataSnapshot, setLocalMetadataSnapshot] = useState<
    DomainMetadataSnapshotResponse | undefined
  >(metadataSnapshot);
  const [refreshingCells, setRefreshingCells] = useState<Set<string>>(new Set());
  const [triggeringLayerKeys, setTriggeringLayerKeys] = useState<Set<LayerKey>>(new Set());
  const [isRefreshingPanelCounts, setIsRefreshingPanelCounts] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<{
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  } | null>(null);
  const [isPurging, setIsPurging] = useState(false);
  const [activePurgeTarget, setActivePurgeTarget] = useState<{
    layerKey: LayerKey;
    domainKey: string;
  } | null>(null);
  const [listViewerTarget, setListViewerTarget] = useState<DomainListViewerTarget | null>(null);
  const [listResetTarget, setListResetTarget] = useState<{
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  } | null>(null);
  const [checkpointResetTarget, setCheckpointResetTarget] = useState<{
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  } | null>(null);
  const [jobLockClearTarget, setJobLockClearTarget] = useState<{
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
    jobName: string;
  } | null>(null);
  const [forceClearJobLock, setForceClearJobLock] = useState(false);
  const [isClearingJobLock, setIsClearingJobLock] = useState(false);
  const [isResetAllDialogOpen, setIsResetAllDialogOpen] = useState(false);
  const [isResettingLists, setIsResettingLists] = useState(false);
  const [isResettingAllLists, setIsResettingAllLists] = useState(false);
  const [isResettingCheckpoints, setIsResettingCheckpoints] = useState(false);
  const [resettingCellKey, setResettingCellKey] = useState<string | null>(null);
  const [resettingCheckpointCellKey, setResettingCheckpointCellKey] = useState<string | null>(null);
  const [clearingLockCellKey, setClearingLockCellKey] = useState<string | null>(null);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  useEffect(() => {
    if (onMetadataSnapshotChange) return;
    setLocalMetadataSnapshot(metadataSnapshot);
  }, [metadataSnapshot, onMetadataSnapshotChange]);

  const resolvedMetadataSnapshot = onMetadataSnapshotChange
    ? metadataSnapshot
    : localMetadataSnapshot;
  const isStatusRefreshActive = Boolean(isRefreshing) || Boolean(isFetching);
  const displayRecentJobs = useMemo(
    () =>
      isStatusRefreshActive
        ? mergeRecentJobsForActiveRefresh(recentJobs, lastSettledRecentJobsRef.current)
        : recentJobs,
    [isStatusRefreshActive, recentJobs]
  );

  useEffect(() => {
    lastSettledRecentJobsRef.current = displayRecentJobs;
  }, [displayRecentJobs]);

  const layersByKey = useMemo(() => buildLayerView(dataLayers), [dataLayers]);

  const layerColumns = useMemo<LayerColumn[]>(() => {
    const columns: LayerColumn[] = [];
    for (const key of LAYER_ORDER) {
      const layer = layersByKey.get(key);
      if (!layer) continue;
      const hasDomains = (layer.domains || []).some((domain) => {
        const domainName = String(domain?.name || '').trim();
        const domainKey = normalizeDomainKey(domainName);
        return isDomainLayerCoverageDomainVisible(domainKey);
      });
      if (!hasDomains) continue;
      columns.push({ key, label: String(layer.name || key).trim() || key });
    }
    return columns;
  }, [layersByKey]);

  const jobIndex = useMemo(() => {
    return buildLatestJobRunIndex(displayRecentJobs);
  }, [displayRecentJobs]);
  const jobRuntimeSummaryIndex = useMemo(() => {
    return buildJobRuntimeSummaryIndex(displayRecentJobs);
  }, [displayRecentJobs]);

  const managedJobIndex = useMemo(
    () => buildManagedJobIndex(managedContainerJobs),
    [managedContainerJobs]
  );

  const { domainsByLayer, domainRows, domainConfigByLayer } = useMemo(() => {
    const matrix = new Map<string, Map<LayerKey, true>>();
    const domainConfig = new Map<LayerKey, Map<string, DataDomain>>();

    for (const layerColumn of layerColumns) {
      const domains = layersByKey.get(layerColumn.key)?.domains || [];
      const configForLayer = domainConfig.get(layerColumn.key) || new Map<string, DataDomain>();
      for (const domain of domains) {
        const domainName = String(domain?.name || '').trim();
        if (!domainName) continue;
        const domainKey = normalizeDomainKey(domainName);
        if (!isDomainLayerCoverageDomainVisible(domainKey)) continue;

        const row = matrix.get(domainKey) || new Map<LayerKey, true>();
        row.set(layerColumn.key, true);
        matrix.set(domainKey, row);
        if (!configForLayer.has(domainKey)) {
          configForLayer.set(domainKey, domain);
        }
      }
      domainConfig.set(layerColumn.key, configForLayer);
    }

    const rows = getDomainOrderEntries(dataLayers).filter((entry) => {
      return matrix.has(entry.key);
    });

    return { domainsByLayer: matrix, domainRows: rows, domainConfigByLayer: domainConfig };
  }, [dataLayers, layerColumns, layersByKey]);

  const queryPairs = useMemo(() => {
    const pairs: Array<{ layerKey: LayerKey; domainKey: string }> = [];

    for (const row of domainRows) {
      const domainsForRow = domainsByLayer.get(row.key);
      if (!domainsForRow) continue;

      for (const layerColumn of layerColumns) {
        if (!domainsForRow.has(layerColumn.key)) continue;
        pairs.push({ layerKey: layerColumn.key, domainKey: row.key });
      }
    }
    return pairs;
  }, [domainRows, domainsByLayer, layerColumns]);

  const queryPairsByLayer = useMemo(() => {
    const index = new Map<LayerKey, Array<{ layerKey: LayerKey; domainKey: string }>>();
    for (const pair of queryPairs) {
      const current = index.get(pair.layerKey) || [];
      current.push(pair);
      index.set(pair.layerKey, current);
    }
    return index;
  }, [queryPairs]);

  const statusInvalidationKeys = useMemo(() => [queryKeys.systemStatusView()] as const, []);

  const updateMetadataSnapshot = useCallback(
    (
      updater: (
        previous: DomainMetadataSnapshotResponse | undefined
      ) => DomainMetadataSnapshotResponse | undefined
    ) => {
      if (onMetadataSnapshotChange) {
        onMetadataSnapshotChange(updater);
        return;
      }
      setLocalMetadataSnapshot((previous) => updater(previous));
      queryClient.setQueryData(queryKeys.domainMetadataSnapshot('all', 'all'), updater);
    },
    [onMetadataSnapshotChange, queryClient]
  );

  const refreshStatus = useCallback(async () => {
    if (onRefresh) {
      await onRefresh();
      return;
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.systemStatusView() });
  }, [onRefresh, queryClient]);

  const { metadataByCell, errorByCell, pendingByCell } = useMemo(() => {
    const metadata = new Map<string, DomainMetadata>();
    const errors = new Map<string, string>();
    const pending = new Set<string>();
    const snapshotEntries = resolvedMetadataSnapshot?.entries || {};

    queryPairs.forEach((pair) => {
      const key = makeCellKey(pair.layerKey, pair.domainKey);
      const cachedSingle = queryClient.getQueryData<DomainMetadata>(
        queryKeys.domainMetadata(pair.layerKey, pair.domainKey)
      );
      const cachedBatch = snapshotEntries[makeSnapshotKey(pair.layerKey, pair.domainKey)];
      const resolved = cachedSingle || cachedBatch;
      if (resolved) {
        metadata.set(key, resolved);
      }
      if (refreshingCells.has(key)) {
        pending.add(key);
      }
    });

    return { metadataByCell: metadata, errorByCell: errors, pendingByCell: pending };
  }, [queryClient, queryPairs, refreshingCells, resolvedMetadataSnapshot]);

  const isAnyRefreshInProgress =
    Boolean(isRefreshing) ||
    Boolean(isFetching) ||
    isRefreshingPanelCounts ||
    isResettingCheckpoints ||
    isClearingJobLock ||
    refreshingCells.size > 0;
  const isPanelActionBusy =
    isAnyRefreshInProgress ||
    isResettingAllLists ||
    isResettingLists ||
    isResettingCheckpoints ||
    isClearingJobLock;

  const filteredDomainRows = useMemo(() => {
    return domainRows.filter((row) => Boolean(domainsByLayer.get(row.key)));
  }, [domainRows, domainsByLayer]);

  const layerTriggerGroups = useMemo(() => {
    const groups = new Map<LayerKey, { layerLabel: string; jobNames: string[] }>();

    for (const layerColumn of layerColumns) {
      const jobNamesByKey = new Map<string, string>();
      const layer = layersByKey.get(layerColumn.key);

      for (const domain of layer?.domains || []) {
        if (!isDomainLayerCoverageDomainVisible(domain?.name)) continue;
        const configuredJobName = resolveRunnableJobName({
          jobName: domain.jobName,
          jobUrl: domain.jobUrl
        });
        const normalizedJobName = normalizeAzureJobName(configuredJobName);
        if (normalizedJobName && !jobNamesByKey.has(normalizedJobName)) {
          jobNamesByKey.set(normalizedJobName, configuredJobName);
        }
      }

      groups.set(layerColumn.key, {
        layerLabel: layerColumn.label,
        jobNames: Array.from(jobNamesByKey.values())
      });
    }

    return groups;
  }, [layerColumns, layersByKey]);

  const layerAggregateStatus = useMemo(() => {
    const byLayer = new Map<
      LayerKey,
      {
        ok: number;
        warn: number;
        fail: number;
      }
    >();

    for (const layerColumn of layerColumns) {
      let ok = 0;
      let warn = 0;
      let fail = 0;

      for (const row of filteredDomainRows) {
        const domainsForRow = domainsByLayer.get(row.key);
        if (!domainsForRow?.has(layerColumn.key)) continue;

        const domainConfig = domainConfigByLayer.get(layerColumn.key)?.get(row.key);
        const dataStatusKey =
          String(domainConfig?.status || '')
            .trim()
            .toLowerCase() || 'pending';

        const jobName = resolveRunnableJobName({
          jobName: domainConfig?.jobName,
          jobUrl: domainConfig?.jobUrl
        });
        const jobKey = normalizeAzureJobName(jobName);
        const statusEntry = jobKey ? jobStatusesByKey.get(jobKey) : null;
        const run = statusEntry?.latestRun ?? (jobKey ? jobIndex.get(jobKey) : null);
        const runningState =
          statusEntry?.runningState ?? (jobKey ? jobStates?.[jobKey] : undefined);
        const hasLiveJobState =
          hasActiveJobRunningState(runningState) || isSuspendedJobRunningState(runningState);
        const jobStatusKey =
          !jobName || (!run && !hasLiveJobState)
            ? 'pending'
            : (statusEntry?.status ?? effectiveJobStatus(run?.status, runningState));

        const isCritical =
          ['error', 'failed', 'critical'].includes(dataStatusKey) ||
          ['error', 'failed'].includes(jobStatusKey);
        const isWarning =
          !isCritical &&
          (['stale', 'warning', 'degraded', 'pending'].includes(dataStatusKey) ||
            ['warning', 'pending'].includes(jobStatusKey));

        if (isCritical) fail += 1;
        else if (isWarning) warn += 1;
        else ok += 1;
      }

      byLayer.set(layerColumn.key, { ok, warn, fail });
    }

    return byLayer;
  }, [
    domainConfigByLayer,
    domainsByLayer,
    filteredDomainRows,
    jobIndex,
    jobStates,
    jobStatusesByKey,
    layerColumns
  ]);

  const handleCellRefresh = useCallback(
    async (layerKey: LayerKey, domainKey: string) => {
      const cellKey = makeCellKey(layerKey, domainKey);
      if (refreshingCells.has(cellKey)) return;

      setRefreshingCells((previous) => {
        const next = new Set(previous);
        next.add(cellKey);
        return next;
      });

      try {
        const metadata = await DataService.getDomainMetadata(layerKey, domainKey, {
          refresh: true
        });
        queryClient.setQueryData(queryKeys.domainMetadata(layerKey, domainKey), metadata);
        updateMetadataSnapshot((previous) => {
          const nextEntries = {
            ...(previous?.entries || {}),
            [makeSnapshotKey(layerKey, domainKey)]: metadata
          };
          return {
            version: previous?.version || 1,
            updatedAt: metadata.cachedAt || metadata.computedAt || previous?.updatedAt || null,
            entries: nextEntries,
            warnings: (previous?.warnings || []).filter(Boolean)
          };
        });
      } catch (error) {
        console.error('[DomainLayerComparisonPanel] cell refresh failed', {
          layerKey,
          domainKey,
          error: formatSystemStatusText(error)
        });
      } finally {
        setRefreshingCells((previous) => {
          if (!previous.has(cellKey)) return previous;
          const next = new Set(previous);
          next.delete(cellKey);
          return next;
        });
      }
    },
    [queryClient, refreshingCells, updateMetadataSnapshot]
  );

  useEffect(() => {
    if (!autoRefreshStaleMetadata || queryPairs.length === 0 || isAnyRefreshInProgress) {
      return;
    }

    const nowMs = Date.now();
    const targets = queryPairs.filter((pair) => {
      const metadata = metadataByCell.get(makeCellKey(pair.layerKey, pair.domainKey));
      const domainConfig = domainConfigByLayer.get(pair.layerKey)?.get(pair.domainKey) || null;
      return shouldAutoRefreshCellMetadata({
        metadata,
        domainConfig,
        snapshotUpdatedAt: metadataUpdatedAt,
        nowMs
      });
    });

    if (targets.length === 0) {
      return;
    }

    const signature = `${metadataUpdatedAt || 'none'}:${targets
      .map((target) => makeCellKey(target.layerKey, target.domainKey))
      .join(',')}`;
    if (autoRefreshSignatureRef.current === signature) {
      return;
    }

    autoRefreshSignatureRef.current = signature;
    void Promise.allSettled(
      targets.map((target) => handleCellRefresh(target.layerKey, target.domainKey))
    );
  }, [
    autoRefreshStaleMetadata,
    domainConfigByLayer,
    handleCellRefresh,
    isAnyRefreshInProgress,
    metadataByCell,
    metadataUpdatedAt,
    queryPairs
  ]);

  const refreshDomainMetadataAndStatus = useCallback(
    async (targets: Array<{ layerKey: LayerKey; domainKey: string }>) => {
      const dedupedTargets = Array.from(
        new Map(
          targets.map((target) => [makeCellKey(target.layerKey, target.domainKey), target] as const)
        ).values()
      );
      if (dedupedTargets.length === 0) return;

      const metadataRefreshPromise = Promise.allSettled(
        dedupedTargets.map((target) => handleCellRefresh(target.layerKey, target.domainKey))
      );
      const statusRefreshPromise = refreshStatus();

      const [, statusResult] = await Promise.allSettled([
        metadataRefreshPromise,
        statusRefreshPromise
      ]);
      if (statusResult.status === 'rejected') {
        console.error('[DomainLayerComparisonPanel] status refresh failed', {
          error: formatSystemStatusText(statusResult.reason)
        });
      }
    },
    [handleCellRefresh, refreshStatus]
  );

  const refreshLayerMetadataAndStatus = useCallback(
    async (layerKey: LayerKey) => {
      if (
        isRefreshingPanelCounts ||
        isResettingAllLists ||
        isResettingLists ||
        isResettingCheckpoints ||
        isClearingJobLock
      )
        return;
      const targets = queryPairsByLayer.get(layerKey) || [];
      await refreshDomainMetadataAndStatus(targets);
    },
    [
      isClearingJobLock,
      isRefreshingPanelCounts,
      isResettingAllLists,
      isResettingCheckpoints,
      isResettingLists,
      queryPairsByLayer,
      refreshDomainMetadataAndStatus
    ]
  );

  const triggerLayerJobs = useCallback(
    async (layerKey: LayerKey) => {
      const layerGroup = layerTriggerGroups.get(layerKey);
      const layerLabel = layerGroup?.layerLabel || layerKey;
      const jobNames = layerGroup?.jobNames || [];
      if (
        jobNames.length === 0 ||
        isRefreshingPanelCounts ||
        isResettingAllLists ||
        isResettingLists ||
        isResettingCheckpoints ||
        isClearingJobLock ||
        Boolean(jobControl) ||
        Boolean(triggeringJob) ||
        triggeringLayerKeys.has(layerKey)
      ) {
        if (jobNames.length === 0) {
          toast.warning(`No jobs configured for ${layerLabel}`);
        }
        return;
      }

      setTriggeringLayerKeys((previous) => {
        const next = new Set(previous);
        next.add(layerKey);
        return next;
      });

      try {
        await Promise.allSettled(
          jobNames.map((jobName) => triggerJob(jobName, statusInvalidationKeys))
        );
      } finally {
        setTriggeringLayerKeys((previous) => {
          if (!previous.has(layerKey)) return previous;
          const next = new Set(previous);
          next.delete(layerKey);
          return next;
        });
      }
    },
    [
      isRefreshingPanelCounts,
      isClearingJobLock,
      isResettingAllLists,
      isResettingCheckpoints,
      isResettingLists,
      jobControl,
      layerTriggerGroups,
      triggerJob,
      triggeringLayerKeys,
      triggeringJob,
      statusInvalidationKeys
    ]
  );

  const clearDomainMetadataCache = useCallback(
    async (pairs: Array<{ layerKey: LayerKey; domainKey: string }>) => {
      if (pairs.length === 0) return;

      for (const pair of pairs) {
        queryClient.removeQueries({
          queryKey: queryKeys.domainMetadata(pair.layerKey, pair.domainKey),
          exact: true
        });
      }

      updateMetadataSnapshot((previous) => {
        const nextEntries = { ...(previous?.entries || {}) };
        let changed = false;
        for (const pair of pairs) {
          const key = makeSnapshotKey(pair.layerKey, pair.domainKey);
          if (key in nextEntries) {
            delete nextEntries[key];
            changed = true;
          }
        }

        if (!changed && previous) {
          return previous;
        }

        return {
          version: previous?.version || 1,
          updatedAt: new Date().toISOString(),
          entries: nextEntries,
          warnings: (previous?.warnings || []).filter(Boolean)
        };
      });
    },
    [queryClient, updateMetadataSnapshot]
  );

  const waitForPurgeResult = useCallback(async (operationId: string) => {
    const startedAt = Date.now();
    let attempt = 0;
    while (true) {
      let operation: unknown;
      try {
        operation = await DataService.getPurgeOperation(operationId);
      } catch {
        if (Date.now() - startedAt > PURGE_POLL_TIMEOUT_MS) {
          throw new Error(
            `Purge status polling failed after timeout. Check system status for progress. operationId=${operationId}`
          );
        }
        const delay = PURGE_POLL_INTERVAL_MS + Math.min(attempt * 250, 2000);
        await sleep(delay);
        attempt += 1;
        continue;
      }

      const polledOperation = operation as {
        status?: string;
        result?: {
          totalDeleted?: number;
        };
        error?: string;
      };
      if (polledOperation.status === 'succeeded') {
        if (!polledOperation.result) {
          throw new Error('Purge completed with no result payload.');
        }
        return polledOperation.result;
      }
      if (polledOperation.status === 'failed') {
        throw new Error(polledOperation.error || 'Purge failed.');
      }
      if (Date.now() - startedAt > PURGE_POLL_TIMEOUT_MS) {
        throw new Error(
          `Purge is still running. Check system status for progress. operationId=${operationId}`
        );
      }
      const delay = PURGE_POLL_INTERVAL_MS + Math.min(attempt * 250, 2000);
      await sleep(delay);
      attempt += 1;
    }
  }, []);

  const confirmPurge = useCallback(async () => {
    const target = purgeTarget;
    if (!target) return;
    setIsPurging(true);
    setActivePurgeTarget({ layerKey: target.layerKey, domainKey: target.domainKey });
    let operationId: string | null = null;
    try {
      const operation = await DataService.purgeData({
        scope: 'layer-domain',
        layer: target.layerKey,
        domain: target.domainKey,
        confirm: true
      });
      operationId = operation.operationId;
      const result =
        operation.status === 'succeeded'
          ? operation.result
          : await waitForPurgeResult(operation.operationId);
      if (!result) {
        throw new Error('Purge returned no completion result.');
      }
      toast.success(`Purged ${getPurgeDeletedCount(result)} blob(s).`);
      await refreshStatus();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const detail = operationId ? `operation ${operationId}: ${message}` : message;
      toast.error(`Purge failed (${detail})`);
    } finally {
      setIsPurging(false);
      setActivePurgeTarget(null);
      setPurgeTarget(null);
    }
  }, [purgeTarget, refreshStatus, waitForPurgeResult]);

  const confirmDomainListReset = useCallback(async () => {
    const target = listResetTarget;
    if (!target) return;
    const targetCellKey = makeCellKey(target.layerKey, target.domainKey);
    setIsResettingLists(true);
    setResettingCellKey(targetCellKey);
    try {
      const result = await DataService.resetDomainLists({
        layer: target.layerKey,
        domain: target.domainKey,
        confirm: true
      });
      toast.success(
        `Reset ${result.resetCount} list file(s) for ${target.layerLabel} • ${target.domainLabel}.`
      );
      await clearDomainMetadataCache([{ layerKey: target.layerKey, domainKey: target.domainKey }]);
      await handleCellRefresh(target.layerKey, target.domainKey);
      await refreshStatus();
    } catch (error) {
      toast.error(`List reset failed (${formatSystemStatusText(error) || 'Unknown error'})`);
    } finally {
      setIsResettingLists(false);
      setResettingCellKey(null);
      setListResetTarget(null);
    }
  }, [clearDomainMetadataCache, handleCellRefresh, listResetTarget, refreshStatus]);

  const confirmDomainCheckpointReset = useCallback(async () => {
    const target = checkpointResetTarget;
    if (!target) return;
    const targetCellKey = makeCellKey(target.layerKey, target.domainKey);
    setIsResettingCheckpoints(true);
    setResettingCheckpointCellKey(targetCellKey);
    try {
      const result = await DataService.resetDomainCheckpoints({
        layer: target.layerKey,
        domain: target.domainKey,
        confirm: true
      });
      if (result.resetCount === 0) {
        toast.warning(
          result.note ||
            `No checkpoint gates are configured for ${target.layerLabel} • ${target.domainLabel}.`
        );
      } else {
        toast.success(
          `Reset ${result.deletedCount}/${result.resetCount} checkpoint gate file(s) for ${target.layerLabel} • ${target.domainLabel}.`
        );
      }
      await clearDomainMetadataCache([{ layerKey: target.layerKey, domainKey: target.domainKey }]);
      await handleCellRefresh(target.layerKey, target.domainKey);
      await refreshStatus();
    } catch (error) {
      toast.error(`Checkpoint reset failed (${formatSystemStatusText(error) || 'Unknown error'})`);
    } finally {
      setIsResettingCheckpoints(false);
      setResettingCheckpointCellKey(null);
      setCheckpointResetTarget(null);
    }
  }, [checkpointResetTarget, clearDomainMetadataCache, handleCellRefresh, refreshStatus]);

  const confirmJobLockClear = useCallback(async () => {
    const target = jobLockClearTarget;
    if (!target) return;
    const targetCellKey = makeCellKey(target.layerKey, target.domainKey);
    setIsClearingJobLock(true);
    setClearingLockCellKey(targetCellKey);
    try {
      const result = await DataService.clearJobLock(target.jobName, {
        confirm: true,
        force: forceClearJobLock || undefined
      });
      const resolvedJobName = result.jobName || target.jobName;
      if (result.cleared) {
        toast.success(
          `${result.forced ? 'Force cleared' : 'Cleared'} lock for ${resolvedJobName}.`
        );
      } else if (!result.existed) {
        toast.warning(result.note || `No lock file found for ${resolvedJobName}.`);
      } else {
        toast.warning(result.note || `Lock for ${resolvedJobName} was not cleared.`);
      }
      await handleCellRefresh(target.layerKey, target.domainKey);
      await refreshStatus();
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : formatSystemStatusText(error) || 'Unknown error';
      toast.error(`Job lock clear failed (${detail})`);
    } finally {
      setIsClearingJobLock(false);
      setClearingLockCellKey(null);
      setForceClearJobLock(false);
      setJobLockClearTarget(null);
    }
  }, [forceClearJobLock, handleCellRefresh, jobLockClearTarget, refreshStatus]);

  const refreshAllPanelCounts = useCallback(async () => {
    if (
      queryPairs.length === 0 ||
      isRefreshingPanelCounts ||
      isResettingAllLists ||
      isResettingLists ||
      isResettingCheckpoints ||
      isClearingJobLock
    ) {
      return;
    }

    const panelCellKeys = queryPairs.map((pair) => makeCellKey(pair.layerKey, pair.domainKey));
    setIsRefreshingPanelCounts(true);
    setRefreshingCells((previous) => {
      const next = new Set(previous);
      panelCellKeys.forEach((key) => next.add(key));
      return next;
    });

    try {
      const refreshResults = await Promise.allSettled(
        queryPairs.map((pair) =>
          DataService.getDomainMetadata(pair.layerKey, pair.domainKey, { refresh: true })
        )
      );

      let refreshedCells = 0;
      let failedCells = 0;
      let firstFailureMessage = '';
      const previousSnapshot = resolvedMetadataSnapshot || null;
      const nextEntries = { ...(previousSnapshot?.entries || {}) };

      refreshResults.forEach((result, index) => {
        const pair = queryPairs[index];
        if (result.status === 'fulfilled') {
          refreshedCells += 1;
          nextEntries[makeSnapshotKey(pair.layerKey, pair.domainKey)] = result.value;
          queryClient.setQueryData(
            queryKeys.domainMetadata(pair.layerKey, pair.domainKey),
            result.value
          );
          return;
        }
        failedCells += 1;
        if (!firstFailureMessage) {
          firstFailureMessage = formatSystemStatusText(result.reason) || 'Unknown error';
        }
      });

      const snapshot: DomainMetadataSnapshotResponse = {
        version: previousSnapshot?.version || 1,
        updatedAt: new Date().toISOString(),
        entries: nextEntries,
        warnings: (previousSnapshot?.warnings || []).filter(Boolean)
      };

      updateMetadataSnapshot(() => snapshot);

      toast.success(`Refreshed counts for ${refreshedCells}/${queryPairs.length} panel cells.`);
      if (failedCells > 0) {
        toast.error(`Failed to refresh ${failedCells} panel cells (first: ${firstFailureMessage})`);
      }
    } catch (error) {
      toast.error(`Refresh failed (${formatSystemStatusText(error) || 'Unknown error'})`);
    } finally {
      setIsRefreshingPanelCounts(false);
      setRefreshingCells((previous) => {
        const next = new Set(previous);
        panelCellKeys.forEach((key) => next.delete(key));
        return next;
      });
    }
  }, [
    isRefreshingPanelCounts,
    isClearingJobLock,
    isResettingAllLists,
    isResettingCheckpoints,
    isResettingLists,
    queryClient,
    queryPairs,
    resolvedMetadataSnapshot,
    updateMetadataSnapshot
  ]);

  const refreshPanelCoverage = useCallback(async () => {
    const statusRefreshPromise = refreshStatus();

    if (queryPairs.length > 0) {
      const [, statusResult] = await Promise.allSettled([
        refreshAllPanelCounts(),
        statusRefreshPromise
      ]);
      if (statusResult.status === 'rejected') {
        console.error('[DomainLayerComparisonPanel] status refresh failed', {
          error: formatSystemStatusText(statusResult.reason)
        });
      }
      return;
    }

    await statusRefreshPromise;
  }, [queryPairs.length, refreshAllPanelCounts, refreshStatus]);

  const confirmResetAllPanelLists = useCallback(async () => {
    if (
      queryPairs.length === 0 ||
      isRefreshingPanelCounts ||
      isResettingAllLists ||
      isResettingLists ||
      isResettingCheckpoints ||
      isClearingJobLock
    ) {
      return;
    }

    setIsResettingAllLists(true);
    try {
      const resetResults = await Promise.allSettled(
        queryPairs.map((pair) =>
          DataService.resetDomainLists({
            layer: pair.layerKey,
            domain: pair.domainKey,
            confirm: true
          })
        )
      );
      let successfulResets = 0;
      let failedResets = 0;
      let totalFilesReset = 0;
      let firstFailureMessage = '';
      const successfulPairs: Array<{ layerKey: LayerKey; domainKey: string }> = [];
      resetResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          successfulResets += 1;
          totalFilesReset += result.value.resetCount;
          successfulPairs.push(queryPairs[index]);
          return;
        }
        failedResets += 1;
        if (!firstFailureMessage) {
          firstFailureMessage = formatSystemStatusText(result.reason) || 'Unknown error';
        }
      });

      if (successfulResets > 0) {
        await clearDomainMetadataCache(successfulPairs);
        await Promise.all(
          successfulPairs.map((pair) => handleCellRefresh(pair.layerKey, pair.domainKey))
        );
        toast.success(
          `Reset ${totalFilesReset} list file(s) across ${successfulResets}/${queryPairs.length} panel cells.`
        );
        await refreshStatus();
      }
      if (failedResets > 0) {
        toast.error(`Failed to reset ${failedResets} panel cells (first: ${firstFailureMessage})`);
      }
    } finally {
      setIsResettingAllLists(false);
      setIsResetAllDialogOpen(false);
    }
  }, [
    clearDomainMetadataCache,
    handleCellRefresh,
    isClearingJobLock,
    isRefreshingPanelCounts,
    isResettingAllLists,
    isResettingCheckpoints,
    isResettingLists,
    queryPairs,
    refreshStatus
  ]);

  // Avoid unused-imports / unused-state warnings: these values participate in
  // dialog flows or feature checks. We re-export `toLayerKey` only via the
  // adapter module; here we silence by referencing the variable below.
  void toLayerKey;
  void listViewerTarget;
  void setListViewerTarget;

  const rowHandlers = useCallback(
    (): MedallionCoverageRowHandlers => ({
      triggerJob: (jobName: string) => {
        void triggerJob(jobName, statusInvalidationKeys);
      },
      stopJob: (jobName: string) => {
        void stopJob(jobName, statusInvalidationKeys);
      },
      refreshCell: (layerKey: LayerKey, domainKey: string) => {
        void refreshDomainMetadataAndStatus([{ layerKey, domainKey }]);
      },
      setJobSuspended: (jobName: string, suspend: boolean) => {
        void setJobSuspended(jobName, suspend, statusInvalidationKeys);
      },
      requestClearJobLock: (target) => {
        setForceClearJobLock(false);
        setJobLockClearTarget(target);
      },
      requestCheckpointReset: (target) => {
        setCheckpointResetTarget(target);
      },
      requestListReset: (target) => {
        setListResetTarget(target);
      },
      requestPurge: (target) => {
        setPurgeTarget(target);
      }
    }),
    [
      refreshDomainMetadataAndStatus,
      setJobSuspended,
      statusInvalidationKeys,
      stopJob,
      triggerJob
    ]
  )();

  return (
    <Card className="h-full gap-0 overflow-hidden border-mcm-walnut/15 bg-mcm-paper/72 shadow-[0_26px_60px_rgba(119,63,26,0.08)]">
      <DomainListViewerSheet
        target={listViewerTarget}
        open={Boolean(listViewerTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setListViewerTarget(null);
          }
        }}
      />

      <AlertDialog
        open={Boolean(purgeTarget)}
        onOpenChange={(open) => (!open ? setPurgeTarget(null) : undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirm purge
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all blobs for{' '}
              <strong>
                {purgeTarget
                  ? `${purgeTarget.layerLabel} • ${purgeTarget.domainLabel}`
                  : 'selected scope'}
              </strong>
              . Containers remain, but the data cannot be recovered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPurging}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmPurge()}
              disabled={isPurging}
            >
              {isPurging ? (
                <span className="inline-flex items-center gap-2">
                  <Trash2 className="h-4 w-4 animate-spin" />
                  Purging...
                </span>
              ) : (
                'Purge'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(checkpointResetTarget)}
        onOpenChange={(open) => (!open ? setCheckpointResetTarget(null) : undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirm checkpoint reset
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will clear incremental checkpoint gate files for{' '}
              <strong>
                {checkpointResetTarget
                  ? `${checkpointResetTarget.layerLabel} • ${checkpointResetTarget.domainLabel}`
                  : 'selected scope'}
              </strong>
              . Data tables and list files are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResettingCheckpoints}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmDomainCheckpointReset()}
              disabled={isResettingCheckpoints}
            >
              {isResettingCheckpoints ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Resetting...
                </span>
              ) : (
                'Reset Checkpoints'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(jobLockClearTarget)}
        onOpenChange={(open) => {
          if (open || isClearingJobLock) return;
          setForceClearJobLock(false);
          setJobLockClearTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[color:var(--status-warning)]" />
              Confirm job lock clear
            </AlertDialogTitle>
            <AlertDialogDescription>
              Remove the job lock file for{' '}
              <span className="font-semibold text-foreground">
                {jobLockClearTarget?.jobName || 'this job'}
              </span>{' '}
              backing{' '}
              <span className="font-semibold text-foreground">
                {jobLockClearTarget
                  ? `${jobLockClearTarget.layerLabel} â€¢ ${jobLockClearTarget.domainLabel}`
                  : 'this cell'}
              </span>
              . This does not stop active executions or delete data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex items-start gap-3 rounded-md border border-[color:var(--status-warning)]/30 bg-[color:var(--status-warning)]/10 p-3 text-xs font-semibold text-[color:var(--status-warning)]">
            <Checkbox
              aria-labelledby="domain-layer-force-clear-job-lock-label"
              checked={forceClearJobLock}
              disabled={isClearingJobLock}
              onCheckedChange={(next) => setForceClearJobLock(Boolean(next))}
            />
            <span id="domain-layer-force-clear-job-lock-label" className="leading-snug">
              Force clear the lock if the backend reports an active or leased lock. Using force
              incorrectly can allow overlapping job execution.
            </span>
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearingJobLock}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                forceClearJobLock
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
              onClick={() => void confirmJobLockClear()}
              disabled={isClearingJobLock}
            >
              {isClearingJobLock ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Clearing...
                </>
              ) : forceClearJobLock ? (
                'Force clear lock'
              ) : (
                'Clear lock'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(listResetTarget)}
        onOpenChange={(open) => (!open ? setListResetTarget(null) : undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirm list reset
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will clear both <strong>whitelist.csv</strong> and <strong>blacklist.csv</strong>{' '}
              for{' '}
              <strong>
                {listResetTarget
                  ? `${listResetTarget.layerLabel} • ${listResetTarget.domainLabel}`
                  : 'selected scope'}
              </strong>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResettingLists}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmDomainListReset()}
              disabled={isResettingLists}
            >
              {isResettingLists ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Resetting...
                </span>
              ) : (
                'Reset Lists'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={isResetAllDialogOpen}
        onOpenChange={(open) => (!isResettingAllLists ? setIsResetAllDialogOpen(open) : undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Confirm panel-wide list reset
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will clear both <strong>whitelist.csv</strong> and <strong>blacklist.csv</strong>{' '}
              for all <strong>{queryPairs.length}</strong> configured layer/domain cells in this
              panel.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResettingAllLists}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmResetAllPanelLists()}
              disabled={isResettingAllLists}
            >
              {isResettingAllLists ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Resetting all...
                </span>
              ) : (
                'Reset All Lists'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CardHeader className="border-b border-mcm-walnut/12 bg-mcm-paper/72 pb-5">
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="shrink-0 leading-tight">Domain Layer Coverage</CardTitle>
          <p className="min-w-0 truncate text-right text-sm font-medium text-mcm-walnut/68">
            {metadataUpdatedAt
              ? `Last snapshot: ${formatMetadataTimestamp(metadataUpdatedAt)}`
              : 'Last snapshot: Not available'}
          </p>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {layerColumns.length === 0 ? (
          <div className="rounded-xl border-2 border-mcm-walnut/15 bg-mcm-cream/40 p-4 text-sm text-mcm-walnut/70">
            No medallion layers are currently available in the system health payload.
          </div>
        ) : domainRows.length === 0 ? (
          <div className="rounded-xl border-2 border-mcm-walnut/15 bg-mcm-cream/40 p-4 text-sm text-mcm-walnut/70">
            No domains found to compare.
          </div>
        ) : filteredDomainRows.length === 0 ? (
          <div className="rounded-xl border-2 border-mcm-walnut/15 bg-mcm-cream/40 p-4 text-sm text-mcm-walnut/70">
            No domains found to compare.
          </div>
        ) : (
          <>
            <CoverageMatrixStrip
              layerColumns={layerColumns}
              aggregates={layerAggregateStatus}
            />
            <div className="rounded-[1.15rem] border border-mcm-walnut/10 bg-mcm-cream/28 p-1.5">
              <div className="overflow-x-auto overflow-y-visible rounded-[0.95rem] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                <Table className="min-w-[1160px] table-fixed border-separate border-spacing-x-0 border-spacing-y-2">
                  <caption className="sr-only">
                    Compact layer-by-layer domain coverage summary with expandable details.
                  </caption>
                <TableHeader>
                  <TableRow className="h-14 hover:[&>th]:bg-transparent">
                    <TableHead
                      className="sticky left-0 top-0 z-30 border-b-0 bg-transparent px-2 py-0"
                      style={{ width: DOMAIN_COLUMN_WIDTH_PX, minWidth: DOMAIN_COLUMN_WIDTH_PX }}
                    >
                      <div className="rounded-[0.95rem] border border-mcm-walnut/12 bg-mcm-paper/86 px-3 py-2.5 backdrop-blur">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-mcm-walnut/58">
                              Domain
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {onRefresh || queryPairs.length > 0 ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                                    aria-label="Refresh domain layer coverage"
                                    onClick={() => void refreshPanelCoverage()}
                                    disabled={isPanelActionBusy}
                                  >
                                    <RefreshCw
                                      className={`h-3.5 w-3.5 ${isAnyRefreshInProgress ? 'animate-spin' : ''}`}
                                    />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="top">
                                  {isAnyRefreshInProgress
                                    ? 'Refreshing domain layer coverage'
                                    : 'Refresh domain layer coverage'}
                                </TooltipContent>
                              </Tooltip>
                            ) : null}

                            {queryPairs.length > 0 ? (
                              <DropdownMenu>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                                        aria-label="More domain coverage actions"
                                        disabled={isPanelActionBusy}
                                      >
                                        {isResettingAllLists ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <EllipsisVertical className="h-3.5 w-3.5" />
                                        )}
                                      </Button>
                                    </DropdownMenuTrigger>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">More coverage actions</TooltipContent>
                                </Tooltip>
                                <DropdownMenuContent align="end" className="w-56">
                                  <DropdownMenuLabel>Coverage actions</DropdownMenuLabel>
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    disabled={isPanelActionBusy}
                                    onSelect={() => setIsResetAllDialogOpen(true)}
                                  >
                                    {isResettingAllLists ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-4 w-4" />
                                    )}
                                    {isResettingAllLists
                                      ? 'Resetting all lists...'
                                      : 'Reset all configured lists'}
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </TableHead>
                    {layerColumns.map((layer) => {
                      const aggregate = layerAggregateStatus.get(layer.key);
                      const layerJobGroup = layerTriggerGroups.get(layer.key);
                      const layerVisual = getLayerVisual(layer.key);
                      const layerTargets = queryPairsByLayer.get(layer.key) || [];
                      const isLayerRefreshing = layerTargets.some((target) =>
                        refreshingCells.has(makeCellKey(target.layerKey, target.domainKey))
                      );
                      const isLayerTriggering = triggeringLayerKeys.has(layer.key);
                      const isLayerBusy =
                        isLayerRefreshing ||
                        isRefreshingPanelCounts ||
                        isResettingAllLists ||
                        isResettingLists ||
                        isResettingCheckpoints ||
                        isClearingJobLock;
                      const isLayerTriggerDisabled =
                        !layerJobGroup?.jobNames.length ||
                        isLayerBusy ||
                        Boolean(jobControl) ||
                        Boolean(triggeringJob) ||
                        isLayerTriggering;
                      return (
                        <TableHead
                          key={`compact-head-${layer.key}`}
                          className="sticky top-0 z-20 min-w-[180px] border-b-0 bg-transparent px-2 py-0"
                        >
                          <div
                            className="rounded-[0.95rem] border px-3 py-2.5 backdrop-blur"
                            style={{
                              backgroundColor: layerVisual.strongBg,
                              borderColor: layerVisual.border
                            }}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-widest"
                                    style={{
                                      backgroundColor: layerVisual.strongBg,
                                      color: layerVisual.accent,
                                      borderColor: layerVisual.border
                                    }}
                                  >
                                    {layer.label}
                                  </span>
                                  <CoverageMetricChip
                                    className="font-semibold uppercase tracking-[0.14em]"
                                    style={{
                                      backgroundColor: layerVisual.chipBg,
                                      borderColor: layerVisual.border,
                                      color: layerVisual.mutedText
                                    }}
                                  >
                                    {layerTargets.length} domain
                                    {layerTargets.length === 1 ? '' : 's'}
                                  </CoverageMetricChip>
                                </div>
                                {aggregate ? (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    <CoverageMetricChip
                                      style={{
                                        backgroundColor: layerVisual.chipBg,
                                        borderColor: layerVisual.border,
                                        color: layerVisual.mutedText
                                      }}
                                    >
                                      ok {aggregate.ok}
                                    </CoverageMetricChip>
                                    <CoverageMetricChip
                                      style={{
                                        backgroundColor: layerVisual.chipBg,
                                        borderColor: layerVisual.border,
                                        color: layerVisual.mutedText
                                      }}
                                    >
                                      warn {aggregate.warn}
                                    </CoverageMetricChip>
                                    <CoverageMetricChip
                                      style={{
                                        backgroundColor: layerVisual.chipBg,
                                        borderColor: layerVisual.border,
                                        color: layerVisual.mutedText
                                      }}
                                    >
                                      fail {aggregate.fail}
                                    </CoverageMetricChip>
                                  </div>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                                      aria-label={`Trigger ${layer.label} layer jobs`}
                                      disabled={isLayerTriggerDisabled}
                                      onClick={() => {
                                        void triggerLayerJobs(layer.key);
                                      }}
                                    >
                                      {isLayerTriggering ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Play className="h-3.5 w-3.5" />
                                      )}
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">
                                    {layerJobGroup?.jobNames.length
                                      ? `Trigger ${layerJobGroup.jobNames.length} ${layer.label} job${layerJobGroup.jobNames.length === 1 ? '' : 's'}`
                                      : `No configured jobs for ${layer.label}`}
                                  </TooltipContent>
                                </Tooltip>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                                      aria-label={`Refresh ${layer.label} layer`}
                                      disabled={layerTargets.length === 0 || isLayerBusy}
                                      onClick={() => {
                                        void refreshLayerMetadataAndStatus(layer.key);
                                      }}
                                    >
                                      <RefreshCw
                                        className={`h-3.5 w-3.5 ${isLayerRefreshing ? 'animate-spin' : ''}`}
                                      />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top">
                                    {isLayerRefreshing
                                      ? `Refreshing ${layer.label} domains`
                                      : `Refresh all ${layer.label} domains`}
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                            </div>
                          </div>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDomainRows.map((row) => {
                    const domainsForRow = domainsByLayer.get(row.key);
                    if (!domainsForRow) return null;
                    const isExpanded = expandedRowKey === row.key;

                    const layerModels = layerColumns.map((layerColumn, layerIndex) => {
                      const isConfigured = domainsForRow.has(layerColumn.key);
                      const cellKey = makeCellKey(layerColumn.key, row.key);
                      const metadata = metadataByCell.get(cellKey);
                      const error = errorByCell.get(cellKey);
                      const isPending = pendingByCell.has(cellKey);
                      const isCellRefreshing = refreshingCells.has(cellKey);
                      const isResettingThisCell = resettingCellKey === cellKey && isResettingLists;
                      const isResettingThisCheckpointCell =
                        resettingCheckpointCellKey === cellKey && isResettingCheckpoints;
                      const isClearingThisLock =
                        clearingLockCellKey === cellKey && isClearingJobLock;

                      const domainConfig = isConfigured
                        ? domainConfigByLayer.get(layerColumn.key)?.get(row.key)
                        : undefined;
                      const jobName = resolveRunnableJobName({
                        jobName: domainConfig?.jobName,
                        jobUrl: domainConfig?.jobUrl
                      });
                      const jobKey = normalizeAzureJobName(jobName);
                      const statusEntry = jobKey ? jobStatusesByKey.get(jobKey) : null;
                      const run = statusEntry?.latestRun ?? (jobKey ? jobIndex.get(jobKey) : null);
                      const runtimeSummary = jobKey ? jobRuntimeSummaryIndex.get(jobKey) : null;
                      const managedJob = jobKey ? managedJobIndex.get(jobKey) : null;
                      const runningState =
                        statusEntry?.runningState ?? (jobKey ? jobStates?.[jobKey] : undefined);
                      const hasLiveJobState =
                        hasActiveJobRunningState(runningState) ||
                        isSuspendedJobRunningState(runningState);
                      const jobStatusKey =
                        !jobName || (!run && !hasLiveJobState)
                          ? 'pending'
                          : (statusEntry?.status ?? effectiveJobStatus(run?.status, runningState));
                      const jobLabel = !jobName
                        ? 'N/A'
                        : !run && !hasLiveJobState
                          ? 'NO RUN'
                          : toJobStatusLabel(jobStatusKey);
                      const jobStatusCode =
                        String(run?.statusCode || run?.status || '').trim() || null;
                      const actionJobName = String(run?.jobName || jobName).trim();
                      const isControlling =
                        Boolean(actionJobName) && jobControl?.jobName === actionJobName;
                      const isTriggeringThisJob =
                        Boolean(actionJobName) && triggeringJob === actionJobName;
                      const isCellBusy = isCellRefreshing || isPending;
                      const isJobControlBlocked =
                        Boolean(triggeringJob) ||
                        Boolean(jobControl) ||
                        isCellBusy ||
                        isResettingLists ||
                        isResettingAllLists ||
                        isResettingCheckpoints ||
                        isClearingJobLock ||
                        isRefreshingPanelCounts;

                      const isPurgingThisTarget =
                        isPurging &&
                        activePurgeTarget?.layerKey === layerColumn.key &&
                        activePurgeTarget?.domainKey === row.key;

                      let previousMetadata: DomainMetadata | null = null;
                      let previousLabel = '';
                      for (let index = layerIndex - 1; index >= 0; index -= 1) {
                        const previousLayer = layerColumns[index];
                        const previousCellKey = makeCellKey(previousLayer.key, row.key);
                        const candidate = metadataByCell.get(previousCellKey);
                        if (!candidate) continue;
                        previousMetadata = candidate;
                        previousLabel = previousLayer.label;
                        break;
                      }

                      return buildCoverageCellViewModel({
                        layerColumn,
                        layerIndex,
                        rowKey: row.key,
                        rowLabel: row.label,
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
                        jobKey,
                        jobStatusKey,
                        jobStatusCode,
                        jobLabel,
                        hasLiveJobState,
                        runningState,
                        isControlling,
                        isTriggeringThisJob,
                        isJobControlBlocked,
                        isPurgingThisTarget,
                        layersByKey,
                        previousMetadata,
                        previousLabel
                      });
                    });

                    const configuredLayerCount = layerModels.filter(
                      (model) => model.isConfigured
                    ).length;
                    const toggleRowExpanded = () =>
                      setExpandedRowKey((previous) => (previous === row.key ? null : row.key));

                    return (
                      <MedallionCoverageRow
                        key={`summary-${row.key}`}
                        row={row}
                        layerColumns={layerColumns}
                        layerModels={layerModels}
                        configuredLayerCount={configuredLayerCount}
                        isExpanded={isExpanded}
                        onToggleExpand={toggleRowExpanded}
                        jobControl={jobControl ?? null}
                        handlers={rowHandlers}
                        isResettingAllLists={isResettingAllLists}
                        isResettingCheckpoints={isResettingCheckpoints}
                        isResettingLists={isResettingLists}
                        isClearingJobLock={isClearingJobLock}
                        isRefreshingPanelCounts={isRefreshingPanelCounts}
                        isPurging={isPurging}
                        onOpenDrilldown={onSelectJob}
                      />
                    );
                  })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
