import { FileStack } from 'lucide-react';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { cn } from '@/app/components/ui/utils';
import { getConfigurationLibraryTableContainerProps } from '@/features/configurations/components/ConfigurationWorkbench';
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

function formatSchemaToken(value?: string | null) {
  if (!value) {
    return 'Unspecified';
  }

  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function getSchemaUpdatedAt(schema: RankingSchemaSummary) {
  return schema.updatedAt ?? schema.updated_at ?? undefined;
}

function getLiveStateLabel(liveState: ReturnType<typeof getRegimeGateLiveState>) {
  switch (liveState) {
    case 'inactive':
      return 'Inactive now';
    case 'active':
      return 'Active now';
    case 'unavailable':
      return 'Status unavailable';
    default:
      return 'Checking status';
  }
}

function getLiveStateVariant(liveState: ReturnType<typeof getRegimeGateLiveState>) {
  if (liveState === 'inactive') {
    return 'destructive' as const;
  }

  if (liveState === 'active') {
    return 'secondary' as const;
  }

  return 'outline' as const;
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
  const liveState = activeSchema
    ? getRegimeGateLiveState(
        activeSchema.legacyRegimeGate ?? activeSchema.regimeGate,
        regimeSnapshotState,
        currentRegimeSnapshot
      )
    : 'checking';
  const blockedRegimes = getBlockedRegimes(
    activeSchema?.legacyRegimeGate ?? activeSchema?.regimeGate
  );
  const activeSchemaUpdatedAt = activeSchema ? getSchemaUpdatedAt(activeSchema) : undefined;

  return (
    <Card className={cn(className)}>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Schema Library
          </div>
          <CardTitle className="text-sm">Saved ranking schemas</CardTitle>
          <CardDescription className="text-xs leading-4">
            Select a saved configuration from the table, or start a fresh draft without losing your
            place in the builder.
          </CardDescription>
        </div>
        <CardAction className="flex items-center gap-2">
          <Badge variant="secondary">{schemas.length} total</Badge>
          <Button
            type="button"
            variant={isCreatingNew ? 'secondary' : 'outline'}
            size="sm"
            onClick={onCreateNew}
            disabled={isLoading}
          >
            New Draft
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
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
            panel is clear.
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-border/60">
            <Table
              className="min-w-[70rem] table-fixed"
              containerProps={getConfigurationLibraryTableContainerProps()}
            >
              <colgroup>
                <col className="w-[25%]" />
                <col className="w-[34%]" />
                <col className="w-[13%]" />
                <col className="w-[16%]" />
                <col className="w-[12%]" />
              </colgroup>
              <TableHeader className="sticky top-0 z-10">
                <TableRow>
                  <TableHead>Schema</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status / Use</TableHead>
                  <TableHead>Live Regime</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schemas.map((schema) => {
                  const isLoaded = !isCreatingNew && schema.name === selectedSchemaName;
                  const schemaLiveState = getRegimeGateLiveState(
                    schema.legacyRegimeGate ?? schema.regimeGate,
                    regimeSnapshotState,
                    currentRegimeSnapshot
                  );
                  const schemaBlockedRegimes = getBlockedRegimes(
                    schema.legacyRegimeGate ?? schema.regimeGate
                  );

                  return (
                    <TableRow
                      key={schema.name}
                      data-state={isLoaded ? 'selected' : undefined}
                      className={cn(!isLoaded && 'cursor-pointer')}
                      onClick={() => {
                        if (!isLoaded) {
                          onSelectSchema(schema.name);
                        }
                      }}
                    >
                      <TableCell className="whitespace-normal py-1 align-top">
                        <div className="flex min-w-0 items-start gap-2">
                          <FileStack className="mt-0.5 h-4 w-4 shrink-0 text-mcm-teal" />
                          <div className="min-w-0 space-y-1">
                            <span className="block font-mono text-[13px] font-semibold leading-4 [overflow-wrap:anywhere]">
                              {schema.name}
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              <Badge variant="default">v{schema.version}</Badge>
                              {isLoaded ? <Badge variant="secondary">Loaded</Badge> : null}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal py-1 align-top font-sans text-xs text-muted-foreground">
                        <p
                          className="overflow-hidden leading-4 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]"
                          title={schema.description || 'No description provided.'}
                        >
                          {schema.description || 'No description provided.'}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-normal py-1 align-top">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant="outline">{formatSchemaToken(schema.status)}</Badge>
                          <Badge variant="secondary">{formatSchemaToken(schema.intendedUse)}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal py-1 align-top">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={getLiveStateVariant(schemaLiveState)}>
                            {getLiveStateLabel(schemaLiveState)}
                          </Badge>
                          {schemaBlockedRegimes.length ? (
                            schemaBlockedRegimes.slice(0, 2).map((regimeCode) => (
                              <Badge key={regimeCode} variant="outline">
                                {formatRegimeCode(regimeCode)}
                              </Badge>
                            ))
                          ) : (
                            <Badge variant="outline">No blocked regimes</Badge>
                          )}
                          {schemaBlockedRegimes.length > 2 ? (
                            <Badge variant="outline">+{schemaBlockedRegimes.length - 2}</Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal py-1 align-top text-right">
                        <div className="flex flex-col items-end gap-1">
                          <span className="font-mono text-[11px] leading-4 text-muted-foreground">
                            {formatTimestamp(getSchemaUpdatedAt(schema))}
                          </span>
                          <span className="font-mono text-[11px] leading-4 text-muted-foreground">
                            {schema.usageCount ?? 0} uses
                          </span>
                          {isLoaded ? null : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[11px]"
                              aria-label={`Load ${schema.name} ranking schema`}
                              onClick={(event) => {
                                event.stopPropagation();
                                onSelectSchema(schema.name);
                              }}
                            >
                              Load
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {activeSchema ? (
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <span>Loaded {activeSchema.name}</span>
            <span>v{activeSchema.version}</span>
            <span>{getLiveStateLabel(liveState)}</span>
            <span>Last updated {formatTimestamp(activeSchemaUpdatedAt)}</span>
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
        ) : null}
      </CardContent>
    </Card>
  );
}
