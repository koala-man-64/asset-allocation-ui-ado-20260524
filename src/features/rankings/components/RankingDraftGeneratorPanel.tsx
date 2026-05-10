import { AlertTriangle, Sparkles } from 'lucide-react';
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
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import type {
  RankingSchemaDraftGenerationResponse,
  UniverseConfigSummary
} from '@/types/strategy';

interface RankingDraftGeneratorPanelProps {
  plaintext: string;
  nameHint: string;
  descriptionHint: string;
  universeConfigNameHint: string;
  currentUniverseConfigName?: string | null;
  universeConfigs: UniverseConfigSummary[];
  result: RankingSchemaDraftGenerationResponse | null;
  pending: boolean;
  onPlaintextChange: (value: string) => void;
  onNameHintChange: (value: string) => void;
  onDescriptionHintChange: (value: string) => void;
  onUniverseConfigNameHintChange: (value: string) => void;
  onGenerate: () => void;
}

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
  currentUniverseConfigName,
  universeConfigs,
  result,
  pending,
  onPlaintextChange,
  onNameHintChange,
  onDescriptionHintChange,
  onUniverseConfigNameHintChange,
  onGenerate
}: RankingDraftGeneratorPanelProps) {
  const canGenerate = plaintext.trim().length > 0 && !pending;
  const universePlaceholder = currentUniverseConfigName || 'Optional universe config';

  return (
    <Card>
      <CardHeader className="border-b border-border/40">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Generate Draft
          </div>
          <CardTitle className="text-xl">Text to ranking</CardTitle>
          <CardDescription>
            Create an unsaved ranking draft from operator intent, then review it in the builder.
          </CardDescription>
        </div>
        <CardAction>
          <Badge variant="outline">Draft only</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-5 pt-6">
        <div className="grid gap-2">
          <Label htmlFor="ranking-draft-plaintext">Ranking intent</Label>
          <Textarea
            id="ranking-draft-plaintext"
            value={plaintext}
            onChange={(event) => onPlaintextChange(event.target.value)}
            placeholder="Example: rank large-cap names by quality and 20-day momentum, penalize missing values, and keep the output research-only."
            className="min-h-[112px]"
            maxLength={4000}
          />
          <div className="flex justify-between gap-3 text-xs text-muted-foreground">
            <span>{plaintext.trim().length} / 4000 characters</span>
            <span>No save or materialization runs from generation.</span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="ranking-draft-name-hint">Name hint</Label>
            <Input
              id="ranking-draft-name-hint"
              value={nameHint}
              onChange={(event) => onNameHintChange(event.target.value)}
              placeholder="quality-momentum"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ranking-draft-description-hint">Description hint</Label>
            <Input
              id="ranking-draft-description-hint"
              value={descriptionHint}
              onChange={(event) => onDescriptionHintChange(event.target.value)}
              placeholder="Research ranking draft"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ranking-draft-universe-hint">Universe hint</Label>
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

        <div className="flex justify-end">
          <Button type="button" onClick={onGenerate} disabled={!canGenerate}>
            <Sparkles className="h-4 w-4" />
            {pending ? 'Generating...' : 'Generate Draft'}
          </Button>
        </div>

        {result ? (
          <div className="space-y-4 rounded-2xl border border-mcm-walnut/20 bg-mcm-paper/60 p-4">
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

            <div className="grid gap-4 lg:grid-cols-3">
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
                <div className="flex flex-wrap gap-2">
                  {result.fieldsUsed.length > 0 ? (
                    result.fieldsUsed.map((field) => (
                      <Badge key={`${field.table}.${field.column}`} variant="secondary">
                        {field.table}.{field.column}
                      </Badge>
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
              <Alert>
                <AlertTitle>Preview returned</AlertTitle>
                <AlertDescription>
                  {result.preview.rowCount} rows for {result.preview.strategyName} on{' '}
                  {result.preview.asOfDate}.
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
