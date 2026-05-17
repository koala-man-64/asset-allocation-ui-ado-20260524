import type { ReactNode } from 'react';

export interface SummaryMetricProps {
  /** Short uppercase label rendered in the kicker slot. */
  label: string;
  /** Primary value. Strings render in font-mono; node values render as-is. */
  value: ReactNode;
  /** Supporting detail line shown beneath the value. */
  detail: string;
  /** Right-aligned icon. */
  icon: ReactNode;
  /** Optional data-testid for e2e selectors. */
  'data-testid'?: string;
}

/**
 * Dense KPI tile shared by AccountsSummaryPanel and SystemStatusSummaryPanel.
 * Mirror the analytical Bloomberg-ish density: small uppercase label, mono
 * value, smaller detail, right-aligned icon. The tile has a fixed minimum
 * height so a row of six lines up cleanly.
 */
export function SummaryMetric({
  label,
  value,
  detail,
  icon,
  'data-testid': testId
}: SummaryMetricProps) {
  const valueText = typeof value === 'string' ? value : '';
  const ariaLabel = [label, valueText, detail].filter(Boolean).join(' ');
  return (
    <div
      className="grid min-h-[58px] grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-sm border border-border bg-[#0b1326] px-2 py-1.5 shadow-none"
      data-testid={testId}
      aria-label={ariaLabel || undefined}
    >
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase text-muted-foreground">{label}</div>
        <div className="mt-0.5 break-words font-mono text-base font-semibold text-foreground">
          {value}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground" title={String(detail)}>
          {detail}
        </div>
      </div>
      <div className="text-muted-foreground">{icon}</div>
    </div>
  );
}
