import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, PanelRightOpen, Sparkles, Wrench } from 'lucide-react';
import { PageHero } from '@/app/components/common/PageHero';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle
} from '@/app/components/ui/drawer';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup
} from '@/app/components/ui/resizable';
import { Tabs, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { useIsMobile } from '@/app/components/ui/use-mobile';
import { RankingWorkbenchGroupNavigator } from '@/features/rankings/components/RankingWorkbenchGroupNavigator';
import { RankingPreviewRail } from '@/features/rankings/components/RankingPreviewRail';
import { RankingSchemaBasics } from '@/features/rankings/components/RankingSchemaBasics';
import { RankingSchemaLibrary } from '@/features/rankings/components/RankingSchemaLibrary';
import { RankingSchemaPreviewPanel } from '@/features/rankings/components/RankingSchemaPreviewPanel';
import { RankingTransformSequenceEditor } from '@/features/rankings/components/RankingTransformSequenceEditor';
import { RankingWorkbenchSummaryStrip } from '@/features/rankings/components/RankingWorkbenchSummaryStrip';
import { RankingWorkbenchUtilitiesSheet } from '@/features/rankings/components/RankingWorkbenchUtilitiesSheet';
import { RankingGroupWorkspace } from '@/features/rankings/components/RankingGroupWorkspace';
import { validateRankingDraft } from '@/features/rankings/components/rankingEditorUtils';
import { useRankingWorkbenchController } from '@/features/rankings/hooks/useRankingWorkbenchController';
import {
  buildAttachmentSummary,
  buildReadinessItems,
  buildWeightSummaries,
  buildWorkbenchSummaries,
  getMaterializeBlockingReason
} from '@/features/rankings/lib/rankingWorkbenchSelectors';
import { cn } from '@/app/components/ui/utils';
import type { RegimeSnapshot } from '@/types/regime';
import type { RegimeGateSnapshotState } from '@/features/configurations/lib/regimeGate';

interface RankingWorkbenchPageProps {
  embedded?: boolean;
  currentRegimeSnapshot?: RegimeSnapshot | null;
  regimeSnapshotState?: RegimeGateSnapshotState;
}

type WorkbenchMode = 'build' | 'review' | 'promote';
type BuildSection = 'foundation' | 'group' | 'transforms';

const MODE_LABELS: Record<WorkbenchMode, string> = {
  build: 'Build',
  review: 'Review',
  promote: 'Promote'
};

const BUILD_SECTION_LABELS: Array<{ value: BuildSection; label: string }> = [
  { value: 'foundation', label: 'Foundation' },
  { value: 'group', label: 'Group Workspace' },
  { value: 'transforms', label: 'Overall Transforms' }
];

function useMinWidth(minWidth: number) {
  const getMatches = () => {
    if (typeof window === 'undefined') {
      return false;
    }

    return window.innerWidth >= minWidth;
  };

  const [matches, setMatches] = useState(getMatches);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const query = window.matchMedia(`(min-width: ${minWidth}px)`);
    const onChange = () => setMatches(getMatches());
    query.addEventListener('change', onChange);
    setMatches(getMatches());

    return () => {
      query.removeEventListener('change', onChange);
    };
  }, [minWidth]);

  return matches;
}

