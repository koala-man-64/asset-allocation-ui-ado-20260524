import { forwardRef, type UIEvent } from 'react';
import { Loader2 } from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import type { LogStreamFeedback } from '@/features/system-status/lib/logStreamFeedback';

export type JobLogLine = {
  id: string;
  timestamp?: string | null;
  stream_s?: string | null;
  message: string;
  executionName?: string | null;
};

export const JOB_LOG_LINE_LIMIT = 200;

export interface JobLogLineListProps {
  lines: JobLogLine[];
  loading: boolean;
  feedback: LogStreamFeedback;
  /** Effective status of the underlying job; used to tailor the empty-state copy. */
  jobStatus?: string | null;
  /** Stable key prefix so test queries and row keys stay disambiguated across instances. */
  rowKeyPrefix?: string;
  /** Optional override for the "no lines yet" wording when the job is not running. */
  idleEmptyMessage?: string;
  limit?: number;
  className?: string;
  testId?: string;
  onScroll?: (event: UIEvent<HTMLDivElement>) => void;
  /**
   * Optional case-insensitive substring; when supplied, each occurrence in a
   * line's message is wrapped in a `<mark>` so users can see where their
   * search hit matched. Filtering is the caller's job — this prop only
   * affects rendering of the matched lines.
   */
  highlightQuery?: string;
}

const HIGHLIGHT_REGEX_ESCAPE = /[.*+?^${}()|[\]\\]/g;

function escapeForRegex(value: string): string {
  return value.replace(HIGHLIGHT_REGEX_ESCAPE, '\\$&');
}

/**
 * Split a message into alternating `[plain, match, plain, match, ...]`
 * segments around case-insensitive occurrences of `query`. Empty leading or
 * trailing plain segments are kept so the segment count stays a stable mod-2
 * (even = plain text, odd = match) for downstream rendering.
 */
export function splitForHighlight(message: string, query: string): string[] {
  const needle = query.trim();
  if (!needle) return [message];
  const pattern = new RegExp(`(${escapeForRegex(needle)})`, 'gi');
  return message.split(pattern);
}

function formatConsoleTimestamp(timestamp?: string | null): string | null {
  const raw = String(timestamp || '').trim();
  if (!raw) {
    return null;
  }
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    return raw;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(new Date(parsed));
}

/**
 * Presentational console-tail list extracted from {@link JobLogStreamPanel}.
 *
 * The component itself owns no fetching or subscription state — callers feed it
 * the latest snapshot of merged log lines plus a {@link LogStreamFeedback}
 * envelope. The scroll viewport is forwarded so callers can implement their own
 * autoscroll / pause behaviour.
 */
export const JobLogLineList = forwardRef<HTMLDivElement, JobLogLineListProps>(
  function JobLogLineList(
    {
      lines,
      loading,
      feedback,
      jobStatus,
      rowKeyPrefix,
      idleEmptyMessage = 'No console log lines were returned for the most recent executions.',
      limit = JOB_LOG_LINE_LIMIT,
      className,
      testId = 'job-log-line-list',
      onScroll,
      highlightQuery
    },
    ref
  ) {
    const visibleLines = lines.length > limit ? lines.slice(-limit) : lines;
    const normalizedHighlight = (highlightQuery ?? '').trim();
    const showError = !loading && feedback.tone === 'error' && feedback.message;
    const showInfo = !loading && feedback.tone === 'info' && feedback.message;
    const showEmpty = !loading && feedback.tone === 'none' && visibleLines.length === 0;
    const showTable = !loading && feedback.tone === 'none' && visibleLines.length > 0;

    return (
      <div
        ref={ref}
        className={
          className ??
          'max-h-80 overflow-auto overflow-x-auto px-3 py-2 text-xs font-mono leading-relaxed'
        }
        data-testid={testId}
        onScroll={onScroll}
      >
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading logs…
          </div>
        ) : null}

        {showError ? (
          <div className="break-words text-destructive">
            Failed to load logs: {feedback.message}
          </div>
        ) : null}

        {showInfo ? <div className="text-muted-foreground">{feedback.message}</div> : null}

        {showEmpty ? (
          <div className="text-muted-foreground">
            {jobStatus === 'running'
              ? 'Waiting for live console output from the running execution.'
              : idleEmptyMessage}
          </div>
        ) : null}

        {showTable ? (
          <Table className="min-w-full text-xs">
            <TableHeader>
              <TableRow className="hover:[&>td]:bg-transparent">
                <TableHead>timestamp</TableHead>
                <TableHead>stream_s</TableHead>
                <TableHead className="min-w-[28rem]">message</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleLines.map((line, index) => (
                <TableRow
                  key={`${rowKeyPrefix ?? testId}-${line.id || index}`}
                  data-testid={`${testId}-row`}
                >
                  <TableCell className="align-top text-[11px] text-muted-foreground">
                    {formatConsoleTimestamp(line.timestamp) || '-'}
                  </TableCell>
                  <TableCell className="align-top uppercase tracking-wide">
                    {line.stream_s || '-'}
                  </TableCell>
                  <TableCell className="min-w-[28rem] whitespace-pre-wrap break-words align-top text-foreground">
                    {normalizedHighlight
                      ? splitForHighlight(line.message, normalizedHighlight).map((segment, idx) =>
                          idx % 2 === 1 ? (
                            <mark
                              key={`${line.id}-mark-${idx}`}
                              className="rounded-sm bg-[color:var(--status-warning)]/30 px-0.5 text-foreground"
                              data-testid={`${testId}-highlight`}
                            >
                              {segment}
                            </mark>
                          ) : (
                            segment
                          )
                        )
                      : line.message}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </div>
    );
  }
);
