import type { ComponentPropsWithoutRef, ReactNode } from 'react';

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { cn } from '@/app/components/ui/utils';
import {
  DenseMetricCell,
  StatusChip,
  StatusStrip
} from '@/app/components/common/WorkspacePrimitives';

type StatusTone = 'default' | 'success' | 'warning' | 'danger' | 'focus';

export const CONFIGURATION_LIBRARY_VISIBLE_ROWS = 4;

const configurationLibraryTableViewportClass = 'max-h-[calc(1.85rem+(4.125rem*4))] overflow-auto';

export interface ConfigurationStatusItem {
  label: string;
  value?: ReactNode;
  tone?: StatusTone;
}

interface ConfigurationWorkbenchProps {
  status?: ReactNode;
  library: ReactNode;
  editor: ReactNode;
  className?: string;
  libraryClassName?: string;
  editorClassName?: string;
}

interface ConfigurationStatusStripProps extends ComponentPropsWithoutRef<'div'> {
  items: ConfigurationStatusItem[];
}

interface ConfigurationPanelCardProps {
  title: ReactNode;
  description?: ReactNode;
  kicker?: ReactNode;
  actions?: ReactNode;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}

interface ConfigurationMetricCardProps {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  className?: string;
  tone?: StatusTone;
}

export function ConfigurationWorkbench({
  status,
  library,
  editor,
  className,
  libraryClassName,
  editorClassName
}: ConfigurationWorkbenchProps) {
  return (
    <div className={cn('workstation-shell', className)}>
      {status}

      <div className={cn('min-w-0', libraryClassName)}>{library}</div>
      <div className={cn('min-w-0', editorClassName)}>{editor}</div>
    </div>
  );
}

export function ConfigurationEditorWithContext({
  editor,
  context,
  className
}: {
  editor: ReactNode;
  context?: ReactNode;
  className?: string;
}) {
  const hasContext = Boolean(context);

  return (
    <div
      className={cn(
        hasContext ? 'grid gap-2 xl:grid-cols-[minmax(0,1fr)_20rem]' : 'min-w-0',
        className
      )}
    >
      <div className="min-w-0">{editor}</div>
      {hasContext ? <div className="min-w-0">{context}</div> : null}
    </div>
  );
}

export function ConfigurationStatusStrip({
  items,
  className,
  ...props
}: ConfigurationStatusStripProps) {
  return (
    <StatusStrip className={cn('justify-between gap-1.5', className)} {...props}>
      {items.map((item) => (
        <StatusChip
          key={`${item.label}:${String(item.value ?? '')}`}
          tone={item.tone}
          className="min-w-0 max-w-full"
        >
          <span className="text-muted-foreground">{item.label}</span>
          {item.value !== undefined ? (
            <span className="truncate text-foreground">{item.value}</span>
          ) : null}
        </StatusChip>
      ))}
    </StatusStrip>
  );
}

export function ConfigurationPanelCard({
  title,
  description,
  kicker,
  actions,
  className,
  contentClassName,
  children
}: ConfigurationPanelCardProps) {
  return (
    <Card className={cn('mcm-panel', className)}>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          {kicker ? (
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              {kicker}
            </div>
          ) : null}
          <CardTitle className="text-sm">{title}</CardTitle>
          {description ? (
            <CardDescription className="text-xs leading-4">{description}</CardDescription>
          ) : null}
        </div>
        {actions ? <CardAction>{actions}</CardAction> : null}
      </CardHeader>
      <CardContent className={cn('space-y-3 p-3', contentClassName)}>{children}</CardContent>
    </Card>
  );
}

export function getConfigurationLibraryTableContainerProps() {
  return {
    className: configurationLibraryTableViewportClass,
    'data-configuration-library-viewport': 'table',
    'data-visible-rows': CONFIGURATION_LIBRARY_VISIBLE_ROWS
  } as const;
}

export function ConfigurationMetricCard({
  label,
  value,
  detail,
  className,
  tone = 'default'
}: ConfigurationMetricCardProps) {
  return (
    <DenseMetricCell
      label={label}
      value={value}
      detail={detail}
      tone={tone}
      className={cn('min-h-[3rem]', className)}
    />
  );
}
