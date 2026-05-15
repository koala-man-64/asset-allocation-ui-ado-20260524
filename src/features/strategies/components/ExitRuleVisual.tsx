import type { ExitRule, ExitRuleVisualKey } from '@/types/strategy';
import { cn } from '@/app/components/ui/utils';
import {
  getExitRuleVisualKey,
  getExitRuleVisualLabel
} from '@/features/strategies/lib/strategyDraft';

interface ExitRuleVisualProps {
  rule: ExitRule;
  className?: string;
  compact?: boolean;
}

function percentLabel(value?: number | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '';
  }
  return `${Math.round(value * 100)}%`;
}

function valueLabel(rule: ExitRule): string {
  if (rule.type === 'rank_decay') {
    return rule.rankThreshold ? `Rank ${rule.rankThreshold}` : '';
  }
  if (rule.type === 'time_stop') {
    return rule.value ? `${rule.value} bars` : '';
  }
  if (rule.type === 'trailing_stop_atr') {
    return rule.value ? `${rule.value} ATR` : '';
  }
  return percentLabel(rule.value);
}

function visualAccent(key: ExitRuleVisualKey): string {
  if (key === 'take_profit_fixed') {
    return '#15803d';
  }
  if (key === 'trailing_stop_atr') {
    return '#b45309';
  }
  if (key === 'time_stop') {
    return '#2563eb';
  }
  if (key === 'rank_decay') {
    return '#7c3aed';
  }
  return '#dc2626';
}

function renderVisual(key: ExitRuleVisualKey, accent: string) {
  if (key === 'take_profit_fixed') {
    return (
      <>
        <path d="M10 76 C30 72 46 64 62 54 C78 44 94 33 114 20" stroke="#334155" />
        <path d="M10 34 H118" stroke={accent} strokeDasharray="5 4" />
        <circle cx="88" cy="34" r="4" fill={accent} />
      </>
    );
  }

  if (key === 'trailing_stop_pct') {
    return (
      <>
        <path d="M10 72 C28 62 42 54 58 34 C76 16 94 22 118 10" stroke="#334155" />
        <path d="M10 82 C30 76 46 68 64 50 C82 34 96 40 118 30" stroke={accent} />
        <path d="M64 50 L64 34" stroke={accent} strokeDasharray="3 3" />
      </>
    );
  }

  if (key === 'trailing_stop_atr') {
    return (
      <>
        <path d="M10 68 C28 58 46 48 66 32 C86 16 104 20 118 14" stroke="#334155" />
        <path d="M10 84 C28 74 46 64 66 50 C86 34 104 38 118 32" stroke={accent} />
        <path d="M66 32 V50" stroke={accent} strokeDasharray="2 4" />
        <path d="M76 28 V46" stroke={accent} strokeDasharray="2 4" />
      </>
    );
  }

  if (key === 'time_stop') {
    return (
      <>
        <path d="M12 64 H118" stroke="#334155" />
        <path d="M20 50 V78 M42 50 V78 M64 50 V78 M86 50 V78" stroke="#94a3b8" />
        <path d="M102 34 V84" stroke={accent} />
        <circle cx="102" cy="64" r="5" fill={accent} />
      </>
    );
  }

  if (key === 'rank_decay') {
    return (
      <>
        <path d="M16 76 H118" stroke="#334155" />
        <path d="M26 66 V76 M44 54 V76 M62 42 V76 M80 50 V76 M98 68 V76" stroke="#334155" />
        <path d="M12 58 H118" stroke={accent} strokeDasharray="5 4" />
        <circle cx="98" cy="68" r="4" fill={accent} />
      </>
    );
  }

  return (
    <>
      <path d="M10 26 C30 34 48 44 68 54 C88 64 102 70 118 74" stroke="#334155" />
      <path d="M10 60 H118" stroke={accent} strokeDasharray="5 4" />
      <circle cx="78" cy="60" r="4" fill={accent} />
    </>
  );
}

export function ExitRuleVisual({ rule, className, compact = false }: ExitRuleVisualProps) {
  const visualKey = getExitRuleVisualKey(rule);
  const label = getExitRuleVisualLabel(visualKey);
  const metric = valueLabel(rule);
  const accent = visualAccent(visualKey);

  return (
    <div
      className={cn(
        'rounded-xl border border-mcm-walnut/20 bg-mcm-paper/80 p-3 text-foreground',
        compact ? 'w-full' : 'min-h-[148px]',
        className
      )}
      role="img"
      aria-label={`${label} visual preview${metric ? `, ${metric}` : ''}`}
    >
      <svg
        className={cn('w-full', compact ? 'h-20' : 'h-24')}
        viewBox="0 0 128 92"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
        aria-hidden="true"
      >
        <rect x="4" y="6" width="120" height="80" rx="8" fill="#f8fafc" stroke="#d6d3d1" />
        {renderVisual(visualKey, accent)}
      </svg>
      <div className="mt-2 flex min-h-8 items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-foreground">{label}</span>
        {metric ? <span className="font-mono text-muted-foreground">{metric}</span> : null}
      </div>
    </div>
  );
}
