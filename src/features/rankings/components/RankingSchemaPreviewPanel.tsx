import { Badge } from '@/app/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import type {
  RankingCatalogColumn,
  RankingSchemaDetail,
  RankingTransform
} from '@/types/strategy';
import {
  countFactors,
  formatDirectionLabel,
  formatMissingPolicyLabel,
  formatTransformType
} from './rankingEditorUtils';

interface RankingSchemaPreviewPanelProps {
  draft: RankingSchemaDetail;
  catalogByTable: Map<string, RankingCatalogColumn[]>;
  stateLabel: string;
  hasUnsavedChanges: boolean;
}

function formatTransformPreview(transform: RankingTransform): string {
  const paramEntries = Object.entries(transform.params || {}).filter(
    ([, value]) => value !== undefined && value !== null && value !== ''
  );

  if (paramEntries.length === 0) {
    return formatTransformType(transform.type);
  }

  return `${formatTransformType(transform.type)} (${paramEntries
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(', ')})`;
}

function getColumnLabel(
  catalogByTable: Map<string, RankingCatalogColumn[]>,
  table: string,
  column: string
): string | null {
  const selectedColumn = (catalogByTable.get(table) || []).find(
    (candidate) => candidate.name === column
  );
  return selectedColumn?.label || null;
}

function TransformList({ transforms }: { transforms: RankingTransform[] }) {
  if (transforms.length === 0) {
    return <span className="text-xs text-muted-foreground">None</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {transforms.map((transform, index) => (
        <Badge
          key={`${transform.type}-${index}-${JSON.stringify(transform.params || {})}`}
          variant="outline"
        >
          {formatTransformPreview(transform)}
        </Badge>
      ))}
    </div>
  );
}

export function RankingSchemaPreviewPanel({
  draft,
  catalogByTable,
  stateLabel,
  hasUnsavedChanges
}: RankingSchemaPreviewPanelProps) {
  const factorCount = countFactors(draft.config.groups);
  const overallTransformCount = draft.config.overallTransforms.length;

  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Review
          </div>
          <CardTitle className="text-sm">Schema Preview</CardTitle>
          <CardDescription className="text-xs leading-4">
            Live readback of the scoring stack. Use this to review structure and lineage without
            opening the JSON payload or running the draft preview.
          </CardDescription>
        </div>
        <CardAction className="flex items-center gap-2">
          <Badge variant="secondary">{stateLabel}</Badge>
          {hasUnsavedChanges ? <Badge>Unsaved</Badge> : <Badge variant="outline">Stable</Badge>}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-2 md:grid-cols-3">
          <div className="rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-2">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Universe
            </div>
            <div className="mt-1 font-mono text-sm text-foreground">
              {draft.config.universeConfigName || 'Unset'}
            </div>
          </div>
          <div className="rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-2">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Structure
            </div>
            <div className="mt-1 font-mono text-sm text-foreground">
              {draft.config.groups.length} groups / {factorCount} factors
            </div>
          </div>
          <div className="rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-2">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Overall Transforms
            </div>
            <div className="mt-1 font-mono text-sm text-foreground">
              {overallTransformCount === 0 ? 'None' : `${overallTransformCount} configured`}
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-md border border-border/60 bg-background/45 p-3">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Overall Transform Chain
            </div>
            <TransformList transforms={draft.config.overallTransforms} />
          </div>
        </div>

        {draft.config.groups.length === 0 ? (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            No groups are configured yet. Add a group to review the ranking stack here.
          </div>
        ) : (
          <ScrollArea className="max-h-[28rem] pr-3">
            <div className="space-y-3">
              {draft.config.groups.map((group, groupIndex) => (
                <section
                  key={`${group.name}-${groupIndex}`}
                  className="rounded-md border border-mcm-walnut/20 bg-card/85 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                        Group {groupIndex + 1}
                      </div>
                      <div className="font-mono text-sm font-semibold text-foreground">
                        {group.name || `Group ${groupIndex + 1}`}
                      </div>
                      <p className="text-xs leading-4 text-muted-foreground">
                        Weight {group.weight} / {group.factors.length} factor
                        {group.factors.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant="outline">#{groupIndex + 1}</Badge>
                      <Badge variant="secondary">
                        {group.transforms.length} transform{group.transforms.length === 1 ? '' : 's'}
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Group Transforms
                    </div>
                    <TransformList transforms={group.transforms} />
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Factors
                    </div>
                    {group.factors.length === 0 ? (
                      <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
                        No factors are attached to this group yet.
                      </div>
                    ) : (
                      group.factors.map((factor, factorIndex) => {
                        const columnLabel = getColumnLabel(
                          catalogByTable,
                          factor.table,
                          factor.column
                        );

                        return (
                          <div
                            key={`${factor.name}-${factorIndex}`}
                            className="rounded-md border border-mcm-walnut/15 bg-background/70 p-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-mono text-sm font-semibold text-foreground">
                                  {factor.name || `Factor ${factorIndex + 1}`}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {columnLabel || `${factor.table}.${factor.column}`}
                                </div>
                                {columnLabel ? (
                                  <div className="font-mono text-[11px] text-muted-foreground">
                                    {factor.table}.{factor.column}
                                  </div>
                                ) : null}
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                <Badge variant="secondary">Weight {factor.weight}</Badge>
                                <Badge variant="outline">
                                  {formatDirectionLabel(factor.direction)}
                                </Badge>
                                <Badge variant="outline">
                                  {formatMissingPolicyLabel(factor.missingValuePolicy)}
                                </Badge>
                              </div>
                            </div>

                            <div className="mt-3 space-y-1">
                              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                                Factor Transforms
                              </div>
                              <TransformList transforms={factor.transforms} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
