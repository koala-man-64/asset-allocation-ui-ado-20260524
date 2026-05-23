import { useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CirclePause,
  CirclePlay,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  ScrollText,
  Square
} from 'lucide-react';

import { Button } from '@/app/components/ui/button';
import { StatePanel } from '@/app/components/common/StatePanel';
import { queryKeys } from '@/hooks/useDataQueries';
import { useJobSuspend } from '@/hooks/useJobSuspend';
import { useJobTrigger } from '@/hooks/useJobTrigger';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
import {
  effectiveJobStatus,
  getAzureJobExecutionsUrl,
  isSuspendedJobRunningState,
  normalizeAzurePortalUrl
} from '@/features/system-status/lib/SystemStatusHelpers';

export interface JobDetailSheetActionsPanelProps {
  jobName: string;
  selectedJob?: OperationalJobTarget | null;
}

const STATUS_INVALIDATION_KEYS = [queryKeys.systemStatusView()] as const;

/**
 * Actions tab for {@link JobDetailSheet}. Provides per-job control actions
 * (trigger, stop, suspend/resume) plus quick links to Azure portal and
 * execution history. Mirrors the controls offered by
 * {@link MedallionCoveragePanelShell} so users get the same surface whether
 * they enter from the coverage grid or the jobs board.
 */
export function JobDetailSheetActionsPanel({
  jobName,
  selectedJob
}: JobDetailSheetActionsPanelProps) {
  const queryClient = useQueryClient();
  const { triggeringJob, triggerJob } = useJobTrigger();
  const { jobControl, setJobSuspended, stopJob } = useJobSuspend();

  const actionJobName = selectedJob?.name ?? jobName;
  const controlKind = selectedJob?.controlKind ?? 'container-app-job';
  const runningState = selectedJob?.runningState ?? null;
  const recentStatus = selectedJob?.recentStatus ?? null;

  const effective = effectiveJobStatus(recentStatus, runningState);
  const isSuspended = isSuspendedJobRunningState(runningState);
  const isRunning = effective === 'running';

  const isTriggering = triggeringJob === actionJobName;
  const isControlling =
    jobControl !== null && jobControl.jobName === actionJobName;
  const isStopping = isControlling && jobControl?.action === 'stop';
  const isResuming = isControlling && jobControl?.action === 'resume';
  const anyActionInFlight = isTriggering || isControlling;

  const portalUrl = useMemo(
    () => normalizeAzurePortalUrl(selectedJob?.jobUrl ?? null),
    [selectedJob?.jobUrl]
  );
  const executionUrl = useMemo(
    () => getAzureJobExecutionsUrl(selectedJob?.jobUrl ?? null),
    [selectedJob?.jobUrl]
  );

  const handleTrigger = useCallback(() => {
    if (!actionJobName) return;
    void triggerJob(actionJobName, STATUS_INVALIDATION_KEYS);
  }, [actionJobName, triggerJob]);

  const handleStop = useCallback(() => {
    if (!actionJobName) return;
    void stopJob(actionJobName, STATUS_INVALIDATION_KEYS);
  }, [actionJobName, stopJob]);

  const handleSuspendToggle = useCallback(() => {
    if (!actionJobName) return;
    void setJobSuspended(actionJobName, !isSuspended, STATUS_INVALIDATION_KEYS);
  }, [actionJobName, isSuspended, setJobSuspended]);

  const handleRefreshStatus = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.systemStatusView() });
  }, [queryClient]);

  if (!actionJobName) {
    return (
      <div className="px-4 pb-4">
        <StatePanel
          tone="empty"
          title="No actions available"
          message="Actions require a resolved job target."
        />
      </div>
    );
  }

  const triggerSupported = controlKind === 'container-app-job';

  return (
    <div className="space-y-4 px-4 pb-4" data-testid="job-sheet-actions-panel">
      <section className="rounded-md border border-border bg-card/60 p-3">
        <p className="page-kicker text-[10px]">Job control</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {triggerSupported ? (
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={anyActionInFlight || isRunning}
              onClick={handleTrigger}
              data-testid="job-sheet-actions-trigger"
            >
              {isTriggering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {isTriggering ? 'Triggering…' : 'Trigger run'}
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyActionInFlight || !isRunning}
            onClick={handleStop}
            data-testid="job-sheet-actions-stop"
          >
            {isStopping ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
            {isStopping ? 'Stopping…' : 'Stop run'}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyActionInFlight}
            onClick={handleSuspendToggle}
            data-testid="job-sheet-actions-suspend-toggle"
            aria-pressed={isSuspended}
          >
            {isResuming ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isSuspended ? (
              <CirclePlay className="h-3.5 w-3.5" />
            ) : (
              <CirclePause className="h-3.5 w-3.5" />
            )}
            {isResuming ? 'Resuming…' : isSuspended ? 'Resume job' : 'Suspend job'}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRefreshStatus}
            data-testid="job-sheet-actions-refresh"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh status
          </Button>
        </div>
      </section>

      {portalUrl || executionUrl ? (
        <section className="rounded-md border border-border bg-card/60 p-3">
          <p className="page-kicker text-[10px]">External links</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {executionUrl ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                data-testid="job-sheet-actions-execution-link"
              >
                <a href={executionUrl} target="_blank" rel="noreferrer">
                  <ScrollText className="h-3.5 w-3.5" />
                  Execution history
                </a>
              </Button>
            ) : null}
            {portalUrl ? (
              <Button
                asChild
                variant="ghost"
                size="sm"
                data-testid="job-sheet-actions-portal-link"
              >
                <a href={portalUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in Azure portal
                </a>
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
