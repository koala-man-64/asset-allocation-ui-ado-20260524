import { FileStack, Plus } from 'lucide-react';
import { PageLoader } from '@/app/components/common/PageLoader';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { cn } from '@/app/components/ui/utils';
import type { RankingSchemaSummary } from '@/types/strategy';
import { formatTimestamp } from './rankingEditorUtils';

interface RankingSchemaLibraryProps {
  schemas: RankingSchemaSummary[];
  selectedSchemaName: string | null;
  isCreatingNew: boolean;
  hasUnsavedChanges: boolean;
  draftName: string;
  isLoading: boolean;
  error: string;
  onCreateNew: () => void;
  onSelectSchema: (name: string) => void;
  className?: string;
}

export function RankingSchemaLibrary({
  schemas,
  selectedSchemaName,
  isCreatingNew,
  hasUnsavedChanges,
  draftName,
  isLoading,
  error,
  onCreateNew,
  onSelectSchema,
  className
}: RankingSchemaLibraryProps) {
  const draftLabel = draftName.trim() || 'Untitled draft';

  return (
    <Card className={cn('h-full min-h-[420px]', className)}>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Schema Library
          </div>
          <CardTitle className="text-sm">Saved ranking schemas</CardTitle>
          <CardDescription className="max-w-[26ch] text-xs leading-4">
            Load a published configuration or start a fresh draft without losing your place in the
            builder.
          </CardDescription>
        </div>
        <CardAction className="flex items-center gap-2">
          <Badge variant="secondary">{schemas.length} total</Badge>
          <Button type="button" size="sm" onClick={onCreateNew}>
            <Plus className="h-4 w-4" />
            New Draft
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-2 p-2">
        <div className="rounded-md border border-mcm-walnut/25 bg-mcm-cream/60 p-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Current workspace
              </div>
              <div className="truncate font-mono text-sm font-semibold text-foreground">
                {draftLabel}
              </div>
              <p className="text-xs text-muted-foreground">
                {isCreatingNew
                  ? 'New schema draft in progress.'
                  : 'Editing the selected saved schema.'}
              </p>
            </div>
            {hasUnsavedChanges ? <Badge>Unsaved</Badge> : <Badge variant="outline">Stable</Badge>}
          </div>
        </div>

        {isLoading ? (
          <PageLoader text="Loading ranking schemas..." className="h-52" />
        ) : error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        ) : schemas.length === 0 ? (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            No ranking schemas have been saved yet. Build a draft and publish it when the readiness
            rail is clear.
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1 pr-2">
            <div className="space-y-1 pb-1">
              {schemas.map((schema) => {
                const isActive = !isCreatingNew && schema.name === selectedSchemaName;

                return (
                  <div
                    key={schema.name}
                    className={cn(
                      'rounded-md border border-mcm-walnut/20 bg-card/85 p-2 transition-colors',
                      isActive && 'border-mcm-walnut bg-mcm-cream'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => onSelectSchema(schema.name)}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileStack className="h-4 w-4 text-mcm-teal" />
                          <span className="truncate font-mono text-sm font-semibold text-foreground">
                            {schema.name}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-4 text-muted-foreground">
                          {schema.description || 'No description provided.'}
                        </p>
                      </button>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge variant={isActive ? 'default' : 'outline'}>v{schema.version}</Badge>
                        {isActive ? <Badge variant="secondary">Active</Badge> : null}
                      </div>
                    </div>
                    <div className="mt-2 font-mono text-[11px] text-muted-foreground">
                      Last updated {formatTimestamp(schema.updated_at)}
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
