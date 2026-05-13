import type { ReactNode } from 'react';

import { cn } from '@/app/components/ui/utils';

interface StatCardProps {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  className?: string;
  valueClassName?: string;
}

export function StatCard({ label, value, detail, icon, className, valueClassName }: StatCardProps) {
  return (
    <div className={cn('dense-metric-cell', className)}>
      <div className="dense-metric-label">
        <span>{label}</span>
        {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      </div>
      <div className={cn('dense-metric-value', valueClassName)}>{value}</div>
      {detail ? <div className="dense-metric-detail">{detail}</div> : null}
    </div>
  );
}
