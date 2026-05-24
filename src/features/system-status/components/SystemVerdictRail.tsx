import { AlertOctagon, CheckCircle2, TriangleAlert } from 'lucide-react';

import { StatusChip, type StatusChipTone } from '@/app/components/common/StatusChip';
import type { SystemStatusSummary } from '@/features/system-status/lib/systemStatusViewModel';
import {
  computeSystemVerdict,
  type SystemVerdict,
  type SystemVerdictIssueTone,
  type SystemVerdictLevel
} from '@/features/system-status/lib/systemVerdict';

export interface SystemVerdictRailProps {
  summary: SystemStatusSummary;
  /** Allow tests to inject a precomputed verdict instead of recomputing from summary. */
  verdict?: SystemVerdict;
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
export function SystemVerdictRail({ summary, verdict: precomputed }: SystemVerdictRailProps) {
  const verdict = precomputed ?? computeSystemVerdict(summary);
  const verdictTone = LEVEL_TONE[verdict.level];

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
    </section>
  );
}
