import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import {
  JobLogLineList,
  splitForHighlight
} from '@/features/system-status/components/JobLogLineList';
import type { LogStreamFeedback } from '@/features/system-status/lib/logStreamFeedback';

const QUIET: LogStreamFeedback = { tone: 'none', message: null };

describe('JobLogLineList', () => {
  it('renders the loader while loading', () => {
    render(<JobLogLineList lines={[]} loading feedback={QUIET} />);

    expect(screen.getByText(/loading logs/i)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders the error feedback envelope', () => {
    render(
      <JobLogLineList
        lines={[]}
        loading={false}
        feedback={{ tone: 'error', message: 'boom' }}
      />
    );

    expect(screen.getByText(/Failed to load logs: boom/i)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders the info feedback envelope (e.g. "not configured")', () => {
    render(
      <JobLogLineList
        lines={[]}
        loading={false}
        feedback={{ tone: 'info', message: 'Live job logs are not configured.' }}
      />
    );

    expect(screen.getByText(/Live job logs are not configured\./)).toBeInTheDocument();
  });

  it('shows the running empty state when jobStatus is "running"', () => {
    render(<JobLogLineList lines={[]} loading={false} feedback={QUIET} jobStatus="running" />);

    expect(screen.getByText(/Waiting for live console output/i)).toBeInTheDocument();
  });

  it('shows the idleEmptyMessage when no lines and not running', () => {
    render(
      <JobLogLineList
        lines={[]}
        loading={false}
        feedback={QUIET}
        jobStatus="succeeded"
        idleEmptyMessage="Idle override copy."
      />
    );

    expect(screen.getByText('Idle override copy.')).toBeInTheDocument();
  });

  it('renders the log table with timestamp, stream and message columns', () => {
    render(
      <JobLogLineList
        lines={[
          {
            id: 'line-1',
            timestamp: '2026-03-11T12:00:01Z',
            stream_s: 'stdout',
            message: 'first line'
          },
          {
            id: 'line-2',
            timestamp: '2026-03-11T12:00:02Z',
            stream_s: 'stderr',
            message: 'second line'
          }
        ]}
        loading={false}
        feedback={QUIET}
      />
    );

    expect(screen.getByRole('columnheader', { name: 'timestamp' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'stream_s' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'message' })).toBeInTheDocument();
    expect(screen.getByText('first line')).toBeInTheDocument();
    expect(screen.getByText('second line')).toBeInTheDocument();
    expect(screen.getByText('stdout')).toBeInTheDocument();
    expect(screen.getByText('stderr')).toBeInTheDocument();
  });

  it('honours the limit prop and only renders the most recent lines', () => {
    render(
      <JobLogLineList
        lines={[
          { id: 'a', timestamp: null, stream_s: null, message: 'oldest' },
          { id: 'b', timestamp: null, stream_s: null, message: 'middle' },
          { id: 'c', timestamp: null, stream_s: null, message: 'newest' }
        ]}
        loading={false}
        feedback={QUIET}
        limit={2}
      />
    );

    expect(screen.queryByText('oldest')).not.toBeInTheDocument();
    expect(screen.getByText('middle')).toBeInTheDocument();
    expect(screen.getByText('newest')).toBeInTheDocument();
  });

  it('wraps highlightQuery substrings in <mark> elements, case-insensitive', () => {
    render(
      <JobLogLineList
        lines={[
          {
            id: 'line-1',
            timestamp: null,
            stream_s: 'stderr',
            message: 'ERROR: timeout after 30s; will retry timeout window'
          }
        ]}
        loading={false}
        feedback={QUIET}
        highlightQuery="timeout"
      />
    );

    const marks = screen.getAllByTestId('job-log-line-list-highlight');
    expect(marks).toHaveLength(2);
    for (const mark of marks) {
      expect(mark.tagName).toBe('MARK');
      expect(mark.textContent).toBe('timeout');
    }
  });

  it('omits <mark> when highlightQuery is empty or whitespace', () => {
    render(
      <JobLogLineList
        lines={[
          { id: 'line-1', timestamp: null, stream_s: null, message: 'plain line' }
        ]}
        loading={false}
        feedback={QUIET}
        highlightQuery="   "
      />
    );

    expect(screen.queryByTestId('job-log-line-list-highlight')).not.toBeInTheDocument();
    expect(screen.getByText('plain line')).toBeInTheDocument();
  });

  describe('splitForHighlight', () => {
    it('returns the whole message when query is empty', () => {
      expect(splitForHighlight('hello world', '')).toEqual(['hello world']);
    });

    it('splits around case-insensitive matches with stable odd-index match segments', () => {
      const segments = splitForHighlight('Foo BAR foo bar', 'foo');
      // Plain, match, plain, match, plain
      expect(segments).toEqual(['', 'Foo', ' BAR ', 'foo', ' bar']);
      // Verify the mod-2 stability assumption used by JobLogLineList.
      expect(segments[1].toLowerCase()).toBe('foo');
      expect(segments[3].toLowerCase()).toBe('foo');
    });

    it('escapes regex metacharacters in the query', () => {
      expect(splitForHighlight('a.b a*b a+b', '.')).toEqual(['a', '.', 'b a*b a+b']);
    });
  });
});
