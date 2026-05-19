import { useRef } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { FieldLabel, HelpTooltip } from '@/app/components/common/FieldHelp';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { cn } from '@/app/components/ui/utils';
import type { RankingTransform, RankingTransformType } from '@/types/strategy';
import {
  RANKING_EDITOR_CLIENT_ID_KEY,
  getRankingEditorClientId
} from '@/features/rankings/hooks/useRankingDraftEditor';
import {
  buildEmptyTransform,
  getTransformParamConfig,
  moveItem,
  parseParamValue,
  TRANSFORM_OPTIONS
} from './rankingEditorUtils';

const TRANSFORM_HELP = {
  transform:
    'Transform applied at this step in sequence. Factor transforms run before group aggregation; group transforms run after factor aggregation; overall transforms run last.',
  parameter:
    'Parameter for the selected transform. It changes clipping, winsorization, coalescing, or scaling behavior depending on transform type.',
  add: 'Adds a transform at the end of this sequence. Transform order matters because each step consumes the previous step output.'
} as const;

interface RankingTransformSequenceEditorProps<TTransform extends RankingTransform> {
  title: string;
  description: string;
  transforms: TTransform[];
  onChange: (nextValue: TTransform[]) => void;
  addLabel?: string;
  emptyLabel?: string;
  className?: string;
  readOnly?: boolean;
}

export function RankingTransformSequenceEditor<TTransform extends RankingTransform>({
  title,
  description,
  transforms,
  onChange,
  addLabel = 'Add Transform',
  emptyLabel = 'No transforms configured.',
  className,
  readOnly = false
}: RankingTransformSequenceEditorProps<TTransform>) {
  const idPrefix = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const nextTransformKeyId = useRef(0);

  const createClientTransform = (
    type: RankingTransformType = 'percentile_rank'
  ): TTransform => {
    nextTransformKeyId.current += 1;
    return {
      ...buildEmptyTransform(type),
      [RANKING_EDITOR_CLIENT_ID_KEY]: `${idPrefix}-transform-${nextTransformKeyId.current}`
    } as unknown as TTransform;
  };

  return (
    <div
      className={cn('space-y-2 rounded-md border border-border/60 bg-background/45 p-3', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            {title}
          </div>
          <p className="text-xs leading-4 text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onChange([...transforms, createClientTransform()])}
          disabled={readOnly}
        >
          <Plus className="h-4 w-4" />
          {addLabel}
        </Button>
        <HelpTooltip label={addLabel}>{TRANSFORM_HELP.add}</HelpTooltip>
      </div>

      {transforms.length === 0 ? (
        <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-cream/60 p-3 text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      ) : (
        <div className="space-y-2">
          {transforms.map((transform, index) => {
            const paramFields = getTransformParamConfig(transform.type);

            return (
              <div
                key={getRankingEditorClientId(transform) ?? `${idPrefix}-transform-row-${index}`}
                className="rounded-md border border-border/60 bg-card/85 p-3"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Badge variant="secondary">Step {index + 1}</Badge>
                  <div className="min-w-[220px] flex-1">
                    <FieldLabel
                      htmlFor={`${idPrefix}-transform-${index}`}
                      label="Transform"
                      tooltip={TRANSFORM_HELP.transform}
                    />
                    <Select
                      value={transform.type}
                      onValueChange={(value) => {
                        const nextTransforms = transforms.slice();
                        nextTransforms[index] = {
                          ...(getRankingEditorClientId(transform)
                            ? { [RANKING_EDITOR_CLIENT_ID_KEY]: getRankingEditorClientId(transform) }
                            : {}),
                          type: value as RankingTransformType,
                          params: {}
                        } as unknown as TTransform;
                        onChange(nextTransforms);
                      }}
                      disabled={readOnly}
                    >
                      <SelectTrigger id={`${idPrefix}-transform-${index}`}>
                        <SelectValue placeholder="Select transform" />
                      </SelectTrigger>
                      <SelectContent>
                        {TRANSFORM_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="ml-auto flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${title} transform ${index + 1} up`}
                      onClick={() => onChange(moveItem(transforms, index, index - 1))}
                      disabled={readOnly || index === 0}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${title} transform ${index + 1} down`}
                      onClick={() => onChange(moveItem(transforms, index, index + 1))}
                      disabled={readOnly || index === transforms.length - 1}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        onChange(transforms.filter((_, itemIndex) => itemIndex !== index))
                      }
                      disabled={readOnly}
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                </div>

                {paramFields.length > 0 ? (
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {paramFields.map((field) => (
                      <div key={field.key} className="grid gap-2">
                        <FieldLabel
                          htmlFor={`${idPrefix}-${index}-${field.key}`}
                          label={field.label}
                          tooltip={TRANSFORM_HELP.parameter}
                        />
                        <Input
                          id={`${idPrefix}-${index}-${field.key}`}
                          value={String(transform.params[field.key] ?? '')}
                          onChange={(event) => {
                            const nextTransforms = transforms.slice();
                            nextTransforms[index] = {
                              ...transform,
                              params: {
                                ...transform.params,
                                [field.key]: parseParamValue(event.target.value)
                              }
                            };
                            onChange(nextTransforms);
                          }}
                          disabled={readOnly}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">
                    No extra parameters required.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
