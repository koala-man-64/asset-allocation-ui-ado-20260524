import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Play, Plus } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { strategyApi, type GeneratedStrategySaveResponse } from '@/services/strategyApi';
import { backtestApi } from '@/services/backtestApi';
import { backtestKeys } from '@/services/backtestHooks';
import { strategyKeys } from '@/services/queryKeyFactories';
import type { StrategyDetail, StrategySummary } from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';
import {
  StrategyBacktestDialog,
  type StrategyBacktestDraft
} from '@/features/strategies/components/StrategyBacktestDialog';
import { StrategyDeleteDialog } from '@/features/strategies/components/StrategyDeleteDialog';
import { StrategyEditorPanel } from '@/features/strategies/components/StrategyEditorPanel';
import { StrategyEditorWorkspace } from '@/features/strategies/components/StrategyEditorWorkspace';
import { StrategyExplorerPanel } from '@/features/strategies/components/StrategyExplorerPanel';
import { StrategyLibraryRail } from '@/features/strategies/components/StrategyLibraryRail';
import {
  normalizeStrategyDetail,
  type StrategyEditorMode
} from '@/features/strategies/lib/strategyDraft';
import {
  getStrategySearchText,
  sortStrategies,
  type StrategyLibrarySort
} from '@/features/strategies/lib/strategySummary';
import { formatStrategyWorkspaceError } from '@/features/strategies/lib/formatStrategyWorkspaceError';
import { toast } from 'sonner';

interface StrategyEditorState {
  mode: StrategyEditorMode;
  strategyName?: string | null;
  generated?: boolean;
}

const DEFAULT_BACKTEST_DRAFT: StrategyBacktestDraft = {
  runName: '',
  startTs: '',
  endTs: '',
  barSize: '5m'
};

interface GeneratedDraftPayload {
  strategy: StrategyDetail;
  provenance: Parameters<typeof strategyApi.saveGeneratedStrategy>[0]['provenance'];
}

