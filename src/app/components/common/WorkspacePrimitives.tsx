import type { ComponentPropsWithoutRef, ReactNode } from 'react';

import { cn } from '@/app/components/ui/utils';
import { StatePanel } from './StatePanel';

type WorkstationLayout = 'standard' | 'explorer' | 'portfolio';
type StatusTone = 'default' | 'success' | 'warning' | 'danger' | 'focus';

interface DeskGridProps extends ComponentPropsWithoutRef<'div'> {
  variant?: WorkstationLayout;
}

const deskGridClassName: Record<WorkstationLayout, string> = {
  standard: 'desk-grid-standard',
  explorer: 'desk-grid-explorer',
  portfolio: 'desk-grid-portfolio'
};

export function DeskGrid({ variant = 'standard', className, ...props }: DeskGridProps) {
  return <div className={cn(deskGridClassName[variant], className)} {...props} />;
}

interface DeskPaneProps extends ComponentPropsWithoutRef<'section'> {
  as?: 'section' | 'aside' | 'div';
  scrollable?: boolean;
}

export function DeskPane({
  as = 'section',
  scrollable = false,
  className,
  children,
  ...props
}: DeskPaneProps) {
  const Comp = as === 'aside' ? 'aside' : as === 'div' ? 'div' : 'section';

  return (
    <Comp
      className={cn('dock-window flex min-h-0 flex-col', scrollable && 'overflow-auto', className)}
      {...props}
    >
      {children}
    </Comp>
  );
}

export function SubPanel({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cn('exception-item bg-background/45 p-3 shadow-none', className)} {...props} />
  );
}

interface CommandStripMetric {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  className?: string;
  valueClassName?: string;
  tone?: StatusTone;
}

interface CommandStripProps extends Omit<ComponentPropsWithoutRef<'section'>, 'title'> {
  kicker: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  metrics?: CommandStripMetric[];
  contentClassName?: string;
  sideClassName?: string;
  metricsClassName?: string;
}

