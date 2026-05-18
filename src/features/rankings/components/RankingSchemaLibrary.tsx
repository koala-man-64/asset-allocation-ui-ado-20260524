import { FileStack } from 'lucide-react';
import { PageLoader } from '@/app/components/common/PageLoader';
import { Badge } from '@/app/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { cn } from '@/app/components/ui/utils';
import {
  formatRegimeCode,
  getBlockedRegimes,
  getRegimeGateLiveState,
  type RegimeGateSnapshotState
} from '@/features/configurations/lib/regimeGate';
import type { RegimeSnapshot } from '@/types/regime';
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
  currentRegimeSnapshot?: RegimeSnapshot | null;
  regimeSnapshotState: RegimeGateSnapshotState;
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
  className,
  currentRegimeSnapshot,
  regimeSnapshotState
}: RankingSchemaLibraryProps) {
  const draftLabel = draftName.trim() || 'Untitled draft';
  const activeSchema = schemas.find((schema) => schema.name === selectedSchemaName) ?? null;
  const selectorValue = isCreatingNew ? '__new__' : (selectedSchemaName ?? '__new__');
  const liveState = activeSchema
    ? getRegimeGateLiveState(activeSchema.regimeGate, regimeSnapshotState, currentRegimeSnapshot)
    : 'checking';
  const blockedRegimes = getBlockedRegimes(activeSchema?.regimeGate);
  const activeSchemaUpdatedAt = activeSchema?.updatedAt ?? activeSchema?.updated_at ?? undefined;

  return (
    <Card className={cn(className)}>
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
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-2">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Saved schema
          </div>
          <Select
            value={selectorValue}
            disabled={isLoading || Boolean(error) || schemas.length === 0}
            onValueChange={(value) => {
              if (value === '__new__') {
                onCreateNew();
                return;
              }
              onSelectSchema(value);
            }}
          >
            <SelectTrigger aria-label="Saved ranking schema">
              <SelectValue placeholder="Select a saved ranking schema" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__new__">New draft</SelectItem>
              {schemas.map((schema) => (
                <SelectItem key={schema.name} value={schema.name}>
                  {schema.name} v{schema.version}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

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
          <PageLoader text="Loading ranking schemas..." className="h-24" />
        ) : error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        ) : schemas.length === 0 ? (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            No ranking schemas have been saved yet. Build a draft and publish it when the readiness
            rail is clear.
          </div>
        ) : activeSchema ? (
          <div className="rounded-md border border-mcm-walnut/20 bg-card/85 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <FileStack className="h-4 w-4 text-mcm-teal" />
                  <span className="truncate font-mono text-sm font-semibold text-foreground">
                    {activeSchema.name}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-4 text-muted-foreground">
                  {activeSchema.description || 'No description provided.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Badge variant="default">v{activeSchema.version}</Badge>
                {!isCreatingNew ? <Badge variant="secondary">Loaded</Badge> : null}
                <Badge
                  variant={
                    liveState === 'inactive'
                      ? 'destructive'
                      : liveState === 'active'
                        ? 'secondary'
                        : 'outline'
                  }
                >
                  {liveState === 'inactive'
                    ? 'Inactive now'
                    : liveState === 'active'
                      ? 'Active now'
                      : liveState === 'unavailable'
                        ? 'Status unavailable'
                        : 'Checking status'}
                </Badge>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {blockedRegimes.length ? (
                blockedRegimes.map((regimeCode) => (
                  <Badge key={regimeCode} variant="outline">
                    {formatRegimeCode(regimeCode)}
                  </Badge>
                ))
              ) : (
                <Badge variant="outline">No blocked regimes</Badge>
              )}
            </div>
            <div className="mt-2 font-mono text-[11px] text-muted-foreground">
              Last updated {formatTimestamp(activeSchemaUpdatedAt)}
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            Draft mode is active. Select a saved schema from the dropdown to load it into the
            builder.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
