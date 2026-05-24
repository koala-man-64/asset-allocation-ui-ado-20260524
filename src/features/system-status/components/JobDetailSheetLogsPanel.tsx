import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Copy, Pause, Play, RefreshCw, Search, X } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { StatePanel } from '@/app/components/common/StatePanel';
import { ToggleGroup, ToggleGroupItem } from '@/app/components/ui/toggle-group';
import { DataService } from '@/services/DataService';
import {
  addConsoleLogStreamListener,
  addRealtimeStatusListener,
  buildJobLogTopic,
  buildJobLogTopics,
  isJobLogTopicForJob,
  requestRealtimeSubscription,
  requestRealtimeUnsubscription,
  type ConsoleLogStreamLine
} from '@/services/realtimeBus';
import {
  JobLogLineList,
  type JobLogLine
} from '@/features/system-status/components/JobLogLineList';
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

export interface JobDetailSheetLogsPanelProps {
  jobName: string;
  /**
   * Latest known start time for the selected job. When the value changes the
   * snapshot is refetched so a new execution always seeds the tail.
   */
  startTime?: string | null;
  /**
   * Effective status of the job — used to tailor the empty-state copy in
   * {@link JobLogLineList}.
   */
  jobStatus?: string | null;
}

type LogState = {
  lines: JobLogLine[];
  loading: boolean;
  error: string | null;
};

const INITIAL_LOG_STATE: LogState = {
  lines: [],
  loading: false,
  error: null
};

const IDLE_EMPTY_MESSAGE = `No console log lines were returned for the last ${JOB_LOG_SNAPSHOT_RUNS} executions.`;

/**
 * Logs tab content for the {@link JobDetailSheet}. Mirrors the lifecycle in
 * {@link JobLogStreamPanel} (snapshot fetch + topic subscription + realtime
 * line listener + autoscroll) but adds an explicit pause toggle so users can
 * freeze the visible feed while reading. While paused, incoming lines are
 * dropped — a fresh snapshot is fetched on resume so the tail rejoins live.
 */
export type JobLogStreamFilter = 'all' | 'stdout' | 'stderr';

