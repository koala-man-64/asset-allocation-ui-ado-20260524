import type { ComponentProps } from 'react';
import { Code2, FileArchive, History, Sparkles } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/app/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import { RankingDraftGeneratorPanel } from './RankingDraftGeneratorPanel';
import { RankingRevisionPanel } from './RankingRevisionPanel';

interface RankingWorkbenchUtilitiesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedSchemaName: string | null;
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
  generatorProps: ComponentProps<typeof RankingDraftGeneratorPanel>;
  canArchive: boolean;
  archivePending: boolean;
  onArchive: () => void;
  jsonPreview: string;
}

export function RankingWorkbenchUtilitiesSheet({
  open,
  onOpenChange,
  selectedSchemaName,
  latestVersion,
  activeVersion,
  revisionVersionInput,
  revisionLoading,
  revisionError,
  isInspectingRevision,
  onRevisionVersionInputChange,
  onLoadRevision,
  onLoadLatest,
  onBranchRevision,
  generatorProps,
  canArchive,
  archivePending,
  onArchive,
  jsonPreview
}: RankingWorkbenchUtilitiesSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto border-l-2 border-mcm-walnut bg-[#060d19] sm:max-w-[860px]">
        <SheetHeader className="border-b border-border/40 pr-12">
          <SheetTitle className="font-mono text-lg uppercase tracking-[0.18em]">
            Workbench Utilities
          </SheetTitle>
          <SheetDescription>
            Revision inspection, draft generation, lifecycle actions, and the raw JSON payload stay
            available here without crowding the default authoring path.
          </SheetDescription>
        </SheetHeader>

        <div className="p-4">
          <Tabs defaultValue="history" className="gap-4">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="history">
                <History className="h-4 w-4" />
                History
              </TabsTrigger>
              <TabsTrigger value="generate">
                <Sparkles className="h-4 w-4" />
                Generate
              </TabsTrigger>
              <TabsTrigger value="lifecycle">
                <FileArchive className="h-4 w-4" />
                Lifecycle
              </TabsTrigger>
              <TabsTrigger value="json">
                <Code2 className="h-4 w-4" />
                JSON
              </TabsTrigger>
            </TabsList>

            <TabsContent value="history">
              <RankingRevisionPanel
                schemaName={selectedSchemaName}
                latestVersion={latestVersion}
                activeVersion={activeVersion}
                revisionVersionInput={revisionVersionInput}
                revisionLoading={revisionLoading}
                revisionError={revisionError}
                isInspectingRevision={isInspectingRevision}
                onRevisionVersionInputChange={onRevisionVersionInputChange}
                onLoadRevision={onLoadRevision}
                onLoadLatest={onLoadLatest}
                onBranchRevision={onBranchRevision}
              />
            </TabsContent>

            <TabsContent value="generate">
              <RankingDraftGeneratorPanel {...generatorProps} />
            </TabsContent>

            <TabsContent value="lifecycle">
              <div className="rounded-xl border border-border/60 bg-background/50 p-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Schema Lifecycle
                  </div>
                  <h3 className="text-base font-semibold text-foreground">Archive saved schema</h3>
                  <p className="text-sm text-muted-foreground">
                    Archive the currently loaded saved schema only after strategies have moved away
                    from it. This action remains secondary to day-to-day authoring.
                  </p>
                </div>
                <div className="mt-4 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onArchive}
                    disabled={!canArchive || archivePending}
                  >
                    {archivePending ? 'Archiving...' : 'Archive Schema'}
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="json">
              <div className="space-y-3 rounded-xl border border-border/60 bg-background/50 p-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Normalized JSON
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Inspect the exact payload that will be sent on save and preview without leaving
                    the workbench.
                  </p>
                </div>
                <Textarea readOnly className="min-h-[420px] font-mono text-xs" value={jsonPreview} />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  );
}
