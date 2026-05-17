import { describe, expect, it } from 'vitest';

import { formatStrategyWorkspaceError } from '@/features/strategies/lib/formatStrategyWorkspaceError';

describe('formatStrategyWorkspaceError', () => {
  it('replaces raw network fetch failures with a scoped fallback', () => {
    expect(
      formatStrategyWorkspaceError(
        new TypeError('Failed to fetch'),
        'Current allocations are temporarily unavailable.'
      )
    ).toBe(
      'Current allocations are temporarily unavailable. The control-plane API could not be reached from this browser session.'
    );
  });

  it('preserves non-network backend details', () => {
    expect(
      formatStrategyWorkspaceError(
        new Error('API Error: 404 Not Found [requestId=req-1] - Missing strategy'),
        'Unable to load the selected strategy.'
      )
    ).toBe('Missing strategy');
  });

  it('returns no message when there is no error', () => {
    expect(formatStrategyWorkspaceError(undefined, 'Unable to load the strategy library.')).toBe(
      ''
    );
  });

  it('falls back when the incoming error is empty', () => {
    expect(formatStrategyWorkspaceError(new Error(''), 'Unable to load the strategy library.')).toBe(
      'Unable to load the strategy library.'
    );
  });
});
