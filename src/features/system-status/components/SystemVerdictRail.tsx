import { AlertOctagon, ArrowRight, CheckCircle2, TriangleAlert } from 'lucide-react';

import { Button } from '@/app/components/ui/button';
import { StatusChip, type StatusChipTone } from '@/app/components/common/StatusChip';
import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';
import {
  computeSystemVerdict,
  type SystemVerdict,
  type SystemVerdictIssueTone,
  type SystemVerdictLevel
} from '@/features/system-status/lib/systemVerdict';

export type SystemVerdictRailActionKind =
  | 'view-failing-jobs'
  | 'view-stuck-jobs'
  | 'view-coverage';

export interface SystemVerdictRailAction {
  kind: SystemVerdictRailActionKind;
  /** Stable key of the issue this action is derived from. */
  issueKey: string;
  label: string;
}

export interface SystemVerdictRailProps {
  summary: SystemStatusSummary;
  /** Allow tests to inject a precomputed verdict instead of recomputing from summary. */
  verdict?: SystemVerdict;
  /**
   * Optional callback invoked when the user clicks the rail's primary CTA.
   * Lets the page navigate to the most relevant tab (and seed filters) without
   * the rail itself needing to know about page layout.
   */
  onAction?: (action: SystemVerdictRailAction) => void;
}

/** Map an issue onto the most useful navigation intent, or null when no CTA fits. */
function actionForFirstIssue(verdict: SystemVerdict): SystemVerdictRailAction | null {
  const issue = verdict.issues[0];
  if (!issue) return null;
  switch (issue.key) {
    case 'jobs-failing':
      return {
        kind: 'view-failing-jobs',
        issueKey: issue.key,
        label: 'View failing jobs'
      };
    case 'jobs-stuck':
      return {
        kind: 'view-stuck-jobs',
        issueKey: issue.key,
        label: 'View stuck jobs'
      };
    case 'domain-coverage-low':
      return { kind: 'view-coverage', issueKey: issue.key, label: 'View coverage' };
    default:
      return null;
  }
}

const LEVEL_TONE: Record<SystemVerdictLevel, StatusChipTone> = {
  green: 'success',
  yellow: 'warning',
  red: 'danger'
};

const LEVEL_LABEL: Record<SystemVerdictLevel, string> = {
  green: 'GREEN',
  yellow: 'YELLOW',
  red: 'RED'
};

const ISSUE_TONE: Record<SystemVerdictIssueTone, StatusChipTone> = {
  critical: 'danger',
  warning: 'warning',
  info: 'info'
};

function VerdictIcon({ level }: { level: SystemVerdictLevel }) {
  switch (level) {
    case 'green':
      return <CheckCircle2 className="h-4 w-4 text-mcm-teal" />;
    case 'yellow':
      return <TriangleAlert className="h-4 w-4 text-mcm-mustard" />;
    case 'red':
      return <AlertOctagon className="h-4 w-4 text-mcm-rust" />;
  }
}

/**
 * Top-of-page "what does this system look like right now?" rail.
 *
 * Rolls the {@link SystemStatusSummary} into a single verdict chip plus up to
 * three contributing-issue chips. Sits above {@link SystemStatusSummaryPanel}
 * so operators can see the headline state without parsing the full KPI strip.
 * The rail is purely informational — actions live on the existing tabs and
 * the per-job drilldown sheet.
 */
export function SystemVerdictRail({
  summary,
  verdict: precomputed,
  onAction
}: SystemVerdictRailProps) {
  const verdict = precomputed ?? computeSystemVerdict(summary);
  const verdictTone = LEVEL_TONE[verdict.level];
  const action = onAction ? actionForFirstIssue(verdict) : null;

  return (
    <section
      aria-label="System verdict rail"
      role="status"
      data-testid="system-verdict-rail"
      data-level={verdict.level}
      className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card/60 px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <VerdictIcon level={verdict.level} />
        <StatusChip
          tone={verdictTone}
          label={LEVEL_LABEL[verdict.level]}
          data-testid="system-verdict-rail-level"
        />
        <span
          className="text-sm font-semibold text-foreground"
          data-testid="system-verdict-rail-headline"
        >
          {verdict.headline}
        </span>
      </div>

      {verdict.issues.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-2"
          data-testid="system-verdict-rail-issues"
        >
          {verdict.issues.map((issue) => (
            <span
              key={issue.key}
              className="inline-flex items-center gap-2"
              title={issue.value}
              data-testid={`system-verdict-rail-issue-${issue.key}`}
            >
              <StatusChip tone={ISSUE_TONE[issue.tone]} label={issue.label} />
              <span className="text-xs text-muted-foreground">{issue.value}</span>
            </span>
          ))}
        </div>
      ) : null}

      {action && onAction ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto"
          data-testid="system-verdict-rail-action"
          data-action-kind={action.kind}
          onClick={() => onAction(action)}
        >
          {action.label}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      ) : null}
    </section>
  );
}
