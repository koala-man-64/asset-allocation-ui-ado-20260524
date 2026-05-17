import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SystemStatusSummaryPanel } from '@/features/system-status/components/SystemStatusSummaryPanel';
import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';

function fixture(overrides: Partial<SystemStatusSummary> = {}): SystemStatusSummary {
  return {
    jobsHealthy: { ok: 8, total: 10 },
    jobsFailing: { count: 2, worstCategory: 'Data Pipelines' },
    jobsStuck: { count: 1, thresholdSeconds: 30 * 60 },
    domainCoverage: { green: 12, total: 15, percent: 80 },
    containerAppsHealthy: { ok: 4, total: 5 },
    refreshStatus: { label: '30s ago', detail: 'Realtime feed connected', tone: 'connected' },
    ...overrides
  };
}

describe('SystemStatusSummaryPanel', () => {
  it('renders six tiles with the expected testids', () => {
    render(<SystemStatusSummaryPanel summary={fixture()} />);
    expect(screen.getByTestId('system-status-kpi-strip')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-jobs-healthy')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-jobs-failing')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-jobs-stuck')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-domain-coverage')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-container-apps')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-refresh-status')).toBeInTheDocument();
  });

  it('shows healthy ratio and failing worst-category detail', () => {
    render(<SystemStatusSummaryPanel summary={fixture()} />);
    expect(screen.getByTestId('kpi-jobs-healthy').textContent).toContain('8/10');
    expect(screen.getByTestId('kpi-jobs-failing').textContent).toContain('Most failures in Data Pipelines');
  });

  it('shows "All tracked jobs green" detail when failing count is zero', () => {
    render(
      <SystemStatusSummaryPanel
        summary={fixture({ jobsFailing: { count: 0, worstCategory: null } })}
      />
    );
    expect(screen.getByTestId('kpi-jobs-failing').textContent).toContain('All tracked jobs green');
  });

  it('renders coverage percent in the detail line', () => {
    render(<SystemStatusSummaryPanel summary={fixture()} />);
    expect(screen.getByTestId('kpi-domain-coverage').textContent).toContain('80% coverage');
  });

  it('shows realtime degradation tone for the refresh tile', () => {
    render(
      <SystemStatusSummaryPanel
        summary={fixture({
          refreshStatus: {
            label: 'Reconnecting',
            detail: 'Last refresh 12s ago',
            tone: 'reconnecting'
          }
        })}
      />
    );
    expect(screen.getByTestId('kpi-refresh-status').textContent).toContain('Reconnecting');
  });
});
