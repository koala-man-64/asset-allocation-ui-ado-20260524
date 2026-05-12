import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { queryKeys } from '@/hooks/useDataQueries';
import { ApiError, backtestApi } from '@/services/backtestApi';
import { upsertRunningJobOverride } from '@/hooks/useSystemHealthJobOverrides';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

type QueryKeyLike = readonly string[];
const DEFAULT_INVALIDATION_KEYS = [queryKeys.systemStatusView()] as const;

function normalizeInvalidationKeys(
  queryKey: QueryKeyLike | ReadonlyArray<QueryKeyLike> = DEFAULT_INVALIDATION_KEYS
): QueryKeyLike[] {
  if (Array.isArray(queryKey[0])) {
    return (queryKey as ReadonlyArray<QueryKeyLike>).filter((entry) => entry.length > 0);
  }
  return [(queryKey as QueryKeyLike).filter(Boolean)];
}

export function useJobTrigger() {
  const queryClient = useQueryClient();
  const [triggeringJobs, setTriggeringJobs] = useState<Set<string>>(() => new Set());
  const triggeringJob = triggeringJobs.values().next().value ?? null;

  const triggerJob = async (
    jobName: string,
    queryKey: QueryKeyLike | ReadonlyArray<QueryKeyLike> = DEFAULT_INVALIDATION_KEYS
  ) => {
    setTriggeringJobs((previous) => {
      const next = new Set(previous);
      next.add(jobName);
      return next;
    });
    try {
      const response = await backtestApi.triggerJob(jobName);
      upsertRunningJobOverride(queryClient, {
        jobName,
        response
      });
      toast.success(`Triggered ${jobName}`);
      await Promise.all(
        normalizeInvalidationKeys(queryKey).map((key) =>
          queryClient.invalidateQueries({ queryKey: key })
        )
      );
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? `${err.status}: ${formatSystemStatusText(err.message)}`
          : formatSystemStatusText(err);
      toast.error(`Failed to trigger ${jobName}: ${message}`);
    } finally {
      setTriggeringJobs((previous) => {
        if (!previous.has(jobName)) return previous;
        const next = new Set(previous);
        next.delete(jobName);
        return next;
      });
    }
  };

  return {
    triggeringJob,
    triggerJob
  };
}
