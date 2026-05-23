import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyPlus, ExternalLink, PencilLine, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { PageLoader } from '@/app/components/common/PageLoader';
import { HelpTooltip, MetadataLabel } from '@/app/components/common/FieldHelp';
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
import {
  ConfigurationLibraryTable,
  type ConfigurationLibraryTableColumn
} from '@/features/configurations/components/ConfigurationLibraryTable';
import { strategyApi } from '@/services/strategyApi';
import { strategyKeys } from '@/services/queryKeyFactories';
import type { StrategyDetail, StrategySummary } from '@/types/strategy';
import { StrategyDeleteDialog } from '@/features/strategies/components/StrategyDeleteDialog';
import { StrategyEditorWorkspace } from '@/features/strategies/components/StrategyEditorWorkspace';
import {
  normalizeStrategyDetail,
  type StrategyEditorMode
} from '@/features/strategies/lib/strategyDraft';
import {
  formatDrawdownStages,
  formatVixSpikeHalt,
  formatVolatilityTolerance
} from '@/features/strategies/lib/riskDisplay';
import {
  formatStrategyTimestamp,
  formatStrategyType,
  getStrategyComponentPin,
  getStrategySearchText,
  sortStrategies,
  STRATEGY_SORT_OPTIONS,
  type StrategyLibrarySort
} from '@/features/strategies/lib/strategySummary';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

interface StrategyEditorState {
  mode: StrategyEditorMode;
  strategyName?: string | null;
}

const STRATEGY_LIBRARY_TABLE_HELP = {
  search:
    'Filters saved strategies by name, type, or desk note before opening a configuration summary or editor.',
  sort: 'Orders the visible strategy inventory. Sorting does not change saved strategies or configuration pins.'
} as const;

function formatVersion(version?: number | null): string {
  return typeof version === 'number' && Number.isFinite(version) ? `v${version}` : 'Unpinned';
}

function EmptySection({ children }: { children: string }) {
  return (
    <div className="rounded-[1.5rem] border border-dashed border-mcm-walnut/35 bg-mcm-cream/70 p-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function SummaryTile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
      <MetadataLabel label={label} tooltip={detail} className="text-[10px] tracking-[0.18em]" />
      <div className="mt-1 truncate text-sm font-semibold text-foreground" title={value}>
        {value}
      </div>
      <div className="mt-1 line-clamp-1 text-xs text-muted-foreground" title={detail}>
        {detail}
      </div>
    </div>
  );
}

function StrategyPinnedCard({
  label,
  name,
  version,
  detail,
  tab,
  href
}: {
  label: string;
  name?: string | null;
  version?: number | null;
  detail: string;
  tab: string;
  href?: string;
}) {
  return (
    <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <MetadataLabel label={label} tooltip={detail} className="text-[10px] tracking-[0.18em]" />
          <div className="mt-1 truncate font-mono text-sm font-semibold text-foreground">
            {name || 'Not pinned'}
          </div>
        </div>
        <Badge variant={name ? 'secondary' : 'outline'}>{formatVersion(version)}</Badge>
      </div>
      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground" title={detail}>
        {detail}
      </p>
      <Button asChild type="button" variant="ghost" size="sm" className="mt-1 h-7 px-0">
        <Link
          to={href || `/strategy-configurations?tab=${tab}`}
          aria-label={`Open ${label} library`}
        >
          <ExternalLink className="h-4 w-4" />
          Open Library
        </Link>
      </Button>
    </div>
  );
}