export function JobDetailSheetLogsPanel({
  jobName,
  startTime,
  jobStatus
}: JobDetailSheetLogsPanelProps) {
  const [selectedExecutionName, setSelectedExecutionName] = useState<string | null>(null);
  const [logState, setLogState] = useState<LogState>(INITIAL_LOG_STATE);
  const [paused, setPaused] = useState(false);
  const [streamFilter, setStreamFilter] = useState<JobLogStreamFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const requestControllerRef = useRef<AbortController | null>(null);
  const logRequestSequenceRef = useRef(0);
  const realtimeStatusRef = useRef<string | null>(null);
  const logViewportRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const pausedRef = useRef(false);

  // Keep a ref mirror of `paused` so the realtime listener (registered once
  // per job) always reads the latest value without re-subscribing on toggle.
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const loadSnapshot = useCallback(() => {
    const requestSequence = logRequestSequenceRef.current + 1;
    logRequestSequenceRef.current = requestSequence;
    requestControllerRef.current?.abort();

    if (!jobName) {
      setLogState(INITIAL_LOG_STATE);
      return;
    }

    const controller = new AbortController();
    requestControllerRef.current = controller;

    setLogState({ lines: [], loading: true, error: null });
    DataService.getJobLogs(jobName, { runs: JOB_LOG_SNAPSHOT_RUNS }, controller.signal)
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
  }, [jobName]);

  // Reset autoscroll + execution selection whenever the active job or its run
  // anchor changes, then reload the snapshot.
  useEffect(() => {
    shouldAutoScrollRef.current = true;
    setSelectedExecutionName(null);
  }, [jobName, startTime]);

  useEffect(() => {
    loadSnapshot();
    return () => {
      requestControllerRef.current?.abort();
    };
  }, [loadSnapshot, startTime]);

  useEffect(() => {
    if (!jobName) {
      return;
    }
    const topics = buildJobLogTopics(jobName, selectedExecutionName);
    if (!topics.length) {
      return;
    }
    requestRealtimeSubscription(topics);
    return () => requestRealtimeUnsubscription(topics);
  }, [jobName, selectedExecutionName]);

  useEffect(() => {
    if (!jobName) {
      return;
    }
    return addConsoleLogStreamListener((detail) => {
      if (!isJobLogTopicForJob(detail.topic, jobName, selectedExecutionName)) {
        return;
      }
      if (pausedRef.current) {
        return;
      }

      const incoming = detail.lines
        .map((line: ConsoleLogStreamLine) => normalizeLogLine(line))
        .filter((line): line is JobLogLine => line !== null);

      if (!incoming.length) {
        return;
      }

      if (detail.topic === buildJobLogTopic(jobName)) {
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
  }, [jobName, selectedExecutionName]);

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
    if (!viewport || !shouldAutoScrollRef.current || paused) {
      return;
    }
    viewport.scrollTop = viewport.scrollHeight;
    setIsScrolledUp(false);
  }, [logState.lines, logState.loading, logState.error, paused]);

  const togglePause = useCallback(() => {
    setPaused((current) => {
      const next = !current;
      if (!next) {
        // Resuming: snap to bottom and refresh the snapshot so we rejoin live
        // without leaving a confusing gap from anything dropped while paused.
        shouldAutoScrollRef.current = true;
        setIsScrolledUp(false);
        loadSnapshot();
      }
      return next;
    });
  }, [loadSnapshot]);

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

  const handleStreamFilterChange = useCallback((next: string) => {
    // ToggleGroup fires '' when the active item is clicked again; ignore so
    // the user always has a selection.
    if (!next) return;
    setStreamFilter(next as JobLogStreamFilter);
  }, []);

  const hasActiveFilters = streamFilter !== 'all' || normalizedSearch.length > 0;
  const isFilteredEmpty =
    logState.lines.length > 0 && visibleLines.length === 0 && hasActiveFilters;

  const handleJumpToBottom = useCallback(() => {
    const viewport = logViewportRef.current;
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight;
    }
    shouldAutoScrollRef.current = true;
    setIsScrolledUp(false);
  }, []);

  const handleCopy = useCallback(async () => {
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
  }, [visibleLines]);

  if (!jobName) {
    return (
      <div className="px-4 pb-4">
        <StatePanel tone="empty" title="No job selected" message="Select a job to tail its logs." />
      </div>
    );
  }

  const feedback = getLogStreamFeedback(logState.error, 'job');

  return (
    <div className="space-y-3 px-4 pb-4" data-testid="job-sheet-logs-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Live Console Tail
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={streamFilter}
            onValueChange={handleStreamFilterChange}
            variant="outline"
            size="sm"
            aria-label="Filter log lines by stream"
            data-testid="job-sheet-logs-stream-filter"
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadSnapshot}
            disabled={logState.loading}
            data-testid="job-sheet-logs-refresh"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void handleCopy();
            }}
            disabled={visibleLines.length === 0}
            data-testid="job-sheet-logs-copy"
            aria-label="Copy visible log lines to clipboard"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy
          </Button>
          <Button
            type="button"
            variant={paused ? 'default' : 'outline'}
            size="sm"
            onClick={togglePause}
            data-testid="job-sheet-logs-pause"
            aria-pressed={paused}
          >
            {paused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            )}
          </Button>
        </div>
      </div>

      {paused ? (
        <p
          className="rounded border border-border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
          data-testid="job-sheet-logs-paused-banner"
        >
          Live tail paused. New lines arriving while paused are dropped — resume to rejoin the
          stream.
        </p>
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search lines…"
          aria-label="Search log lines"
          data-testid="job-sheet-logs-search"
          className="h-8 pl-7 pr-8 text-xs"
        />
        {searchQuery ? (
          <button
            type="button"
            aria-label="Clear log search"
            data-testid="job-sheet-logs-search-clear"
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            onClick={() => setSearchQuery('')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {isFilteredEmpty ? (
        <p
          className="rounded border border-border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
          data-testid="job-sheet-logs-stream-filter-empty"
        >
          No lines match the current filters. The live tail keeps every line buffered — clear the
          stream toggle or search to see the full feed.
        </p>
      ) : null}

      <div className="relative rounded-md border border-border bg-card/60">
        <JobLogLineList
          ref={logViewportRef}
          lines={visibleLines}
          loading={logState.loading}
          feedback={feedback}
          jobStatus={jobStatus}
          rowKeyPrefix={`${jobName}-sheet-log`}
          idleEmptyMessage={IDLE_EMPTY_MESSAGE}
          testId="job-sheet-logs-tail"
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
            data-testid="job-sheet-logs-jump-to-bottom"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            Jump to bottom
          </Button>
        ) : null}
      </div>
    </div>
  );
}
