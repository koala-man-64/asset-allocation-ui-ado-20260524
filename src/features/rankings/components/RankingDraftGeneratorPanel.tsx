import { AlertTriangle, Sparkles } from 'lucide-react';
import { FieldLabel } from '@/app/components/common/FieldHelp';
import { Alert, AlertDescription, AlertTitle } from '@/app/components/ui/alert';
import { Badge } from '@/app/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { Textarea } from '@/app/components/ui/textarea';
import type {
  RankingSchemaDraftGenerationResponse,
  StrategySummary,
  UniverseConfigSummary
} from '@/types/strategy';

interface RankingDraftGeneratorPanelProps {
  plaintext: string;
  nameHint: string;
  descriptionHint: string;
  universeConfigNameHint: string;
  previewStrategyName: string;
  previewAsOfDate: string;
  previewSampleLimit: string;
  currentUniverseConfigName?: string | null;
  universeConfigs: UniverseConfigSummary[];
  strategies: StrategySummary[];
  result: RankingSchemaDraftGenerationResponse | null;
  pending: boolean;
  onPlaintextChange: (value: string) => void;
  onNameHintChange: (value: string) => void;
  onDescriptionHintChange: (value: string) => void;
  onUniverseConfigNameHintChange: (value: string) => void;
  onPreviewStrategyNameChange: (value: string) => void;
  onPreviewAsOfDateChange: (value: string) => void;
  onPreviewSampleLimitChange: (value: string) => void;
  onGenerate: () => void;
}

const RANKING_DRAFT_HELP = {
  intent:
    'Plain-English ranking objective sent to the generator. The result is an unsaved draft and must be reviewed before saving or materializing.',
  nameHint:
    'Optional identifier hint for the generated schema. The generated draft can still be edited before save.',
  descriptionHint:
    'Optional desk-note hint that helps the generator describe strategy intent and review caveats.',
  universeHint:
    'Deprecated optional legacy universe-config hint. Current ranking execution uses strategy-owned universes instead.',
  previewStrategy:
    'Optional strategy used by generation preview rows. Preview does not save or materialize a schema.',
  previewDate: 'As-of date for draft preview rows returned by the generator.',
  previewLimit:
    'Maximum number of preview rows requested from generation. This is a sample limit, not full coverage.'
} as const;