function StrategyLibrarySummaryPanel({
  selectedStrategyName,
  strategy,
  isLoading,
  errorMessage,
  detailReady,
  onEditStrategy,
  onDuplicateStrategy,
  onDeleteStrategy
}: {
  selectedStrategyName: string | null;
  strategy: StrategyDetail | undefined;
  isLoading: boolean;
  errorMessage: string;
  detailReady: boolean;
  onEditStrategy: () => void;
  onDuplicateStrategy: () => void;
  onDeleteStrategy: () => void;
}) {
  const universePin = strategy
    ? getStrategyComponentPin(
        strategy,
        'universe',
        strategy.config.universeConfigName,
        strategy.config.universeConfigVersion
      )
    : {};
  const rankingPin = strategy
    ? getStrategyComponentPin(
        strategy,
        'ranking',
        strategy.config.rankingSchemaName,
        strategy.config.rankingSchemaVersion
      )
    : {};
  const rebalancePin = strategy ? getStrategyComponentPin(strategy, 'rebalance') : {};
  const riskPin = strategy
    ? getStrategyComponentPin(
        strategy,
        'riskPolicy',
        strategy.config.riskPolicyName,
        strategy.config.riskPolicyVersion
      )
    : {};
  const riskPolicy = strategy?.config.strategyRiskPolicy || strategy?.config.riskPolicy || null;
  const exitPin = strategy
    ? getStrategyComponentPin(
        strategy,
        'exitPolicy',
        strategy.config.exitRuleSetName,
        strategy.config.exitRuleSetVersion
      )
    : {};

  return (
    <section
      className={`mcm-panel flex min-h-0 flex-col overflow-hidden ${selectedStrategyName ? 'xl:max-h-[calc(100vh_-_11rem)]' : ''}`}
    >
      <div className="border-b border-border/40 px-4 py-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
              Strategy Library
            </p>
            <h2 className="font-display text-lg text-foreground">Strategy Library Summary</h2>
            <p className="text-xs leading-4 text-muted-foreground">
              Review saved strategy assemblies here. Backtests, analytics, and explorer workflows
              remain in the Strategy Workspace.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onEditStrategy} disabled={!detailReady}>
              <PencilLine className="h-4 w-4" />
              Edit Pins
            </Button>
            <Button variant="outline" onClick={onDuplicateStrategy} disabled={!detailReady}>
              <CopyPlus className="h-4 w-4" />
              Duplicate As New
            </Button>
            <Button
              variant="outline"
              className="border-destructive/60 text-destructive hover:bg-destructive/10"
              onClick={onDeleteStrategy}
              disabled={!detailReady}
            >
              <Trash2 className="h-4 w-4" />
              Delete Strategy
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3 overflow-auto p-4">
        {!selectedStrategyName ? (
          <EmptySection>
            Select a strategy from the library or create a new one to start pinning reusable
            configuration revisions.
          </EmptySection>
        ) : isLoading ? (
          <PageLoader text="Loading strategy library summary..." className="h-80" />
        ) : errorMessage ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {errorMessage}
          </div>
        ) : strategy ? (
          <>
            <div className="rounded-[2rem] border-2 border-mcm-walnut bg-mcm-paper/90 px-4 py-3 shadow-[8px_8px_0px_0px_rgba(119,63,26,0.10)]">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={strategy.type === 'configured' ? 'default' : 'outline'}>
                      {formatStrategyType(strategy.type)}
                    </Badge>
                    <Badge variant="secondary">Saved assembly</Badge>
                  </div>
                  <div>
                    <h3 className="font-display text-xl text-foreground">{strategy.name}</h3>
                    <p className="mt-1 max-w-4xl text-xs leading-5 text-muted-foreground">
                      {strategy.description || 'No desk note recorded for this strategy yet.'}
                    </p>
                  </div>
                </div>

                <div className="rounded-[1.6rem] border border-mcm-walnut/25 bg-mcm-cream/70 px-3 py-2 text-right">
                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Last updated
                  </div>
                  <div className="mt-2 text-sm font-semibold text-foreground">
                    {formatStrategyTimestamp(strategy.updated_at)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-2 md:grid-cols-3">
              <SummaryTile
                label="Selection"
                value={`Top ${strategy.config.topN} with ${strategy.config.lookbackWindow}-bar lookback`}
                detail="Universe eligibility and ranking selection remain version-pinned below."
              />
              <SummaryTile
                label="Execution"
                value={`${strategy.config.longOnly ? 'Long only' : 'Long/short'} | hold ${strategy.config.holdingPeriod} bars`}
                detail={`Cost model ${strategy.config.costModel} | rebalance ${strategy.config.rebalance}`}
              />
              <SummaryTile
                label="Output"
                value={strategy.output_table_name || 'Not assigned'}
                detail="Saved strategy definitions stay separate from backtest and runtime analytics."
              />
            </div>

            <section className="space-y-3 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-3">
              <div>
                <h4 className="font-display text-base text-foreground">
                  Pinned Configuration Revisions
                </h4>
                <p className="text-xs leading-4 text-muted-foreground">
                  Each strategy revision references reusable library objects instead of editing them
                  in place.
                </p>
              </div>

              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                <StrategyPinnedCard
                  label="Universe"
                  name={universePin.name}
                  version={universePin.version}
                  detail="Eligibility universe pinned for symbol inclusion."
                  tab="universe"
                />
                <StrategyPinnedCard
                  label="Ranking"
                  name={rankingPin.name}
                  version={rankingPin.version}
                  detail="Ranking schema revision used for signal ordering."
                  tab="ranking"
                />
                <StrategyPinnedCard
                  label="Rebalance Policy"
                  name={rebalancePin.name}
                  version={rebalancePin.version}
                  detail="Cadence and execution policy resolved for the saved strategy."
                  tab="rebalance-policy"
                />
                <StrategyPinnedCard
                  label="Risk Policy"
                  name={riskPin.name}
                  version={riskPin.version}
                  detail="Reusable risk controls resolved into the strategy snapshot."
                  tab="risk-policy"
                />
                <StrategyPinnedCard
                  label="Regime Source"
                  name={strategy.config.regimeSource?.modelName}
                  version={strategy.config.regimeSource?.modelVersion}
                  detail="Shared regime model used to evaluate blocked-regime component gates."
                  tab="regime"
                  href="/strategy-configurations?tab=regime"
                />
                <StrategyPinnedCard
                  label="Position Policy"
                  name={strategy.config.riskProfileName}
                  version={strategy.config.riskProfileVersion}
                  detail="Position sizing, asset scope, and volatility gating."
                  tab="position-policy"
                />
                <StrategyPinnedCard
                  label="Exit Rule Set"
                  name={exitPin.name}
                  version={exitPin.version}
                  detail="Ordered exit stack pinned for the saved strategy assembly."
                  tab="exit-rules"
                />
              </div>
            </section>

            <section className="space-y-3 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-3">
              <div>
                <h4 className="font-display text-lg text-foreground">Resolved Risk Snapshot</h4>
                <p className="text-sm text-muted-foreground">
                  Saved strategy revisions carry the pinned position-volatility,
                  strategy-volatility, and drawdown controls shown here.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <SummaryTile
                  label="Position Volatility"
                  value={formatVolatilityTolerance(
                    strategy.config.positionPolicy?.positionVolatilityTolerance
                  )}
                  detail="Per-position gate resolved from the pinned risk profile snapshot."
                />
                <SummaryTile
                  label="Strategy Volatility"
                  value={formatVolatilityTolerance(riskPolicy?.strategyVolatilityTolerance)}
                  detail="Strategy-level realized-vol gate resolved from the pinned risk policy."
                />
                <SummaryTile
                  label="Drawdown Ladder"
                  value={formatDrawdownStages(riskPolicy?.exposureLimits)}
                  detail="Soft reduce threshold followed by the hard block threshold."
                />
                <SummaryTile
                  label="VIX Spike Halt"
                  value={formatVixSpikeHalt(riskPolicy?.vixSpikeHalt)}
                  detail="Configured VIX spot halt threshold, streak, and cooldown bars."
                />
              </div>
            </section>
          </>
        ) : null}
      </div>
    </section>
  );
}

