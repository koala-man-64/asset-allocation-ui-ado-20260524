import { ArrowDown, ArrowUp, Copy, Layers3, Trash2, Wrench } from 'lucide-react';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { cn } from '@/app/components/ui/utils';
import type { EditableRankingGroup } from '@/features/rankings/hooks/useRankingDraftEditor';

interface RankingWorkbenchGroupNavigatorProps {
  groups: EditableRankingGroup[];
  activeGroupId: string | null;
  readOnly?: boolean;
  onSelectGroup: (groupId: string) => void;
  onAddGroup: () => void;
  onDuplicateGroup: (groupId: string) => void;
  onMoveGroup: (groupId: string, direction: 'up' | 'down') => void;
  onRemoveGroup: (groupId: string) => void;
}

export function RankingWorkbenchGroupNavigator({
  groups,
  activeGroupId,
  readOnly = false,
  onSelectGroup,
  onAddGroup,
  onDuplicateGroup,
  onMoveGroup,
  onRemoveGroup
}: RankingWorkbenchGroupNavigatorProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-background/45 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Group Navigator
          </div>
          <p className="text-xs leading-4 text-muted-foreground">
            Keep the stack visible while editing one group at a time.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onAddGroup}
          disabled={readOnly}
        >
          <Layers3 className="h-4 w-4" />
          Add Group
        </Button>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
          No groups yet. Add one to start the scoring stack.
        </div>
      ) : (
        <div className="space-y-2">
          {groups.map((group, index) => {
            const isActive = group.__clientId === activeGroupId;
            return (
              <div
                key={group.__clientId}
                className={cn(
                  'rounded-lg border p-2.5 transition-[background-color,border-color,box-shadow]',
                  isActive
                    ? 'border-mcm-teal/75 bg-accent-strong/45 shadow-[inset_3px_0_0_var(--mcm-teal)] ring-1 ring-mcm-teal/20'
                    : 'border-border/45 bg-[#050912]/85 hover:border-border/70 hover:bg-[#0b1323]/90'
                )}
              >
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => onSelectGroup(group.__clientId)}
                  aria-current={isActive ? 'step' : undefined}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={cn(
                          'truncate font-mono text-sm font-semibold',
                          isActive ? 'text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {group.name || `Group ${index + 1}`}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge
                          variant="outline"
                          className={cn(
                            isActive && 'border-mcm-teal/50 bg-mcm-teal/10 text-foreground'
                          )}
                        >
                          W {group.weight}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn(
                            isActive && 'border-mcm-teal/50 bg-mcm-teal/10 text-foreground'
                          )}
                        >
                          {group.factors.length} factors
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn(
                            isActive && 'border-mcm-teal/50 bg-mcm-teal/10 text-foreground'
                          )}
                        >
                          {group.transforms.length} transforms
                        </Badge>
                      </div>
                    </div>
                    {isActive ? (
                      <Badge
                        variant="secondary"
                        className="border border-mcm-teal/60 bg-mcm-teal/15 text-foreground"
                      >
                        Active
                      </Badge>
                    ) : null}
                  </div>
                </button>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move group ${group.name || index + 1} up`}
                    onClick={() => onMoveGroup(group.__clientId, 'up')}
                    disabled={readOnly || index === 0}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move group ${group.name || index + 1} down`}
                    onClick={() => onMoveGroup(group.__clientId, 'down')}
                    disabled={readOnly || index === groups.length - 1}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onDuplicateGroup(group.__clientId)}
                    disabled={readOnly}
                  >
                    <Copy className="h-4 w-4" />
                    Duplicate
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onRemoveGroup(group.__clientId)}
                    disabled={readOnly}
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove
                  </Button>
                </div>

                <div
                  className={cn(
                    'mt-2 rounded-md border px-2.5 py-2',
                    isActive
                      ? 'border-mcm-teal/35 bg-[#061a2a]/70'
                      : 'border-border/35 bg-background/45'
                  )}
                >
                  <div
                    className={cn(
                      'flex items-center gap-2 text-[11px] uppercase tracking-[0.18em]',
                      isActive ? 'text-mcm-teal' : 'text-muted-foreground'
                    )}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Leading Signals
                  </div>
                  <div
                    className={cn(
                      'mt-1 text-xs leading-4',
                      isActive ? 'text-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {group.factors.length > 0
                      ? group.factors
                          .slice(0, 3)
                          .map((factor) => factor.name || `${factor.table}.${factor.column}`)
                          .join(' · ')
                      : 'No factors assigned yet.'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
