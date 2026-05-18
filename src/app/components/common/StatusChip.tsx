import type { ReactNode } from 'react';

import { cn } from '@/app/components/ui/utils';

export type StatusChipTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface StatusChipProps {
  tone: StatusChipTone;
  label: string;
  icon?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

const TONE_CLASSES: Record<StatusChipTone, string> = {
  success:
    'border-[color:var(--status-success)] bg-[color:var(--status-success)]/15 text-[color:var(--status-success)]',
  warning:
    'border-[color:var(--status-warning)] bg-[color:var(--status-warning)]/15 text-[color:var(--status-warning)]',
  danger:
    'border-[color:var(--status-danger)] bg-[color:var(--status-danger)]/15 text-[color:var(--status-danger)]',
  info: 'border-[color:var(--status-info)] bg-[color:var(--status-info)]/15 text-[color:var(--status-info)]',
  neutral: 'border-border text-muted-foreground bg-muted/40'
};

/**
 * Shared status pill used across System Status (Jobs Board, Coverage matrix
 * cells) and other operations surfaces. Matches the existing `getStatusBadge`
 * aesthetic: border + tinted background + 10px tracked uppercase text.
 *
 * Tones map onto the canonical `--status-success/--status-warning/--status-danger/--status-info`
 * CSS variables that ship from theme.css. `neutral` is the WCAG-AA fallback
 * used when a status has no defined tone (idle, unknown, suspended).
 */
export function StatusChip({
  tone,
  label,
  icon,
  className,
  'data-testid': testId
}: StatusChipProps) {
  return (
    <span
      data-slot="status-chip"
      data-tone={tone}
      data-testid={testId}
      className={cn(
        'label-caps inline-flex w-fit shrink-0 items-center gap-1 rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase',
        TONE_CLASSES[tone],
        className
      )}
    >
      {icon ? <span className="inline-flex shrink-0 items-center">{icon}</span> : null}
      <span>{label}</span>
    </span>
  );
}

/**
 * Map a job status token (running/pending/failed/warning/success/idle) onto
 * a StatusChip tone. Centralised so the Jobs Board, Coverage matrix, and any
 * future operations surface stay perfectly consistent.
 */
export function statusChipToneFor(status: string | null | undefined): StatusChipTone {
  const key = String(status || '')
    .trim()
    .toLowerCase();
  switch (key) {
    case 'success':
    case 'succeeded':
    case 'completed':
    case 'healthy':
    case 'ok':
      return 'success';
    case 'warning':
    case 'degraded':
    case 'stale':
      return 'warning';
    case 'failed':
    case 'failure':
    case 'error':
    case 'critical':
      return 'danger';
    case 'running':
    case 'processing':
    case 'inprogress':
    case 'starting':
    case 'queued':
    case 'waiting':
    case 'scheduling':
      return 'info';
    default:
      return 'neutral';
  }
}