function NotesList({ items, emptyText }: { items: string[]; emptyText: string }) {
  if (items.length === 0) {
    return <p className="text-xs text-muted-foreground">{emptyText}</p>;
  }

  return (
    <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function RankingDraftGeneratorPanel({
  plaintext,
  nameHint,
  descriptionHint,
  universeConfigNameHint,
  previewStrategyName,
  previewAsOfDate,
  previewSampleLimit,
  currentUniverseConfigName,
  universeConfigs,
  strategies,
  result,
  pending,
  onPlaintextChange,
  onNameHintChange,
  onDescriptionHintChange,
  onUniverseConfigNameHintChange,
  onPreviewStrategyNameChange,
  onPreviewAsOfDateChange,
  onPreviewSampleLimitChange,
  onGenerate
}: RankingDraftGeneratorPanelProps) {
  const canGenerate = plaintext.trim().length > 0 && !pending;
  const universePlaceholder = currentUniverseConfigName || 'Deprecated legacy universe hint';

  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Generate Draft
          </div>
          <CardTitle className="text-sm">Text to ranking</CardTitle>
          <CardDescription className="text-xs leading-4">
            Create an unsaved ranking draft from operator intent, then review it in the builder.
          </CardDescription>
        </div>
        <CardAction>
          <Badge variant="outline">Draft only</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="ranking-draft-plaintext"
            label="Ranking intent"
            tooltip={RANKING_DRAFT_HELP.intent}
          />
          <Textarea
            id="ranking-draft-plaintext"
            value={plaintext}
            onChange={(event) => onPlaintextChange(event.target.value)}
            placeholder="Example: rank large-cap names by quality and 20-day momentum, penalize missing values, and keep the output research-only."
            className="min-h-[72px]"
            maxLength={4000}
          />
          <div className="flex justify-between gap-3 text-xs text-muted-foreground">
            <span>{plaintext.trim().length} / 4000 characters</span>
            <span>No save or materialization runs from generation.</span>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-name-hint"
              label="Name hint"
              tooltip={RANKING_DRAFT_HELP.nameHint}
            />
            <Input
              id="ranking-draft-name-hint"
              value={nameHint}
              onChange={(event) => onNameHintChange(event.target.value)}
              placeholder="quality-momentum"
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-description-hint"
              label="Description hint"
              tooltip={RANKING_DRAFT_HELP.descriptionHint}
            />
            <Input
              id="ranking-draft-description-hint"
              value={descriptionHint}
              onChange={(event) => onDescriptionHintChange(event.target.value)}
              placeholder="Research ranking draft"
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-universe-hint"
              label="Legacy universe hint"
              tooltip={RANKING_DRAFT_HELP.universeHint}
            />
            <Input
              id="ranking-draft-universe-hint"
              list="ranking-draft-universe-options"
              value={universeConfigNameHint}
              onChange={(event) => onUniverseConfigNameHintChange(event.target.value)}
              placeholder={universePlaceholder}
            />
            <datalist id="ranking-draft-universe-options">
              {universeConfigs.map((universe) => (
                <option key={universe.name} value={universe.name} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-preview-strategy"
              label="Preview strategy"
              tooltip={RANKING_DRAFT_HELP.previewStrategy}
            />
            <Input
              id="ranking-draft-preview-strategy"
              list="ranking-draft-preview-strategy-options"
              value={previewStrategyName}
              onChange={(event) => onPreviewStrategyNameChange(event.target.value)}
              placeholder="Optional strategy for preview rows"
            />
            <datalist id="ranking-draft-preview-strategy-options">
              {strategies.map((strategy) => (
                <option key={strategy.name} value={strategy.name} />
              ))}
            </datalist>
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-preview-date"
              label="Preview as of date"
              tooltip={RANKING_DRAFT_HELP.previewDate}
            />
            <Input
              id="ranking-draft-preview-date"
              type="date"
              value={previewAsOfDate}
              onChange={(event) => onPreviewAsOfDateChange(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-draft-preview-limit"
              label="Preview sample limit"
              tooltip={RANKING_DRAFT_HELP.previewLimit}
            />
            <Input
              id="ranking-draft-preview-limit"
              type="number"
              min={1}
              step="1"
              value={previewSampleLimit}
              onChange={(event) => onPreviewSampleLimitChange(event.target.value)}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" onClick={onGenerate} disabled={!canGenerate}>
            <Sparkles className="h-4 w-4" />
            {pending ? 'Generating...' : 'Generate Draft'}
          </Button>
        </div>

        {result ? (
          <div className="space-y-3 rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-3">
            <Alert>
              <Sparkles className="h-4 w-4" />
              <AlertTitle>Draft applied</AlertTitle>
              <AlertDescription>{result.explanation}</AlertDescription>
            </Alert>

            {result.warnings.length > 0 ? (
              <Alert>
                <AlertTriangle className="h-4 w-4 text-mcm-mustard" />
                <AlertTitle>Generation warnings</AlertTitle>
                <AlertDescription>{result.warnings.join(' ')}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-3 lg:grid-cols-3">
              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Assumptions
                </div>
                <NotesList items={result.assumptions} emptyText="No assumptions returned." />
              </div>
              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Fields Used
                </div>
                <div className="space-y-2">
                  {result.fieldsUsed.length > 0 ? (
                    result.fieldsUsed.map((field) => (
                      <div
                        key={`${field.table}.${field.column}`}
                        className="rounded-md border border-mcm-walnut/15 bg-card/80 px-3 py-2"
                      >
                        <div className="text-sm font-semibold text-foreground">
                          {field.label || `${field.table}.${field.column}`}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {field.table}.{field.column}
                        </div>
                        <div className="mt-2">
                          <Badge variant="secondary">{field.valueKind}</Badge>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No catalog fields returned.</p>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Unmapped Signals
                </div>
                <NotesList items={result.unmappedSignals} emptyText="No unmapped signals." />
              </div>
            </div>

            {result.preview ? (
              <div className="space-y-3 rounded-md border border-border/60 bg-background/45 p-3">
                <Alert>
                  <AlertTitle>Preview returned</AlertTitle>
                  <AlertDescription>
                    {result.preview.rowCount} rows for {result.preview.strategyName} on{' '}
                    {result.preview.asOfDate}.
                  </AlertDescription>
                </Alert>

                <ScrollArea className="max-h-56 pr-3">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rank</TableHead>
                        <TableHead>Symbol</TableHead>
                        <TableHead>Score</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.preview.rows.map((row) => (
                        <TableRow key={`${row.symbol}-${row.rank}`}>
                          <TableCell>{row.rank}</TableCell>
                          <TableCell className="font-semibold">{row.symbol}</TableCell>
                          <TableCell>{row.score.toFixed(4)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
