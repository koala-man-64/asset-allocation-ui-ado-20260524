import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/hooks/useDataQueries';
import { useJobStatuses } from '@/hooks/useJobStatuses';
import {
  useSystemStatusViewQuery,
  type UseSystemStatusViewQueryOptions
} from '@/hooks/useSystemStatusView';
import type {
  DomainMetadataSnapshotResponse,
  SystemStatusViewResponse
} from '@/services/apiService';
import { addRealtimeStatusListener, type RealtimeStatusDetail } from '@/services/realtimeBus';
import { buildOperationalJobTargets } from '@/features/system-status/lib/operationalJobs';
import {
  buildAugmentedDataLayers,
  buildDisplayDataLayers,
  buildDomainJobLogStreamJobs,
  buildDomainManagedContainerJobs,
  buildJobResourceMap,
  buildJobStates,
  buildLatestJobRunsIndex,
  buildManagedContainerJobs,
  buildOperationalJobConsoleTargets,
  buildSummary
} from '@/features/system-status/lib/systemStatusViewModel';

/**
 * Single view-model hook that composes the live system-status query, the
 * derived job-status registry, and the pure selectors in
 * `lib/systemStatusViewModel.ts`. Downstream panels consume one stable shape
 * instead of re-deriving overlapping memos in the page component.
 */
export function useSystemStatusViewModel(
  options: UseSystemStatusViewQueryOptions = { autoRefresh: true }
) {
  const {
    data,
    isLoading,
    error,
    isFetching,
    statusMeta,
    refresh
  } = useSystemStatusViewQuery({ autoRefresh: options.autoRefresh ?? true });
  const queryClient = useQueryClient();
  const jobStatuses = useJobStatuses({ autoRefresh: false });
  const jobStatusesByKey = jobStatuses.byKey;

  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatusDetail | null>(null);

  useEffect(() => addRealtimeStatusListener(setRealtimeStatus), []);

  const systemStatusView = data;
  const systemHealth = systemStatusView?.systemHealth;
  const resources = systemHealth?.resources;
  const dataLayers = systemHealth?.dataLayers;
  const recentJobs = systemHealth?.recentJobs;

  const jobResourcesByKey = useMemo(
    () => buildJobResourceMap(systemHealth),
    // Resource map is purely derived from the resources array; depend on the
    // raw array identity so memo invalidates when the query re-fetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resources]
  );

  const jobStates = useMemo(() => buildJobStates(jobResourcesByKey), [jobResourcesByKey]);

  const managedContainerJobs = useMemo(
    () => buildManagedContainerJobs(jobResourcesByKey),
    [jobResourcesByKey]
  );

  const augmentedDataLayers = useMemo(
    () =>
      buildAugmentedDataLayers({
        systemHealth,
        managedContainerJobs,
        jobStatusesByKey
      }),
    // The selector only reads dataLayers + recentJobs off systemHealth, so
    // depend on those slices for stable identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dataLayers, recentJobs, managedContainerJobs, jobStatusesByKey]
  );

  const displayDataLayers = useMemo(
    () => buildDisplayDataLayers(augmentedDataLayers),
    [augmentedDataLayers]
  );

  const domainManagedContainerJobs = useMemo(
    () => buildDomainManagedContainerJobs(displayDataLayers, managedContainerJobs),
    [displayDataLayers, managedContainerJobs]
  );

  const latestJobRuns = useMemo(
    () => buildLatestJobRunsIndex(jobStatusesByKey),
    [jobStatusesByKey]
  );

  const domainJobLogStreamJobs = useMemo(
    () =>
      buildDomainJobLogStreamJobs({
        displayDataLayers,
        jobResourcesByKey,
        latestJobRuns,
        jobStates
      }),
    [displayDataLayers, jobResourcesByKey, latestJobRuns, jobStates]
  );

  const operationalJobs = useMemo(
    () =>
      buildOperationalJobTargets({
        dataLayers: displayDataLayers,
        recentJobs: recentJobs || [],
        managedContainerJobs,
        jobStates,
        jobStatusesByKey
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayDataLayers, jobStates, jobStatusesByKey, managedContainerJobs, recentJobs]
  );

  const jobConsoleStreamJobs = useMemo(
    () => [...domainJobLogStreamJobs, ...buildOperationalJobConsoleTargets(operationalJobs)],
    [domainJobLogStreamJobs, operationalJobs]
  );

  const lastRefreshedAt = statusMeta?.receivedAt || systemStatusView?.generatedAt || null;
  const realtimeStatusKind = realtimeStatus?.status === 'connecting'
    ? null
    : (realtimeStatus?.status ?? null);

  const summary = useMemo(
    () =>
      buildSummary({
        systemHealth,
        jobResourcesByKey,
        displayDataLayers,
        latestJobRuns,
        jobStatesByKey: jobStates,
        realtimeStatus: realtimeStatusKind,
        lastRefreshedAt
      }),
    [
      systemHealth,
      jobResourcesByKey,
      displayDataLayers,
      latestJobRuns,
      jobStates,
      realtimeStatusKind,
      lastRefreshedAt
    ]
  );

  const handleMetadataSnapshotChange = useCallback(
    (
      updater: (
        previous: DomainMetadataSnapshotResponse | undefined
      ) => DomainMetadataSnapshotResponse | undefined
    ) => {
      queryClient.setQueryData<SystemStatusViewResponse | undefined>(
        queryKeys.systemStatusView(),
        (current) => {
          if (!current) return current;
          const nextMetadataSnapshot = updater(current.metadataSnapshot);
          if (!nextMetadataSnapshot) return current;
          return {
            ...current,
            metadataSnapshot: nextMetadataSnapshot
          };
        }
      );
      queryClient.setQueryData(queryKeys.domainMetadataSnapshot('all', 'all'), updater);
    },
    [queryClient]
  );

  return {
    data,
    systemStatusView,
    systemHealth,
    isLoading,
    isFetching,
    error,
    statusMeta,
    refresh,
    realtimeStatus,
    jobResourcesByKey,
    jobStates,
    managedContainerJobs,
    augmentedDataLayers,
    displayDataLayers,
    domainManagedContainerJobs,
    latestJobRuns,
    domainJobLogStreamJobs,
    operationalJobs,
    jobConsoleStreamJobs,
    summary,
    handleMetadataSnapshotChange
  };
}

export type UseSystemStatusViewModelResult = ReturnType<typeof useSystemStatusViewModel>;
