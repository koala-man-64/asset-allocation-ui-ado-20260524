import { ArrowDown, ArrowUp, Copy, Layers3, Trash2 } from 'lucide-react';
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
import { cn } from '@/app/components/ui/utils';
import { getRankingEditorClientId } from '@/features/rankings/hooks/useRankingDraftEditor';
import type { RankingGroup } from '@/types/strategy';

interface RankingGroupOverviewProps {
  groups: RankingGroup[];
  activeGroupIndex: number;
  readOnly?: boolean;
  onSelectGroup: (index: number) => void;
  onAddGroup: () => void;
  onDuplicateGroup: (index: number) => void;
  onMoveGroup: (index: number, direction: 'up' | 'down') => void;
  onRemoveGroup: (index: number) => void;
}

export function RankingGroupOverview({
  groups,
  activeGroupIndex,
  readOnly = false,
  onSelectGroup,
  onAddGroup,
  onDuplicateGroup,
  onMoveGroup,
  onRemoveGroup
}: RankingGroupOverviewProps) {
  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            2. Groups
          </div>
          <CardTitle className="text-sm">Scoring stack</CardTitle>
          <CardDescription className="text-xs leading-4">
            Use group cards as the table of contents. Pick one to edit in depth, then duplicate or
            reorder without reopening nested forms.
          </CardDescription>
        </div>
        <CardAction>
          <Button type="button" variant="secondary" onClick={onAddGroup} disabled={readOnly}>
            <Layers3 className="h-4 w-4" />
            Add Group
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="p-3">
        {groups.length === 0 ? (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            No groups yet. Add one to start defining a weighted ranking stack.
          </div>
        ) : (
          <div className="space-y-1">
            {groups.map((group, index) => {
              const isActive = index === activeGroupIndex;

              return (
                <div
                  key={getRankingEditorClientId(group) ?? `${group.name}-${index}`}
                  data-ranking-group-row
                  className={cn(
                    'rounded-md border border-mcm-walnut/20 bg-card/85 p-2 transition-colors',
                    isActive && 'border-mcm-walnut bg-mcm-cream'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => onSelectGroup(index)}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-mono text-sm font-semibold text-foreground">
                          {group.name || `Group ${index + 1}`}
                        </span>
                        {isActive ? <Badge variant="secondary">Active</Badge> : null}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        Weight {group.weight} · {group.factors.length} factor
                        {group.factors.length === 1 ? '' : 's'} · {group.transforms.length}{' '}
                        transform{group.transforms.length === 1 ? '' : 's'}
                      </p>
                    </button>
                    <Badge variant="outline">#{index + 1}</Badge>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move group ${group.name || index + 1} up`}
                      onClick={() => onMoveGroup(index, 'up')}
                      disabled={readOnly || index === 0}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move group ${group.name || index + 1} down`}
                      onClick={() => onMoveGroup(index, 'down')}
                      disabled={readOnly || index === groups.length - 1}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onDuplicateGroup(index)}
                      disabled={readOnly}
                    >
                      <Copy className="h-4 w-4" />
                      Duplicate
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onRemoveGroup(index)}
                      disabled={readOnly}
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
