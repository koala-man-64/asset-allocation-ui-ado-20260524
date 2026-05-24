import { AlertTriangle, CheckCircle2, Eye, RefreshCcw, Save } from 'lucide-react';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { Alert, AlertDescription, AlertTitle } from '@/app/components/ui/alert';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/app/components/ui/collapsible';
import { Input } from '@/app/components/ui/input';
import { Progress } from '@/app/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { cn } from '@/app/components/ui/utils';
import type {
  RankingMaterializationSummary,
  RankingPreviewResponse,
  RankingSchemaDetail,
  StrategySummary
} from '@/types/strategy';
import { countFactors } from './rankingEditorUtils';

interface ReadinessItem {
  label: string;
  detail: string;
  ready: boolean;
}

interface RankingPreviewRailProps {
  draft: RankingSchemaDetail;
  schemaLabel: string;
  strategies: StrategySummary[];
  previewStrategyName: string;
  previewDate: string;
  materializeStartDate: string;
  materializeEndDate: string;
  isPersistedSelection: boolean;
  isInspectingRevision: boolean;
  validationIssues: string[];
  onPreviewStrategyNameChange: (value: string) => void;
  onPreviewDateChange: (value: string) => void;
  onMaterializeStartDateChange: (value: string) => void;
  onMaterializeEndDateChange: (value: string) => void;
  onSave: () => void;
  saveDisabled: boolean;
  savePending: boolean;
  onPreview: () => void;
  previewDisabled: boolean;
  previewPending: boolean;
  onMaterialize: () => void;
  materializeDisabled: boolean;
  materializePending: boolean;
  materializeResult?: RankingMaterializationSummary | null;
  previewResult?: RankingPreviewResponse;
  previewIsStale: boolean;
  readinessItems: ReadinessItem[];
  attachedSchemaName?: string | null;
  attachedSchemaVersion?: number | null;
  strategyDetailLoading: boolean;
  strategyDetailError?: string;
  materializeBlockingReason?: string | null;
  hasUnsavedChanges: boolean;
  sticky?: boolean;
  className?: string;
}

const RANKING_PREVIEW_HELP = {
  status:
    'Whether the ranking workspace is editing a saved schema, unsaved draft, or historical read-only revision.',
  structure:
    'Current count of groups and factors. More factors can improve breadth but also increase data-quality and overfitting risk.',
  attachment:
    'Ranking schema currently attached to the selected strategy. Materialization uses that saved attachment, not the unsaved draft on this page.',
  previewStrategy:
    'Strategy used for draft preview rows. Preview uses the current draft directly and does not require the strategy to be attached to this schema.',
  previewDate:
    'As-of date for previewing the current draft. It controls which source rows and ranking outputs are sampled.',
  materializeStart:
    'Inclusive start date for materializing the ranking schema attached to the selected strategy. Blank means earliest available data.',
  materializeEnd:
    'Inclusive end date for materializing the attached saved schema. Blank means latest available data.'
} as const;

