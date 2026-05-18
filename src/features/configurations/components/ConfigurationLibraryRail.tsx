import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';

import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { cn } from '@/app/components/ui/utils';

interface ConfigurationLibraryItem {
  name: string;
  description?: string;
  version: number;
  archived?: boolean;
  isSystem?: boolean;
  updatedAt?: string | null;
}

interface ConfigurationLibraryRailProps<T extends ConfigurationLibraryItem> {
  title: string;
  description: string;
  items: T[];
  selectedName: string | null;
  isLoading: boolean;
  errorMessage?: string | null;
  emptyTitle: string;
  emptyMessage: string;
  onCreate: () => void;
  onSelect: (name: string) => void;
  createLabel?: string;
  countLabel?: string;
  className?: string;
  renderItemMeta?: (item: T) => ReactNode;
  renderItemBadges?: (item: T) => ReactNode;
}

function formatDeskTimestamp(value?: string | null) {
  if (!value) {
    return 'Unknown';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function ConfigurationLibraryRail<T extends ConfigurationLibraryItem>({
  title,
  description,
  items,
  selectedName,
  isLoading,
  errorMessage,
  emptyTitle,
  emptyMessage,
  onCreate,
  onSelect,
  createLabel = 'New',
  countLabel,
  className,
  renderItemMeta,
  renderItemBadges
}: ConfigurationLibraryRailProps<T>) {
  return (
    <section className={cn('mcm-panel flex min-h-[44rem] flex-col overflow-hidden', className)}>
      <div className="border-b border-border/40 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Library
            </div>
            <h2 className="text-sm font-semibold text-foreground">{title}</h2>
            <p className="text-xs leading-4 text-muted-foreground">{description}</p>
          </div>
          <Badge variant="secondary">{countLabel || `${items.length} total`}</Badge>
        </div>

        <Button type="button" variant="outline" className="mt-4 w-full" onClick={onCreate}>
          <Plus className="h-4 w-4" />
          {createLabel}
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-3 p-4">
          {isLoading ? (
            <PageLoader text={`Loading ${title.toLowerCase()}...`} variant="panel" className="min-h-[12rem]" />
          ) : errorMessage ? (
            <StatePanel tone="error" title={`${title} Unavailable`} message={errorMessage} />
          ) : items.length === 0 ? (
            <StatePanel tone="empty" title={emptyTitle} message={emptyMessage} />
          ) : (
            items.map((item) => {
              const selected = selectedName === item.name;

              return (
                <button
                  key={item.name}
                  type="button"
                  className={cn(
                    'w-full rounded-md border px-3 py-3 text-left transition-colors',
                    selected
                      ? 'border-mcm-teal/60 bg-mcm-teal/10'
                      : 'border-border/60 bg-background/35 hover:bg-background/60'
                  )}
                  onClick={() => onSelect(item.name)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="truncate font-mono text-sm font-semibold text-foreground">
                        {item.name}
                      </div>
                      <p className="text-xs leading-4 text-muted-foreground">
                        {item.description || 'No desk note recorded.'}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={selected ? 'default' : 'outline'}>v{item.version}</Badge>
                      {renderItemBadges ? renderItemBadges(item) : null}
                      {item.isSystem ? <Badge variant="secondary">System</Badge> : null}
                      {item.archived ? <Badge variant="secondary">Archived</Badge> : null}
                    </div>
                  </div>

                  {renderItemMeta ? <div className="mt-3">{renderItemMeta(item)}</div> : null}

                  <div className="mt-3 text-[11px] font-mono uppercase tracking-[0.12em] text-muted-foreground">
                    Updated {formatDeskTimestamp(item.updatedAt)}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
    </section>
  );
}
