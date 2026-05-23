import { Badge } from '@/app/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import type { RankingSchemaDetail } from '@/types/strategy';
import { countFactors } from './rankingEditorUtils';

const RANKING_BASICS_HELP = {
  schemaName:
    'Stable identifier for this reusable ranking schema. Strategies pin the schema name and version, so saved names stay read-only.',
  legacyUniverse:
    'Legacy stored ranking-universe reference. Current preview, materialization, and refresh logic use the selected strategy universe instead.',
  description:
    'Desk-facing summary of the signals, intended regime, and review caveats for this ranking schema.',
  groups:
    'Weighted scoring groups currently in the draft. Group weights determine how much each signal family contributes to the final score.',
  factors:
    'Total factor definitions across all groups. Each factor maps to a numeric gold-table column.',
  universe:
    'Legacy stored ranking-universe reference kept for compatibility with older schemas. It is not used for current ranking execution.'
} as const;

interface RankingSchemaBasicsProps {
  draft: RankingSchemaDetail;
  selectedSchemaName: string | null;
  hasUnsavedChanges: boolean;
  readOnly?: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
}

function BasicsMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-md border border-mcm-walnut/25 bg-mcm-paper/70 p-2">
      <MetadataLabel label={label} tooltip={detail} className="tracking-[0.18em]" />
      <div className="mt-1 font-mono text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

export function RankingSchemaBasics({
  draft,
  selectedSchemaName,
  hasUnsavedChanges,
  readOnly = false,
  onNameChange,
  onDescriptionChange
}: RankingSchemaBasicsProps) {
  const factorCount = countFactors(draft.config.groups);
  const statusLabel = readOnly
    ? 'Revision view'
    : selectedSchemaName && !hasUnsavedChanges
      ? 'Saved state'
      : 'Unsaved draft';

  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            1. Basics
          </div>
          <CardTitle className="text-sm">Schema foundation</CardTitle>
          <CardDescription className="text-xs leading-4">
            Name the schema, describe what it is optimizing for, and keep any legacy universe
            metadata readable without treating it as execution authority.
          </CardDescription>
        </div>
        <CardAction className="flex items-center gap-2">
          <Badge
            variant={readOnly || !selectedSchemaName || hasUnsavedChanges ? 'default' : 'secondary'}
          >
            {statusLabel}
          </Badge>
          <Badge variant="outline">v{draft.version || 1}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-name"
              label="Schema Name"
              tooltip={RANKING_BASICS_HELP.schemaName}
            />
            <Input
              id="ranking-name"
              readOnly={Boolean(selectedSchemaName) || readOnly}
              value={draft.name}
              onChange={(event) => onNameChange(event.target.value)}
              placeholder="e.g. quality-momentum"
            />
            <p className="text-xs leading-4 text-muted-foreground">
              {selectedSchemaName
                ? 'Saved schema names stay locked. Start a new draft if you need to publish a renamed variant.'
                : 'Use a stable, API-friendly slug. This becomes the saved schema identifier.'}
            </p>
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-legacy-universe"
              label="Legacy Universe Reference"
              tooltip={RANKING_BASICS_HELP.legacyUniverse}
            />
            <Input
              id="ranking-legacy-universe"
              readOnly
              value={draft.config.universeConfigName || 'Unused'}
            />
            <p className="text-xs leading-4 text-muted-foreground">
              Strategy-owned universes now drive preview, materialization, and refresh. This stored
              schema value is compatibility metadata only.
            </p>
          </div>
        </div>

        <div className="grid gap-2">
          <FieldLabel
            htmlFor="ranking-description"
            label="Description"
            tooltip={RANKING_BASICS_HELP.description}
          />
          <Textarea
            id="ranking-description"
            readOnly={readOnly}
            value={draft.description || ''}
            onChange={(event) => onDescriptionChange(event.target.value)}
            placeholder="Describe what signals this schema emphasizes and when to use it."
            className="min-h-[52px]"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <BasicsMetric
            label="Groups"
            value={String(draft.config.groups.length)}
            detail={RANKING_BASICS_HELP.groups}
          />
          <BasicsMetric
            label="Factors"
            value={String(factorCount)}
            detail={RANKING_BASICS_HELP.factors}
          />
          <BasicsMetric
            label="Legacy Universe"
            value={draft.config.universeConfigName || 'Unused'}
            detail={RANKING_BASICS_HELP.universe}
          />
        </div>
      </CardContent>
    </Card>
  );
}
