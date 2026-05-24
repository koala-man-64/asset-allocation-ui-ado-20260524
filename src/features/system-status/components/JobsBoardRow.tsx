import type { KeyboardEvent, MouseEvent } from 'react';
import {
  Activity,
  ExternalLink,
  KeyRound,
  Layers3,
  Loader2,
  Maximize2,
  Orbit,
  Play,
  RefreshCw,
  Square,
  TestTubeDiagonal,
  Workflow
} from 'lucide-react';

import { Button, buttonVariants } from '@/app/components/ui/button';
import { TableCell, TableRow } from '@/app/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { cn } from '@/app/components/ui/utils';
import { StatusChip, statusChipToneFor } from '@/app/components/common/StatusChip';
import {
  effectiveJobStatus,
  formatDuration,
  formatRecordCount,
  formatTimestamp,
  getAzureJobPortalUrl,
  getAzurePortalUrl,
  getStatusIcon,
  toJobStatusLabel
} from '@/features/system-status/lib/SystemStatusHelpers';
import {
  OPERATIONAL_JOB_CATEGORY_LABELS,
  type OperationalJobCategory,
  type OperationalJobTarget
} from '@/features/system-status/lib/operationalJobs';

const CATEGORY_ICON: Record<OperationalJobCategory, typeof Activity> = {
  backtest: TestTubeDiagonal,
  ranking: Layers3,
  regime: Orbit,
  'intraday-monitoring': Activity,
  'broker-connectivity': KeyRound,
  'results-reconciliation': RefreshCw,
  'symbol-cleanup': Workflow,
  'other-operational': Workflow
};

export interface JobsBoardRowProps {
  job: OperationalJobTarget;
  jobKey: string;
  onSelect: (job: OperationalJobTarget) => void;
  onTrigger: (job: OperationalJobTarget) => void;
  onSuspend: (job: OperationalJobTarget) => void;
  triggeringJob: string | null;
  jobControl: { jobName: string; action: 'suspend' | 'resume' | 'stop' } | null;
}

function formatOptionalTimestamp(value?: string | null): string {
  if (!value) return '-';
  return `${formatTimestamp(value)} ago`;
}

function stopPropagation(event: MouseEvent | KeyboardEvent) {
  event.stopPropagation();
}

export function JobsBoardRow({
  job,
  jobKey,
  onSelect,
  onTrigger,
  onSuspend,
  triggeringJob,
  jobControl
}: JobsBoardRowProps) {
  const status = effectiveJobStatus(job.recentStatus, job.runningState);
  const isRunning = status === 'running';
  const isContainerApp = job.controlKind === 'container-app';
  const isBusy =
    triggeringJob === job.name ||
    (jobControl?.jobName === job.name &&
      (jobControl.action === 'stop' || jobControl.action === 'suspend'));
  const controlsDisabled =
    isContainerApp || Boolean(triggeringJob) || Boolean(jobControl);
  const jobPortalUrl = isContainerApp
    ? getAzurePortalUrl(job.jobUrl)
    : getAzureJobPortalUrl(job.jobUrl);
  const resourceLabel = isContainerApp ? 'Azure container app' : 'Azure job';
  const managedLabel = isContainerApp ? 'Managed Container App' : 'Managed job';
  const CategoryIcon = CATEGORY_ICON[job.category];

  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(job);
    }
  };

  const handleAction = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (isRunning) {
      onSuspend(job);
      return;
    }
    onTrigger(job);
  };

  return (
    <TableRow
      role="button"
      tabIndex={0}
      data-testid={`jobs-board-row-${jobKey}`}
      onClick={() => onSelect(job)}
      onKeyDown={handleKeyDown}
      className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
    >
      <TableCell className="sticky left-0 z-10 bg-card min-w-[18rem]">
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{job.name}</div>
          <div className="mt-1 text-xs capitalize text-muted-foreground">
            {job.jobType ? job.jobType.replaceAll('-', ' ') : managedLabel}
          </div>
        </div>
      </TableCell>
      <TableCell className="min-w-[10rem]">
        <StatusChip
          tone="info"
          label={OPERATIONAL_JOB_CATEGORY_LABELS[job.category]}
          icon={<CategoryIcon className="h-3 w-3" />}
          data-testid={`jobs-board-row-${jobKey}-category`}
        />
      </TableCell>
      <TableCell className="min-w-[8rem]">
        <div className="flex items-center gap-2">
          {getStatusIcon(status)}
          <StatusChip
            tone={statusChipToneFor(status)}
            label={toJobStatusLabel(status)}
            data-testid={`jobs-board-row-${jobKey}-status`}
          />
        </div>
      </TableCell>
      <TableCell className="num-cell font-mono text-sm">
        {formatOptionalTimestamp(job.startTime)}
      </TableCell>
      <TableCell className="num-cell font-mono text-sm">{formatDuration(job.duration)}</TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {job.triggeredBy || job.runningState || '-'}
      </TableCell>
      <TableCell className="num-cell font-mono text-sm text-right">
        {formatRecordCount(job.recordsProcessed)}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1" onClick={stopPropagation}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(job);
                }}
                data-testid={`jobs-board-row-${jobKey}-open-drilldown`}
                aria-label={`Open ${job.name} drilldown`}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">Open drilldown</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              {jobPortalUrl ? (
                <a
                  href={jobPortalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={stopPropagation}
                  onKeyDown={stopPropagation}
                  className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'h-8 w-8')}
                  aria-label={`Open ${job.name} in Azure`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  disabled
                  aria-label={`No Azure job link for ${job.name}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </Button>
              )}
            </TooltipTrigger>
            <TooltipContent side="left">
              {jobPortalUrl ? `Open ${resourceLabel}` : 'Azure link unavailable'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                disabled={controlsDisabled}
                onClick={handleAction}
                aria-label={
                  isContainerApp
                    ? `No run control for ${job.name}`
                    : isRunning
                      ? `Stop ${job.name}`
                      : `Run ${job.name}`
                }
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isRunning ? (
                  <Square className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">
              {isContainerApp
                ? 'Long-running Container App'
                : isRunning
                  ? 'Stop job'
                  : 'Run job'}
            </TooltipContent>
          </Tooltip>
        </div>
      </TableCell>
    </TableRow>
  );
}
