import { InlineFieldHelp } from '@/app/components/common/FieldHelp';
import { Badge } from '@/app/components/ui/badge';
import { Checkbox } from '@/app/components/ui/checkbox';
import { cn } from '@/app/components/ui/utils';
import {
  REGIME_CODE_OPTIONS,
  formatRegimeCode,
  getBlockedRegimes,
  normalizeRegimeGate
} from '@/features/configurations/lib/regimeGate';
import type { RegimeGateConfig } from '@/types/strategy';

interface RegimeGateFieldsetProps {
  gate?: RegimeGateConfig | null;
  onChange: (next: RegimeGateConfig) => void;
  disabled?: boolean;
  title?: string;
  tooltip?: string;
  className?: string;
  optionGridClassName?: string;
}

export function RegimeGateFieldset({
  gate,
  onChange,
  disabled = false,
  title = 'Blocked Regimes',
  tooltip = 'Block this configuration when the current shared regime snapshot matches any selected regime.',
  className,
  optionGridClassName
}: RegimeGateFieldsetProps) {
  const normalizedGate = normalizeRegimeGate(gate);
  const blockedRegimes = getBlockedRegimes(normalizedGate);

  const toggleRegime = (value: RegimeGateConfig['blockedRegimes'][number], checked: boolean) => {
    const nextBlockedRegimes = checked
      ? [...blockedRegimes, value]
      : blockedRegimes.filter((regimeCode) => regimeCode !== value);
    onChange({ blockedRegimes: Array.from(new Set(nextBlockedRegimes)) });
  };

  return (
    <div
      className={cn('space-y-3 rounded-lg border border-border/60 bg-background p-4', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <InlineFieldHelp label={title} tooltip={tooltip} />
          <p className="mt-1 text-xs text-muted-foreground">
            Leave empty to keep the configuration active across all classified regimes.
          </p>
        </div>
        <Badge variant={blockedRegimes.length ? 'secondary' : 'outline'}>
          {blockedRegimes.length ? `${blockedRegimes.length} blocked` : 'No blocks'}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {blockedRegimes.length ? (
          blockedRegimes.map((regimeCode) => (
            <Badge key={regimeCode} variant="outline">
              {formatRegimeCode(regimeCode)}
            </Badge>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">
            This configuration stays active unless the runtime itself is unavailable.
          </span>
        )}
      </div>

      <div className={cn('grid gap-3 md:grid-cols-2 xl:grid-cols-4', optionGridClassName)}>
        {REGIME_CODE_OPTIONS.map((option) => {
          const selected = blockedRegimes.includes(option.value);
          return (
            <label
              key={option.value}
              className={cn(
                'flex items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
                selected
                  ? 'border-mcm-teal/45 bg-mcm-teal/10 text-foreground'
                  : 'border-border/60 bg-card text-muted-foreground',
                disabled && 'cursor-not-allowed opacity-70'
              )}
            >
              <Checkbox
                checked={selected}
                disabled={disabled}
                onCheckedChange={(checked) => toggleRegime(option.value, checked === true)}
              />
              <span>{option.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