export function CommandStrip({
  kicker,
  title,
  subtitle,
  actions,
  metrics,
  className,
  contentClassName,
  sideClassName,
  metricsClassName,
  ...props
}: CommandStripProps) {
  const hasSideContent = Boolean(actions) || Boolean(metrics?.length);

  return (
    <section className={cn('command-strip', className)} {...props}>
      <div className={cn('command-strip-main', contentClassName)}>
        <p className="command-strip-kicker">{kicker}</p>
        <h1 className="command-strip-title">{title}</h1>
        {subtitle ? <p className="command-strip-subtitle">{subtitle}</p> : null}
      </div>

      {hasSideContent ? (
        <div className={cn('command-strip-side', sideClassName)}>
          {actions ? <div className="command-strip-actions">{actions}</div> : null}
          {metrics?.length ? (
            <div className={cn('dense-metric-grid', metricsClassName)}>
              {metrics.map((metric, index) => (
                <DenseMetricCell
                  key={`${String(metric.label)}-${index}`}
                  label={metric.label}
                  value={metric.value}
                  detail={metric.detail}
                  icon={metric.icon}
                  className={metric.className}
                  valueClassName={metric.valueClassName}
                  tone={metric.tone}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

interface DockWindowProps extends Omit<ComponentPropsWithoutRef<'section'>, 'title'> {
  as?: 'section' | 'aside' | 'div';
  title?: ReactNode;
  kicker?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  bodyClassName?: string;
}

export function DockWindow({
  as = 'section',
  title,
  kicker,
  meta,
  actions,
  bodyClassName,
  className,
  children,
  ...props
}: DockWindowProps) {
  const Comp = as === 'aside' ? 'aside' : as === 'div' ? 'div' : 'section';
  const hasTitlebar = Boolean(title) || Boolean(kicker) || Boolean(meta) || Boolean(actions);

  return (
    <Comp className={cn('dock-window', className)} {...props}>
      {hasTitlebar ? (
        <div className="dock-titlebar">
          <div className="dock-titlebar-main">
            {kicker ? <div className="dock-titlebar-kicker">{kicker}</div> : null}
            {title ? <h2 className="dock-titlebar-title">{title}</h2> : null}
            {meta ? <div className="dock-titlebar-meta">{meta}</div> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn('dock-body', bodyClassName)}>{children}</div>
    </Comp>
  );
}

interface StatusChipProps extends ComponentPropsWithoutRef<'span'> {
  tone?: StatusTone;
}

export function StatusChip({ tone = 'default', className, ...props }: StatusChipProps) {
  return <span className={cn('status-chip', className)} data-tone={tone} {...props} />;
}

export function StatusStrip({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn('status-strip', className)} {...props} />;
}

interface MetricTileProps extends ComponentPropsWithoutRef<'div'> {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  valueClassName?: string;
  tone?: StatusTone;
}

export function DenseMetricCell({
  label,
  value,
  detail,
  icon,
  className,
  valueClassName,
  tone = 'default',
  ...props
}: MetricTileProps) {
  return (
    <div className={cn('dense-metric-cell', className)} data-tone={tone} {...props}>
      <div className="dense-metric-label">
        <span>{label}</span>
        {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      </div>
      <div className={cn('dense-metric-value', valueClassName)}>{value}</div>
      {detail ? <div className="dense-metric-detail">{detail}</div> : null}
    </div>
  );
}

export const MetricTile = DenseMetricCell;

interface CompactMetricStripProps extends ComponentPropsWithoutRef<'div'> {
  items?: MetricTileProps[];
}

export function CompactMetricStrip({
  items,
  children,
  className,
  ...props
}: CompactMetricStripProps) {
  return (
    <div className={cn('compact-metric-strip', className)} {...props}>
      {items?.map((item, index) => (
        <DenseMetricCell
          key={`${String(item.label)}-${index}`}
          {...item}
          className={cn('compact-metric-cell', item.className)}
        />
      ))}
      {children}
    </div>
  );
}

interface CompactMetaRowItem {
  label: ReactNode;
  value: ReactNode;
  tone?: StatusTone;
}

interface CompactMetaRowProps extends ComponentPropsWithoutRef<'div'> {
  items?: CompactMetaRowItem[];
}

export function CompactMetaRow({ items, children, className, ...props }: CompactMetaRowProps) {
  return (
    <div className={cn('compact-meta-row', className)} {...props}>
      {items?.map((item, index) => (
        <StatusChip key={`${String(item.label)}-${index}`} tone={item.tone}>
          <span className="text-muted-foreground">{item.label}</span>
          <span className="truncate text-foreground">{item.value}</span>
        </StatusChip>
      ))}
      {children}
    </div>
  );
}

interface InlineFieldRowProps extends ComponentPropsWithoutRef<'div'> {
  label: ReactNode;
  value: ReactNode;
}

export function InlineFieldRow({ label, value, className, ...props }: InlineFieldRowProps) {
  return (
    <div className={cn('inline-field-row', className)} {...props}>
      <span className="inline-field-row__label">{label}</span>
      <span className="inline-field-row__value">{value}</span>
    </div>
  );
}

export function DenseSectionBody({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn('dense-section-body', className)} {...props} />;
}

export function DensePanelGrid({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn('dense-panel-grid', className)} {...props} />;
}

export function KeyValueGrid({ className, ...props }: ComponentPropsWithoutRef<'dl'>) {
  return <dl className={cn('key-value-grid', className)} {...props} />;
}

interface KeyValueRowProps extends ComponentPropsWithoutRef<'div'> {
  label: ReactNode;
  value: ReactNode;
}

export function KeyValueRow({ label, value, className, ...props }: KeyValueRowProps) {
  return (
    <div className={cn('key-value-row', className)} {...props}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ExceptionQueue({ className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={cn('exception-queue', className)} {...props} />;
}

interface PersistentStatusBannerProps {
  tone: 'info' | 'warning' | 'error' | 'empty' | 'default';
  title: ReactNode;
  message: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  testId?: string;
}

export function PersistentStatusBanner({
  tone,
  title,
  message,
  icon,
  action,
  className,
  testId
}: PersistentStatusBannerProps) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} data-testid={testId}>
      <StatePanel
        tone={tone}
        title={title}
        message={message}
        icon={icon}
        action={action}
        className={className}
      />
    </div>
  );
}
