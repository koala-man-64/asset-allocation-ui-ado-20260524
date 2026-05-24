import { describe, expect, it } from 'vitest';

import type { JobLogLine } from '@/features/system-status/components/JobLogLineList';
import { flattenLogLinesForCopy } from './jobLogStream';

function line(overrides: Partial<JobLogLine>): JobLogLine {
  return {
    id: 'id',
    timestamp: '2026-05-15T14:31:01Z',
    stream_s: 'stdout',
    message: 'message',
    executionName: null,
    ...overrides
  } as JobLogLine;
}

describe('flattenLogLinesForCopy', () => {
  it('renders rows as "<timestamp> [<stream>] <message>"', () => {
    expect(
      flattenLogLinesForCopy([
        line({ timestamp: '2026-05-15T14:31:01Z', stream_s: 'stdout', message: 'INFO ready' }),
        line({ timestamp: '2026-05-15T14:31:02Z', stream_s: 'stderr', message: 'ERROR boom' })
      ])
    ).toBe('2026-05-15T14:31:01Z [stdout] INFO ready\n2026-05-15T14:31:02Z [stderr] ERROR boom');
  });

  it('substitutes "-" for missing timestamp or stream so columns line up', () => {
    expect(
      flattenLogLinesForCopy([
        line({ timestamp: null, stream_s: null, message: 'orphan line' }),
        line({ timestamp: '', stream_s: '  ', message: 'still orphan' })
      ])
    ).toBe('- [-] orphan line\n- [-] still orphan');
  });

  it('returns an empty string for an empty input array', () => {
    expect(flattenLogLinesForCopy([])).toBe('');
  });

  it('preserves message content verbatim, including newlines (joins rows with \\n only)', () => {
    expect(
      flattenLogLinesForCopy([
        line({ timestamp: 't1', stream_s: 'stdout', message: 'line a' }),
        line({ timestamp: 't2', stream_s: 'stdout', message: 'line b' })
      ])
    ).toBe('t1 [stdout] line a\nt2 [stdout] line b');
  });
});