export function StrategyLibraryTabPanel() {
  const queryClient = useQueryClient();
  const [selectedStrategyName, setSelectedStrategyName] = useState<string | null>(null);
  const [librarySearchText, setLibrarySearchText] = useState('');
  const [librarySortOrder, setLibrarySortOrder] = useState<StrategyLibrarySort>('updated-desc');
  const [editorState, setEditorState] = useState<StrategyEditorState | null>(null);
  const [strategyPendingDelete, setStrategyPendingDelete] = useState<StrategySummary | null>(null);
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: strategyKeys.all(), exact: true }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.detail(name) })
      ]);
      setStrategyPendingDelete(null);
      setEditorState((current) => (current?.strategyName === name ? null : current));
      setSelectedStrategyName((current) => (current === name ? null : current));
      toast.success(`Strategy ${name} deleted from Postgres`);
    },
    onError: (error) => {
      toast.error(`Failed to delete strategy: ${formatSystemStatusText(error)}`);
    }
  });

  const strategiesErrorMessage = formatSystemStatusText(strategiesError);
  const detailErrorMessage = formatSystemStatusText(detailQuery.error);
  const detailReady = Boolean(strategyDetail) && !detailQuery.isLoading && !detailErrorMessage;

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
      current?.some((summary) => summary.name === strategy.name)
        ? current.map((summary) =>
            summary.name === strategy.name
              ? {
                  ...summary,
                  description: normalizedStrategy.description,
                  type: normalizedStrategy.type,
                  updated_at: normalizedStrategy.updated_at
                }
              : summary
          )
        : [
            ...(current || []),
            {
              name: normalizedStrategy.name,
              description: normalizedStrategy.description,
              type: normalizedStrategy.type,
              output_table_name: normalizedStrategy.output_table_name,
              updated_at: normalizedStrategy.updated_at
            }
          ]
    );
    setSelectedStrategyName(strategy.name);
    setEditorState(null);
  };
  const strategyColumns: ConfigurationLibraryTableColumn<StrategySummary>[] = [
    {
      id: 'strategy',
      header: 'Strategy',
      width: '18rem',
      cellClassName: 'configuration-library-primary align-middle',
      render: (strategy, { selected }) => (
        <div className="grid min-w-0 gap-1 xl:grid-cols-[minmax(11rem,1fr)_auto] xl:items-center">
          <div className="truncate font-mono text-sm font-semibold" title={strategy.name}>
            {strategy.name}
          </div>
          <div className="flex flex-wrap gap-1 xl:justify-end">
            <Badge variant={strategy.type === 'configured' ? 'default' : 'outline'}>
              {formatStrategyType(strategy.type)}
            </Badge>
            {selected ? <Badge variant="secondary">Loaded</Badge> : null}
          </div>
        </div>
      )
    },
    {
      id: 'type',
      header: 'Type',
      width: '8rem',
      render: (strategy) => formatStrategyType(strategy.type)
    },
    {
      id: 'description',
      header: 'Description',
      width: '25rem',
      cellClassName: 'whitespace-normal text-muted-foreground',
      render: (strategy) => (
        <p
          className="line-clamp-1 text-xs leading-4"
          title={strategy.description || 'No desk note recorded.'}
        >
          {strategy.description || 'No desk note recorded.'}
        </p>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '10rem',
      cellClassName: 'font-mono text-xs text-muted-foreground',
      render: (strategy) => formatStrategyTimestamp(strategy.updated_at)
    }
  ];

  return (
    <div className="flex flex-col gap-6">
      <ConfigurationLibraryTable
        title="Desk Inventory"
        kicker="Strategy Library"
        description="Search and sort saved strategies before opening the dossier."
        items={filteredStrategies}
        columns={strategyColumns}
        getItemName={(strategy) => strategy.name}
        selectedName={selectedStrategyName}
        isLoading={isStrategiesLoading}
        errorMessage={strategiesErrorMessage}
        loadingLabel="Loading strategies..."
        errorTitle="Strategy Library Unavailable"
        emptyTitle="No strategies found"
        emptyMessage="Start a new strategy draft or loosen the search filter to restore the library."
        createLabel="Create Strategy"
        countLabel={`${filteredStrategies.length} visible`}
        onCreate={() => openEditor('create')}
        onSelect={setSelectedStrategyName}
        tableAriaLabel="Strategy Library"
        tableClassName="min-w-[68rem]"
        getLoadAriaLabel={(strategy) => `Open strategy ${strategy.name}`}
        getCurrentAriaLabel={(strategy) => `Open strategy ${strategy.name}`}
        controls={
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search strategies"
                value={librarySearchText}
                onChange={(event) => setLibrarySearchText(event.target.value)}
                placeholder="Search name, type, or note"
                className="pr-9 pl-9"
              />
              <div className="absolute top-1/2 right-2 -translate-y-1/2">
                <HelpTooltip label="Search strategies">
                  {STRATEGY_LIBRARY_TABLE_HELP.search}
                </HelpTooltip>
              </div>
            </div>

            <Select
              value={librarySortOrder}
              onValueChange={(value) => setLibrarySortOrder(value as StrategyLibrarySort)}
            >
              <div className="flex items-center gap-2">
                <SelectTrigger aria-label="Sort strategies">
                  <SelectValue placeholder="Sort strategies" />
                </SelectTrigger>
                <HelpTooltip label="Sort strategies">
                  {STRATEGY_LIBRARY_TABLE_HELP.sort}
                </HelpTooltip>
              </div>
              <SelectContent>
                {STRATEGY_SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {editorState ? (
        <StrategyEditorWorkspace
          mode={editorState.mode}
          sourceStrategyName={editorState.strategyName}
          strategy={editorState.mode === 'create' ? null : editorSourceDetail}
          isHydrating={editorHydrating}
          errorMessage={editorErrorMessage}
          onCancel={() => setEditorState(null)}
          onSaved={handleSaved}
        />
      ) : (
        <StrategyLibrarySummaryPanel
          selectedStrategyName={selectedStrategyName}
          strategy={strategyDetail}
          isLoading={detailQuery.isLoading}
          errorMessage={detailErrorMessage}
          detailReady={detailReady}
          onEditStrategy={() => openEditor('edit')}
          onDuplicateStrategy={() => openEditor('duplicate')}
          onDeleteStrategy={() => selectedStrategy && setStrategyPendingDelete(selectedStrategy)}
        />
      )}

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
