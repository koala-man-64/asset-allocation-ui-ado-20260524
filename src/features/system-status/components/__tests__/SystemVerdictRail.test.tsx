import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { SystemVerdictRail } from '@/features/system-status/components/SystemVerdictRail';
import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';

function makeSummary(overrides: Partial<SystemStatusSummary> = {}): SystemStatusSummary {
  return {
    jobsHealthy: { ok: 10, total: 10 },
    jobsFailing: { count: 0, worstCategory: null },
    jobsStuck: { count: 0, thresholdSeconds: 30 * 60 },
    domainCoverage: { green: 8, total: 8, percent: 100 },
    containerAppsHealthy: { ok: 3, total: 3 },
    refreshStatus: { label: 'Just now', detail: 'Connected', tone: 'connected' },
    ...overrides
  };
}

describe('SystemVerdictRail', () => {
  it('renders the green verdict with no issue chips when everything is healthy', () => {
    render(<SystemVerdictRail summary={makeSummary()} />);

    const rail = screen.getByTestId('system-verdict-rail');
    expect(rail).toHaveAttribute('data-level', 'green');
    expect(screen.getByTestId('system-verdict-rail-level')).toHaveTextContent('GREEN');
    expect(screen.getByTestId('system-verdict-rail-headline')).toHaveTextContent(
      'All systems healthy'
    );
    expect(screen.queryByTestId('system-verdict-rail-issues')).not.toBeInTheDocument();
  });

  it('renders red when there are failing jobs and surfaces the issue chip', () => {
    render(
      <SystemVerdictRail
        summary={makeSummary({ jobsFailing: { count: 2, worstCategory: 'Ingestion' } })}
      />
    );

    expect(screen.getByTestId('system-verdict-rail')).toHaveAttribute('data-level', 'red');
    expect(screen.getByTestId('system-verdict-rail-level')).toHaveTextContent('RED');
    expect(screen.getByTestId('system-verdict-rail-headline')).toHaveTextContent('2 jobs failing');
    expect(screen.getByTestId('system-verdict-rail-issue-jobs-failing')).toHaveTextContent(
      '2 jobs failing'
    );
    expect(screen.getByText(/Most failures in Ingestion/)).toBeInTheDocument();
  });

  it('renders yellow when only warnings are present', () => {
    render(
      <SystemVerdictRail
        summary={makeSummary({ jobsStuck: { count: 1, thresholdSeconds: 30 * 60 } })}
      />
    );

    expect(screen.getByTestId('system-verdict-rail')).toHaveAttribute('data-level', 'yellow');
    expect(screen.getByTestId('system-verdict-rail-level')).toHaveTextContent('YELLOW');
    expect(screen.getByTestId('system-verdict-rail-issue-jobs-stuck')).toBeInTheDocument();
  });

  it('honours a precomputed verdict prop (used by tests / Storybook injection)', () => {
    render(
      <SystemVerdictRail
        summary={makeSummary()}
        verdict={{
          level: 'red',
          headline: 'Custom headline',
          issues: [
            {
              key: 'custom',
              label: 'Custom issue',
              value: 'Custom detail',
              tone: 'critical'
            }
          ]
        }}
      />
    );

    expect(screen.getByTestId('system-verdict-rail-headline')).toHaveTextContent('Custom headline');
    expect(screen.getByTestId('system-verdict-rail-issue-custom')).toHaveTextContent(
      'Custom issue'
    );
  });
});
