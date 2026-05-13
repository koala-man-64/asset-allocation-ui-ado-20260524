import type { ReactNode } from 'react';

import { CommandStrip } from '@/app/components/common/WorkspacePrimitives';

export interface PageHeroMetric {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  className?: string;
  valueClassName?: string;
}

interface PageHeroProps {
  kicker: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  metrics?: PageHeroMetric[];
  className?: string;
  contentClassName?: string;
  sideClassName?: string;
  metricsClassName?: string;
}

export function PageHero({
  kicker,
  title,
  subtitle,
  actions,
  metrics,
  className,
  contentClassName,
  sideClassName,
  metricsClassName
}: PageHeroProps) {
  return (
    <CommandStrip
      kicker={kicker}
      title={title}
      subtitle={subtitle}
      actions={actions}
      metrics={metrics}
      className={className}
      contentClassName={contentClassName}
      sideClassName={sideClassName}
      metricsClassName={metricsClassName}
    />
  );
}
