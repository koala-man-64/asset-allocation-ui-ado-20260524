import { Badge } from '@/app/components/ui/badge';
import { cn } from '@/app/components/ui/utils';
import type { RankingWorkbenchSummary } from '@/features/rankings/lib/rankingWorkbenchSelectors';

interface RankingWorkbenchSummaryStripProps {
  schemaLabel: string;
  summaries: RankingWorkbenchSummary[];
  className?: string;
}

function toneClassName(tone: RankingWorkbenchSummary['tone']) {
  switch (tone) {
    case 'success':
      return 'border-mcm-teal/30 bg-mcm-teal/10';
    case 'warning':
      return 'border-mcm-mustard/35 bg-mcm-mustard/10';
    default:
      return 'border-border/60 bg-background/45';
  }
}

export function RankingWorkbenchSummaryStrip({
  schemaLabel,
  summaries,
  className
}: RankingWorkbenchSummaryStripProps) {
  return (
    <div className={cn('rounded-xl border border-border/60 bg-[#07101d] p-3', className)}>
      <div className="flex flex-wrap items-center gap-2 border-b border-border/50 pb-3">
        <Badge variant="secondary" className="font-mono text-[11px] uppercase tracking-[0.2em]">
          Active Workspace
        </Badge>
        <div className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-foreground">
          {schemaLabel}
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-5">
        {summaries.map((summary) => (
          <div
            key={summary.label}
            className={cn('rounded-lg border px-3 py-2.5', toneClassName(summary.tone))}
          >
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              {summary.label}
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-foreground">
              {summary.value}
            </div>
            <p className="mt-1 text-xs leading-4 text-muted-foreground">{summary.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
