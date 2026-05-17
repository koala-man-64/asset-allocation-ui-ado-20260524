import { GitBranch, History } from 'lucide-react';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { Alert, AlertDescription, AlertTitle } from '@/app/components/ui/alert';
import { Button } from '@/app/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';

interface RankingRevisionPanelProps {
  schemaName: string | null;
  latestVersion: number;
  activeVersion: number;
  revisionVersionInput: string;
  revisionLoading: boolean;
  revisionError?: string;
  isInspectingRevision: boolean;
  onRevisionVersionInputChange: (value: string) => void;
  onLoadRevision: () => void;
  onLoadLatest: () => void;
  onBranchRevision: () => void;
}

const RANKING_REVISION_HELP = {
  currentState:
    'Shows whether the workspace is editing the latest saved revision or inspecting an older read-only revision.',
  revisionToInspect:
    'Saved version number to load read-only. Use this to compare prior signal definitions before branching a changed draft.'
} as const;

export function RankingRevisionPanel({
  schemaName,
  latestVersion,
  activeVersion,
  revisionVersionInput,
  revisionLoading,
  revisionError,
  isInspectingRevision,
  onRevisionVersionInputChange,
  onLoadRevision,
  onLoadLatest,
  onBranchRevision
}: RankingRevisionPanelProps) {
  if (!schemaName) {
    return null;
  }

  const activeLabel = isInspectingRevision
    ? `Inspecting revision v${activeVersion}`
    : `Latest revision v${latestVersion}`;

  return (
    <Card>
      <CardHeader className="border-b border-border/40 px-3 py-2">
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground">
            Revision History
          </div>
          <CardTitle className="text-sm">{schemaName}</CardTitle>
          <CardDescription className="text-xs leading-4">
            Inspect a saved revision read-only, then branch it into a new editable draft when you
            want to publish a changed variant.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-3">
        <div className="rounded-md border border-mcm-walnut/25 bg-mcm-paper/70 p-2">
          <MetadataLabel
            label="Current State"
            tooltip={RANKING_REVISION_HELP.currentState}
            className="tracking-[0.18em]"
          />
          <div className="mt-1 flex items-center gap-2 text-sm text-foreground">
            <History className="h-4 w-4 text-muted-foreground" />
            <span>{activeLabel}</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Latest available version: v{latestVersion}
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="ranking-revision-version"
              label="Revision to inspect"
              tooltip={RANKING_REVISION_HELP.revisionToInspect}
            />
            <Input
              id="ranking-revision-version"
              type="number"
              min={1}
              max={latestVersion}
              value={revisionVersionInput}
              onChange={(event) => onRevisionVersionInputChange(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={onLoadRevision}
            disabled={revisionLoading}
          >
            {revisionLoading ? 'Loading...' : 'Load Revision'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onLoadLatest}
            disabled={revisionLoading || !isInspectingRevision}
          >
            Load Latest
          </Button>
        </div>

        {revisionError ? (
          <Alert variant="destructive">
            <AlertTitle>Revision lookup failed</AlertTitle>
            <AlertDescription>{revisionError}</AlertDescription>
          </Alert>
        ) : null}

        {isInspectingRevision ? (
          <Alert>
            <History className="h-4 w-4" />
            <AlertTitle>Historical revision loaded read-only</AlertTitle>
            <AlertDescription>
              This workspace is read-only while you inspect v{activeVersion}. Branch it into a draft
              before making changes or saving.
            </AlertDescription>
          </Alert>
        ) : null}

        <Button
          type="button"
          className="w-full"
          onClick={onBranchRevision}
          disabled={!isInspectingRevision}
        >
          <GitBranch className="h-4 w-4" />
          Branch Revision Into Draft
        </Button>
      </CardContent>
    </Card>
  );
}
