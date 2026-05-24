import type { JobLogLine } from '@/features/system-status/components/JobLogLineList';
import { JOB_LOG_LINE_LIMIT } from '@/features/system-status/components/JobLogLineList';
import type { JobLogRunResponse, JobLogsResponse } from '@/services/apiService';
import {
  effectiveJobStatus,
  selectAnchoredJobRun
} from '@/features/system-status/lib/SystemStatusHelpers';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

export const JOB_LOG_SNAPSHOT_RUNS = 3;

export type JobLogSelection = {
  lines: JobLogLine[];
  executionName: string | null;
};

export function normalizeLogLine(
  line: Pick<JobLogLine, 'message' | 'timestamp' | 'stream_s' | 'executionName'> & {
    id?: string | null;
  }
): JobLogLine | null {
  let message = String(line.message || '').trim();
  if (!message) {
    return null;
  }

  const formatted = formatSystemStatusText(message);
  if (formatted) {
    message = formatted;
  }

  const timestamp = typeof line.timestamp === 'string' ? line.timestamp.trim() || null : null;
  const stream_s = typeof line.stream_s === 'string' ? line.stream_s.trim() || null : null;
  const executionName =
    typeof line.executionName === 'string' ? line.executionName.trim() || null : null;
  const id =
    typeof line.id === 'string' && line.id.trim()
      ? line.id.trim()
      : [timestamp || '', executionName || '', stream_s || '', message].join('|');

  return {
    id,
    timestamp,
    stream_s,
    message,
    executionName
  };
}

export function mergeLogLines(
  existing: JobLogLine[],
  incoming: JobLogLine[],
  limit = JOB_LOG_LINE_LIMIT
): JobLogLine[] {
  const next = [...existing];
  const windowed = new Set(existing.slice(-limit).map((line) => line.id));

  incoming.forEach((line) => {
    if (!line.message || windowed.has(line.id)) {
      return;
    }
    next.push(line);
    windowed.add(line.id);
    while (next.length > limit) {
      const removed = next.shift();
      if (removed && !next.some((candidate) => candidate.id === removed.id)) {
        windowed.delete(removed.id);
      }
    }
  });

  return next.slice(-limit);
}

function extractAnchoredJobLogRun(response: JobLogsResponse): JobLogRunResponse | null {
  return selectAnchoredJobRun(response?.runs ?? []);
}

function extractRunExecutionName(
  run: JobLogRunResponse | null,
  lines: JobLogLine[] = []
): string | null {
  const executionName = typeof run?.executionName === 'string' ? run.executionName.trim() : '';
  if (executionName) {
    return executionName;
  }

  for (const line of lines) {
    const lineExecutionName =
      typeof line.executionName === 'string' ? line.executionName.trim() : '';
    if (lineExecutionName) {
      return lineExecutionName;
    }
  }

  if (Array.isArray(run?.consoleLogs)) {
    for (const entry of run.consoleLogs) {
      const lineExecutionName =
        typeof entry?.executionName === 'string' ? entry.executionName.trim() : '';
      if (lineExecutionName) {
        return lineExecutionName;
      }
    }
  }

  return null;
}

function extractRunLogLines(run: JobLogRunResponse | null): JobLogLine[] {
  if (!run) {
    return [];
  }

  if (Array.isArray(run.consoleLogs) && run.consoleLogs.length > 0) {
    const consoleLines = run.consoleLogs
      .map((line) => normalizeLogLine(line))
      .filter((line): line is JobLogLine => line !== null)
      .slice(-JOB_LOG_LINE_LIMIT);
    if (consoleLines.length > 0) {
      return consoleLines;
    }
  }

  return (run.tail ?? [])
    .map((line) =>
      normalizeLogLine({
        message: String(line || ''),
        executionName: run.executionName,
        timestamp: run.startTime ?? null
      })
    )
    .filter((line): line is JobLogLine => line !== null)
    .slice(-JOB_LOG_LINE_LIMIT);
}

function orderedJobLogRunCandidates(response: JobLogsResponse): JobLogRunResponse[] {
  const runs = response?.runs ?? [];
  const anchoredRun = extractAnchoredJobLogRun(response);
  if (!anchoredRun) {
    return runs;
  }

  return [anchoredRun, ...runs.filter((run) => run !== anchoredRun)];
}

export function extractJobLogSelection(response: JobLogsResponse): JobLogSelection {
  let fallbackExecutionName: string | null = null;

  for (const run of orderedJobLogRunCandidates(response)) {
    const lines = extractRunLogLines(run);
    const executionName = extractRunExecutionName(run, lines);
    if (
      !fallbackExecutionName &&
      executionName &&
      effectiveJobStatus(run.status, null) === 'running'
    ) {
      fallbackExecutionName = executionName;
    }

    if (lines.length > 0) {
      return {
        lines,
        executionName
      };
    }
  }

  return { lines: [], executionName: fallbackExecutionName };
}

export function isNearBottom(element: HTMLElement, thresholdPx = 16): boolean {
  const remaining = element.scrollHeight - element.scrollTop - element.clientHeight;
  return remaining <= thresholdPx;
}

/**
 * Flatten the visible log lines into a plain-text block that's safe to drop
 * into a chat message, ticket, or email — the operator triage path we hear
 * about most. Each row is rendered as `<timestamp> [<stream>] <message>`
 * with `-` placeholders so columns stay aligned across rows that are missing
 * a timestamp or stream label. Lines are joined with newlines so paste flows
 * survive on Windows / Mac / Linux clipboards.
 */
export function flattenLogLinesForCopy(lines: JobLogLine[]): string {
  return lines
    .map((line) => {
      const timestamp = (line.timestamp ?? '').toString().trim() || '-';
      const stream = (line.stream_s ?? '').toString().trim() || '-';
      return `${timestamp} [${stream}] ${line.message}`;
    })
    .join('\n');
}
