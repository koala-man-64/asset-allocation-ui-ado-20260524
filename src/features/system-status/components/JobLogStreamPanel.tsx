import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDown, Copy, ExternalLink, ScrollText, Search, X } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/app/components/ui/toggle-group';
import {
  JobLogLineList,
  type JobLogLine
} from '@/features/system-status/components/JobLogLineList';
import { DataService } from '@/services/DataService';
import {
  addConsoleLogStreamListener,
  addRealtimeStatusListener,
  buildJobLogTopics,
  buildJobLogTopic,
  isJobLogTopicForJob,
  requestRealtimeSubscription,
  requestRealtimeUnsubscription,
  type ConsoleLogStreamLine
} from '@/services/realtimeBus';
import type { ResourceSignal } from '@/types/strategy';
import {
  effectiveJobStatus,
  formatTimeAgo,
  getAzureJobExecutionsUrl,
  getStatusBadge,
  getStatusIcon,
  normalizeAzureJobName,
  normalizeAzurePortalUrl
} from '@/features/system-status/lib/SystemStatusHelpers';
import { getLogStreamFeedback } from '@/features/system-status/lib/logStreamFeedback';
import {
  JOB_LOG_SNAPSHOT_RUNS,
  extractJobLogSelection,
  flattenLogLinesForCopy,
  isNearBottom,
  mergeLogLines,
  normalizeLogLine
} from '@/features/system-status/lib/jobLogStream';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const JOB_USAGE_REFRESH_INTERVAL_MS = 5_000;
const CPU_SIGNAL_NAMES = ['usagenanocores', 'cpupercent', 'cpupercentage', 'cpuusage'];
const MEMORY_SIGNAL_NAMES = [
  'usagebytes',
  'memoryworkingsetbytes',
  'memorybytes',
  'workingsetbytes',
  'memorypercent',
  'memoryusagepercent',
  'memoryusage'
];

export type JobLogStreamTarget = {
  name: string;
  label: string;
  layerName?: string | null;
  domainName?: string | null;
  jobUrl?: string | null;
  runningState?: string | null;
  recentStatus?: string | null;
  startTime?: string | null;
  signals?: ResourceSignal[] | null;
};

export interface JobLogStreamPanelProps {
  jobs: JobLogStreamTarget[];
  selectedJobName?: string;
  onSelectedJobNameChange?: (jobName: string) => void;
  kicker?: string;
  title?: string;
  description?: string;
  emptyDescription?: string;
}

type ConsoleTailLine = JobLogLine;

type LogState = {
  lines: ConsoleTailLine[];
  loading: boolean;
  error: string | null;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalizeSignalName(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function latestSignalTimestamp(signals: ResourceSignal[] | null | undefined): number {
  if (!Array.isArray(signals) || signals.length === 0) {
    return Number.NEGATIVE_INFINITY;
  }

  return signals.reduce((latest, signal) => {
    const timestamp = Date.parse(String(signal?.timestamp || '').trim());
    return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
  }, Number.NEGATIVE_INFINITY);
}

function preferNewerSignals(
  current: ResourceSignal[] | null | undefined,
  incoming: ResourceSignal[] | null | undefined
): ResourceSignal[] | null {
  const normalizedCurrent = Array.isArray(current) && current.length > 0 ? current : null;
  const normalizedIncoming = Array.isArray(incoming) && incoming.length > 0 ? incoming : null;

  if (!normalizedIncoming) {
    return normalizedCurrent;
  }
  if (!normalizedCurrent) {
    return normalizedIncoming;
  }

  return latestSignalTimestamp(normalizedIncoming) >= latestSignalTimestamp(normalizedCurrent)
    ? normalizedIncoming
    : normalizedCurrent;
}

function findJobResourceSignals(
  jobName: string,
  signals:
    | {
        name?: string | null;
        resourceType?: string | null;
        signals?: ResourceSignal[] | null;
      }[]
    | null
    | undefined
): ResourceSignal[] | null {
  const jobKey = normalizeAzureJobName(jobName);
  if (!jobKey || !Array.isArray(signals) || signals.length === 0) {
    return null;
  }

  const resource = signals.find((item) => {
    if (String(item?.resourceType || '').trim() !== 'Microsoft.App/jobs') {
      return false;
    }
    return normalizeAzureJobName(item?.name) === jobKey;
  });

  return Array.isArray(resource?.signals) && resource.signals.length > 0 ? resource.signals : null;
}

function findUsageSignal(
  signals: ResourceSignal[] | null | undefined,
  preferredNames: string[]
): ResourceSignal | null {
  if (!Array.isArray(signals) || signals.length === 0) {
    return null;
  }

  const normalizedSignals = signals.map((signal) => ({
    signal,
    name: normalizeSignalName(signal?.name)
  }));

  for (const preferredName of preferredNames) {
    const normalizedPreferredName = normalizeSignalName(preferredName);
    const exactMatch = normalizedSignals.find((entry) => entry.name === normalizedPreferredName);
    if (exactMatch) {
      return exactMatch.signal;
    }

    const broadMatch = normalizedSignals.find(
      (entry) =>
        entry.name &&
        (entry.name.includes(normalizedPreferredName) ||
          normalizedPreferredName.includes(entry.name))
    );
    if (broadMatch) {
      return broadMatch.signal;
    }
  }

  return null;
}

function formatMetricNumber(value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits
  }).format(value);
}

