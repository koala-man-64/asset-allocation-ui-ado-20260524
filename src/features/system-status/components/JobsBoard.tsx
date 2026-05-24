import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';

import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { cn } from '@/app/components/ui/utils';
import { StatePanel } from '@/app/components/common/StatePanel';
import { effectiveJobStatus, normalizeAzureJobName } from '@/features/system-status/lib/SystemStatusHelpers';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
import { useJobSuspend } from '@/hooks/useJobSuspend';
import { useJobTrigger } from '@/hooks/useJobTrigger';

import {
  JobsBoardControls,
  type JobsBoardCategoryFilter,
  type JobsBoardStatusFilter
} from './JobsBoardControls';
import { JobsBoardRow } from './JobsBoardRow';

export interface JobsBoardProps {
  jobs: OperationalJobTarget[];
  onRefresh?: () => Promise<void> | void;
  isRefreshing?: boolean;
  isFetching?: boolean;
  /**
   * Drilldown handler — Story C1 wires this up to the JobDrilldownSheet.
   * Story B ships with a debug-log stub.
   */
  onSelectJob?: (job: OperationalJobTarget) => void;
  /**
   * Optional controlled status filter. When supplied, the board uses this
   * value instead of its internal state — lets the page seed the filter
   * from a deep link (e.g. the SystemVerdictRail "View failing jobs" CTA).
   */
  statusFilter?: JobsBoardStatusFilter;
  onStatusFilterChange?: (next: JobsBoardStatusFilter) => void;
}

function rowKey(job: OperationalJobTarget): string {
  return normalizeAzureJobName(job.name) || job.name;
}

function matchesSearch(job: OperationalJobTarget, query: string): boolean {
  if (!query) return true;
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = `${job.name} ${job.label}`.toLowerCase();
  return haystack.includes(needle);
}

function matchesStatusFilter(job: OperationalJobTarget, filter: JobsBoardStatusFilter): boolean {
  if (filter === 'all') return true;
  const status = effectiveJobStatus(job.recentStatus, job.runningState);
  if (filter === 'running') return status === 'running';
  if (filter === 'failed') return status === 'failed';
  if (filter === 'idle') return status !== 'running' && status !== 'failed';
  return true;
}

function matchesCategoryFilter(
  job: OperationalJobTarget,
  filter: JobsBoardCategoryFilter
): boolean {
  return filter === 'all' || job.category === filter;
}

/**
 * Primary mcm-panel that consolidates the operational jobs filter bar,
 * dense table, and the shared `StatusChip` primitive. Replaces
 * `OperationalJobMonitorPanel`.
 *
 * Story scope (AB#746):
 *   - Operational + standalone managed jobs only.
 *   - Ingestion jobs intentionally remain in the (future) Medallion Coverage
 *     Matrix; they are not flattened into this board.
 *   - Drilldown sheet ships in Story C1; `onSelectJob` is a stub for now.
 */
export function JobsBoard({
  jobs,
  onRefresh,
  isRefreshing = false,
  isFetching = false,
  onSelectJob,
  statusFilter,
  onStatusFilterChange
}: JobsBoardProps) {
  const { triggeringJob, triggerJob } = useJobTrigger();
  const { jobControl, setJobSuspended } = useJobSuspend();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<JobsBoardCategoryFilter>('all');
  const [internalStatus, setInternalStatus] = useState<JobsBoardStatusFilter>('all');
  const isStatusControlled = statusFilter !== undefined;
  const status = isStatusControlled ? statusFilter : internalStatus;
  const setStatus = (next: JobsBoardStatusFilter) => {
    if (!isStatusControlled) setInternalStatus(next);
    onStatusFilterChange?.(next);
  };

  const filteredRows = useMemo(
    () =>
      jobs.filter(
        (job) =>
          matchesSearch(job, search) &&
          matchesCategoryFilter(job, category) &&
          matchesStatusFilter(job, status)
      ),
    [jobs, search, category, status]
  );

  const handleRefresh = () => {
    void onRefresh?.();
  };

  const handleSelectJob = (job: OperationalJobTarget) => {
    if (onSelectJob) {
      onSelectJob(job);
      return;
    }
    // Story C1 wires the drilldown sheet; until then keep a debug breadcrumb
    // so QA can verify activation in pre-prod environments.
    if (typeof console !== 'undefined' && typeof console.debug === 'function') {
      console.debug('[JobsBoard] row activated', job.name);
    }
  };

  const handleTrigger = (job: OperationalJobTarget) => {
    void triggerJob(job.name);
  };

  const handleSuspend = (job: OperationalJobTarget) => {
    void setJobSuspended(job.name, true);
  };

  return (
    <section
      className="mcm-panel overflow-hidden"
      aria-labelledby="jobs-board-heading"
      data-testid="jobs-board-panel"
    >
      <div className="border-b border-border/40 px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="page-kicker">Operational Jobs</p>
            <h2 id="jobs-board-heading" className="font-display text-xl text-foreground">
              Jobs Board
            </h2>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Backtest, ranking, regime, intraday, broker auth, reconciliation, and cleanup jobs.
              Filter by category or status to focus the queue.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" data-testid="jobs-board-count">
              {filteredRows.length} jobs
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              data-testid="jobs-board-refresh"
            >
              <RefreshCw
                className={cn('h-4 w-4', (isRefreshing || isFetching) && 'animate-spin')}
              />
              Refresh
            </Button>
          </div>
        </div>

        <JobsBoardControls
          search={search}
          category={category}
          status={status}
          onSearchChange={setSearch}
          onCategoryChange={setCategory}
          onStatusChange={setStatus}
        />
      </div>

      {filteredRows.length === 0 ? (
        <div className="p-6">
          <StatePanel
            tone="empty"
            title="No jobs match"
            message="Relax filters to see the queue."
          />
        </div>
      ) : (
        <div className="p-6">
          <div className="overflow-x-auto rounded-sm border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 bg-[#121c32]">Job / Workflow</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Start</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Trigger / Source</TableHead>
                  <TableHead className="text-right">Records</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((job) => {
                  const key = rowKey(job);
                  return (
                    <JobsBoardRow
                      key={key}
                      jobKey={key}
                      job={job}
                      onSelect={handleSelectJob}
                      onTrigger={handleTrigger}
                      onSuspend={handleSuspend}
                      triggeringJob={triggeringJob}
                      jobControl={jobControl}
                    />
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </section>
  );
}
