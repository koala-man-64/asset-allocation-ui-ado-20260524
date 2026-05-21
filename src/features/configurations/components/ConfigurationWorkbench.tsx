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
  DeskGrid,
  DenseMetricCell,
  StatusChip,
  StatusStrip
} from '@/app/components/common/WorkspacePrimitives';

type StatusTone = 'default' | 'success' | 'warning' | 'danger' | 'focus';
type WorkbenchVariant = 'standard' | 'explorer' | 'portfolio';
type ConfigurationLibraryViewportVariant = 'table' | 'rail';

export const CONFIGURATION_LIBRARY_VISIBLE_ROWS = 4;

const configurationLibraryViewportClasses: Record<ConfigurationLibraryViewportVariant, string> = {
  table: 'max-h-[calc(2rem+(2.75rem*4))] overflow-auto',
  rail: 'max-h-[calc((7.25rem*4)+(0.75rem*3)+2rem)] overflow-y-auto'
};

export interface ConfigurationStatusItem {
  label: string;
  value?: ReactNode;
  tone?: StatusTone;
}

interface ConfigurationWorkbenchProps {
  status?: ReactNode;
  library: ReactNode;
  editor: ReactNode;
  rail?: ReactNode;
  variant?: WorkbenchVariant;
  className?: string;
  libraryClassName?: string;
  editorClassName?: string;
  railClassName?: string;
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

interface ConfigurationLibraryViewportProps extends ComponentPropsWithoutRef<'div'> {
  variant: ConfigurationLibraryViewportVariant;
}

export function ConfigurationWorkbench({
  status,
  library,
  editor,
  rail,
  variant = 'explorer',
  className,
  libraryClassName,
  editorClassName,
  railClassName
}: ConfigurationWorkbenchProps) {
  const hasRail = Boolean(rail);

  return (
    <div className={cn('workstation-shell', className)}>
      {status}

      <DeskGrid
        variant={variant}
        className={!hasRail ? 'xl:grid-cols-[18rem_minmax(0,1fr)]' : undefined}
      >
        <div className={cn('min-w-0', libraryClassName)}>{library}</div>
        <div className={cn('min-w-0', editorClassName)}>{editor}</div>
        {rail ? <div className={cn('min-w-0', railClassName)}>{rail}</div> : null}
      </DeskGrid>
    </div>
  );
}

export function ConfigurationStatusStrip({
  items,
  className,
  ...props
}: ConfigurationStatusStripProps) {
  return (
    <StatusStrip className={cn('justify-between gap-2', className)} {...props}>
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
      <CardHeader className="border-b border-border/40 px-4 py-3">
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
      <CardContent className={cn('space-y-4 p-4', contentClassName)}>{children}</CardContent>
    </Card>
  );
}

export function ConfigurationLibraryViewport({
  variant,
  className,
  ...props
}: ConfigurationLibraryViewportProps) {
  return (
    <div
      data-configuration-library-viewport={variant}
      data-visible-rows={CONFIGURATION_LIBRARY_VISIBLE_ROWS}
      className={cn('min-h-0', configurationLibraryViewportClasses[variant], className)}
      {...props}
    />
  );
}

export function getConfigurationLibraryTableContainerProps() {
  return {
    className: configurationLibraryViewportClasses.table,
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
      className={cn('min-h-[4rem]', className)}
    />
  );
}
