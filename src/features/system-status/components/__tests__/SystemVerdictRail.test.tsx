import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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

  it('omits the CTA when no onAction handler is provided', () => {
    render(
      <SystemVerdictRail
        summary={makeSummary({ jobsFailing: { count: 1, worstCategory: null } })}
      />
    );

    expect(screen.queryByTestId('system-verdict-rail-action')).not.toBeInTheDocument();
  });

  it('omits the CTA when the issue does not map onto a navigation intent', () => {
    const onAction = vi.fn();

    render(
      <SystemVerdictRail
        summary={makeSummary({ containerAppsHealthy: { ok: 0, total: 1 } })}
        onAction={onAction}
      />
    );

    // container-apps-unhealthy is critical but has no rail-level navigation
    expect(screen.queryByTestId('system-verdict-rail-action')).not.toBeInTheDocument();
  });

  it('renders a "View failing jobs" CTA when jobs are failing and calls onAction', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();

    render(
      <SystemVerdictRail
        summary={makeSummary({ jobsFailing: { count: 2, worstCategory: null } })}
        onAction={onAction}
      />
    );

    const cta = screen.getByTestId('system-verdict-rail-action');
    expect(cta).toHaveTextContent('View failing jobs');
    expect(cta).toHaveAttribute('data-action-kind', 'view-failing-jobs');

    await user.click(cta);
    expect(onAction).toHaveBeenCalledWith({
      kind: 'view-failing-jobs',
      issueKey: 'jobs-failing',
      label: 'View failing jobs'
    });
  });

  it('renders a "View stuck jobs" CTA when stuck jobs are the leading issue', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();

    render(
      <SystemVerdictRail
        summary={makeSummary({ jobsStuck: { count: 3, thresholdSeconds: 30 * 60 } })}
        onAction={onAction}
      />
    );

    const cta = screen.getByTestId('system-verdict-rail-action');
    expect(cta).toHaveAttribute('data-action-kind', 'view-stuck-jobs');
    await user.click(cta);
    expect(onAction).toHaveBeenCalledWith({
      kind: 'view-stuck-jobs',
      issueKey: 'jobs-stuck',
      label: 'View stuck jobs'
    });
  });

  it('renders a "View coverage" CTA when low domain coverage leads', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();

    render(
      <SystemVerdictRail
        summary={makeSummary({
          domainCoverage: { green: 4, total: 10, percent: 40 }
        })}
        onAction={onAction}
      />
    );

    const cta = screen.getByTestId('system-verdict-rail-action');
    expect(cta).toHaveAttribute('data-action-kind', 'view-coverage');
    await user.click(cta);
    expect(onAction).toHaveBeenCalledWith({
      kind: 'view-coverage',
      issueKey: 'domain-coverage-low',
      label: 'View coverage'
    });
  });
});
