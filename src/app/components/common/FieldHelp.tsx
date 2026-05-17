import type { ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';

import { Label } from '@/app/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { cn } from '@/app/components/ui/utils';

type TooltipSide = 'top' | 'right' | 'bottom' | 'left';

export function getFieldHelpId(controlId: string) {
  return `${controlId}-help`;
}

export function HelpTooltip({
  label,
  children,
  side = 'top',
  className
}: {
  label: string;
  children: ReactNode;
  side?: TooltipSide;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`${label} help`}
          className={cn(
            'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
            className
          )}
        >
          <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-sm text-left leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

export function FieldLabel({
  htmlFor,
  label,
  tooltip,
  descriptionId,
  side,
  className
}: {
  htmlFor: string;
  label: string;
  tooltip: string;
  descriptionId?: string;
  side?: TooltipSide;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      <HelpTooltip label={label} side={side}>
        {tooltip}
      </HelpTooltip>
      {descriptionId ? (
        <span id={descriptionId} className="sr-only">
          {tooltip}
        </span>
      ) : null}
    </div>
  );
}

export function MetadataLabel({
  label,
  tooltip,
  className
}: {
  label: string;
  tooltip: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 text-[11px] font-bold uppercase text-muted-foreground',
        className
      )}
    >
      <span>{label}</span>
      <HelpTooltip label={label}>{tooltip}</HelpTooltip>
    </div>
  );
}

export function InlineFieldHelp({
  label,
  tooltip,
  side,
  className
}: {
  label: string;
  tooltip: string;
  side?: TooltipSide;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      <span>{label}</span>
      <HelpTooltip label={label} side={side}>
        {tooltip}
      </HelpTooltip>
    </span>
  );
}