function formatPercent(value: number): string {
  return `${formatMetricNumber(value, value >= 10 ? 0 : 1)}%`;
}

function formatBinaryBytes(value: number): string {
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

function formatCpuCoresFromNanocores(value: number): string {
  const cores = value / 1_000_000_000;
  const maximumFractionDigits = cores >= 10 ? 1 : cores >= 1 ? 2 : 3;
  return `${formatMetricNumber(cores, maximumFractionDigits)} cores`;
}

function formatUsageValue(signal: ResourceSignal | null, metric: 'cpu' | 'memory'): string {
  if (!signal || !isFiniteNumber(signal.value)) {
    return '-';
  }

  const unit = normalizeSignalName(signal.unit);
  if (unit.includes('percent')) {
    return formatPercent(signal.value);
  }

  if (metric === 'cpu' && unit.includes('nanocore')) {
    return formatCpuCoresFromNanocores(signal.value);
  }

  if (metric === 'memory' && unit.includes('byte')) {
    return formatBinaryBytes(signal.value);
  }

  const suffix = String(signal.unit || '').trim();
  const value = formatMetricNumber(signal.value);
  return suffix ? `${value} ${suffix}` : value;
}

function jobDisplayRank(job: JobLogStreamTarget): number {
  const status = effectiveJobStatus(job.recentStatus, job.runningState);
  if (status === 'running') return 0;
  if (status === 'failed') return 1;
  if (status === 'warning') return 2;
  if (status === 'pending') return 3;
  return 4;
}

function jobStartEpoch(job: JobLogStreamTarget): number {
  const parsed = job.startTime ? Date.parse(job.startTime) : NaN;
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

function compareJobsByLabel(left: JobLogStreamTarget, right: JobLogStreamTarget): number {
  const labelComparison = left.label.localeCompare(right.label, undefined, {
    numeric: true,
    sensitivity: 'base'
  });
  if (labelComparison !== 0) {
    return labelComparison;
  }

  return left.name.localeCompare(right.name, undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function sortJobsForDisplay(jobs: JobLogStreamTarget[]): JobLogStreamTarget[] {
  return [...jobs].sort((left, right) => {
    const rankDiff = jobDisplayRank(left) - jobDisplayRank(right);
    if (rankDiff !== 0) {
      return rankDiff;
    }

    const startDiff = jobStartEpoch(right) - jobStartEpoch(left);
    if (startDiff !== 0) {
      return startDiff;
    }

    return compareJobsByLabel(left, right);
  });
}

function sortJobsForSelectOptions(jobs: JobLogStreamTarget[]): JobLogStreamTarget[] {
  return [...jobs].sort(compareJobsByLabel);
}

export function JobLogStreamPanel({
  jobs,
  selectedJobName: selectedJobNameProp,
  onSelectedJobNameChange,
  kicker = 'Execution Tails',
  title = 'Job Console Stream',
  description = 'Select one job to tail live logs. Keep the stream focused on the active execution instead of spreading attention across multiple noisy feeds.',
  emptyDescription = 'No Azure jobs are available to monitor.'
}: JobLogStreamPanelProps) {
  const isSelectedJobControlled = selectedJobNameProp !== undefined;
  const [internalSelectedJobName, setInternalSelectedJobName] = useState('');
  const selectedJobName = isSelectedJobControlled
    ? (selectedJobNameProp ?? '')
    : internalSelectedJobName;
  const [selectedExecutionName, setSelectedExecutionName] = useState<string | null>(null);
  const [liveSignals, setLiveSignals] = useState<ResourceSignal[] | null>(null);
  const [usageRefreshError, setUsageRefreshError] = useState<string | null>(null);
  const [logState, setLogState] = useState<LogState>({
    lines: [],
    loading: false,
    error: null
  });
  const [streamFilter, setStreamFilter] = useState<'all' | 'stdout' | 'stderr'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleLines = useMemo(() => {
    return logState.lines.filter((line) => {
      if (streamFilter !== 'all') {
        const stream = String(line.stream_s || '').trim().toLowerCase();
        if (stream !== streamFilter) return false;
      }
      if (normalizedSearch) {
        return line.message.toLowerCase().includes(normalizedSearch);
      }
      return true;
    });
  }, [logState.lines, streamFilter, normalizedSearch]);
  const requestControllerRef = useRef<AbortController | null>(null);
  const usageRequestControllerRef = useRef<AbortController | null>(null);
  const usageRequestInFlightRef = useRef(false);
  const logRequestSequenceRef = useRef(0);
  const realtimeStatusRef = useRef<string | null>(null);
  const logViewportRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const manualSelectionRef = useRef(false);
  const monitoredJobSelectId = useId();
  const sortedJobs = useMemo(() => sortJobsForDisplay(jobs), [jobs]);
  const selectOptionJobs = useMemo(() => sortJobsForSelectOptions(jobs), [jobs]);
  const updateSelectedJobName = useCallback(
    (jobName: string) => {
      if (!isSelectedJobControlled) {
        setInternalSelectedJobName(jobName);
      }
      onSelectedJobNameChange?.(jobName);
    },
    [isSelectedJobControlled, onSelectedJobNameChange]
  );
  const handleSelectedJobNameChange = useCallback(
    (jobName: string) => {
      manualSelectionRef.current = true;
      updateSelectedJobName(jobName);
    },
    [updateSelectedJobName]
  );
  const runningJobCount = useMemo(
    () =>
      sortedJobs.filter(
        (job) => effectiveJobStatus(job.recentStatus, job.runningState) === 'running'
      ).length,
    [sortedJobs]
  );

  const selectedJob = useMemo(
    () => sortedJobs.find((job) => job.name === selectedJobName) ?? null,
    [sortedJobs, selectedJobName]
  );
  const selectedJobStartTime = selectedJob?.startTime ?? null;
  const selectedJobEffectiveStatus = effectiveJobStatus(
    selectedJob?.recentStatus,
    selectedJob?.runningState
  );
  const selectedJobTopics = useMemo(
    () => (selectedJobName ? buildJobLogTopics(selectedJobName, selectedExecutionName) : []),
    [selectedExecutionName, selectedJobName]
  );
  const logFeedback = getLogStreamFeedback(logState.error, 'job');

  useEffect(() => {
    if (!sortedJobs.length) {
      manualSelectionRef.current = false;
      updateSelectedJobName('');
      setSelectedExecutionName(null);
      setLogState({ lines: [], loading: false, error: null });
      return;
    }

    const selectionStillExists = sortedJobs.some((job) => job.name === selectedJobName);
    const preferredJobName = sortedJobs[0]?.name ?? '';

    if (!selectionStillExists) {
      manualSelectionRef.current = false;
      updateSelectedJobName(preferredJobName);
      return;
    }

    if (
      !isSelectedJobControlled &&
      !manualSelectionRef.current &&
      preferredJobName &&
      selectedJobName !== preferredJobName
    ) {
      updateSelectedJobName(preferredJobName);
    }
  }, [isSelectedJobControlled, sortedJobs, selectedJobName, updateSelectedJobName]);

  useEffect(() => {
    return () => {
      requestControllerRef.current?.abort();
      usageRequestControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    shouldAutoScrollRef.current = true;
    setSelectedExecutionName(null);
    setLiveSignals(null);
    setUsageRefreshError(null);
    setStreamFilter('all');
    setSearchQuery('');
    setIsScrolledUp(false);
  }, [selectedJobName, selectedJobStartTime]);

  useEffect(() => {
    setLiveSignals((current) => preferNewerSignals(current, selectedJob?.signals ?? null));
  }, [selectedJob?.signals, selectedJobName]);

  const loadSnapshot = useCallback(() => {
    const requestSequence = logRequestSequenceRef.current + 1;
    logRequestSequenceRef.current = requestSequence;
    requestControllerRef.current?.abort();

    if (!selectedJobName) {
      setLogState({ lines: [], loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    requestControllerRef.current = controller;

    setLogState({ lines: [], loading: true, error: null });
    DataService.getJobLogs(selectedJobName, { runs: JOB_LOG_SNAPSHOT_RUNS }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted || logRequestSequenceRef.current !== requestSequence) {
          return;
        }
        const selection = extractJobLogSelection(response);
        setSelectedExecutionName(selection.executionName);
        setLogState({
          lines: selection.lines,
          loading: false,
          error: null
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || logRequestSequenceRef.current !== requestSequence) {
          return;
        }
        setSelectedExecutionName(null);
        setLogState({
          lines: [],
          loading: false,
          error: formatSystemStatusText(error)
        });
      });
  }, [selectedJobName]);

  useEffect(() => {
    loadSnapshot();
    return () => {
      requestControllerRef.current?.abort();
    };
  }, [loadSnapshot, selectedJobStartTime]);

  useEffect(() => {
    if (!selectedJobTopics.length) {
      return;
    }

    requestRealtimeSubscription(selectedJobTopics);
    return () => requestRealtimeUnsubscription(selectedJobTopics);
  }, [selectedJobTopics]);

  useEffect(() => {
    if (!selectedJobName) {
      return;
    }

    return addConsoleLogStreamListener((detail) => {
      if (!isJobLogTopicForJob(detail.topic, selectedJobName, selectedExecutionName)) {
        return;
      }

      const incoming = detail.lines
        .map((line: ConsoleLogStreamLine) => normalizeLogLine(line))
        .filter((line): line is ConsoleTailLine => line !== null);

      if (!incoming.length) {
        return;
      }

      if (detail.topic === buildJobLogTopic(selectedJobName)) {
        const liveExecutionName = incoming
          .map((line) => String(line.executionName || '').trim())
          .find((value) => value.length > 0);
        if (liveExecutionName && liveExecutionName !== selectedExecutionName) {
          setSelectedExecutionName(liveExecutionName);
        }
      }

      setLogState((current) => ({
        lines: mergeLogLines(current.lines, incoming),
        loading: false,
        error: null
      }));
    });
  }, [selectedExecutionName, selectedJobName]);

  useEffect(() => {
    return addRealtimeStatusListener((detail) => {
      const previousStatus = realtimeStatusRef.current;
      realtimeStatusRef.current = detail.status;
      if (
        detail.status === 'connected' &&
        (previousStatus === 'reconnecting' || previousStatus === 'unavailable')
      ) {
        loadSnapshot();
      }
    });
  }, [loadSnapshot]);

  useEffect(() => {
    const viewport = logViewportRef.current;
    if (!viewport || !shouldAutoScrollRef.current) {
      return;
    }
    viewport.scrollTop = viewport.scrollHeight;
    setIsScrolledUp(false);
  }, [logState.lines, logState.loading, logState.error, selectedJobName]);

  useEffect(() => {
    if (!selectedJobName) {
      setLiveSignals(null);
      return;
    }

    let isDisposed = false;

    const refreshSignals = async () => {
      if (usageRequestInFlightRef.current && !usageRequestControllerRef.current?.signal.aborted) {
        return;
      }

      const controller = new AbortController();
      usageRequestControllerRef.current = controller;
      usageRequestInFlightRef.current = true;

      try {
        const systemHealth = await DataService.getSystemHealth(
          { refresh: true },
          controller.signal
        );
        if (isDisposed || controller.signal.aborted) {
          return;
        }

        const nextSignals = findJobResourceSignals(selectedJobName, systemHealth.resources);
        setLiveSignals((current) => preferNewerSignals(current, nextSignals));
        setUsageRefreshError(null);
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          setUsageRefreshError('Showing last known metrics.');
          console.debug('[JobLogStreamPanel] live usage refresh failed', error);
        }
      } finally {
        if (usageRequestControllerRef.current === controller) {
          usageRequestControllerRef.current = null;
          usageRequestInFlightRef.current = false;
        }
      }
    };

    void refreshSignals();
    const intervalHandle = window.setInterval(() => {
      void refreshSignals();
    }, JOB_USAGE_REFRESH_INTERVAL_MS);

    return () => {
      isDisposed = true;
      window.clearInterval(intervalHandle);
      usageRequestControllerRef.current?.abort();
    };
  }, [selectedJobName]);

  if (!sortedJobs.length) {
    return (
      <Card className="gap-0">
        <CardHeader className="border-b border-border/40">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
            {kicker}
          </p>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            {title}
          </CardTitle>
          <CardDescription>{emptyDescription}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const executionUrl = getAzureJobExecutionsUrl(selectedJob?.jobUrl);
  const portalUrl = normalizeAzurePortalUrl(selectedJob?.jobUrl);
  const status = selectedJobEffectiveStatus;
  const usageSignals = preferNewerSignals(selectedJob?.signals, liveSignals);

  const hasActiveFilters = streamFilter !== 'all' || normalizedSearch.length > 0;
  const isFilteredEmpty =
    logState.lines.length > 0 && visibleLines.length === 0 && hasActiveFilters;

  const handleStreamFilterChange = (next: string) => {
    if (!next) return;
    setStreamFilter(next as 'all' | 'stdout' | 'stderr');
  };

  const handleJumpToBottom = () => {
    const viewport = logViewportRef.current;
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
    shouldAutoScrollRef.current = true;
    setIsScrolledUp(false);
  };

  const handleCopyLogs = async () => {
    if (visibleLines.length === 0) {
      toast.warning('Nothing to copy — the visible tail is empty.');
      return;
    }
    const flattened = flattenLogLinesForCopy(visibleLines);
    const clipboard =
      typeof navigator !== 'undefined' ? (navigator.clipboard ?? null) : null;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      toast.error('Clipboard is not available in this browser.');
      return;
    }
    try {
      await clipboard.writeText(flattened);
      toast.success(
        `Copied ${visibleLines.length} ${visibleLines.length === 1 ? 'line' : 'lines'} to clipboard`
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : 'Clipboard write failed';
      toast.error(`Failed to copy logs: ${message}`);
    }
  };
  const cpuSignal = findUsageSignal(usageSignals, CPU_SIGNAL_NAMES);
  const memorySignal = findUsageSignal(usageSignals, MEMORY_SIGNAL_NAMES);

  return (
    <Card className="h-full flex flex-col gap-0">
      <CardHeader className="gap-4 border-b border-border/40">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
              {kicker}
            </p>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{sortedJobs.length} jobs tracked</Badge>
            <Badge variant="outline">{runningJobCount} running</Badge>
            {executionUrl ? (
              <Button asChild variant="outline" size="sm">
                <a href={executionUrl} target="_blank" rel="noreferrer">
                  <ScrollText className="h-4 w-4" />
                  Execution History
                </a>
              </Button>
            ) : null}
            {portalUrl ? (
              <Button asChild variant="ghost" size="sm">
                <a href={portalUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Azure
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 overflow-hidden pt-6">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,340px)_1fr]">
          <div className="min-w-0 space-y-2">
            <label
              htmlFor={monitoredJobSelectId}
              className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground"
            >
              Monitored Job
            </label>
            <Select value={selectedJobName} onValueChange={handleSelectedJobNameChange}>
              <SelectTrigger
                id={monitoredJobSelectId}
                aria-label="Monitored job"
                className="min-w-0"
              >
                <SelectValue placeholder="Select a job" />
              </SelectTrigger>
              <SelectContent>
                {selectOptionJobs.map((job) => (
                  <SelectItem key={job.name} value={job.name}>
                    {job.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div
            data-testid="job-log-stream-summary-grid"
            className="grid min-w-0 gap-3 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]"
          >
            <div className="min-w-0 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                Status
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {getStatusIcon(status)}
                {getStatusBadge(status)}
              </div>
            </div>
            <div className="min-w-0 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                Layer / Domain
              </div>
              <div className="mt-2 break-words text-sm leading-5">
                {selectedJob?.layerName || '-'} / {selectedJob?.domainName || '-'}
              </div>
            </div>
            <div className="min-w-0 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                Run Start
              </div>
              <div className="mt-2 text-sm">
                {selectedJob?.startTime ? `${formatTimeAgo(selectedJob.startTime)} ago` : '-'}
              </div>
            </div>
            <div className="min-w-0 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                CPU Usage
              </div>
              <div className="mt-2 text-sm font-medium">{formatUsageValue(cpuSignal, 'cpu')}</div>
            </div>
            <div className="min-w-0 rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                Memory Usage
              </div>
              <div className="mt-2 text-sm font-medium">
                {formatUsageValue(memorySignal, 'memory')}
              </div>
            </div>
          </div>
        </div>

        {usageRefreshError ? (
          <div className="rounded-xl border border-mcm-mustard/45 bg-mcm-mustard/10 px-3 py-2 text-xs font-semibold text-mcm-walnut">
            {usageRefreshError}
          </div>
        ) : null}

        <div className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-paper/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mcm-walnut/15 px-3 py-2 text-xs font-semibold text-muted-foreground">
            <span>Live Console Tail</span>
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                type="single"
                value={streamFilter}
                onValueChange={handleStreamFilterChange}
                variant="outline"
                size="sm"
                aria-label="Filter log lines by stream"
                data-testid="job-log-stream-stream-filter"
              >
                <ToggleGroupItem value="all" aria-label="Show all streams">
                  All
                </ToggleGroupItem>
                <ToggleGroupItem value="stdout" aria-label="Show only stdout lines">
                  stdout
                </ToggleGroupItem>
                <ToggleGroupItem value="stderr" aria-label="Show only stderr lines">
                  stderr
                </ToggleGroupItem>
              </ToggleGroup>
              <span className="text-[11px] font-normal text-dim">
                {selectedJob ? selectedJob.name : 'No job selected'}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void handleCopyLogs();
                }}
                disabled={visibleLines.length === 0}
                data-testid="job-log-stream-copy"
                aria-label="Copy visible log lines to clipboard"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </div>

          <div className="border-b border-mcm-walnut/15 px-3 py-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search lines…"
                aria-label="Search log lines"
                data-testid="job-log-stream-search"
                className="h-8 pl-7 pr-8 text-xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear log search"
                  data-testid="job-log-stream-search-clear"
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  onClick={() => setSearchQuery('')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {isFilteredEmpty ? (
            <p
              className="mx-3 my-2 rounded border border-border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
              data-testid="job-log-stream-filter-empty"
            >
              No lines match the current filters. The live tail keeps every line buffered — clear
              the stream toggle or search to see the full feed.
            </p>
          ) : null}

          <div className="relative">
            <JobLogLineList
              ref={logViewportRef}
              lines={visibleLines}
              loading={logState.loading}
              feedback={logFeedback}
              jobStatus={status}
              rowKeyPrefix={`${selectedJobName}-stream-log`}
              idleEmptyMessage={`No console log lines were returned for the last ${JOB_LOG_SNAPSHOT_RUNS} executions.`}
              testId="job-log-stream-tail"
              highlightQuery={normalizedSearch}
              onScroll={(event) => {
                const atBottom = isNearBottom(event.currentTarget);
                shouldAutoScrollRef.current = atBottom;
                setIsScrolledUp((current) => (current === !atBottom ? current : !atBottom));
              }}
            />
            {isScrolledUp && visibleLines.length > 0 ? (
              <Button
                type="button"
                variant="default"
                size="sm"
                className="absolute bottom-3 right-3 shadow-md"
                onClick={handleJumpToBottom}
                data-testid="job-log-stream-jump-to-bottom"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                Jump to bottom
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