function ReviewBoard({
  readinessItems,
  validationIssues,
  weightSummaries,
  attachmentSummary,
  previewIsStale,
  previewResult
}: {
  readinessItems: ReturnType<typeof buildReadinessItems>;
  validationIssues: string[];
  weightSummaries: ReturnType<typeof buildWeightSummaries>;
  attachmentSummary: ReturnType<typeof buildAttachmentSummary>;
  previewIsStale: boolean;
  previewResult: ReturnType<typeof useRankingWorkbenchController>['previewResult'];
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="rounded-xl border border-border/60 bg-background/45 p-4">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Review Dossier
            </div>
            <h3 className="text-base font-semibold text-foreground">Readiness and attachment</h3>
            <p className="text-sm text-muted-foreground">
              Review the draft as a desk object before trying to promote it through a strategy.
            </p>
          </div>
          <div className="mt-4 space-y-2">
            {readinessItems.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-foreground">{item.label}</div>
                  <Badge variant={item.ready ? 'secondary' : 'outline'}>
                    {item.ready ? 'Ready' : 'Review'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-4 text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-background/45 p-4">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Strategy Attachment
            </div>
            <h3 className="text-base font-semibold text-foreground">{attachmentSummary.label}</h3>
            <p className="text-sm text-muted-foreground">{attachmentSummary.detail}</p>
          </div>
          <div className="mt-4 space-y-3">
            <div className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Preview State
              </div>
              <div className="mt-1 text-sm font-semibold text-foreground">
                {previewIsStale ? 'Stale draft evidence' : 'Current draft evidence'}
              </div>
              <p className="mt-1 text-xs leading-4 text-muted-foreground">
                {previewIsStale
                  ? 'Re-run preview before trusting the current rows.'
                  : 'Preview results align with the current draft and controls.'}
              </p>
            </div>
            {validationIssues.length > 0 ? (
              <div className="rounded-lg border border-mcm-mustard/40 bg-mcm-mustard/10 px-3 py-2.5">
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Open Issues
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-4 text-muted-foreground">
                  {validationIssues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="rounded-lg border border-mcm-teal/35 bg-mcm-teal/10 px-3 py-2.5">
                <div className="text-sm font-semibold text-foreground">No local validation issues</div>
                <p className="mt-1 text-xs leading-4 text-muted-foreground">
                  Remaining gating is driven by attachment state and strategy-backed promotion.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-background/45 p-4">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Effective Weight Map
          </div>
          <h3 className="text-base font-semibold text-foreground">Signal concentration</h3>
          <p className="text-sm text-muted-foreground">
            This is a local weight view only. It shows concentration and ordering, not realized alpha.
          </p>
        </div>
        <div className="mt-4 grid gap-3 xl:grid-cols-2">
          {weightSummaries.map((group) => (
            <div key={group.groupName} className="rounded-lg border border-border/50 bg-card/75 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-sm font-semibold text-foreground">{group.groupName}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    Weight {group.groupWeight} · {group.groupSharePercent}% of positive group weight ·{' '}
                    {group.factorCount} factors
                  </div>
                </div>
                <Badge variant="outline">{group.factorCount}F</Badge>
              </div>
              <div className="mt-3 space-y-2">
                {group.effectiveFactors.slice(0, 4).map((factor) => (
                  <div
                    key={`${group.groupName}:${factor.factorName}`}
                    className="flex items-center justify-between gap-3 rounded-md border border-border/40 bg-background/60 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-foreground">{factor.factorName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        Effective weight {factor.effectiveWeight.toFixed(2)}
                      </div>
                    </div>
                    <Badge variant="secondary">{factor.contributionPercent}%</Badge>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-background/45 p-4">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Preview Snapshot
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {previewResult
              ? `${previewResult.strategyName} on ${previewResult.asOfDate}`
              : 'No preview evidence yet'}
          </h3>
          <p className="text-sm text-muted-foreground">
            Preview remains a draft-only check. Promotion still runs through the selected strategy attachment.
          </p>
        </div>
        {previewResult ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{previewResult.rowCount} rows</Badge>
              {previewIsStale ? <Badge variant="outline">Stale</Badge> : <Badge variant="outline">Current</Badge>}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {previewResult.rows.slice(0, 6).map((row) => (
                <div
                  key={`${row.symbol}-${row.rank}`}
                  className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5"
                >
                  <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Rank {row.rank}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-foreground">{row.symbol}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Score {row.score.toFixed(4)}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            Run preview from the promotion console to capture draft evidence here.
          </div>
        )}
      </div>
    </div>
  );
}

function PromoteBoard({
  attachmentSummary,
  materializeBlockingReason,
  materializeResult,
  previewStrategyName
}: {
  attachmentSummary: ReturnType<typeof buildAttachmentSummary>;
  materializeBlockingReason: string | null;
  materializeResult: ReturnType<typeof useRankingWorkbenchController>['lastMaterializeResult'];
  previewStrategyName: string;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-border/60 bg-background/45 p-4">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Promotion Gate
            </div>
            <h3 className="text-base font-semibold text-foreground">
              {materializeBlockingReason ? 'Blocked / Review' : 'Ready to run'}
            </h3>
            <p className="text-sm text-muted-foreground">
              Promotion is strategy-driven. The materialize call uses the schema attached to the selected strategy.
            </p>
          </div>
          <div className="mt-4 rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Selected Strategy
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-foreground">
              {previewStrategyName || 'No strategy selected'}
            </div>
            <p className="mt-1 text-xs leading-4 text-muted-foreground">
              {materializeBlockingReason ||
                'The selected strategy attachment is consistent with the active saved schema.'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border/60 bg-background/45 p-4">
          <div className="space-y-1">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Attachment Summary
            </div>
            <h3 className="text-base font-semibold text-foreground">{attachmentSummary.label}</h3>
            <p className="text-sm text-muted-foreground">{attachmentSummary.detail}</p>
          </div>
          <div className="mt-4 rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Promotion Rule
            </div>
            <p className="mt-1 text-xs leading-4 text-muted-foreground">
              Preview ignores the saved attachment and uses the draft directly. Materialization does not.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-background/45 p-4">
        <div className="space-y-1">
          <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            Last Promotion Evidence
          </div>
          <h3 className="text-base font-semibold text-foreground">
            {materializeResult
              ? `${materializeResult.rankingSchemaName} v${materializeResult.rankingSchemaVersion}`
              : 'No materialization run in this session'}
          </h3>
          <p className="text-sm text-muted-foreground">
            Keep the execution surface separate from authoring so the run context stays obvious.
          </p>
        </div>
        {materializeResult ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Run Id
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-foreground">
                {materializeResult.runId}
              </div>
            </div>
            <div className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Rows
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-foreground">
                {materializeResult.rowCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-border/50 bg-card/75 px-3 py-2.5">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Date Window
              </div>
              <div className="mt-1 text-sm font-semibold text-foreground">
                {materializeResult.startDate || 'Earliest'} to {materializeResult.endDate || 'Latest'}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
            Run materialization from the promotion console when the selected strategy attachment is correct.
          </div>
        )}
      </div>
    </div>
  );
}

export function RankingWorkbenchPage({
  embedded = false,
  currentRegimeSnapshot,
  regimeSnapshotState = 'checking'
}: RankingWorkbenchPageProps = {}) {
  const controller = useRankingWorkbenchController();
  const isMobile = useIsMobile();
  const isDesktopWorkbench = useMinWidth(1280);
  const [mode, setMode] = useState<WorkbenchMode>('build');
  const [buildSection, setBuildSection] = useState<BuildSection>('foundation');
  const [utilitiesOpen, setUtilitiesOpen] = useState(false);
  const [mobilePromoteOpen, setMobilePromoteOpen] = useState(false);

  const validation = validateRankingDraft(controller.draftEditor.persistedDraft);
  const validationIssues = validation.issues;
  const hasPreviewStrategy = Boolean(controller.previewStrategyName);
  const saveDisabled =
    controller.saveMutation.isPending ||
    controller.isInspectingRevision ||
    !validation.hasSchemaName ||
    validationIssues.length > 0;
  const previewDisabled =
    controller.previewMutation.isPending || !hasPreviewStrategy || validationIssues.length > 0;

  const attachmentSummary = useMemo(
    () =>
      buildAttachmentSummary({
        attachedSchemaName: controller.attachedSchemaName,
        attachedSchemaVersion: controller.attachedSchemaVersion,
        activeSchemaName: controller.draftEditor.persistedDraft.name || controller.selectedSchemaName,
        activeSchemaVersion: controller.draftEditor.persistedDraft.version || controller.latestSchemaVersion
      }),
    [
      controller.attachedSchemaName,
      controller.attachedSchemaVersion,
      controller.draftEditor.persistedDraft.name,
      controller.draftEditor.persistedDraft.version,
      controller.latestSchemaVersion,
      controller.selectedSchemaName
    ]
  );
  const readinessItems = useMemo(
    () =>
      buildReadinessItems({
        draft: controller.draftEditor.persistedDraft,
        previewStrategyName: controller.previewStrategyName,
        hasUnsavedChanges: controller.draftEditor.hasUnsavedChanges,
        isInspectingRevision: controller.isInspectingRevision,
        attachmentSummary
      }),
    [
      attachmentSummary,
      controller.draftEditor.hasUnsavedChanges,
      controller.draftEditor.persistedDraft,
      controller.isInspectingRevision,
      controller.previewStrategyName
    ]
  );
  const readyCount = readinessItems.filter((item) => item.ready).length;
  const stateLabel = controller.isInspectingRevision
    ? 'Revision'
    : controller.isPersistedSelection && !controller.draftEditor.hasUnsavedChanges
      ? 'Saved'
      : 'Draft';
  const materializeBlockingReason = useMemo(
    () =>
      getMaterializeBlockingReason({
        previewStrategyName: controller.previewStrategyName,
        strategyDetailLoading: controller.selectedStrategyDetailQuery.isLoading,
        strategyDetailError: controller.strategyDetailError,
        selectedSchemaName: controller.selectedSchemaName,
        isCreatingNew: controller.isCreatingNew,
        isInspectingRevision: controller.isInspectingRevision,
        hasUnsavedChanges: controller.draftEditor.hasUnsavedChanges,
        attachmentSummary
      }),
    [
      attachmentSummary,
      controller.draftEditor.hasUnsavedChanges,
      controller.isCreatingNew,
      controller.isInspectingRevision,
      controller.previewStrategyName,
      controller.selectedStrategyDetailQuery.isLoading,
      controller.selectedSchemaName,
      controller.strategyDetailError
    ]
  );
  const materializeDisabled =
    controller.materializeMutation.isPending || Boolean(materializeBlockingReason);
  const workbenchSummaries = useMemo(
    () =>
      buildWorkbenchSummaries({
        stateLabel,
        readyCount,
        readinessTotal: readinessItems.length,
        universeName: controller.draftEditor.persistedDraft.config.universeConfigName,
        attachmentSummary,
        previewIsStale: controller.previewIsStale
      }),
    [
      attachmentSummary,
      controller.draftEditor.persistedDraft.config.universeConfigName,
      controller.previewIsStale,
      readyCount,
      readinessItems.length,
      stateLabel
    ]
  );
  const weightSummaries = useMemo(
    () => buildWeightSummaries(controller.draftEditor.draft.config.groups),
    [controller.draftEditor.draft.config.groups]
  );
  const fieldReferences = controller.draftGenerationResult?.fieldsUsed;

  const buildSectionButtons = (
    <div className="rounded-xl border border-border/60 bg-background/45 p-3">
      <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
        Build Sections
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {BUILD_SECTION_LABELS.map((section) => (
          <Button
            key={section.value}
            type="button"
            variant={buildSection === section.value ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => {
              setMode('build');
              setBuildSection(section.value);
            }}
          >
            {section.label}
          </Button>
        ))}
      </div>
    </div>
  );

  const buildCanvas = controller.detailQuery.isLoading &&
    controller.selectedSchemaName &&
    !controller.isCreatingNew &&
    !controller.isInspectingRevision ? (
    <PageLoader text="Loading ranking schema..." variant="panel" className="min-h-[20rem]" />
  ) : controller.detailError ? (
    <StatePanel tone="error" title="Ranking Schema Unavailable" message={controller.detailError} />
  ) : (
    <div className="space-y-3">
      <div className="rounded-xl border border-border/60 bg-background/45 p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Build Mode
            </div>
            <div className="text-sm text-muted-foreground">
              Edit one primary surface at a time instead of scrolling through the full workflow.
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {BUILD_SECTION_LABELS.map((section) => (
              <Button
                key={section.value}
                type="button"
                size="sm"
                variant={buildSection === section.value ? 'secondary' : 'outline'}
                onClick={() => setBuildSection(section.value)}
              >
                {section.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {buildSection === 'foundation' ? (
        <RankingSchemaBasics
          draft={controller.draftEditor.persistedDraft}
          selectedSchemaName={controller.selectedSchemaName}
          hasUnsavedChanges={controller.draftEditor.hasUnsavedChanges}
          universeConfigs={controller.universeConfigs}
          readOnly={controller.isInspectingRevision}
          onNameChange={(value) =>
            controller.draftEditor.updateDraft((draft) => ({
              ...draft,
              name: value
            }))
          }
          onDescriptionChange={(value) =>
            controller.draftEditor.updateDraft((draft) => ({
              ...draft,
              description: value
            }))
          }
          onUniverseConfigChange={(value) =>
            controller.draftEditor.updateDraft((draft) => ({
              ...draft,
              config: {
                ...draft.config,
                universeConfigName: value
              }
            }))
          }
          onRegimeGateChange={(regimeGate) =>
            controller.draftEditor.updateDraft((draft) => ({
              ...draft,
              config: {
                ...draft.config,
                regimeGate
              }
            }))
          }
        />
      ) : null}

      {buildSection === 'group' ? (
        controller.catalogError ? (
          <StatePanel tone="error" title="Ranking Catalog Unavailable" message={controller.catalogError} />
        ) : controller.rankingCatalog && controller.draftEditor.activeGroup ? (
          <RankingGroupWorkspace
            group={controller.draftEditor.activeGroup}
            groupIndex={controller.draftEditor.activeGroupIndex}
            activeFactorIndex={controller.draftEditor.activeFactorIndex}
            catalogByTable={controller.catalogByTable}
            tableNames={controller.tableNames}
            fieldReferences={fieldReferences}
            readOnly={controller.isInspectingRevision}
            onChangeGroup={(nextGroup) => {
              if (!controller.draftEditor.activeGroupId) return;
              controller.draftEditor.replaceGroup(controller.draftEditor.activeGroupId, nextGroup);
            }}
            onChangeGroupTransforms={(nextTransforms) => {
              if (!controller.draftEditor.activeGroup || !controller.draftEditor.activeGroupId) return;
              controller.draftEditor.replaceGroup(controller.draftEditor.activeGroupId, {
                ...controller.draftEditor.activeGroup,
                transforms: nextTransforms
              });
            }}
            onAddFactor={() => {
              if (!controller.draftEditor.activeGroupId) return;
              controller.draftEditor.addFactor(controller.draftEditor.activeGroupId, controller.rankingCatalog);
            }}
            onSelectFactor={(index) => {
              const nextFactorId = controller.draftEditor.activeGroup?.factors[index]?.__clientId ?? null;
              controller.draftEditor.selectFactor(nextFactorId);
            }}
            onDuplicateFactor={(index) => {
              const nextFactorId = controller.draftEditor.activeGroup?.factors[index]?.__clientId;
              if (!controller.draftEditor.activeGroupId || !nextFactorId) return;
              controller.draftEditor.duplicateFactor(controller.draftEditor.activeGroupId, nextFactorId);
            }}
            onMoveFactor={(index, direction) => {
              const nextFactorId = controller.draftEditor.activeGroup?.factors[index]?.__clientId;
              if (!controller.draftEditor.activeGroupId || !nextFactorId) return;
              controller.draftEditor.moveFactor(controller.draftEditor.activeGroupId, nextFactorId, direction);
            }}
            onRemoveFactor={(index) => {
              const nextFactorId = controller.draftEditor.activeGroup?.factors[index]?.__clientId;
              if (!controller.draftEditor.activeGroupId || !nextFactorId) return;
              controller.draftEditor.removeFactor(controller.draftEditor.activeGroupId, nextFactorId);
            }}
            onChangeFactor={(factorIndex, nextFactor) => {
              const nextFactorId = controller.draftEditor.activeGroup?.factors[factorIndex]?.__clientId;
              if (!controller.draftEditor.activeGroupId || !nextFactorId) return;
              controller.draftEditor.replaceFactor(controller.draftEditor.activeGroupId, nextFactorId, nextFactor);
            }}
            onChangeFactorTransforms={(factorIndex, nextTransforms) => {
              const nextFactor = controller.draftEditor.activeGroup?.factors[factorIndex];
              if (!controller.draftEditor.activeGroupId || !nextFactor) return;
              controller.draftEditor.replaceFactor(controller.draftEditor.activeGroupId, nextFactor.__clientId, {
                ...nextFactor,
                transforms: nextTransforms
              });
            }}
          />
        ) : (
          <PageLoader text="Loading ranking catalog..." variant="panel" className="min-h-[12rem]" />
        )
      ) : null}

      {buildSection === 'transforms' ? (
        <RankingTransformSequenceEditor
          title="Overall Transforms"
          description="Apply final transforms after the group scores have been combined into the overall ranking."
          transforms={controller.draftEditor.draft.config.overallTransforms}
          onChange={(nextTransforms) =>
            controller.draftEditor.updateDraft((draft) => ({
              ...draft,
              config: {
                ...draft.config,
                overallTransforms: nextTransforms
              }
            }))
          }
          addLabel="Add Overall Transform"
          readOnly={controller.isInspectingRevision}
        />
      ) : null}
    </div>
  );

  const reviewBoard = (
    <div className="space-y-3">
      <RankingSchemaPreviewPanel
        draft={controller.draftEditor.persistedDraft}
        catalogByTable={controller.catalogByTable}
        stateLabel={stateLabel}
        hasUnsavedChanges={controller.draftEditor.hasUnsavedChanges}
      />
      <ReviewBoard
        readinessItems={readinessItems}
        validationIssues={validationIssues}
        weightSummaries={weightSummaries}
        attachmentSummary={attachmentSummary}
        previewIsStale={controller.previewIsStale}
        previewResult={controller.previewResult}
      />
    </div>
  );

  const promoteBoard = (
    <PromoteBoard
      attachmentSummary={attachmentSummary}
      materializeBlockingReason={materializeBlockingReason}
      materializeResult={controller.lastMaterializeResult}
      previewStrategyName={controller.previewStrategyName}
    />
  );

  const renderWorkbenchConsole = (sticky = false) => (
    <RankingPreviewRail
      draft={controller.draftEditor.persistedDraft}
      schemaLabel={controller.selectedSchemaLabel}
      strategies={controller.strategies}
      previewStrategyName={controller.previewStrategyName}
      previewDate={controller.previewDate}
      materializeStartDate={controller.materializeStartDate}
      materializeEndDate={controller.materializeEndDate}
      isPersistedSelection={controller.isPersistedSelection}
      isInspectingRevision={controller.isInspectingRevision}
      validationIssues={validationIssues}
      onPreviewStrategyNameChange={controller.setPreviewStrategyName}
      onPreviewDateChange={controller.setPreviewDate}
      onMaterializeStartDateChange={controller.setMaterializeStartDate}
      onMaterializeEndDateChange={controller.setMaterializeEndDate}
      onSave={controller.handleSave}
      saveDisabled={saveDisabled}
      savePending={controller.saveMutation.isPending}
      onPreview={controller.handlePreview}
      previewDisabled={previewDisabled}
      previewPending={controller.previewMutation.isPending}
      onMaterialize={controller.handleMaterialize}
      materializeDisabled={materializeDisabled}
      materializePending={controller.materializeMutation.isPending}
      materializeResult={controller.lastMaterializeResult}
      previewResult={controller.previewResult}
      previewIsStale={controller.previewIsStale}
      readinessItems={readinessItems}
      attachedSchemaName={controller.attachedSchemaName}
      attachedSchemaVersion={controller.attachedSchemaVersion}
      strategyDetailLoading={controller.selectedStrategyDetailQuery.isLoading}
      strategyDetailError={controller.strategyDetailError}
      materializeBlockingReason={materializeBlockingReason}
      hasUnsavedChanges={controller.draftEditor.hasUnsavedChanges}
      sticky={sticky}
    />
  );

  const utilitiesButton = (
    <Button type="button" variant="outline" onClick={() => setUtilitiesOpen(true)}>
      <Wrench className="h-4 w-4" />
      Utilities
    </Button>
  );

  return (
    <div className={embedded ? 'space-y-3' : 'page-shell space-y-3'}>
      {!embedded ? (
        <PageHero
          kicker="Ranking Configuration"
          title="Ranking Workbench"
          subtitle="Operate the ranking tab like a desk tool: persistent context on the left, active build surface in the middle, and strategy-backed promotion controls on the right."
          actions={
            <div className="flex flex-wrap gap-2">
              {utilitiesButton}
              <Button type="button" variant="secondary" onClick={() => void controller.openNewDraft()}>
                <Sparkles className="h-4 w-4" />
                New Draft
              </Button>
            </div>
          }
        />
      ) : null}

      <RankingWorkbenchSummaryStrip
        schemaLabel={controller.selectedSchemaLabel}
        summaries={workbenchSummaries}
      />

      <Tabs value={mode} onValueChange={(value) => setMode(value as WorkbenchMode)} className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-10">
            {Object.entries(MODE_LABELS).map(([value, label]) => (
              <TabsTrigger key={value} value={value} className="px-4">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {!embedded && isMobile ? (
            <Button type="button" variant="outline" onClick={() => setMobilePromoteOpen(true)}>
              <PanelRightOpen className="h-4 w-4" />
              Review / Promote
            </Button>
          ) : null}
        </div>
      </Tabs>

      {!isDesktopWorkbench ? (
        <div className="space-y-3">
          <div className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Context Band
                </div>
                <div className="text-sm text-muted-foreground">
                  Schema selection, section jumps, and group navigation stay compressed above the fold.
                </div>
              </div>
              {utilitiesButton}
            </div>
            <RankingSchemaLibrary
              schemas={controller.schemas}
              selectedSchemaName={controller.selectedSchemaName}
              isCreatingNew={controller.isCreatingNew}
              hasUnsavedChanges={controller.draftEditor.hasUnsavedChanges}
              draftName={controller.draftEditor.persistedDraft.name}
              isLoading={controller.detailQuery.isLoading || controller.schemas.length === 0}
              error={controller.listError}
              onCreateNew={() => {
                void controller.openNewDraft();
              }}
              onSelectSchema={(name) => {
                void controller.loadSchema(name);
              }}
              currentRegimeSnapshot={currentRegimeSnapshot}
              regimeSnapshotState={regimeSnapshotState}
            />
            {buildSectionButtons}
            <RankingWorkbenchGroupNavigator
              groups={controller.draftEditor.draft.config.groups}
              activeGroupId={controller.draftEditor.activeGroupId}
              readOnly={controller.isInspectingRevision}
              onSelectGroup={(groupId) => {
                setMode('build');
                setBuildSection('group');
                controller.draftEditor.selectGroup(groupId);
              }}
              onAddGroup={() => controller.draftEditor.addGroup(controller.rankingCatalog)}
              onDuplicateGroup={(groupId) => controller.draftEditor.duplicateGroup(groupId)}
              onMoveGroup={(groupId, direction) => controller.draftEditor.moveGroup(groupId, direction)}
              onRemoveGroup={(groupId) => controller.draftEditor.removeGroup(groupId)}
            />
          </div>

          {mode === 'build' ? buildCanvas : null}
          {mode === 'review' ? reviewBoard : null}
          {mode === 'promote' ? promoteBoard : null}
          {!isMobile ? <div>{renderWorkbenchConsole(true)}</div> : null}
        </div>
      ) : (
        <div>
          <ResizablePanelGroup orientation="horizontal" className="min-h-[calc(100vh-18rem)] rounded-xl border border-border/60 bg-[#050b16]">
            <ResizablePanel defaultSize={24} minSize={18} className="min-w-[20rem]">
              <div className="h-full overflow-y-auto p-3">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Navigator
                    </div>
                    {utilitiesButton}
                  </div>
                  <RankingSchemaLibrary
                    schemas={controller.schemas}
                    selectedSchemaName={controller.selectedSchemaName}
                    isCreatingNew={controller.isCreatingNew}
                    hasUnsavedChanges={controller.draftEditor.hasUnsavedChanges}
                    draftName={controller.draftEditor.persistedDraft.name}
                    isLoading={controller.schemas.length === 0 && controller.detailQuery.isLoading}
                    error={controller.listError}
                    onCreateNew={() => {
                      void controller.openNewDraft();
                    }}
                    onSelectSchema={(name) => {
                      void controller.loadSchema(name);
                    }}
                    currentRegimeSnapshot={currentRegimeSnapshot}
                    regimeSnapshotState={regimeSnapshotState}
                  />
                  {buildSectionButtons}
                  <RankingWorkbenchGroupNavigator
                    groups={controller.draftEditor.draft.config.groups}
                    activeGroupId={controller.draftEditor.activeGroupId}
                    readOnly={controller.isInspectingRevision}
                    onSelectGroup={(groupId) => {
                      setMode('build');
                      setBuildSection('group');
                      controller.draftEditor.selectGroup(groupId);
                    }}
                    onAddGroup={() => controller.draftEditor.addGroup(controller.rankingCatalog)}
                    onDuplicateGroup={(groupId) => controller.draftEditor.duplicateGroup(groupId)}
                    onMoveGroup={(groupId, direction) => controller.draftEditor.moveGroup(groupId, direction)}
                    onRemoveGroup={(groupId) => controller.draftEditor.removeGroup(groupId)}
                  />
                </div>
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={48} minSize={34}>
              <div className="h-full overflow-y-auto p-3">
                {mode === 'build' ? buildCanvas : null}
                {mode === 'review' ? reviewBoard : null}
                {mode === 'promote' ? promoteBoard : null}
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={28} minSize={22}>
              <div className="h-full overflow-y-auto p-3">{renderWorkbenchConsole(true)}</div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      )}

      {!embedded && isMobile ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-[#07101d]/95 p-3 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-2">
            <Button type="button" className="flex-1" onClick={controller.handleSave} disabled={saveDisabled}>
              Save
            </Button>
            <Button type="button" variant="secondary" className="flex-1" onClick={controller.handlePreview} disabled={previewDisabled}>
              Preview
            </Button>
            <Button type="button" variant="outline" onClick={() => setMobilePromoteOpen(true)}>
              Promote
            </Button>
          </div>
        </div>
      ) : null}

      {isMobile ? (
        <Drawer open={mobilePromoteOpen} onOpenChange={setMobilePromoteOpen}>
          <DrawerContent className="max-h-[90vh] border-t-2 border-mcm-walnut bg-[#060d19]">
            <DrawerHeader>
              <DrawerTitle>Review + Promote</DrawerTitle>
              <DrawerDescription>
                Keep draft review and strategy-backed promotion accessible from the mobile action bar.
              </DrawerDescription>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-4">{renderWorkbenchConsole(false)}</div>
          </DrawerContent>
        </Drawer>
      ) : null}

      <RankingWorkbenchUtilitiesSheet
        open={utilitiesOpen}
        onOpenChange={setUtilitiesOpen}
        selectedSchemaName={controller.selectedSchemaName}
        latestVersion={controller.latestSchemaVersion}
        activeVersion={controller.draftEditor.persistedDraft.version || controller.latestSchemaVersion}
        revisionVersionInput={controller.revisionVersionInput}
        revisionLoading={controller.revisionQuery.isLoading}
        revisionError={controller.revisionError}
        isInspectingRevision={controller.isInspectingRevision}
        onRevisionVersionInputChange={controller.setRevisionVersionInput}
        onLoadRevision={() => {
          void controller.handleLoadRevision();
        }}
        onLoadLatest={() => {
          void controller.handleLoadLatestRevision();
        }}
        onBranchRevision={controller.handleBranchRevision}
        generatorProps={{
          plaintext: controller.draftGenerationPlaintext,
          nameHint: controller.draftGenerationNameHint,
          descriptionHint: controller.draftGenerationDescriptionHint,
          universeConfigNameHint: controller.draftGenerationUniverseHint,
          previewStrategyName: controller.draftGenerationPreviewStrategyName,
          previewAsOfDate: controller.draftGenerationPreviewDate,
          previewSampleLimit: controller.draftGenerationPreviewSampleLimit,
          currentUniverseConfigName: controller.draftEditor.persistedDraft.config.universeConfigName,
          universeConfigs: controller.universeConfigs,
          strategies: controller.strategies,
          result: controller.draftGenerationResult,
          pending: controller.generateDraftMutation.isPending,
          onPlaintextChange: controller.setDraftGenerationPlaintext,
          onNameHintChange: controller.setDraftGenerationNameHint,
          onDescriptionHintChange: controller.setDraftGenerationDescriptionHint,
          onUniverseConfigNameHintChange: controller.setDraftGenerationUniverseHint,
          onPreviewStrategyNameChange: controller.setDraftGenerationPreviewStrategyName,
          onPreviewAsOfDateChange: controller.setDraftGenerationPreviewDate,
          onPreviewSampleLimitChange: controller.setDraftGenerationPreviewSampleLimit,
          onGenerate: () => {
            void controller.handleGenerateDraft();
          }
        }}
        canArchive={Boolean(controller.selectedSchemaName)}
        archivePending={controller.deleteMutation.isPending}
        onArchive={() => {
          void controller.handleDeleteSchema();
        }}
        jsonPreview={JSON.stringify(controller.draftEditor.persistedDraft.config, null, 2)}
      />

      {controller.confirmationDialog}
    </div>
  );
}
