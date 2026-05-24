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
import type { RankingSchemaProfile, RankingSchemaSummary } from '@/types/strategy';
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

function formatToken(value?: string | null) {
  const normalized = String(value || '').trim();
  if (!normalized) {
    return 'Unspecified';
  }

  return normalized
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function compactList(values: string[] | undefined, emptyLabel: string, limit = 3) {
  const cleaned = (values || []).map((value) => value.trim()).filter(Boolean);
  if (!cleaned.length) {
    return { visible: [emptyLabel], overflow: 0, isEmpty: true };
  }

  return {
    visible: cleaned.slice(0, limit),
    overflow: Math.max(cleaned.length - limit, 0),
    isEmpty: false
  };
}

function formatCounts(
  counts: Record<string, number> | undefined,
  order: string[],
  emptyLabel: string
) {
  const emitted = new Set<string>();
  const parts = order
    .map((key) => [key, counts?.[key] ?? 0] as const)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => {
      emitted.add(key);
      return `${formatToken(key)} ${count}`;
    });

  if (counts) {
    parts.push(
      ...Object.entries(counts)
        .filter(([key, count]) => count > 0 && !emitted.has(key))
        .map(([key, count]) => `${formatToken(key)} ${count}`)
    );
  }

  return parts.length ? parts.join(' / ') : emptyLabel;
}

function getSchemaProfile(schema: RankingSchemaSummary): RankingSchemaProfile | null {
  return schema.schemaProfile ?? null;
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
      header: 'Schema / Version',
      width: '21rem',
      cellClassName: 'configuration-library-primary whitespace-normal align-middle',
      render: (schema, { selected }) => (
        <div className="flex min-w-0 items-start gap-2">
          <FileStack className="h-4 w-4 shrink-0 text-mcm-teal" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="grid min-w-0 gap-1 xl:grid-cols-[minmax(9rem,1fr)_auto] xl:items-center">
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
            <p
              className="overflow-hidden font-sans text-[11px] leading-4 text-muted-foreground [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]"
              title={schema.description || 'No description provided.'}
            >
              {schema.description || 'No description provided.'}
            </p>
          </div>
        </div>
      )
    },
    {
      id: 'status-use',
      header: 'Status / Use',
      width: '12rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => (
        <div className="flex flex-col items-start gap-1">
          <Badge variant={schema.status === 'deprecated' ? 'outline' : 'secondary'}>
            {formatToken(schema.status || 'active')}
          </Badge>
          <span
            className="max-w-full truncate font-mono text-[11px] leading-4 text-muted-foreground"
            title={formatToken(schema.intendedUse || 'research')}
          >
            {formatToken(schema.intendedUse || 'research')}
          </span>
        </div>
      )
    },
    {
      id: 'groups',
      header: 'Groups',
      width: '14rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => {
        const profile = getSchemaProfile(schema);
        const groups = compactList(profile?.groupNames, 'No groups', 3);

        return (
          <div className="min-w-0 space-y-1">
            <div className="font-mono text-[12px] font-semibold leading-4 text-foreground">
              {pluralize(profile?.groupCount ?? 0, 'group')}
            </div>
            <div className="flex flex-wrap gap-1">
              {groups.visible.map((group) => (
                <Badge key={group} variant={groups.isEmpty ? 'outline' : 'secondary'}>
                  {group}
                </Badge>
              ))}
              {groups.overflow ? <Badge variant="outline">+{groups.overflow}</Badge> : null}
            </div>
          </div>
        );
      }
    },
    {
      id: 'factors-fields',
      header: 'Factors / Fields',
      width: '25rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => {
        const profile = getSchemaProfile(schema);
        const fields = compactList(profile?.factorColumns, 'No factor fields', 3);
        const tables = compactList(profile?.sourceTables, 'No source tables', 2);

        return (
          <div className="min-w-0 space-y-1">
            <div className="font-mono text-[12px] font-semibold leading-4 text-foreground">
              {pluralize(profile?.factorCount ?? 0, 'factor')}
            </div>
            <div className="flex flex-wrap gap-1">
              {fields.visible.map((field) => (
                <Badge key={field} variant={fields.isEmpty ? 'outline' : 'secondary'}>
                  {field}
                </Badge>
              ))}
              {fields.overflow ? <Badge variant="outline">+{fields.overflow}</Badge> : null}
            </div>
            <p
              className="truncate font-mono text-[11px] leading-4 text-muted-foreground"
              title={tables.visible.join(', ')}
            >
              Sources: {tables.visible.join(', ')}
              {tables.overflow ? ` +${tables.overflow}` : ''}
            </p>
          </div>
        );
      }
    },
    {
      id: 'transforms-policies',
      header: 'Transforms / Policies',
      width: '22rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (schema) => {
        const profile = getSchemaProfile(schema);
        const transforms = compactList(
          profile?.transformTypes?.map(formatToken),
          'No transforms',
          3
        );
        const directions = formatCounts(profile?.directionCounts, ['desc', 'asc'], 'No directions');
        const missing = formatCounts(
          profile?.missingPolicyCounts,
          ['exclude', 'zero'],
          'No missing policy'
        );

        return (
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap gap-1">
              {transforms.visible.map((transform) => (
                <Badge key={transform} variant={transforms.isEmpty ? 'outline' : 'secondary'}>
                  {transform}
                </Badge>
              ))}
              {transforms.overflow ? <Badge variant="outline">+{transforms.overflow}</Badge> : null}
            </div>
            <p className="truncate font-mono text-[11px] leading-4 text-muted-foreground">
              {directions}
            </p>
            <p className="truncate font-mono text-[11px] leading-4 text-muted-foreground">
              Missing: {missing}
            </p>
          </div>
        );
      }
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
      id: 'updated-uses',
      header: 'Updated / Uses',
      width: '13rem',
      cellClassName: 'whitespace-normal align-middle text-right',
      render: (schema) => (
        <div className="flex flex-col items-end gap-1">
          <span className="font-mono text-[11px] leading-4 text-muted-foreground">
            {formatTimestamp(getSchemaUpdatedAt(schema))}
          </span>
          <Badge variant="outline">{schema.usageCount ?? 0} uses</Badge>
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
      tableClassName="min-w-[125rem]"
      showActionColumn={false}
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
