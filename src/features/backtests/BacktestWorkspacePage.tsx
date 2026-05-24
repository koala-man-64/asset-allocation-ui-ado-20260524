import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  History,
  Loader2,
  Play,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  TerminalSquare
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHero } from '@/app/components/common/PageHero';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Progress } from '@/app/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Switch } from '@/app/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { rankingApi } from '@/services/rankingApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyApi } from '@/services/strategyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import { universeApi } from '@/services/universeApi';
import {
  backtestApi,
  type BacktestStreamEvent,
  type RunRecordResponse,
  type RunStatus
} from '@/services/backtestApi';
import {
  backtestKeys,
  useAttributionExposure,
  useClosedPositions,
  useExitRuleAttribution,
  useReplayTimeline,
  useRolling,
  useRunDetail,
  useRunList,
  useRunStatus,
  useRunSummary,
  useTimeseries,
  useTrades
} from '@/services/backtestHooks';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';
import { BacktestCharts } from '@/features/backtests/components/BacktestCharts';
import { BacktestClosedPositionTable } from '@/features/backtests/components/BacktestClosedPositionTable';
import { BacktestDiagnosticsPanel } from '@/features/backtests/components/BacktestDiagnosticsPanel';
import { BacktestReplayPanel } from '@/features/backtests/components/BacktestReplayPanel';
import { BacktestRunDossier } from '@/features/backtests/components/BacktestRunDossier';
import {
  BacktestRunFilters,
  BacktestRunRail
} from '@/features/backtests/components/BacktestRunRail';
import { BacktestTradeTable } from '@/features/backtests/components/BacktestTradeTable';
import {
  buildBacktestRunRequest,
  buildDefaultBacktestDraft,
  cloneBacktestStrategyConfig,
  getStrategyConfigDirtyPaths,
  validateBacktestDraft,
  type BacktestDraft
} from '@/features/backtests/lib/backtestDraft';
import {
  compactRunLabel,
  compactStrategyLabel,
  formatInteger,
  formatNumber,
  formatPercent,
  statusBadgeVariant
} from '@/features/backtests/lib/backtestPresentation';
import { normalizeStrategyDetail } from '@/features/strategies/lib/strategyDraft';
import type {
  StrategyConfigWithRiskPolicy,
  StrategyDetail,
  StrategyPositionPolicy,
  UniverseCondition,
  UniverseDefinition,
  UniverseGroup
} from '@/types/strategy';

type PrimaryBacktestTab = 'configuration' | 'history' | 'live';
type RunDetailTab = 'overview' | 'performance' | 'trades' | 'positions' | 'replay' | 'diagnostics';
type JsonRecord = Record<string, unknown>;

const NO_SELECTION = '__none__';

const DEFAULT_FILTERS: BacktestRunFilters = {
  query: '',
  status: 'all',
  strategy: '',
  barSize: '',
  benchmark: '',
  executionModel: '',
  schemaVersion: '',
  owner: ''
};

interface ComponentRef {
  name: string;
  version?: number | null;
}

interface LiveLogEntry {
  id: string;
  event: BacktestStreamEvent['event'] | 'polling' | 'stream-error';
  status?: RunStatus;
  runId?: string;
  message: string;
  receivedAt: string;
}