export function RankingPreviewRail({
  draft,
  schemaLabel,
  strategies,
  previewStrategyName,
  previewDate,
  materializeStartDate,
  materializeEndDate,
  isPersistedSelection,
  isInspectingRevision,
  validationIssues,
  onPreviewStrategyNameChange,
  onPreviewDateChange,
  onMaterializeStartDateChange,
  onMaterializeEndDateChange,
  onSave,
  saveDisabled,
  savePending,
  onPreview,
  previewDisabled,
  previewPending,
  onMaterialize,
  materializeDisabled,
  materializePending,
  materializeResult,
  previewResult,
  previewIsStale,
  readinessItems,
  attachedSchemaName,
  attachedSchemaVersion,
  strategyDetailLoading,
  strategyDetailError,
  materializeBlockingReason,
  hasUnsavedChanges,
  className
}: RankingPreviewRailProps) {
  const groupCount = draft.config.groups.length;
  const factorCount = countFactors(draft.config.groups);
  const readyCount = readinessItems.filter((item) => item.ready).length;
  const readinessPercent =
    readinessItems.length > 0 ? (readyCount / readinessItems.length) * 100 : 0;
  const isBlocked = validationIssues.length > 0 || Boolean(materializeBlockingReason);
  const attachedVersionLabel = attachedSchemaVersion ? ` v${attachedSchemaVersion}` : '';
  const attachmentMatchesActive =
    Boolean(attachedSchemaName) &&
    attachedSchemaName === draft.name &&
    !hasUnsavedChanges &&
    !isInspectingRevision;
  const attachmentHasVersionDrift =
    Boolean(attachedSchemaVersion && draft.version && attachedSchemaName === draft.name) &&
    attachedSchemaVersion !== draft.version;
  const draftStateLabel = isInspectingRevision
    ? 'Historical revision'
    : isPersistedSelection && !hasUnsavedChanges
      ? 'Saved schema'
      : 'Unsaved draft';
  const draftStateVariant =
    isInspectingRevision || !isPersistedSelection || hasUnsavedChanges ? 'default' : 'secondary';

  return (
    <Card className={cn(className)}>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Action Panel
          </div>
          <CardTitle className="truncate text-sm">Preview + Actions: {schemaLabel}</CardTitle>
        </div>
        <CardAction className="flex max-w-full flex-wrap items-center justify-end gap-2">
          <Badge variant={draftStateVariant}>{draftStateLabel}</Badge>
          <Badge variant={isBlocked ? 'outline' : 'secondary'}>
            {readyCount}/{readinessItems.length} checks
          </Badge>
          <Button type="button" size="sm" onClick={onSave} disabled={saveDisabled}>
            <Save className="h-4 w-4" />
            {savePending ? 'Saving draft...' : 'Save Ranking Schema'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(14rem,1fr))]">
          <div className="rounded-md border border-mcm-walnut/25 bg-mcm-paper/70 px-2.5 py-2">
            <MetadataLabel
              label="Status"
              tooltip={RANKING_PREVIEW_HELP.status}
              className="tracking-[0.18em]"
            />
            <div className="mt-1 flex items-center gap-2">
              <Badge variant={isBlocked ? 'outline' : 'secondary'}>
                {isBlocked ? 'Review required' : 'Ready'}
              </Badge>
              <span className="truncate text-xs text-muted-foreground">{draftStateLabel}</span>
            </div>
          </div>
          <div className="rounded-md border border-mcm-walnut/25 bg-mcm-paper/70 px-2.5 py-2">
            <MetadataLabel
              label="Structure"
              tooltip={RANKING_PREVIEW_HELP.structure}
              className="tracking-[0.18em]"
            />
            <div className="mt-1 font-mono text-sm font-semibold text-foreground">
              {groupCount} groups / {factorCount} factors
            </div>
          </div>
          <div className="rounded-md border border-mcm-walnut/25 bg-mcm-paper/70 px-2.5 py-2">
            <MetadataLabel
              label="Strategy Attachment"
              tooltip={RANKING_PREVIEW_HELP.attachment}
              className="tracking-[0.18em]"
            />
            <div className="mt-1 truncate text-sm text-foreground">
              {strategyDetailLoading
                ? 'Checking attachment...'
                : attachedSchemaName
                  ? `${attachedSchemaName}${attachedVersionLabel}`
                  : 'No ranking schema attached'}
            </div>
            {attachmentHasVersionDrift ? (
              <p className="mt-1 truncate text-xs text-mcm-mustard">
                Strategy pin differs from workspace version.
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))]">
          <section
            data-testid="ranking-action-state-zone"
            className="space-y-2 rounded-md border border-border/60 bg-background/45 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                State
              </div>
              <Badge variant={previewIsStale ? 'outline' : 'secondary'}>
                {previewIsStale ? 'Stale preview' : 'Current preview'}
              </Badge>
            </div>
            <Progress value={readinessPercent} />
            <Collapsible>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 text-xs leading-4 text-muted-foreground">
                  {previewIsStale
                    ? 'Preview evidence is stale.'
                    : 'Preview evidence matches controls.'}
                </div>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="h-8 shrink-0">
                    Readiness Details
                  </Button>
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent className="mt-2 space-y-1">
                {readinessItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-2 rounded-md border border-mcm-walnut/15 bg-card/80 px-2 py-1.5"
                  >
                    {item.ready ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 text-mcm-teal" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 text-mcm-mustard" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-semibold text-foreground">{item.label}</div>
                      <p className="text-xs leading-4 text-muted-foreground">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
          </section>

          <section
            data-testid="ranking-action-preview-zone"
            className="space-y-2 rounded-md border border-border/60 bg-background/45 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Preview
              </div>
              <Badge variant="outline">{previewStrategyName || 'No strategy'}</Badge>
            </div>
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]">
              <div className="grid gap-1.5">
                <FieldLabel
                  htmlFor="preview-strategy"
                  label="Preview Strategy"
                  tooltip={RANKING_PREVIEW_HELP.previewStrategy}
                />
                <Select value={previewStrategyName} onValueChange={onPreviewStrategyNameChange}>
                  <SelectTrigger id="preview-strategy">
                    <SelectValue placeholder="Select strategy" />
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map((strategy) => (
                      <SelectItem key={strategy.name} value={strategy.name}>
                        {strategy.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <FieldLabel
                  htmlFor="preview-date"
                  label="As Of Date"
                  tooltip={RANKING_PREVIEW_HELP.previewDate}
                />
                <Input
                  id="preview-date"
                  type="date"
                  value={previewDate}
                  onChange={(event) => onPreviewDateChange(event.target.value)}
                />
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={onPreview}
              disabled={previewDisabled}
            >
              <Eye className="h-4 w-4" />
              {previewPending ? 'Previewing draft...' : 'Preview Current Draft'}
            </Button>
          </section>

          <section
            data-testid="ranking-action-promote-zone"
            className="space-y-2 rounded-md border border-border/60 bg-background/45 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Promote
              </div>
              <Badge variant={attachmentMatchesActive ? 'secondary' : 'outline'}>
                {attachmentMatchesActive ? 'Attached' : 'Blocked'}
              </Badge>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {materializeBlockingReason
                ? `Blocked: ${materializeBlockingReason}`
                : validationIssues[0] || 'Promotion controls clear.'}
            </p>
            <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]">
              <div className="grid gap-1.5">
                <FieldLabel
                  htmlFor="materialize-start-date"
                  label="Materialize start date"
                  tooltip={RANKING_PREVIEW_HELP.materializeStart}
                />
                <Input
                  id="materialize-start-date"
                  type="date"
                  value={materializeStartDate}
                  onChange={(event) => onMaterializeStartDateChange(event.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <FieldLabel
                  htmlFor="materialize-end-date"
                  label="Materialize end date"
                  tooltip={RANKING_PREVIEW_HELP.materializeEnd}
                />
                <Input
                  id="materialize-end-date"
                  type="date"
                  value={materializeEndDate}
                  onChange={(event) => onMaterializeEndDateChange(event.target.value)}
                />
              </div>
            </div>
            <Button
              type="button"
              className="w-full"
              onClick={onMaterialize}
              disabled={materializeDisabled}
            >
              <RefreshCcw className="h-4 w-4" />
              {materializePending ? 'Materializing...' : 'Materialize Attached Schema'}
            </Button>
          </section>
        </div>

        {validationIssues.length > 0 ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Validation issues</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {validationIssues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}

        {strategyDetailError ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Strategy lookup failed</AlertTitle>
            <AlertDescription>{strategyDetailError}</AlertDescription>
          </Alert>
        ) : null}

        {materializeBlockingReason ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Promote blocked</AlertTitle>
            <AlertDescription>{materializeBlockingReason}</AlertDescription>
          </Alert>
        ) : null}

        {materializeResult ? (
          <section
            aria-label="Materialize result"
            className="space-y-3 rounded-md border border-border/60 bg-background/45 p-3"
          >
            <div className="space-y-0.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Promotion Result
              </div>
              <div className="font-mono text-sm font-semibold text-foreground">
                {materializeResult.rankingSchemaName} v{materializeResult.rankingSchemaVersion}
              </div>
              <p className="text-xs leading-4 text-muted-foreground">
                Run {materializeResult.runId} wrote {materializeResult.rowCount} rows across{' '}
                {materializeResult.dateCount} dates to platinum.{materializeResult.outputTableName}.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-mcm-walnut/15 bg-card/80 px-3 py-2">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Strategy
                </div>
                <div className="mt-1 text-sm text-foreground">{materializeResult.strategyName}</div>
              </div>
              <div className="rounded-md border border-mcm-walnut/15 bg-card/80 px-3 py-2">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Date Window
                </div>
                <div className="mt-1 text-sm text-foreground">
                  {materializeResult.startDate || 'Earliest'} to{' '}
                  {materializeResult.endDate || 'Latest'}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {previewResult ? (
          <div className="space-y-3 rounded-md border border-border/60 bg-background/45 p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Preview Snapshot
                </div>
                <div className="font-mono text-sm font-semibold text-foreground">
                  {previewResult.strategyName} on {previewResult.asOfDate}
                </div>
                <p className="text-xs leading-4 text-muted-foreground">
                  {previewResult.rowCount} symbols ranked against the current draft.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{previewResult.rows.length} shown</Badge>
                {previewIsStale ? <Badge variant="outline">Stale</Badge> : null}
              </div>
            </div>

            {previewIsStale ? (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Preview needs refresh</AlertTitle>
                <AlertDescription>
                  The draft or preview controls changed after the last preview. Run preview again
                  before trusting these rows.
                </AlertDescription>
              </Alert>
            ) : null}

            {previewResult.warnings.length > 0 ? (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Preview warnings</AlertTitle>
                <AlertDescription>{previewResult.warnings.join(' ')}</AlertDescription>
              </Alert>
            ) : null}

            <ScrollArea className="max-h-64 pr-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewResult.rows.map((row) => (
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
        ) : (
          <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            Choose a strategy and date, then preview the current draft before promoting the saved
            schema into a materialization run.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
