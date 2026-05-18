import { describe, expect, it } from 'vitest';

import { effectiveJobStatus } from '@/features/system-status/lib/SystemStatusHelpers';

describe('effectiveJobStatus', () => {
  it('keeps the latest terminal run outcome when the job resource is suspended', () => {
    expect(effectiveJobStatus('success', 'Suspended')).toBe('success');
    expect(effectiveJobStatus('warning', 'Suspended')).toBe('warning');
    expect(effectiveJobStatus('failed', 'Suspended')).toBe('failed');
  });

  it('still treats a suspended job with no recorded run as pending', () => {
    expect(effectiveJobStatus(null, 'Suspended')).toBe('pending');
  });
});
