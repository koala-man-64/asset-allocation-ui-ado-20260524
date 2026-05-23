import { FileStack } from 'lucide-react';
import { Badge } from '@/app/components/ui/badge';
import {
  ConfigurationLibraryTable,
  type ConfigurationLibraryTableColumn
} from '@/features/configurations/components/ConfigurationLibraryTable';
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
  const columns: ConfigurationLibraryTableColumn<RankingSchemaSummary>[] = [
    {
      id: 'schema',
      header: 'Schema',
      width: '24rem',
      cellClassName: 'configuration-library-primary whitespace-normal align-middle',
      render: (schema, { selected }) => (
        <div className="flex min-w-0 items-center gap-2">
          <FileStack className="h-4 w-4 shrink-0 text-mcm-teal" />
          <div className="grid min-w-0 flex-1 gap-1 xl:grid-cols-[minmax(10rem,1fr)_auto] xl:items-center">
            <span
              className="block truncate font-mono text-[13px] font-semibold leading-4"
              title={schema.name}
            >
              {schema.name}
            </span>
            <div className="flex flex-wrap items-center gap-1 xl:justify-end">
              <Badge variant="default">v{schema.version}</Badge>
              {selected ? <Badge variant="secondary">Loaded</Badge> : null}
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'description',
      header: 'Description',
      width: '26rem',
      cellClassName: 'whitespace-normal align-middle font-sans text-xs text-muted-foreground',
      render: (schema) => (
        <p
          className="overflow-hidden leading-4 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:1]"
          title={schema.description || 'No description provided.'}
        >
          {schema.description || 'No description provided.'}
        </p>
      )
    },
    {
      id: 'status-use',
      header: 'Status / Use',
      width: '14rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => (
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline">{formatSchemaToken(schema.status)}</Badge>
          <Badge variant="secondary">{formatSchemaToken(schema.intendedUse)}</Badge>
        </div>
      )
    },
    {
      id: 'live-regime',
      header: 'Live Regime',
      width: '18rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => {
        const schemaRegimeGate = schema.legacyRegimeGate ?? schema.regimeGate;
        const schemaLiveState = getRegimeGateLiveState(
          schemaRegimeGate,
          regimeSnapshotState,
          currentRegimeSnapshot
        );
        const schemaBlockedRegimes = getBlockedRegimes(schemaRegimeGate);

        return (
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
        );
      }
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '12rem',
      cellClassName: 'whitespace-normal align-middle text-right',
      render: (schema) => (
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
          <span className="font-mono text-[11px] leading-4 text-muted-foreground">
            {formatTimestamp(getSchemaUpdatedAt(schema))}
          </span>
          <span className="font-mono text-[11px] leading-4 text-muted-foreground">
            {schema.usageCount ?? 0} uses
          </span>
        </div>
      )
    }
  ];

  return (
    <ConfigurationLibraryTable
      className={className}
      title="Saved ranking schemas"
      kicker="Schema Library"
      description="Select a saved configuration from the table, or start a fresh draft without losing your place in the builder."
      items={schemas}
      columns={columns}
      getItemName={(schema) => schema.name}
      selectedName={isCreatingNew ? null : selectedSchemaName}
      isLoading={isLoading}
      errorMessage={error}
      emptyTitle="No Ranking Schemas"
      emptyMessage="No ranking schemas have been saved yet. Build a draft and publish it when the readiness panel is clear."
      createLabel="New Draft"
      createDisabled={isLoading}
      onCreate={onCreateNew}
      onSelect={onSelectSchema}
      countLabel={`${schemas.length} total`}
      tableAriaLabel="Ranking Schema Library"
      tableClassName="min-w-[100rem]"
      getLoadAriaLabel={(schema) => `Load ${schema.name} ranking schema`}
      summary={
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
      }
      footer={
        activeSchema ? (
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
        ) : null
      }
    />
  );
}