function runMatchesFilters(run: RunRecordResponse, filters: BacktestRunFilters): boolean {
  const query = filters.query.trim().toLowerCase();
  const strategy = filters.strategy.trim().toLowerCase();
  const barSize = filters.barSize.trim().toLowerCase();
  const owner = filters.owner.trim().toLowerCase();
  const benchmark = filters.benchmark.trim().toLowerCase();
  const executionModel = filters.executionModel.trim().toLowerCase();
  const schemaVersion = filters.schemaVersion.trim();
  const executionSettings = run.executionSettings ?? run.assumptions;
  const haystack = [
    run.run_id,
    run.run_name,
    run.strategy_name,
    run.execution_name,
    run.bar_size,
    run.status
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (filters.status !== 'all' && run.status !== filters.status) return false;
  if (query && !haystack.includes(query)) return false;
  if (
    strategy &&
    !String(run.strategy_name || '')
      .toLowerCase()
      .includes(strategy)
  )
    return false;
  if (barSize && String(run.bar_size || '').toLowerCase() !== barSize) return false;
  if (
    owner &&
    (run.owner || run.submitted_by) &&
    !String(run.owner || run.submitted_by || '')
      .toLowerCase()
      .includes(owner)
  ) {
    return false;
  }
  if (
    benchmark &&
    executionSettings &&
    !String(executionSettings.benchmarkSymbol || '')
      .toLowerCase()
      .includes(benchmark)
  ) {
    return false;
  }
  if (
    executionModel &&
    executionSettings &&
    !String(executionSettings.executionModel || '')
      .toLowerCase()
      .includes(executionModel)
  ) {
    return false;
  }
  if (schemaVersion && String(run.results_schema_version || '') !== schemaVersion) return false;
  return true;
}

function updateDraftField<Key extends keyof BacktestDraft>(
  setDraft: Dispatch<SetStateAction<BacktestDraft>>,
  key: Key,
  value: BacktestDraft[Key]
) {
  setDraft((current) => ({ ...current, [key]: value }));
}

function asNumberInput(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function numberFromInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function integerFromInput(value: string): number {
  const parsed = numberFromInput(value);
  return Math.max(0, Math.trunc(parsed ?? 0));
}

function titleCase(value: string): string {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatComponentRef(ref: ComponentRef | null): string {
  if (!ref) return 'Not pinned';
  return ref.version ? `${ref.name} v${ref.version}` : ref.name;
}

function compactJson(value: unknown): string {
  if (value === null || value === undefined) return 'n/a';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function formatComparisonMetricValue(value: number | null | undefined, unit: string): string {
  if (unit === 'ratio') return formatPercent(value);
  if (unit === 'count') return formatInteger(value);
  return formatNumber(value);
}

function getComponentRef(
  config: StrategyConfigWithRiskPolicy | null | undefined,
  family: 'universe' | 'ranking' | 'riskPolicy' | 'rebalance' | 'exitPolicy',
  fallbackName?: keyof StrategyConfigWithRiskPolicy,
  fallbackVersion?: keyof StrategyConfigWithRiskPolicy
): ComponentRef | null {
  if (!config) return null;
  const component = config.componentRefs?.[family];
  if (component?.name) {
    return { name: component.name, version: component.version };
  }
  const name = fallbackName ? config[fallbackName] : undefined;
  if (typeof name === 'string' && name.trim()) {
    const version = fallbackVersion ? config[fallbackVersion] : undefined;
    return {
      name,
      version: typeof version === 'number' ? version : null
    };
  }
  return null;
}

function getRiskProfileRef(
  config: StrategyConfigWithRiskPolicy | null | undefined
): ComponentRef | null {
  if (!config?.riskProfileName) return null;
  return { name: config.riskProfileName, version: config.riskProfileVersion };
}

function isTerminalStatus(status?: RunStatus | null): boolean {
  return status === 'completed' || status === 'failed';
}

function toLocalDateTimeValue(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function stringifyConfig(value: unknown): string {
  return value ? JSON.stringify(value, null, 2) : '';
}

function ensurePositionPolicy(
  policy: StrategyPositionPolicy | null | undefined
): StrategyPositionPolicy {
  return {
    allowedAssetClasses: policy?.allowedAssetClasses?.length
      ? policy.allowedAssetClasses
      : ['equity'],
    requireOrderConfirmation: policy?.requireOrderConfirmation ?? true,
    ...policy
  };
}

function getActiveUniverse(
  config: StrategyConfigWithRiskPolicy | null,
  detailConfig: UniverseDefinition | undefined
): UniverseDefinition | null {
  return (config?.universe as UniverseDefinition | null | undefined) ?? detailConfig ?? null;
}

function firstLevelConditions(universe: UniverseDefinition | null): UniverseCondition[] {
  const clauses = universe?.root?.clauses ?? [];
  return clauses.filter((clause): clause is UniverseCondition => clause.kind === 'condition');
}

function setFirstLevelCondition(
  universe: UniverseDefinition,
  index: number,
  updater: (condition: UniverseCondition) => UniverseCondition
): UniverseDefinition {
  let conditionIndex = -1;
  const clauses = universe.root.clauses.map((clause) => {
    if (clause.kind !== 'condition') return clause;
    conditionIndex += 1;
    return conditionIndex === index ? updater(clause) : clause;
  });

  return {
    ...universe,
    root: {
      ...universe.root,
      clauses
    }
  };
}

function getConfigPayload(data: unknown): JsonRecord | undefined {
  const record = data as JsonRecord | undefined;
  const activeRevision = record?.activeRevision as JsonRecord | undefined;
  const config = (record?.config ?? activeRevision?.config) as JsonRecord | undefined;
  return config;
}

function extractRankingGroups(config: JsonRecord | undefined): Array<JsonRecord> {
  const groups = config?.groups;
  return Array.isArray(groups) ? (groups as Array<JsonRecord>) : [];
}

function extractExitRules(config: StrategyConfigWithRiskPolicy | null): Array<JsonRecord> {
  return Array.isArray(config?.exits) ? (config.exits as unknown as Array<JsonRecord>) : [];
}

export function BacktestWorkspacePage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const strategyParam = searchParams.get('strategy') || '';
  const initialRunId = searchParams.get('run') || '';

  const [primaryTab, setPrimaryTab] = useState<PrimaryBacktestTab>('configuration');
  const [detailTab, setDetailTab] = useState<RunDetailTab>('overview');
  const [filters, setFilters] = useState<BacktestRunFilters>(() => ({
    ...DEFAULT_FILTERS,
    strategy: strategyParam
  }));
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialRunId || null);
  const [draft, setDraft] = useState(() => buildDefaultBacktestDraft(strategyParam));
  const [loadedStrategyName, setLoadedStrategyName] = useState('');
  const [strategyJson, setStrategyJson] = useState('');
  const [strategyJsonDirty, setStrategyJsonDirty] = useState(false);
  const [strategyJsonError, setStrategyJsonError] = useState('');
  const [universeJson, setUniverseJson] = useState('');
  const [universeJsonDirty, setUniverseJsonDirty] = useState(false);
  const [universeJsonError, setUniverseJsonError] = useState('');
  const [activeRunId, setActiveRunId] = useState<string | null>(initialRunId || null);
  const [activeStreamUrl, setActiveStreamUrl] = useState('');
  const [streamState, setStreamState] = useState<'idle' | 'streaming' | 'polling' | 'closed'>(
    'idle'
  );
  const [liveEvents, setLiveEvents] = useState<LiveLogEntry[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [replaySymbol, setReplaySymbol] = useState('');
  const [comparisonRunId, setComparisonRunId] = useState('');

  const strategiesQuery = useQuery({
    queryKey: ['backtest-workspace', 'strategies'],
    queryFn: ({ signal }) => strategyApi.listStrategies(signal)
  });

  const selectedStrategyName = draft.strategyName.trim();
  const strategyDetailQuery = useQuery({
    queryKey: ['backtest-workspace', 'strategy-detail', selectedStrategyName],
    queryFn: ({ signal }) => strategyApi.getStrategyDetail(selectedStrategyName, signal),
    enabled: Boolean(selectedStrategyName)
  });

  const rankingListQuery = useQuery({
    queryKey: ['backtest-workspace', 'ranking-schemas'],
    queryFn: ({ signal }) => rankingApi.listRankingSchemas(signal)
  });

  const currentConfig = draft.strategyConfig ?? null;
  const universeRef = getComponentRef(
    currentConfig,
    'universe',
    'universeConfigName',
    'universeConfigVersion'
  );
  const rankingRef = getComponentRef(
    currentConfig,
    'ranking',
    'rankingSchemaName',
    'rankingSchemaVersion'
  );
  const riskPolicyRef = getComponentRef(
    currentConfig,
    'riskPolicy',
    'riskPolicyName',
    'riskPolicyVersion'
  );
  const riskProfileRef = getRiskProfileRef(currentConfig);
  const rebalanceRef = getComponentRef(currentConfig, 'rebalance');
  const exitRef = getComponentRef(
    currentConfig,
    'exitPolicy',
    'exitRuleSetName',
    'exitRuleSetVersion'
  );

  const universeQuery = useQuery({
    queryKey: ['backtest-workspace', 'universe', universeRef?.name, universeRef?.version ?? null],
    queryFn: ({ signal }) =>
      universeRef?.version
        ? universeApi.getUniverseConfigRevision(universeRef.name, universeRef.version, signal)
        : universeApi.getUniverseConfigDetail(universeRef!.name, signal),
    enabled: Boolean(universeRef?.name)
  });
  const rankingQuery = useQuery<unknown>({
    queryKey: ['backtest-workspace', 'ranking', rankingRef?.name, rankingRef?.version ?? null],
    queryFn: ({ signal }) =>
      rankingRef?.version
        ? rankingApi.getRankingSchemaRevision(rankingRef.name, rankingRef.version, signal)
        : rankingApi.getRankingSchemaDetail(rankingRef!.name, signal),
    enabled: Boolean(rankingRef?.name)
  });
  const riskPolicyQuery = useQuery<unknown>({
    queryKey: [
      'backtest-workspace',
      'risk-policy',
      riskPolicyRef?.name,
      riskPolicyRef?.version ?? null
    ],
    queryFn: ({ signal }) =>
      riskPolicyRef?.version
        ? riskPolicyApi.getRiskPolicyRevision(riskPolicyRef.name, riskPolicyRef.version, signal)
        : riskPolicyApi.getRiskPolicyDetail(riskPolicyRef!.name, signal),
    enabled: Boolean(riskPolicyRef?.name)
  });
  const riskProfileQuery = useQuery({
    queryKey: ['backtest-workspace', 'risk-profile', riskProfileRef?.name],
    queryFn: ({ signal }) =>
      strategyRiskProfileApi.getStrategyRiskProfileDetail(riskProfileRef!.name, signal),
    enabled: Boolean(riskProfileRef?.name)
  });
  const rebalanceQuery = useQuery<unknown>({
    queryKey: [
      'backtest-workspace',
      'rebalance-policy',
      rebalanceRef?.name,
      rebalanceRef?.version ?? null
    ],
    queryFn: ({ signal }) =>
      rebalanceRef?.version
        ? rebalancePolicyApi.getRebalancePolicyRevision(
            rebalanceRef.name,
            rebalanceRef.version,
            signal
          )
        : rebalancePolicyApi.getRebalancePolicyDetail(rebalanceRef!.name, signal),
    enabled: Boolean(rebalanceRef?.name)
  });
  const exitRuleSetQuery = useQuery<unknown>({
    queryKey: ['backtest-workspace', 'exit-rule-set', exitRef?.name, exitRef?.version ?? null],
    queryFn: ({ signal }) =>
      exitRef?.version
        ? exitRuleSetApi.getExitRuleSetRevision(exitRef.name, exitRef.version, signal)
        : exitRuleSetApi.getExitRuleSetDetail(exitRef!.name, signal),
    enabled: Boolean(exitRef?.name)
  });

  const listParams = useMemo(
    () => ({
      status: filters.status === 'all' ? undefined : filters.status,
      q: filters.query.trim() || filters.strategy.trim() || undefined,
      limit: 250,
      offset: 0
    }),
    [filters.query, filters.status, filters.strategy]
  );
  const runList = useRunList(listParams);

  const filteredRuns = useMemo(
    () => runList.runs.filter((run) => runMatchesFilters(run, filters)),
    [filters, runList.runs]
  );
  const selectedListRun = filteredRuns.find((run) => run.run_id === selectedRunId) ?? null;

  const detailQuery = useRunDetail(selectedRunId || undefined);
  const canFetchPublishedResults =
    detailQuery.data?.run.status === 'completed' && Boolean(detailQuery.data?.run.results_ready_at);
  const summaryQuery = useRunSummary(selectedRunId || undefined, {
    enabled: canFetchPublishedResults
  });
  const timeseriesQuery = useTimeseries(selectedRunId || undefined, {
    enabled: canFetchPublishedResults,
    maxPoints: 5000
  });
  const rollingQuery = useRolling(selectedRunId || undefined, 63, {
    enabled: canFetchPublishedResults,
    maxPoints: 5000
  });
  const tradesQuery = useTrades(selectedRunId || undefined, {
    enabled: canFetchPublishedResults,
    limit: 1000,
    offset: 0
  });
  const closedPositionsQuery = useClosedPositions(selectedRunId || undefined, {
    enabled: canFetchPublishedResults,
    limit: 1000,
    offset: 0
  });
  const replayQuery = useReplayTimeline(selectedRunId || undefined, {
    enabled: canFetchPublishedResults,
    limit: 500,
    offset: 0,
    symbol: replaySymbol
  });
  const attributionQuery = useAttributionExposure(selectedRunId || undefined, {
    enabled: canFetchPublishedResults
  });
  const exitRuleAttributionQuery = useExitRuleAttribution(selectedRunId || undefined, {
    enabled: canFetchPublishedResults
  });

  const liveStatusQuery = useRunStatus(activeRunId || undefined, {
    enabled: Boolean(activeRunId),
    refetchInterval:
      activeRunId && !isTerminalStatus(detailQuery.data?.run.status) && streamState !== 'streaming'
        ? 3000
        : false
  });

  const dirtyPaths = useMemo(() => getStrategyConfigDirtyPaths(draft), [draft]);
  const draftValidation = useMemo(() => validateBacktestDraft(draft), [draft]);
  const modified = dirtyPaths.length > 0;
  const selectedRun = detailQuery.data?.run ?? selectedListRun;
  const liveRun =
    liveStatusQuery.data ?? (activeRunId === selectedRun?.run_id ? selectedRun : null);
  const rankingConfig = getConfigPayload(rankingQuery.data);
  const rankingGroups = extractRankingGroups(rankingConfig);
  const riskPolicyConfig = getConfigPayload(riskPolicyQuery.data);
  const rebalancePolicyConfig = getConfigPayload(rebalanceQuery.data);
  const exitRuleSetConfig = getConfigPayload(exitRuleSetQuery.data);
  const activeUniverse = getActiveUniverse(currentConfig, universeQuery.data?.config);
  const universeConditions = firstLevelConditions(activeUniverse);
  const exitRules = extractExitRules(currentConfig);

  useEffect(() => {
    if (!selectedStrategyName && strategiesQuery.data?.length) {
      const first = strategiesQuery.data[0];
      setDraft((current) => ({
        ...current,
        strategyName: first.name
      }));
      setFilters((current) => ({ ...current, strategy: first.name }));
    }
  }, [selectedStrategyName, strategiesQuery.data]);

  useEffect(() => {
    if (!strategyParam || filters.strategy) return;
    setFilters((current) => ({ ...current, strategy: strategyParam }));
  }, [filters.strategy, strategyParam]);

  useEffect(() => {
    const rawDetail = strategyDetailQuery.data;
    if (!rawDetail || rawDetail.name === loadedStrategyName) return;

    const normalized = normalizeStrategyDetail(rawDetail as StrategyDetail);
    const presetConfig = cloneBacktestStrategyConfig(normalized.config);
    setLoadedStrategyName(normalized.name);
    setDraft((current) => ({
      ...current,
      strategyName: normalized.name,
      strategyVersion: current.strategyVersion,
      presetConfig,
      strategyConfig: cloneBacktestStrategyConfig(presetConfig)
    }));
    setFilters((current) => ({ ...current, strategy: normalized.name }));
    setStrategyJson(stringifyConfig(presetConfig));
    setStrategyJsonDirty(false);
    setStrategyJsonError('');
    setUniverseJson('');
    setUniverseJsonDirty(false);
    setUniverseJsonError('');
  }, [loadedStrategyName, strategyDetailQuery.data]);

  useEffect(() => {
    if (!currentConfig || strategyJsonDirty) return;
    setStrategyJson(stringifyConfig(currentConfig));
  }, [currentConfig, strategyJsonDirty]);

  useEffect(() => {
    if (!activeUniverse || universeJsonDirty) return;
    setUniverseJson(stringifyConfig(activeUniverse));
  }, [activeUniverse, universeJsonDirty]);

  useEffect(() => {
    if (!selectedRunId && filteredRuns.length) {
      setSelectedRunId(filteredRuns[0].run_id);
    }
  }, [filteredRuns, selectedRunId]);

  useEffect(() => {
    setReplayIndex(0);
    setReplayPlaying(false);
  }, [selectedRunId, replaySymbol, replayQuery.data?.events.length]);

  useEffect(() => {
    const eventCount = replayQuery.data?.events.length ?? 0;
    if (!replayPlaying || eventCount === 0) {
      return;
    }

    const intervalMs = Math.max(250, 1000 / Math.max(0.25, replaySpeed));
    const timer = window.setInterval(() => {
      setReplayIndex((current) => {
        const next = current + 1;
        if (next >= eventCount) {
          setReplayPlaying(false);
          return current;
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [replayPlaying, replayQuery.data?.events.length, replaySpeed]);

  const appendLiveEvent = useCallback((entry: Omit<LiveLogEntry, 'id' | 'receivedAt'>) => {
    setLiveEvents((current) =>
      [
        {
          ...entry,
          id: `${Date.now()}-${current.length}`,
          receivedAt: new Date().toISOString()
        },
        ...current
      ].slice(0, 80)
    );
  }, []);

  useEffect(() => {
    if (!activeRunId) {
      return;
    }

    if (!activeStreamUrl || typeof EventSource === 'undefined') {
      setStreamState('polling');
      return;
    }

    setStreamState('streaming');
    const source = new EventSource(activeStreamUrl);
    const handleEvent = (message: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(message.data) as BacktestStreamEvent;
        queryClient.setQueryData(backtestKeys.status(payload.run.run_id), payload.run);
        appendLiveEvent({
          event: payload.event,
          status: payload.run.status,
          runId: payload.run.run_id,
          message:
            payload.event === 'heartbeat'
              ? `Heartbeat received with status ${payload.run.status}.`
              : `${titleCase(payload.event)} event received with status ${payload.run.status}.`
        });
        if (payload.event === 'completed' || payload.event === 'failed') {
          setStreamState('closed');
          source.close();
          void queryClient.invalidateQueries({ queryKey: backtestKeys.all });
        }
      } catch (error) {
        appendLiveEvent({
          event: 'stream-error',
          runId: activeRunId,
          message: `Unable to parse stream event: ${formatSystemStatusText(error)}`
        });
      }
    };

    (['accepted', 'status', 'heartbeat', 'completed', 'failed'] as const).forEach((eventName) => {
      source.addEventListener(eventName, handleEvent);
    });
    source.onerror = () => {
      source.close();
      setStreamState('polling');
      appendLiveEvent({
        event: 'stream-error',
        runId: activeRunId,
        message: 'SSE stream closed; falling back to status polling.'
      });
    };

    return () => {
      source.close();
    };
  }, [activeRunId, activeStreamUrl, appendLiveEvent, queryClient]);

  useEffect(() => {
    if (!liveStatusQuery.data || !isTerminalStatus(liveStatusQuery.data.status)) return;
    appendLiveEvent({
      event: 'polling',
      status: liveStatusQuery.data.status,
      runId: liveStatusQuery.data.run_id,
      message: `Status polling observed terminal state ${liveStatusQuery.data.status}.`
    });
    setStreamState('closed');
    void queryClient.invalidateQueries({ queryKey: backtestKeys.all });
  }, [appendLiveEvent, liveStatusQuery.data, queryClient]);

  const updateConfig = useCallback((updater: (config: StrategyConfigWithRiskPolicy) => void) => {
    setDraft((current) => {
      const source = current.strategyConfig ?? current.presetConfig;
      if (!source) return current;
      const nextConfig = cloneBacktestStrategyConfig(source);
      updater(nextConfig);
      return {
        ...current,
        strategyConfig: nextConfig
      };
    });
    setStrategyJsonDirty(false);
    setStrategyJsonError('');
  }, []);

  const selectStrategy = (name: string) => {
    setLoadedStrategyName('');
    setDraft({
      ...buildDefaultBacktestDraft(name),
      startTs: draft.startTs,
      endTs: draft.endTs,
      initialCapital: draft.initialCapital,
      benchmarkSymbol: draft.benchmarkSymbol,
      commissionBps: draft.commissionBps,
      slippageBps: draft.slippageBps,
      barSize: draft.barSize
    });
    setFilters((current) => ({ ...current, strategy: name }));
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('strategy', name);
      return next;
    });
  };

  const resetToPreset = () => {
    if (!draft.presetConfig) return;
    const nextConfig = cloneBacktestStrategyConfig(draft.presetConfig);
    setDraft((current) => ({
      ...current,
      strategyConfig: nextConfig
    }));
    setStrategyJson(stringifyConfig(nextConfig));
    setStrategyJsonDirty(false);
    setStrategyJsonError('');
    setUniverseJson('');
    setUniverseJsonDirty(false);
    setUniverseJsonError('');
  };

  const applyStrategyJson = () => {
    try {
      const parsed = JSON.parse(strategyJson) as StrategyConfigWithRiskPolicy;
      setDraft((current) => ({ ...current, strategyConfig: parsed }));
      setStrategyJsonDirty(false);
      setStrategyJsonError('');
    } catch (error) {
      setStrategyJsonError(formatSystemStatusText(error));
    }
  };

  const applyUniverseJson = () => {
    try {
      const parsed = JSON.parse(universeJson) as UniverseDefinition;
      updateConfig((config) => {
        config.universe = parsed as unknown as StrategyConfigWithRiskPolicy['universe'];
      });
      setUniverseJsonDirty(false);
      setUniverseJsonError('');
    } catch (error) {
      setUniverseJsonError(formatSystemStatusText(error));
    }
  };

  const updateUniverseCondition = (
    index: number,
    updater: (condition: UniverseCondition) => UniverseCondition
  ) => {
    if (!activeUniverse) return;
    updateConfig((config) => {
      config.universe = setFirstLevelCondition(
        activeUniverse,
        index,
        updater
      ) as unknown as StrategyConfigWithRiskPolicy['universe'];
    });
    setUniverseJsonDirty(false);
  };

  const validationMutation = useMutation({
    mutationFn: () => backtestApi.validateRun(buildBacktestRunRequest(draft)),
    onSuccess: () => {
      toast.success('Backtest validation completed');
    },
    onError: (error) => {
      toast.error(`Validation failed: ${formatSystemStatusText(error)}`);
    }
  });

  const runMutation = useMutation({
    mutationFn: () => backtestApi.runBacktest(buildBacktestRunRequest(draft)),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: backtestKeys.all });
      setSelectedRunId(result.run.run_id);
      setActiveRunId(result.run.run_id);
      setActiveStreamUrl(result.streamUrl);
      setPrimaryTab('live');
      setDetailTab('overview');
      setLiveEvents([]);
      appendLiveEvent({
        event: 'accepted',
        status: result.run.status,
        runId: result.run.run_id,
        message: result.reusedInflight ? 'Reused existing inflight run.' : 'Backtest run queued.'
      });
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.set('run', result.run.run_id);
        if (result.run.strategy_name || draft.strategyName) {
          next.set('strategy', result.run.strategy_name || draft.strategyName);
        }
        return next;
      });
      toast.success(result.reusedInflight ? 'Reused inflight backtest run' : 'Backtest run queued');
    },
    onError: (error) => {
      toast.error(`Backtest submission failed: ${formatSystemStatusText(error)}`);
    }
  });

  const comparisonMutation = useMutation({
    mutationFn: () => {
      if (!selectedRunId || !comparisonRunId.trim()) {
        throw new Error('Select a baseline and enter a challenger run id.');
      }
      return backtestApi.compareRuns({
        baselineRunId: selectedRunId,
        challengerRunIds: [comparisonRunId.trim()],
        metricKeys: [
          'total_return',
          'benchmark_excess_total_return',
          'gross_total_return',
          'sharpe_ratio',
          'max_drawdown',
          'cost_drag_bps'
        ]
      });
    },
    onError: (error) => {
      toast.error(`Comparison failed: ${formatSystemStatusText(error)}`);
    }
  });

  const selectRun = (runId: string) => {
    setSelectedRunId(runId);
    setDetailTab('overview');
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('run', runId);
      return next;
    });
  };

  const runActionDisabled =
    runMutation.isPending || validationMutation.isPending || !draftValidation.valid;
  const liveProgress =
    liveRun?.status === 'completed' ? 100 : liveRun?.status === 'failed' ? 100 : 42;
  const heroMetrics = [
    {
      label: 'Selected Strategy',
      value: draft.strategyName || 'n/a',
      detail: modified ? `Modified: ${dirtyPaths.join(', ')}` : 'Preset configuration selected.',
      icon: <Settings2 className="h-4 w-4 text-mcm-teal" />
    },
    {
      label: 'Historical Runs',
      value: String(filteredRuns.length),
      detail: `${runList.response?.limit ?? 250} row request window.`,
      icon: <History className="h-4 w-4 text-mcm-olive" />
    },
    {
      label: 'Live Status',
      value: liveRun?.status || streamState,
      detail: liveRun ? compactRunLabel(liveRun) : 'No live run in progress.',
      icon: <Activity className="h-4 w-4 text-mcm-mustard" />
    }
  ];

  const renderRunDetail = () => {
    if (detailTab === 'overview') {
      return (
        <BacktestRunDossier
          detail={detailQuery.data}
          summary={summaryQuery.data}
          attribution={attributionQuery.data}
          exitRuleAttribution={exitRuleAttributionQuery.data}
          loading={detailQuery.loading || exitRuleAttributionQuery.loading}
          error={detailQuery.error || exitRuleAttributionQuery.error}
        />
      );
    }

    if (detailTab === 'performance') {
      return (
        <BacktestCharts
          timeseries={timeseriesQuery.data}
          rolling={rollingQuery.data}
          loading={timeseriesQuery.loading || rollingQuery.loading}
          error={timeseriesQuery.error || rollingQuery.error}
        />
      );
    }

    if (detailTab === 'trades') {
      return (
        <BacktestTradeTable
          data={tradesQuery.data}
          loading={tradesQuery.loading}
          error={tradesQuery.error}
        />
      );
    }

    if (detailTab === 'positions') {
      return (
        <BacktestClosedPositionTable
          data={closedPositionsQuery.data}
          loading={closedPositionsQuery.loading}
          error={closedPositionsQuery.error}
        />
      );
    }

    if (detailTab === 'replay') {
      const events = replayQuery.data?.events ?? [];
      const currentEvent = events[replayIndex] ?? null;
      return (
        <div className="space-y-4">
          <BacktestReplayPanel
            events={events}
            total={replayQuery.data?.total ?? 0}
            currentIndex={replayIndex}
            playing={replayPlaying}
            speed={replaySpeed}
            symbolFilter={replaySymbol}
            loading={replayQuery.loading}
            error={replayQuery.error}
            warnings={replayQuery.data?.warnings}
            onCurrentIndexChange={setReplayIndex}
            onPlayingChange={setReplayPlaying}
            onSpeedChange={setReplaySpeed}
            onSymbolFilterChange={setReplaySymbol}
          />
          {currentEvent ? (
            <section className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Current Event
                  </div>
                  <h3 className="mt-2 text-lg">{currentEvent.summary}</h3>
                </div>
                <Badge variant={currentEvent.source === 'broker_fill' ? 'default' : 'secondary'}>
                  {currentEvent.source}
                </Badge>
              </div>
              <pre className="mt-4 max-h-[22rem] overflow-auto rounded-xl border border-mcm-walnut/20 bg-mcm-paper/75 p-4 text-xs text-foreground">
                {JSON.stringify(currentEvent.evidence, null, 2)}
              </pre>
            </section>
          ) : null}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <BacktestDiagnosticsPanel
          detail={detailQuery.data}
          validation={validationMutation.data}
          attribution={attributionQuery.data}
          exitRuleAttribution={exitRuleAttributionQuery.data}
          loading={
            detailQuery.loading || attributionQuery.loading || exitRuleAttributionQuery.loading
          }
          error={detailQuery.error || attributionQuery.error || exitRuleAttributionQuery.error}
        />

        <section className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div className="grid flex-1 gap-2">
              <Label htmlFor="compare-run-id">Challenger run</Label>
              <Input
                id="compare-run-id"
                value={comparisonRunId}
                onChange={(event) => setComparisonRunId(event.target.value)}
                placeholder="run id"
              />
            </div>
            <Button
              type="button"
              onClick={() => comparisonMutation.mutate()}
              disabled={!selectedRunId || !comparisonRunId.trim() || comparisonMutation.isPending}
            >
              <GitCompareArrows className="h-4 w-4" />
              {comparisonMutation.isPending ? 'Comparing...' : 'Compare'}
            </Button>
          </div>
          {comparisonMutation.data ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    comparisonMutation.data.alignment === 'aligned'
                      ? 'default'
                      : comparisonMutation.data.alignment === 'blocked'
                        ? 'destructive'
                        : 'secondary'
                  }
                >
                  {comparisonMutation.data.alignment}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  Winners are omitted when execution settings or alignment differ.
                </span>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {comparisonMutation.data.metrics.map((metric) => {
                  const runLabelById = new Map(
                    comparisonMutation.data.runs.map((run) => [run.run_id, compactRunLabel(run)])
                  );
                  return (
                    <div
                      key={metric.metric}
                      className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/75 p-3 text-sm"
                    >
                      <div className="font-semibold">{metric.label}</div>
                      <div className="mt-3 grid gap-1">
                        {Object.entries(metric.values).map(([runId, value]) => (
                          <div
                            key={runId}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <span className="truncate text-muted-foreground">
                              {runLabelById.get(runId) ?? runId}
                            </span>
                            <span className="font-mono font-semibold">
                              {formatComparisonMetricValue(value, metric.unit)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        Winner {metric.winnerRunId || 'n/a'}
                      </div>
                      {metric.notes ? (
                        <div className="mt-2 text-xs text-muted-foreground">{metric.notes}</div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    );
  };

  const detailTabs = (
    <Tabs value={detailTab} onValueChange={(value) => setDetailTab(value as RunDetailTab)}>
      <div className="border-b border-border/40 px-5 py-4">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="trades">Trades</TabsTrigger>
          <TabsTrigger value="positions">Positions</TabsTrigger>
          <TabsTrigger value="replay">Replay</TabsTrigger>
          <TabsTrigger value="diagnostics">Diagnostics</TabsTrigger>
        </TabsList>
      </div>
      <div className="p-5">
        <TabsContent value={detailTab}>
          {!selectedRunId && !runList.loading ? (
            <StatePanel
              tone="empty"
              title="No Backtest Selected"
              message="Run inventory is empty for the active filter set."
            />
          ) : (
            renderRunDetail()
          )}
        </TabsContent>
      </div>
    </Tabs>
  );

  return (
    <div className="page-shell">
      <PageHero
        kicker="Strategy Setup"
        title={
          <span className="flex items-center gap-2">
            <History className="h-6 w-6 text-mcm-teal" />
            Backtesting Workspace
          </span>
        }
        subtitle="Strategy configuration, stored run review, and live run monitoring over the existing backtest APIs."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={modified ? 'default' : 'secondary'}>
              {modified ? 'Modified' : 'Preset'}
            </Badge>
            {liveRun ? (
              <Badge variant={statusBadgeVariant(liveRun.status)}>{liveRun.status}</Badge>
            ) : selectedRun ? (
              <Badge variant={statusBadgeVariant(selectedRun.status)}>{selectedRun.status}</Badge>
            ) : null}
            <Button asChild variant="outline">
              <Link to="/strategies">Strategies</Link>
            </Button>
            <Button type="button" onClick={() => runMutation.mutate()} disabled={runActionDisabled}>
              {runMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Run Backtest
            </Button>
          </div>
        }
        metrics={heroMetrics}
      />

      <section className="mcm-panel mb-6 p-4">
        <div className="grid gap-4 lg:grid-cols-[minmax(240px,360px)_1fr_auto] lg:items-end">
          <div className="grid gap-2">
            <Label htmlFor="backtest-strategy-select">Strategy</Label>
            <Select value={draft.strategyName || NO_SELECTION} onValueChange={selectStrategy}>
              <SelectTrigger id="backtest-strategy-select">
                <SelectValue placeholder="Select strategy" />
              </SelectTrigger>
              <SelectContent>
                {strategiesQuery.data?.map((strategy) => (
                  <SelectItem key={strategy.name} value={strategy.name}>
                    {strategy.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={modified ? 'default' : 'secondary'}>
                {modified ? 'Modified draft' : 'Preset draft'}
              </Badge>
              <Badge variant={draftValidation.valid ? 'default' : 'destructive'}>
                {draftValidation.valid ? 'Valid' : `${draftValidation.errors.length} blockers`}
              </Badge>
              {liveRun ? (
                <Badge variant={statusBadgeVariant(liveRun.status)}>Live {liveRun.status}</Badge>
              ) : null}
            </div>
            <p className="text-muted-foreground">
              {dirtyPaths.length
                ? `Changed sections: ${dirtyPaths.join(', ')}.`
                : 'No strategy/component changes from the selected preset.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 lg:justify-end">
            <Button type="button" variant="outline" onClick={resetToPreset} disabled={!modified}>
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => validationMutation.mutate()}
              disabled={!draftValidation.valid || validationMutation.isPending}
            >
              <CheckCircle2 className="h-4 w-4" />
              {validationMutation.isPending ? 'Validating...' : 'Validate'}
            </Button>
            <Button type="button" onClick={() => runMutation.mutate()} disabled={runActionDisabled}>
              <Play className="h-4 w-4" />
              {runMutation.isPending ? 'Submitting...' : 'Run'}
            </Button>
          </div>
        </div>
      </section>

      <Tabs
        value={primaryTab}
        onValueChange={(value) => setPrimaryTab(value as PrimaryBacktestTab)}
        className="space-y-3"
      >
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="configuration">
            <SlidersHorizontal className="h-4 w-4" />
            Strategy Configuration
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="h-4 w-4" />
            Historical Backtests
          </TabsTrigger>
          <TabsTrigger value="live">
            <Activity className="h-4 w-4" />
            Live Backtest
          </TabsTrigger>
        </TabsList>

        <TabsContent value="configuration">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
            <div className="space-y-6">
              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Execution Settings
                    </p>
                    <h2 className="text-xl">Run shape</h2>
                  </div>
                  <Badge variant="outline">executionSettings</Badge>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-run-name">Run name</Label>
                    <Input
                      id="backtest-run-name"
                      value={draft.runName}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'runName', event.target.value)
                      }
                      placeholder="Optional label"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-start">Start</Label>
                    <Input
                      id="backtest-start"
                      type="datetime-local"
                      value={toLocalDateTimeValue(draft.startTs)}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'startTs', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-end">End</Label>
                    <Input
                      id="backtest-end"
                      type="datetime-local"
                      value={toLocalDateTimeValue(draft.endTs)}
                      onChange={(event) => updateDraftField(setDraft, 'endTs', event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-bar-size">Bar size</Label>
                    <Input
                      id="backtest-bar-size"
                      value={draft.barSize}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'barSize', event.target.value)
                      }
                      placeholder="5m"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-capital">Initial capital</Label>
                    <Input
                      id="backtest-capital"
                      inputMode="decimal"
                      value={draft.initialCapital}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'initialCapital', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-benchmark">Benchmark</Label>
                    <Input
                      id="backtest-benchmark"
                      value={draft.benchmarkSymbol}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'benchmarkSymbol', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-commission">Commission bps</Label>
                    <Input
                      id="backtest-commission"
                      inputMode="decimal"
                      value={draft.commissionBps}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'commissionBps', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="backtest-slippage">Slippage bps</Label>
                    <Input
                      id="backtest-slippage"
                      inputMode="decimal"
                      value={draft.slippageBps}
                      onChange={(event) =>
                        updateDraftField(setDraft, 'slippageBps', event.target.value)
                      }
                    />
                  </div>
                  <div className="grid gap-2 md:col-span-2 xl:col-span-1">
                    <Label htmlFor="backtest-notes">Notes</Label>
                    <Input
                      id="backtest-notes"
                      value={draft.notes}
                      onChange={(event) => updateDraftField(setDraft, 'notes', event.target.value)}
                    />
                  </div>
                </div>
              </section>

              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Preset Strategy
                    </p>
                    <h2 className="text-xl">Strategy execution shape</h2>
                  </div>
                  <Badge variant={modified ? 'default' : 'secondary'}>
                    {modified ? 'Inline config on run' : 'Strategy ref on run'}
                  </Badge>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="grid gap-2">
                    <Label htmlFor="strategy-top-n">Top N</Label>
                    <Input
                      id="strategy-top-n"
                      inputMode="numeric"
                      value={asNumberInput(currentConfig?.topN)}
                      onChange={(event) =>
                        updateConfig((config) => {
                          config.topN = integerFromInput(event.target.value);
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="strategy-lookback">Lookback window</Label>
                    <Input
                      id="strategy-lookback"
                      inputMode="numeric"
                      value={asNumberInput(currentConfig?.lookbackWindow)}
                      onChange={(event) =>
                        updateConfig((config) => {
                          config.lookbackWindow = integerFromInput(event.target.value);
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="strategy-holding">Holding period</Label>
                    <Input
                      id="strategy-holding"
                      inputMode="numeric"
                      value={asNumberInput(currentConfig?.holdingPeriod)}
                      onChange={(event) =>
                        updateConfig((config) => {
                          config.holdingPeriod = integerFromInput(event.target.value);
                        })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3">
                    <div>
                      <Label htmlFor="strategy-long-only">Long only</Label>
                      <div className="text-xs text-muted-foreground">Execution side</div>
                    </div>
                    <Switch
                      id="strategy-long-only"
                      checked={Boolean(currentConfig?.longOnly)}
                      onCheckedChange={(checked) =>
                        updateConfig((config) => {
                          config.longOnly = checked;
                        })
                      }
                    />
                  </div>
                </div>
              </section>

              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Universe Configuration
                    </p>
                    <h2 className="text-xl">{formatComponentRef(universeRef)}</h2>
                  </div>
                  {universeQuery.isFetching ? <Badge variant="outline">loading</Badge> : null}
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_0.85fr]">
                  <div className="space-y-3">
                    <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 text-sm">
                      <div className="font-semibold">Source {activeUniverse?.source || 'n/a'}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Root operator{' '}
                        {(activeUniverse?.root as UniverseGroup | undefined)?.operator || 'n/a'}
                      </div>
                    </div>
                    {universeConditions.length ? (
                      <div className="space-y-2">
                        {universeConditions.map((condition, index) => (
                          <div
                            key={`${condition.field}-${index}`}
                            className="grid gap-2 rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 md:grid-cols-[1fr_150px_1fr]"
                          >
                            <Input
                              aria-label={`Universe field ${index + 1}`}
                              value={condition.field}
                              onChange={(event) =>
                                updateUniverseCondition(index, (current) => ({
                                  ...current,
                                  field: event.target.value
                                }))
                              }
                            />
                            <Input
                              aria-label={`Universe operator ${index + 1}`}
                              value={condition.operator}
                              onChange={(event) =>
                                updateUniverseCondition(index, (current) => ({
                                  ...current,
                                  operator: event.target.value as UniverseCondition['operator']
                                }))
                              }
                            />
                            <Input
                              aria-label={`Universe value ${index + 1}`}
                              value={compactJson(condition.value ?? condition.values ?? '')}
                              onChange={(event) =>
                                updateUniverseCondition(index, (current) => ({
                                  ...current,
                                  value: event.target.value,
                                  values: undefined
                                }))
                              }
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <StatePanel
                        tone="empty"
                        title="No Simple Clauses"
                        message="Use the JSON editor for nested universe groups or saved-library references."
                      />
                    )}
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="universe-json">Universe JSON</Label>
                    <Textarea
                      id="universe-json"
                      className="min-h-[260px] font-mono text-xs"
                      value={universeJson}
                      onChange={(event) => {
                        setUniverseJson(event.target.value);
                        setUniverseJsonDirty(true);
                      }}
                    />
                    {universeJsonError ? (
                      <p className="text-xs text-destructive">{universeJsonError}</p>
                    ) : null}
                    <Button type="button" variant="outline" onClick={applyUniverseJson}>
                      Apply Universe JSON
                    </Button>
                  </div>
                </div>
              </section>

              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Ranking Configuration
                    </p>
                    <h2 className="text-xl">{formatComponentRef(rankingRef)}</h2>
                  </div>
                  <Badge variant="outline">pinned schema</Badge>
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
                  <div className="space-y-4">
                    <div className="grid gap-2">
                      <Label htmlFor="ranking-schema-select">Ranking schema</Label>
                      <Select
                        value={rankingRef?.name || NO_SELECTION}
                        onValueChange={(value) =>
                          updateConfig((config) => {
                            if (value === NO_SELECTION) {
                              config.rankingSchemaName = undefined;
                              config.rankingSchemaVersion = undefined;
                              if (config.componentRefs) config.componentRefs.ranking = undefined;
                              return;
                            }
                            const selected = rankingListQuery.data?.find(
                              (item) => item.name === value
                            );
                            config.rankingSchemaName = value;
                            config.rankingSchemaVersion = selected?.version ?? null;
                            config.componentRefs = {
                              ...(config.componentRefs || {}),
                              ranking: {
                                name: value,
                                version: selected?.version ?? config.rankingSchemaVersion ?? 1
                              }
                            };
                          })
                        }
                      >
                        <SelectTrigger id="ranking-schema-select">
                          <SelectValue placeholder="Select ranking schema" />
                        </SelectTrigger>
                        <SelectContent>
                          {rankingListQuery.data?.map((schema) => (
                            <SelectItem key={schema.name} value={schema.name}>
                              {schema.name} v{schema.version}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="ranking-version">Pinned version</Label>
                      <Input
                        id="ranking-version"
                        inputMode="numeric"
                        value={asNumberInput(rankingRef?.version)}
                        onChange={(event) =>
                          updateConfig((config) => {
                            const version = integerFromInput(event.target.value);
                            config.rankingSchemaVersion = version;
                            if (config.componentRefs?.ranking) {
                              config.componentRefs.ranking.version = version;
                            }
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-3">
                    {rankingGroups.length ? (
                      rankingGroups.map((group, index) => {
                        const factors = Array.isArray(group.factors)
                          ? (group.factors as Array<JsonRecord>)
                          : [];
                        return (
                          <div
                            key={`${String(group.name || 'group')}-${index}`}
                            className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold">
                                {String(group.name || `Group ${index + 1}`)}
                              </div>
                              <Badge variant="secondary">
                                weight {compactJson(group.weight ?? 1)}
                              </Badge>
                            </div>
                            <div className="mt-3 grid gap-2 md:grid-cols-2">
                              {factors.slice(0, 8).map((factor, factorIndex) => (
                                <div
                                  key={`${String(factor.name || factor.field || 'factor')}-${factorIndex}`}
                                  className="rounded-lg border border-mcm-walnut/10 bg-mcm-cream/55 p-2 text-xs"
                                >
                                  <div className="font-semibold">
                                    {String(
                                      factor.name || factor.field || `Factor ${factorIndex + 1}`
                                    )}
                                  </div>
                                  <div className="mt-1 text-muted-foreground">
                                    weight {compactJson(factor.weight ?? 1)} - direction{' '}
                                    {compactJson(factor.direction ?? 'n/a')}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <StatePanel
                        tone="empty"
                        title="Ranking Snapshot Unavailable"
                        message="The selected schema reference will still be submitted by name and version."
                      />
                    )}
                  </div>
                </div>
              </section>

              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Risk And Position
                    </p>
                    <h2 className="text-xl">
                      {formatComponentRef(riskProfileRef)} / {formatComponentRef(riskPolicyRef)}
                    </h2>
                  </div>
                  {riskProfileQuery.data ? (
                    <Badge variant="outline">{riskProfileQuery.data.presetClass}</Badge>
                  ) : null}
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="grid gap-2">
                    <Label htmlFor="position-target">Target position size</Label>
                    <Input
                      id="position-target"
                      inputMode="decimal"
                      value={asNumberInput(
                        currentConfig?.positionPolicy?.targetPositionSize?.value
                      )}
                      onChange={(event) =>
                        updateConfig((config) => {
                          const policy = ensurePositionPolicy(config.positionPolicy);
                          policy.targetPositionSize = {
                            mode: policy.targetPositionSize?.mode ?? 'pct_of_allocatable_capital',
                            value: numberFromInput(event.target.value) ?? 0
                          };
                          config.positionPolicy = policy;
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="position-max">Max position size</Label>
                    <Input
                      id="position-max"
                      inputMode="decimal"
                      value={asNumberInput(currentConfig?.positionPolicy?.maxPositionSize?.value)}
                      onChange={(event) =>
                        updateConfig((config) => {
                          const policy = ensurePositionPolicy(config.positionPolicy);
                          policy.maxPositionSize = {
                            mode: policy.maxPositionSize?.mode ?? 'pct_of_allocatable_capital',
                            value: numberFromInput(event.target.value) ?? 0
                          };
                          config.positionPolicy = policy;
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="max-open-positions">Max open positions</Label>
                    <Input
                      id="max-open-positions"
                      inputMode="numeric"
                      value={asNumberInput(currentConfig?.positionPolicy?.maxOpenPositions)}
                      onChange={(event) =>
                        updateConfig((config) => {
                          const policy = ensurePositionPolicy(config.positionPolicy);
                          policy.maxOpenPositions = integerFromInput(event.target.value);
                          config.positionPolicy = policy;
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="gross-exposure">Max gross exposure pct</Label>
                    <Input
                      id="gross-exposure"
                      inputMode="decimal"
                      value={asNumberInput(
                        currentConfig?.strategyRiskPolicy?.exposureLimits?.maxGrossExposurePct
                      )}
                      onChange={(event) =>
                        updateConfig((config) => {
                          const policy = {
                            enabled: config.strategyRiskPolicy?.enabled ?? true,
                            scope: config.strategyRiskPolicy?.scope ?? 'strategy',
                            reentry: config.strategyRiskPolicy?.reentry ?? {
                              cooldownBars: 0,
                              requireApproval: true
                            },
                            ...config.strategyRiskPolicy,
                            exposureLimits: {
                              ...(config.strategyRiskPolicy?.exposureLimits || {}),
                              maxGrossExposurePct: numberFromInput(event.target.value)
                            }
                          };
                          config.strategyRiskPolicy = policy;
                        })
                      }
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="drawdown-block">Drawdown block pct</Label>
                    <Input
                      id="drawdown-block"
                      inputMode="decimal"
                      value={asNumberInput(
                        currentConfig?.strategyRiskPolicy?.exposureLimits?.drawdownBlockPct
                      )}
                      onChange={(event) =>
                        updateConfig((config) => {
                          const policy = {
                            enabled: config.strategyRiskPolicy?.enabled ?? true,
                            scope: config.strategyRiskPolicy?.scope ?? 'strategy',
                            reentry: config.strategyRiskPolicy?.reentry ?? {
                              cooldownBars: 0,
                              requireApproval: true
                            },
                            ...config.strategyRiskPolicy,
                            exposureLimits: {
                              ...(config.strategyRiskPolicy?.exposureLimits || {}),
                              drawdownBlockPct: numberFromInput(event.target.value)
                            }
                          };
                          config.strategyRiskPolicy = policy;
                        })
                      }
                    />
                  </div>
                  <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 text-sm">
                    <div className="font-semibold">Policy snapshot</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {riskPolicyConfig ? Object.keys(riskPolicyConfig).join(', ') : 'n/a'}
                    </div>
                  </div>
                </div>
              </section>

              <section className="mcm-panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                      Rebalance And Exit
                    </p>
                    <h2 className="text-xl">
                      {formatComponentRef(rebalanceRef)} / {formatComponentRef(exitRef)}
                    </h2>
                  </div>
                  <Badge variant="outline">
                    {exitRules.length} exit{exitRules.length === 1 ? '' : 's'}
                  </Badge>
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
                  <div className="space-y-4">
                    <div className="grid gap-2">
                      <Label htmlFor="intrabar-policy">Intrabar conflict</Label>
                      <Input
                        id="intrabar-policy"
                        value={currentConfig?.intrabarConflictPolicy || ''}
                        onChange={(event) =>
                          updateConfig((config) => {
                            config.intrabarConflictPolicy = event.target
                              .value as StrategyConfigWithRiskPolicy['intrabarConflictPolicy'];
                          })
                        }
                      />
                    </div>
                    <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 text-sm">
                      <div className="font-semibold">Rebalance policy</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {rebalancePolicyConfig ? JSON.stringify(rebalancePolicyConfig) : 'n/a'}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {exitRules.length ? (
                      exitRules.map((rule, index) => (
                        <div
                          key={String(rule.id || index)}
                          className="grid gap-2 rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 md:grid-cols-[1fr_120px_120px]"
                        >
                          <div>
                            <div className="font-semibold">
                              {String(rule.id || `rule-${index + 1}`)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {String(rule.type || rule.ruleType || 'exit rule')}
                            </div>
                          </div>
                          <Input
                            aria-label={`Exit priority ${index + 1}`}
                            inputMode="numeric"
                            value={asNumberInput(rule.priority)}
                            onChange={(event) =>
                              updateConfig((config) => {
                                const nextRules = extractExitRules(config).map(
                                  (nextRule, ruleIndex) =>
                                    ruleIndex === index
                                      ? {
                                          ...nextRule,
                                          priority: integerFromInput(event.target.value)
                                        }
                                      : nextRule
                                );
                                config.exits =
                                  nextRules as unknown as StrategyConfigWithRiskPolicy['exits'];
                              })
                            }
                          />
                          <Input
                            aria-label={`Min hold bars ${index + 1}`}
                            inputMode="numeric"
                            value={asNumberInput(rule.minHoldBars)}
                            onChange={(event) =>
                              updateConfig((config) => {
                                const nextRules = extractExitRules(config).map(
                                  (nextRule, ruleIndex) =>
                                    ruleIndex === index
                                      ? {
                                          ...nextRule,
                                          minHoldBars: integerFromInput(event.target.value)
                                        }
                                      : nextRule
                                );
                                config.exits =
                                  nextRules as unknown as StrategyConfigWithRiskPolicy['exits'];
                              })
                            }
                          />
                        </div>
                      ))
                    ) : (
                      <StatePanel
                        tone="empty"
                        title="No Exit Rules"
                        message={
                          exitRuleSetConfig
                            ? 'The pinned exit set has no inline rules.'
                            : 'No exit rule snapshot is loaded.'
                        }
                      />
                    )}
                  </div>
                </div>
              </section>
            </div>

            <aside className="space-y-6">
              <section className="mcm-panel p-5">
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                  Validation
                </p>
                <h2 className="mt-1 text-xl">Run readiness</h2>
                <div className="mt-4 space-y-2">
                  {draftValidation.valid ? (
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-sm text-emerald-900">
                      Client-side checks passed.
                    </div>
                  ) : (
                    draftValidation.errors.map((error) => (
                      <div
                        key={error}
                        className="flex gap-2 rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    ))
                  )}
                </div>
                {validationMutation.data ? (
                  <div className="mt-4 rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 text-sm">
                    <div className="font-semibold">
                      Backend verdict {validationMutation.data.verdict}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {validationMutation.data.blockedReasons.length
                        ? validationMutation.data.blockedReasons.join(' ')
                        : validationMutation.data.warnings.join(' ') || 'No backend blockers.'}
                    </div>
                  </div>
                ) : null}
              </section>

              <section className="mcm-panel p-5">
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                  Configuration Snapshot
                </p>
                <h2 className="mt-1 text-xl">Advanced JSON</h2>
                <div className="mt-4 grid gap-2">
                  <Textarea
                    className="min-h-[560px] font-mono text-xs"
                    value={strategyJson}
                    onChange={(event) => {
                      setStrategyJson(event.target.value);
                      setStrategyJsonDirty(true);
                    }}
                  />
                  {strategyJsonError ? (
                    <p className="text-xs text-destructive">{strategyJsonError}</p>
                  ) : null}
                  <Button type="button" variant="outline" onClick={applyStrategyJson}>
                    Apply Strategy JSON
                  </Button>
                </div>
              </section>
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="history">
          <div className="grid gap-3 2xl:grid-cols-[320px_minmax(0,1fr)]">
            <BacktestRunRail
              runs={filteredRuns}
              selectedRunId={selectedRunId}
              filters={filters}
              loading={runList.loading}
              error={runList.error}
              onFiltersChange={setFilters}
              onSelectRun={selectRun}
              onRefresh={() => runList.refresh()}
            />
            <section className="mcm-panel min-h-0 overflow-hidden xl:max-h-[calc(100vh_-_11rem)]">
              {detailTabs}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="live">
          <div className="grid gap-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="mcm-panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                    Live Backtest
                  </p>
                  <h2 className="text-xl">
                    {liveRun ? compactRunLabel(liveRun) : 'No active run'}
                  </h2>
                </div>
                {liveRun ? (
                  <Badge variant={statusBadgeVariant(liveRun.status)}>{liveRun.status}</Badge>
                ) : null}
              </div>

              <div className="mt-4 space-y-3">
                <Progress value={liveProgress} />
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3">
                    <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Strategy
                    </div>
                    <div className="mt-1 text-sm font-semibold">
                      {liveRun ? compactStrategyLabel(liveRun) : draft.strategyName || 'n/a'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3">
                    <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Transport
                    </div>
                    <div className="mt-1 text-sm font-semibold">{streamState}</div>
                  </div>
                  <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3">
                    <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Selected Run
                    </div>
                    <div className="mt-1 truncate text-sm font-semibold">
                      {selectedRunId || activeRunId || 'n/a'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-mcm-walnut/15 bg-mcm-cream/55 p-3 text-sm text-muted-foreground">
                  Existing SSE publishes accepted, status, heartbeat, completed, and failed events.
                  Published metrics, trades, positions, and replay are loaded after completion.
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() => runMutation.mutate()}
                    disabled={runActionDisabled}
                  >
                    <Play className="h-4 w-4" />
                    {runMutation.isPending ? 'Submitting...' : 'Start New Backtest'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => validationMutation.mutate()}
                    disabled={!draftValidation.valid || validationMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Validate Draft
                  </Button>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-3 flex items-center gap-2">
                  <TerminalSquare className="h-4 w-4 text-mcm-teal" />
                  <h3 className="font-semibold">Run event stream</h3>
                </div>
                <div className="max-h-[420px] space-y-2 overflow-auto pr-1">
                  {liveEvents.length ? (
                    liveEvents.map((event) => (
                      <div
                        key={event.id}
                        className="rounded-xl border border-mcm-walnut/15 bg-mcm-paper/70 p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge
                            variant={
                              event.event === 'failed' || event.event === 'stream-error'
                                ? 'destructive'
                                : event.event === 'completed'
                                  ? 'default'
                                  : 'secondary'
                            }
                          >
                            {event.event}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {new Date(event.receivedAt).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="mt-2">{event.message}</div>
                      </div>
                    ))
                  ) : (
                    <StatePanel
                      tone="empty"
                      title="No Stream Events"
                      message="Start a run to receive status and heartbeat events."
                    />
                  )}
                </div>
              </div>
            </section>

            <section className="mcm-panel min-h-0 overflow-hidden xl:max-h-[calc(100vh_-_11rem)]">
              {selectedRunId ? (
                detailTabs
              ) : (
                <div className="p-4">
                  <StatePanel
                    tone="empty"
                    title="No Published Run"
                    message="Completed run results appear here once the backend publishes them."
                  />
                </div>
              )}
            </section>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default BacktestWorkspacePage;
