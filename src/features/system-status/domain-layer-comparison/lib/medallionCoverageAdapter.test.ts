import { describe, expect, it } from 'vitest';

import { computeDomainRowCoverage } from './medallionCoverageAdapter';

describe('computeDomainRowCoverage', () => {
  it('treats healthy / success / ok statuses as healthy and ignores casing', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: true, dataStatusKey: 'healthy' },
        { isConfigured: true, dataStatusKey: 'SUCCESS' },
        { isConfigured: true, dataStatusKey: 'Ok' }
      ])
    ).toEqual({ healthy: 3, configured: 3, total: 3, percent: 100 });
  });

  it('excludes unconfigured layers from numerator and denominator', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: true, dataStatusKey: 'healthy' },
        { isConfigured: false, dataStatusKey: 'healthy' },
        { isConfigured: true, dataStatusKey: 'stale' },
        { isConfigured: false, dataStatusKey: 'pending' }
      ])
    ).toEqual({ healthy: 1, configured: 2, total: 4, percent: 50 });
  });

  it('rounds the percent to the nearest integer', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: true, dataStatusKey: 'healthy' },
        { isConfigured: true, dataStatusKey: 'healthy' },
        { isConfigured: true, dataStatusKey: 'failed' }
      ]).percent
    ).toBe(67);
  });

  it('returns percent = null when no layers are configured', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: false, dataStatusKey: 'healthy' },
        { isConfigured: false, dataStatusKey: 'pending' }
      ])
    ).toEqual({ healthy: 0, configured: 0, total: 2, percent: null });
  });

  it('returns 0% when configured cells exist but none are healthy', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: true, dataStatusKey: 'failed' },
        { isConfigured: true, dataStatusKey: 'stale' }
      ]).percent
    ).toBe(0);
  });

  it('handles missing or null status keys gracefully', () => {
    expect(
      computeDomainRowCoverage([
        { isConfigured: true, dataStatusKey: '' },
        { isConfigured: true, dataStatusKey: null as unknown as string }
      ])
    ).toEqual({ healthy: 0, configured: 2, total: 2, percent: 0 });
  });
});
