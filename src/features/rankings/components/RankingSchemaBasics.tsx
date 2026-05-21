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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Textarea } from '@/app/components/ui/textarea';
import { summarizeBlockedRegimes } from '@/features/configurations/lib/regimeGate';
import type { RankingSchemaDetail, UniverseConfigSummary } from '@/types/strategy';
import { countFactors } from './rankingEditorUtils';

const RANKING_BASICS_HELP = {
  schemaName:
    'Stable identifier for this reusable ranking schema. Strategies pin the schema name and version, so saved names stay read-only.',
  universeConfig:
    'Reusable universe the ranking schema scores against. Materialization intersects this ranking universe with the universe attached to the selected strategy.',
  description:
    'Desk-facing summary of the signals, intended regime, and review caveats for this ranking schema.',
  groups:
    'Weighted scoring groups currently in the draft. Group weights determine how much each signal family contributes to the final score.',
  factors:
    'Total factor definitions across all groups. Each factor maps to a numeric gold-table column.',
  universe: 'Ranking universe attached to this schema. Leave unset only while drafting locally.',
  legacyRegimeGate:
    'Legacy ranking-level regime gate retained for read-only migration context. New weighted routing gates are authored on the strategy playbook.'
} as const;

interface RankingSchemaBasicsProps {
  draft: RankingSchemaDetail;
  selectedSchemaName: string | null;
  hasUnsavedChanges: boolean;
  universeConfigs: UniverseConfigSummary[];
  readOnly?: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onUniverseConfigChange: (value?: string) => void;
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
  universeConfigs,
  readOnly = false,
  onNameChange,
  onDescriptionChange,
  onUniverseConfigChange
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
            Name the schema, describe what it is optimizing for, and bind the ranking universe it
            should score against.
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
      <CardContent className="p-3">
        <div className="grid gap-3 xl:grid-cols-[minmax(0,0.95fr)_minmax(460px,1.05fr)]">
          <div className="space-y-3 rounded-lg border border-border/60 bg-background/45 p-3">
            <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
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
                  htmlFor="ranking-universe-config"
                  label="Ranking Universe Config"
                  tooltip={RANKING_BASICS_HELP.universeConfig}
                />
                <Select
                  value={draft.config.universeConfigName ?? ''}
                  onValueChange={(value) => onUniverseConfigChange(value || undefined)}
                  disabled={readOnly}
                >
                  <SelectTrigger id="ranking-universe-config">
                    <SelectValue placeholder="Select ranking universe config" />
                  </SelectTrigger>
                  <SelectContent>
                    {universeConfigs.map((universe) => (
                      <SelectItem key={universe.name} value={universe.name}>
                        {universe.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs leading-4 text-muted-foreground">
                  Materialization intersects this ranking universe with the strategy universe
                  attached to the selected strategy.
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
                className="min-h-[92px]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {draft.legacyRegimeGate ? (
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <MetadataLabel
                      label="Legacy Regime Gate"
                      tooltip={RANKING_BASICS_HELP.legacyRegimeGate}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Read-only migration context. Save does not write ranking-level regime gates.
                    </p>
                  </div>
                  <Badge variant="outline">Read-only</Badge>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  {summarizeBlockedRegimes(draft.legacyRegimeGate)}
                </p>
              </div>
            ) : null}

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
                label="Universe"
                value={draft.config.universeConfigName || 'Unset'}
                detail={RANKING_BASICS_HELP.universe}
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
