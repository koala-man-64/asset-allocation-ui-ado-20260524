import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react';
import { FieldLabel } from '@/app/components/common/FieldHelp';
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
import { Input } from '@/app/components/ui/input';
import { cn } from '@/app/components/ui/utils';
import { getRankingEditorClientId } from '@/features/rankings/hooks/useRankingDraftEditor';
import type {
  RankingCatalogColumn,
  RankingFactor,
  RankingFieldReference,
  RankingGroup,
  RankingTransform
} from '@/types/strategy';
import { formatDirectionLabel, formatMissingPolicyLabel } from './rankingEditorUtils';
import { RankingFactorInspector } from './RankingFactorInspector';
import { RankingTransformSequenceEditor } from './RankingTransformSequenceEditor';

const RANKING_GROUP_HELP = {
  groupName:
    'Readable name for this signal family. Keep it clear enough for review, validation, and attribution.',
  groupWeight:
    'Relative contribution of this group to the final ranking score after factor-level aggregation and group transforms.'
} as const;

interface RankingGroupWorkspaceProps {
  group: RankingGroup | null;
  groupIndex: number;
  activeFactorIndex: number;
  catalogByTable: Map<string, RankingCatalogColumn[]>;
  tableNames: string[];
  fieldReferences?: RankingFieldReference[];
  readOnly?: boolean;
  onChangeGroup: (nextGroup: RankingGroup) => void;
  onChangeGroupTransforms: (nextTransforms: RankingTransform[]) => void;
  onAddFactor: () => void;
  onSelectFactor: (index: number) => void;
  onDuplicateFactor: (index: number) => void;
  onMoveFactor: (index: number, direction: 'up' | 'down') => void;
  onRemoveFactor: (index: number) => void;
  onChangeFactor: (index: number, nextFactor: RankingFactor) => void;
  onChangeFactorTransforms: (index: number, nextTransforms: RankingTransform[]) => void;
}

export function RankingGroupWorkspace({
  group,
  groupIndex,
  activeFactorIndex,
  catalogByTable,
  tableNames,
  fieldReferences,
  readOnly = false,
  onChangeGroup,
  onChangeGroupTransforms,
  onAddFactor,
  onSelectFactor,
  onDuplicateFactor,
  onMoveFactor,
  onRemoveFactor,
  onChangeFactor,
  onChangeFactorTransforms
}: RankingGroupWorkspaceProps) {
  if (!group) {
    return (
      <Card>
        <CardHeader className="border-b border-border/40 px-3 py-2">
          <div className="space-y-0.5">
            <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
              3. Active Group
            </div>
            <CardTitle className="text-sm">Group workspace</CardTitle>
            <CardDescription className="text-xs leading-4">
              Pick a group from the overview to edit its weighting, group transforms, and factor
              roster.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-3">
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            There is no active group yet. Add a group in the section above to continue building the
            schema.
          </div>
        </CardContent>
      </Card>
    );
  }

  const activeFactor = group.factors[activeFactorIndex] || null;

  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            3. Active Group
          </div>
          <CardTitle className="text-sm">{group.name || `Group ${groupIndex + 1}`}</CardTitle>
          <CardDescription className="text-xs leading-4">
            Edit one group at a time so factor details stay readable instead of cascading into a
            single long form.
          </CardDescription>
        </div>
        <CardAction className="flex items-center gap-2">
          <Badge variant="secondary">{group.factors.length} factors</Badge>
          <Badge variant="outline">Weight {group.weight}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="group-name"
              label="Group Name"
              tooltip={RANKING_GROUP_HELP.groupName}
            />
            <Input
              id="group-name"
              value={group.name}
              onChange={(event) => onChangeGroup({ ...group, name: event.target.value })}
              disabled={readOnly}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="group-weight"
              label="Group Weight"
              tooltip={RANKING_GROUP_HELP.groupWeight}
            />
            <Input
              id="group-weight"
              type="number"
              step="0.1"
              value={group.weight}
              onChange={(event) =>
                onChangeGroup({
                  ...group,
                  weight: Number(event.target.value) || 0
                })
              }
              disabled={readOnly}
            />
          </div>
        </div>

        <RankingTransformSequenceEditor
          title="Group Transforms"
          description="Run these after factor scores are aggregated for the group."
          transforms={group.transforms}
          onChange={onChangeGroupTransforms}
          readOnly={readOnly}
        />

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Factor Roster
              </div>
              <p className="text-xs leading-4 text-muted-foreground">
                Pick a factor from the roster, then review its source, direction, policy, and
                transforms below.
              </p>
            </div>
            <Button type="button" variant="secondary" onClick={onAddFactor} disabled={readOnly}>
              <Plus className="h-4 w-4" />
              Add Factor
            </Button>
          </div>

          <div className="grid gap-3 lg:grid-cols-[minmax(12rem,0.65fr)_minmax(0,1.35fr)]">
            <div className="space-y-1">
              {group.factors.length === 0 ? (
                <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
                  No factors yet. Add one to connect this group to a numeric gold column.
                </div>
              ) : (
                group.factors.map((factor, factorIndex) => {
                  const isActive = factorIndex === activeFactorIndex;

                  return (
                    <div
                      key={getRankingEditorClientId(factor) ?? `${factor.name}-${factorIndex}`}
                      data-ranking-factor-row
                      className={cn(
                        'rounded-md border border-mcm-walnut/20 bg-card/85 p-2 transition-colors',
                        isActive && 'border-mcm-walnut bg-mcm-cream'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => onSelectFactor(factorIndex)}
                          aria-current={isActive ? 'step' : undefined}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-mono text-sm font-semibold text-foreground">
                              {factor.name || `Factor ${factorIndex + 1}`}
                            </span>
                            {isActive ? <Badge variant="secondary">Inspecting</Badge> : null}
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {factor.table}.{factor.column}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Weight {factor.weight} · {formatDirectionLabel(factor.direction)} ·{' '}
                            {formatMissingPolicyLabel(factor.missingValuePolicy)}
                          </p>
                        </button>
                        <Badge variant="outline">#{factorIndex + 1}</Badge>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move factor ${factor.name || factorIndex + 1} up`}
                          onClick={() => onMoveFactor(factorIndex, 'up')}
                          disabled={readOnly || factorIndex === 0}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Move factor ${factor.name || factorIndex + 1} down`}
                          onClick={() => onMoveFactor(factorIndex, 'down')}
                          disabled={readOnly || factorIndex === group.factors.length - 1}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onDuplicateFactor(factorIndex)}
                          disabled={readOnly}
                        >
                          <Copy className="h-4 w-4" />
                          Duplicate
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onRemoveFactor(factorIndex)}
                          disabled={readOnly}
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <RankingFactorInspector
              factor={activeFactor}
              catalogByTable={catalogByTable}
              tableNames={tableNames}
              fieldReferences={fieldReferences}
              readOnly={readOnly}
              onChange={(nextFactor) => onChangeFactor(activeFactorIndex, nextFactor)}
              onChangeTransforms={(nextTransforms) =>
                onChangeFactorTransforms(activeFactorIndex, nextTransforms)
              }
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