function toIsoTimestamp(value: string): string | null {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isGeneratedProvenance(value: unknown): value is GeneratedDraftPayload['provenance'] {
  return (
    isRecord(value) &&
    typeof value.generationRequestId === 'string' &&
    typeof value.promptFingerprint === 'string' &&
    typeof value.promptSummary === 'string' &&
    isStringArray(value.sourceContext) &&
    typeof value.model === 'string' &&
    typeof value.generatedAt === 'string' &&
    typeof value.outputFingerprint === 'string' &&
    isStringArray(value.assumptions) &&
    isStringArray(value.warnings) &&
    isStringArray(value.unresolvedRequirements)
  );
}

function coerceGeneratedDraft(value: unknown): GeneratedDraftPayload | null {
  if (!isRecord(value) || !isGeneratedProvenance(value.provenance)) {
    return null;
  }

  if (isRecord(value.strategy) && typeof value.strategy.name === 'string') {
    return {
      strategy: value.strategy as unknown as StrategyDetail,
      provenance: value.provenance
    };
  }

  return null;
}

export function StrategyConfigPage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const navigationGeneratedDraft = useMemo(() => {
    const state = isRecord(location.state) ? location.state.generatedStrategyDraft : null;
    return coerceGeneratedDraft(state);
  }, [location.state]);
  const [selectedStrategyName, setSelectedStrategyName] = useState<string | null>(null);
  const [librarySearchText, setLibrarySearchText] = useState('');
  const [librarySortOrder, setLibrarySortOrder] = useState<StrategyLibrarySort>('updated-desc');
  const [activeGeneratedDraft, setActiveGeneratedDraft] = useState<GeneratedDraftPayload | null>(
    navigationGeneratedDraft
  );
  const [editorState, setEditorState] = useState<StrategyEditorState | null>(() =>
    navigationGeneratedDraft ? { mode: 'create', generated: true } : null
  );
  const [strategyPendingDelete, setStrategyPendingDelete] = useState<StrategySummary | null>(null);
  const [isBacktestOpen, setIsBacktestOpen] = useState(false);
  const [backtestDraft, setBacktestDraft] = useState<StrategyBacktestDraft>(DEFAULT_BACKTEST_DRAFT);
  const [generatedSaveResponse, setGeneratedSaveResponse] = useState<Awaited<
    ReturnType<typeof strategyApi.saveGeneratedStrategy>
  > | null>(null);
  const [generatedBacktestValidation, setGeneratedBacktestValidation] = useState<Awaited<
    ReturnType<typeof backtestApi.validateRun>
  > | null>(null);
  const [generatedBacktestRun, setGeneratedBacktestRun] = useState<Awaited<
    ReturnType<typeof backtestApi.runBacktest>
  > | null>(null);
  const [generatedBacktestError, setGeneratedBacktestError] = useState('');
  const deferredSearchText = useDeferredValue(librarySearchText);

  const {
    data: strategies = [],
    isLoading: isStrategiesLoading,
    error: strategiesError
  } = useQuery({
    queryKey: strategyKeys.all(),
    queryFn: () => strategyApi.listStrategies()
  });

  const selectedStrategy =
    strategies.find((strategy) => strategy.name === selectedStrategyName) || null;

  const detailQuery = useQuery({
    queryKey: strategyKeys.detail(selectedStrategyName),
    queryFn: () => strategyApi.getStrategyDetail(String(selectedStrategyName)),
    enabled: Boolean(selectedStrategyName)
  });
  const strategyDetail = useMemo(
    () => (detailQuery.data ? normalizeStrategyDetail(detailQuery.data) : undefined),
    [detailQuery.data]
  );

  const recentRunsQuery = useQuery({
    queryKey: backtestKeys.runList({ q: String(selectedStrategyName), limit: 6, offset: 0 }),
    queryFn: () =>
      backtestApi.listRuns({
        q: String(selectedStrategyName),
        limit: 6,
        offset: 0
      }),
    enabled: Boolean(selectedStrategyName)
  });
  const filteredStrategies = useMemo(() => {
    const query = deferredSearchText.trim().toLowerCase();
    const matchingStrategies = query
      ? strategies.filter((strategy) => getStrategySearchText(strategy).includes(query))
      : strategies;

    return sortStrategies(matchingStrategies, librarySortOrder);
  }, [deferredSearchText, librarySortOrder, strategies]);

  useEffect(() => {
    if (!strategies.length) {
      setSelectedStrategyName(null);
      return;
    }

    if (
      !selectedStrategyName ||
      !strategies.some((strategy) => strategy.name === selectedStrategyName)
    ) {
      const fallbackStrategy = sortStrategies(strategies, 'updated-desc')[0];
      setSelectedStrategyName(fallbackStrategy?.name || strategies[0].name);
    }
  }, [selectedStrategyName, strategies]);

  const deleteMutation = useMutation({
    mutationFn: (name: string) => strategyApi.deleteStrategy(name),
    onSuccess: async (_, name) => {
      await queryClient.invalidateQueries({ queryKey: strategyKeys.all() });
      setStrategyPendingDelete(null);
      setEditorState((current) => (current?.strategyName === name ? null : current));
      setSelectedStrategyName((current) => (current === name ? null : current));
      toast.success(`Strategy ${name} deleted from Postgres`);
    },
    onError: (error) => {
      toast.error(`Failed to delete strategy: ${formatSystemStatusText(error)}`);
    }
  });

  const submitRunMutation = useMutation({
    mutationFn: () => {
      const startTs = toIsoTimestamp(backtestDraft.startTs);
      const endTs = toIsoTimestamp(backtestDraft.endTs);

      if (!selectedStrategyName) {
        throw new Error('Select a strategy before submitting a backtest.');
      }

      if (!startTs || !endTs) {
        throw new Error('Enter valid start and end timestamps.');
      }

      return backtestApi.submitRun({
        strategyName: selectedStrategyName,
        startTs,
        endTs,
        barSize: backtestDraft.barSize.trim() || '5m',
        runName: backtestDraft.runName.trim() || undefined
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: backtestKeys.all });
      setIsBacktestOpen(false);
      setBacktestDraft(DEFAULT_BACKTEST_DRAFT);
      toast.success('Strategy backtest submitted to the queue');
    },
    onError: (error) => {
      toast.error(`Failed to submit backtest: ${formatSystemStatusText(error)}`);
    }
  });

  const strategiesErrorMessage = formatStrategyWorkspaceError(
    strategiesError,
    'Unable to load the strategy library.'
  );
  const detailErrorMessage = formatStrategyWorkspaceError(
    detailQuery.error,
    'Unable to load the selected strategy.'
  );
  const recentRunsErrorMessage = formatStrategyWorkspaceError(
    recentRunsQuery.error,
    'Unable to load recent backtest runs.'
  );

  const editorSourceDetail =
    editorState?.strategyName && editorState.strategyName === selectedStrategyName
      ? strategyDetail
      : undefined;
  const editorHydrating =
    Boolean(editorState?.strategyName) &&
    editorState?.strategyName === selectedStrategyName &&
    detailQuery.isLoading;
  const editorErrorMessage =
    editorState?.strategyName && editorState.strategyName === selectedStrategyName
      ? detailErrorMessage
      : '';

  const openEditor = (mode: StrategyEditorMode) => {
    setActiveGeneratedDraft(null);
    setGeneratedSaveResponse(null);
    setGeneratedBacktestValidation(null);
    setGeneratedBacktestRun(null);
    setGeneratedBacktestError('');

    if (mode === 'create') {
      setEditorState({ mode });
      return;
    }

    if (!selectedStrategyName) {
      return;
    }

    setEditorState({
      mode,
      strategyName: selectedStrategyName
    });
  };

  const handleSaved = (strategy: StrategyDetail) => {
    const normalizedStrategy = normalizeStrategyDetail(strategy);
    queryClient.setQueryData(strategyKeys.detail(strategy.name), normalizedStrategy);
    queryClient.setQueryData<StrategySummary[]>(strategyKeys.all(), (current) =>
      current?.map((summary) =>
        summary.name === strategy.name
          ? {
              ...summary,
              description: normalizedStrategy.description,
              type: normalizedStrategy.type,
              updated_at: normalizedStrategy.updated_at
            }
          : summary
      )
    );
    setSelectedStrategyName(strategy.name);
    setEditorState(null);
  };

  const handleGeneratedSaved = (response: GeneratedStrategySaveResponse) => {
    setSelectedStrategyName(response.strategyName);
    setBacktestDraft({
      ...DEFAULT_BACKTEST_DRAFT,
      runName: `${response.strategyName} generated review`
    });
    setIsBacktestOpen(true);
  };

  const handleGeneratedStrategySaved = (
    strategy: StrategyDetail,
    response: Awaited<ReturnType<typeof strategyApi.saveGeneratedStrategy>>
  ) => {
    handleSaved(strategy);
    setActiveGeneratedDraft(null);
    setGeneratedSaveResponse(response);
    setGeneratedBacktestValidation(null);
    setGeneratedBacktestRun(null);
    setGeneratedBacktestError('');
    setBacktestDraft({
      ...DEFAULT_BACKTEST_DRAFT,
      runName: `${response.strategyRef.strategyName} generated review`
    });
  };

  const buildGeneratedBacktestRequest = () => {
    if (!generatedSaveResponse) {
      throw new Error('Save the generated strategy before starting a backtest.');
    }

    const startTs = toIsoTimestamp(backtestDraft.startTs);
    const endTs = toIsoTimestamp(backtestDraft.endTs);

    if (!startTs || !endTs) {
      throw new Error('Enter valid start and end timestamps.');
    }

    return {
      strategyRef: generatedSaveResponse.backtestHandoff.strategyRef,
      startTs,
      endTs,
      barSize: backtestDraft.barSize.trim() || '5m',
      runName: backtestDraft.runName.trim() || undefined
    };
  };

  const validateGeneratedBacktestMutation = useMutation({
    mutationFn: () => backtestApi.validateRun(buildGeneratedBacktestRequest()),
    onSuccess: (validation) => {
      setGeneratedBacktestValidation(validation);
      setGeneratedBacktestError('');
    },
    onError: (error) => {
      setGeneratedBacktestError(`Backtest validation failed: ${formatSystemStatusText(error)}`);
    }
  });

  const runGeneratedBacktestMutation = useMutation({
    mutationFn: () => backtestApi.runBacktest(buildGeneratedBacktestRequest()),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: backtestKeys.all });
      setGeneratedBacktestRun(result);
      setGeneratedBacktestError('');
      toast.success('Generated strategy backtest queued');
    },
    onError: (error) => {
      setGeneratedBacktestError(`Backtest submit failed: ${formatSystemStatusText(error)}`);
    }
  });

  const startGeneratedBacktest = async () => {
    setGeneratedBacktestRun(null);
    setGeneratedBacktestError('');

    try {
      const validation = await validateGeneratedBacktestMutation.mutateAsync();
      if (validation.verdict === 'block') {
        setGeneratedBacktestError(
          validation.blockedReasons.join(' ') || 'Backtest validation blocked this handoff.'
        );
        return;
      }

      await runGeneratedBacktestMutation.mutateAsync();
    } catch {
      return;
    }
  };

  return (
    <div className="page-shell">
      <div className="page-header-row">
        <div className="page-header">
          <p className="page-kicker">Strategies</p>
          <h1 className="page-title">Strategy Workspace</h1>
          <p className="page-subtitle">
            A single trading-desk workspace for strategy editing, universe and ranking drafts,
            portfolio-backed allocations, historical evidence, and server-backed comparisons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => openEditor('create')}>
            <Plus className="h-4 w-4" />
            Create Strategy
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <StrategyLibraryRail
          layout="stacked"
          strategies={filteredStrategies}
          selectedStrategyName={selectedStrategyName}
          searchText={librarySearchText}
          sortOrder={librarySortOrder}
          isLoading={isStrategiesLoading}
          errorMessage={strategiesErrorMessage}
          onSearchChange={setLibrarySearchText}
          onSortOrderChange={setLibrarySortOrder}
          onSelectStrategy={setSelectedStrategyName}
          onCreateStrategy={() => openEditor('create')}
        />

        {generatedSaveResponse ? (
          <section className="mcm-panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="page-kicker">Generated Strategy</p>
                <h2 className="font-display text-xl text-foreground">
                  {generatedSaveResponse.strategyRef.strategyName} v
                  {generatedSaveResponse.strategyRef.strategyVersion}
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {generatedSaveResponse.provenance.promptSummary}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{generatedSaveResponse.provenanceStatus}</Badge>
                <Badge variant="outline">{generatedSaveResponse.reviewStatus}</Badge>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="grid gap-2">
                  <Label htmlFor="generated-run-name">Run name</Label>
                  <Input
                    id="generated-run-name"
                    value={backtestDraft.runName}
                    onChange={(event) =>
                      setBacktestDraft({ ...backtestDraft, runName: event.target.value })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="generated-run-start">Start timestamp</Label>
                  <Input
                    id="generated-run-start"
                    value={backtestDraft.startTs}
                    onChange={(event) =>
                      setBacktestDraft({ ...backtestDraft, startTs: event.target.value })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="generated-run-end">End timestamp</Label>
                  <Input
                    id="generated-run-end"
                    value={backtestDraft.endTs}
                    onChange={(event) =>
                      setBacktestDraft({ ...backtestDraft, endTs: event.target.value })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="generated-bar-size">Bar size</Label>
                  <Input
                    id="generated-bar-size"
                    value={backtestDraft.barSize}
                    onChange={(event) =>
                      setBacktestDraft({ ...backtestDraft, barSize: event.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-3 rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                    Backtest Handoff
                  </span>
                  {generatedBacktestValidation ? (
                    <Badge
                      variant={
                        generatedBacktestValidation.verdict === 'block'
                          ? 'destructive'
                          : generatedBacktestValidation.verdict === 'warn'
                            ? 'secondary'
                            : 'default'
                      }
                    >
                      {generatedBacktestValidation.verdict}
                    </Badge>
                  ) : null}
                </div>
                {generatedBacktestError ? (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                    {generatedBacktestError}
                  </div>
                ) : null}
                {generatedBacktestValidation?.warnings.length ? (
                  <div className="rounded-xl border border-mcm-mustard/30 bg-mcm-mustard/10 p-3 text-sm">
                    {generatedBacktestValidation.warnings.join(' ')}
                  </div>
                ) : null}
                {generatedBacktestRun ? (
                  <div className="flex items-center gap-2 rounded-xl border border-mcm-teal/30 bg-accent/20 p-3 text-sm">
                    <CheckCircle2 className="h-4 w-4" />
                    {generatedBacktestRun.run.run_id} queued
                  </div>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="outline"
                    onClick={() => validateGeneratedBacktestMutation.mutate()}
                    disabled={validateGeneratedBacktestMutation.isPending}
                  >
                    {validateGeneratedBacktestMutation.isPending ? 'Validating...' : 'Validate'}
                  </Button>
                  <Button
                    onClick={() => void startGeneratedBacktest()}
                    disabled={
                      validateGeneratedBacktestMutation.isPending ||
                      runGeneratedBacktestMutation.isPending
                    }
                  >
                    <Play className="h-4 w-4" />
                    {runGeneratedBacktestMutation.isPending ? 'Submitting...' : 'Start backtest'}
                  </Button>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {editorState ? (
          <StrategyEditorWorkspace
            mode={editorState.mode}
            sourceStrategyName={editorState.strategyName}
            strategy={editorState.mode === 'create' ? null : editorSourceDetail}
            generatedDraft={editorState.generated ? activeGeneratedDraft : null}
            isHydrating={editorHydrating}
            errorMessage={editorErrorMessage}
            onCancel={() => {
              setEditorState(null);
              setActiveGeneratedDraft(null);
            }}
            onSaved={handleSaved}
            onGeneratedSaved={handleGeneratedSaved}
            onGeneratedStrategySaved={handleGeneratedStrategySaved}
          />
        ) : (
          <StrategyEditorPanel
            selectedStrategyName={selectedStrategyName}
            selectedStrategy={selectedStrategy}
            strategy={strategyDetail}
            isLoading={detailQuery.isLoading}
            errorMessage={detailErrorMessage}
            detailReady={Boolean(strategyDetail) && !detailQuery.isLoading && !detailErrorMessage}
            recentRuns={recentRunsQuery.data?.runs || []}
            recentRunsLoading={recentRunsQuery.isLoading}
            recentRunsError={recentRunsErrorMessage}
            onCreateStrategy={() => openEditor('create')}
            onEditStrategy={() => openEditor('edit')}
            onDuplicateStrategy={() => openEditor('duplicate')}
            onOpenBacktest={() => setIsBacktestOpen(true)}
            onDeleteStrategy={() => selectedStrategy && setStrategyPendingDelete(selectedStrategy)}
          />
        )}

        <StrategyExplorerPanel
          selectedStrategyName={selectedStrategyName}
          strategy={strategyDetail}
          strategies={strategies}
          recentRuns={recentRunsQuery.data?.runs || []}
        />
      </div>

      <StrategyBacktestDialog
        open={isBacktestOpen}
        strategyName={selectedStrategyName}
        draft={backtestDraft}
        isPending={submitRunMutation.isPending}
        onOpenChange={setIsBacktestOpen}
        onDraftChange={setBacktestDraft}
        onSubmit={() => submitRunMutation.mutate()}
      />

      <StrategyDeleteDialog
        open={Boolean(strategyPendingDelete)}
        strategyName={strategyPendingDelete?.name || null}
        isPending={deleteMutation.isPending}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setStrategyPendingDelete(null);
          }
        }}
        onConfirm={() => {
          if (strategyPendingDelete?.name) {
            deleteMutation.mutate(strategyPendingDelete.name);
          }
        }}
      />
    </div>
  );
}
