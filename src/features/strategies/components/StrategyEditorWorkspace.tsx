import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyPlus, ExternalLink, Play, RefreshCw, Save, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { PageLoader } from '@/app/components/common/PageLoader';
import { FieldLabel, HelpTooltip, InlineFieldHelp } from '@/app/components/common/FieldHelp';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/app/components/ui/alert-dialog';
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
import { Switch } from '@/app/components/ui/switch';
import { Textarea } from '@/app/components/ui/textarea';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { regimeApi } from '@/services/regimeApi';
import { rankingApi } from '@/services/rankingApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyApi } from '@/services/strategyApi';
import type {
  GeneratedStrategyProvenance,
  GeneratedStrategySaveResponse
} from '@/services/strategyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import { strategyKeys } from '@/services/queryKeyFactories';
import { universeApi } from '@/services/universeApi';
import { RegimePlaybookTable } from '@/features/strategies/components/RegimePlaybookTable';
import type { RegimeModelSummary } from '@/types/regime';
import type {
  ExitRuleSetSummary,
  RankingSchemaSummary,
  RebalancePolicySummary,
  RiskPolicyConfigSummary,
  StrategyDetail,
  StrategyComponentRefs,
  StrategyRiskProfileSummary,
  StrategySummary,
  UniverseConfigSummary
} from '@/types/strategy';
import {
  buildEmptyStrategy,
  buildStrategyDraft,
  normalizeStrategyComponentRefs,
  normalizeStrategyDetail,
  type StrategyEditorMode
} from '@/features/strategies/lib/strategyDraft';
import { summarizeBlockedRegimes } from '@/features/configurations/lib/regimeGate';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

interface StrategyEditorWorkspaceProps {
  generatedDraft?: {
    strategy: StrategyDetail;
    provenance: Parameters<typeof strategyApi.saveGeneratedStrategy>[0]['provenance'];
  } | null;
  mode: StrategyEditorMode;
  sourceStrategyName?: string | null;
  strategy?: StrategyDetail | null;
  isHydrating: boolean;
  errorMessage: string;
  onCancel: () => void;
  onSaved: (strategy: StrategyDetail) => void;
  onGeneratedSaved?: (response: GeneratedStrategySaveResponse, strategy: StrategyDetail) => void;
  onGeneratedStrategySaved?: (
    strategy: StrategyDetail,
    response: Awaited<ReturnType<typeof strategyApi.saveGeneratedStrategy>>
  ) => void;
}

type ConfigSummary =
  | UniverseConfigSummary
  | RankingSchemaSummary
  | RebalancePolicySummary
  | RegimeModelSummary
  | RiskPolicyConfigSummary
  | ExitRuleSetSummary;

const NO_SELECTION = '__none__';

const STRATEGY_FIELD_HELP = {
  strategyName:
    'Stable strategy identifier saved in Postgres and used by backtests, analytics, and strategy library lookups. Existing strategy names stay read-only to preserve references.',
  strategyType:
    'Classifies whether this strategy is fully assembled from reusable configuration pins or backed by custom code. Configured strategies resolve library snapshots on save.',
  deskNote:
    'Desk-facing rationale for the strategy objective, market fit, and caveats. This note travels with the saved strategy revision for review.',
  riskProfile:
    'Reusable position policy pinned to this strategy. It controls target size, max size, allowed asset classes, and volatility gating.',
  rebalanceFrequency:
    'Strategy-local rebalance frequency retained on the strategy revision. It shapes run cadence when a reusable rebalance policy does not override the execution schedule.',
  topN: 'Number of highest-ranked names selected after universe and ranking filters. Lower values increase concentration and turnover sensitivity; higher values dilute signal strength.',
  lookbackBars:
    'Number of bars used for strategy-local lookback calculations. The unit is bars, not calendar days, so bar size changes alter the effective history window.',
  holdingBars:
    'Target holding period measured in bars. It influences turnover, exit timing, and backtest comparability across bar sizes.',
  costModel:
    'Identifier for the transaction-cost model applied to backtests or runtime analytics. Use stable names so results remain reproducible.',
  longOnly:
    'Limits the strategy to long exposure. Turning this off permits long/short behavior when risk, account, and borrow controls also allow it.'
} as const;

const COMPONENT_PIN_HELP: Record<string, string> = {
  universe:
    'Saved universe definition that determines eligible symbols before ranking. Pinning a version keeps later universe edits from changing this strategy silently.',
  ranking:
    'Saved ranking schema used to score and order the eligible universe. Pinning a version preserves signal composition for this strategy revision.',
  'regime-source':
    'Shared regime model source used to evaluate blocked-regime gates across ranking, rebalance, risk, and exit components.',
  'rebalance-policy':
    'Saved cadence and execution policy for scheduled rebalances. It controls timing, drift, turnover, cash buffer, and removed-position behavior when pinned.',
  'risk-policy':
    'Saved NAV circuit-breaker and trading-permission policy resolved into the strategy snapshot.',
  'exit-rules':
    'Saved ordered exit-rule set. It defines stop, time, rank-decay, and conflict-handling behavior for this strategy.'
};

const SECTION_IDS = ['metadata', 'assembly', 'execution'] as const;
const SECTION_LABELS: Record<(typeof SECTION_IDS)[number], string> = {
  metadata: 'Desk Identity',
  assembly: 'Pinned Assembly',
  execution: 'Execution Shape'
};

interface GeneratedStrategyReviewForm {
  generationRequestId: string;
  model: string;
  generatedAt: string;
  promptFingerprint: string;
  outputFingerprint: string;
  promptSummary: string;
  sourceContext: string;
  assumptions: string;
  warnings: string;
  unresolvedRequirements: string;
}

const EMPTY_GENERATED_REVIEW_FORM: GeneratedStrategyReviewForm = {
  generationRequestId: '',
  model: '',
  generatedAt: '',
  promptFingerprint: '',
  outputFingerprint: '',
  promptSummary: '',
  sourceContext: '',
  assumptions: '',
  warnings: '',
  unresolvedRequirements: ''
};

function parseReviewList(value: string, label: string): string[] {
  const items = value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  if (items.length > 50) {
    throw new Error(`${label} must contain 50 entries or fewer.`);
  }
  const tooLong = items.find((item) => item.length > 1000);
  if (tooLong) {
    throw new Error(`${label} entries must be 1000 characters or less.`);
  }
  return items;
}

function requireReviewText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} is required.`);
  }
  return trimmed;
}

function parseGeneratedAt(value: string): string {
  const trimmed = requireReviewText(value, 'Generated at');
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Generated at must be a valid timestamp.');
  }
  return parsed.toISOString();
}

function buildGeneratedProvenance(form: GeneratedStrategyReviewForm): GeneratedStrategyProvenance {
  const promptFingerprint = requireReviewText(form.promptFingerprint, 'Prompt fingerprint');
  const outputFingerprint = requireReviewText(form.outputFingerprint, 'Output fingerprint');
  if (promptFingerprint.length < 16) {
    throw new Error('Prompt fingerprint must be at least 16 characters.');
  }
  if (outputFingerprint.length < 16) {
    throw new Error('Output fingerprint must be at least 16 characters.');
  }

  return {
    generationRequestId: requireReviewText(form.generationRequestId, 'Generation request id'),
    promptFingerprint,
    promptSummary: requireReviewText(form.promptSummary, 'Redacted prompt summary'),
    sourceContext: parseReviewList(form.sourceContext, 'Source context'),
    model: requireReviewText(form.model, 'Model'),
    generatedAt: parseGeneratedAt(form.generatedAt),
    outputFingerprint,
    assumptions: parseReviewList(form.assumptions, 'Assumptions'),
    warnings: parseReviewList(form.warnings, 'Warnings'),
    unresolvedRequirements: parseReviewList(form.unresolvedRequirements, 'Unresolved requirements')
  };
}

const PROGRAMMATIC_FORM_FIELDS = [
  'type',
  'config.componentRefs',
  'config.regimeGates',
  'config.universeConfigName',
  'config.universeConfigVersion',
  'config.rankingSchemaName',
  'config.rankingSchemaVersion',
  'config.regimeSource',
  'config.riskPolicyName',
  'config.riskPolicyVersion',
  'config.riskProfileName',
  'config.riskProfileVersion',
  'config.positionPolicy',
  'config.exitRuleSetName',
  'config.exitRuleSetVersion',
  'config.rebalance',
  'config.rebalancePolicy',
  'config.longOnly',
  'config.riskPolicy',
  'config.strategyRiskPolicy',
  'config.exits'
] as const satisfies readonly FieldPath<StrategyDetail>[];

function getEditorTitle(mode: StrategyEditorMode): string {
  if (mode === 'create') {
    return 'New Strategy';
  }
  if (mode === 'duplicate') {
    return 'Duplicate Strategy';
  }
  return 'Edit Strategy';
}

function getEditorDescription(
  mode: StrategyEditorMode,
  sourceStrategyName?: string | null
): string {
  if (mode === 'create') {
    return 'Author a new strategy record by pinning reusable configuration revisions.';
  }
  if (mode === 'duplicate') {
    return `Seed a new strategy from ${sourceStrategyName || 'the selected record'} while requiring a new name before save.`;
  }
  return `Repin ${sourceStrategyName || 'the selected strategy'} to exact configuration revisions. Saving creates a new strategy revision.`;
}

function getLatestVersion(items: ConfigSummary[] | undefined, name?: string | null): number | null {
  if (!name) {
    return null;
  }
  return items?.find((item) => item.name === name)?.version ?? null;
}

function formatVersion(version?: number | null): string {
  return typeof version === 'number' && Number.isFinite(version) ? `v${version}` : 'Unpinned';
}

function describeRiskProfile(profile?: StrategyRiskProfileSummary): string {
  if (!profile) {
    return 'No position policy selected.';
  }
  const preset = profile.presetClass.replaceAll('_', ' ');
  const usage =
    typeof profile.usageCount === 'number' ? `${profile.usageCount} strategies` : 'usage unknown';
  return `${preset} position policy, ${formatVersion(profile.version)}, ${usage}. ${summarizeBlockedRegimes(profile.regimeGate)}`;
}

function getPinnedRef(
  refs: StrategyComponentRefs | null | undefined,
  key: keyof StrategyComponentRefs
) {
  return refs?.[key] || null;
}

function VersionPinSelector({
  label,
  tab,
  href,
  items,
  selectedName,
  selectedVersion,
  isLoading,
  error,
  onNameChange,
  onVersionChange,
  onRepinLatest
}: {
  label: string;
  tab: string;
  href?: string;
  items: ConfigSummary[];
  selectedName?: string | null;
  selectedVersion?: number | null;
  isLoading: boolean;
  error: unknown;
  onNameChange: (name: string | undefined) => void;
  onVersionChange: (version: number | undefined) => void;
  onRepinLatest: () => void;
}) {
  const latestVersion = getLatestVersion(items, selectedName);
  const stale = Boolean(
    selectedName && selectedVersion && latestVersion && selectedVersion < latestVersion
  );
  const errorMessage = formatSystemStatusText(error);
  const controlId = `strategy-pin-${tab}`;
  const [hasUserOpenedSelect, setHasUserOpenedSelect] = useState(false);
  const selectedItemAvailable = Boolean(
    selectedName && items.some((item) => item.name === selectedName)
  );

  return (
    <div className="rounded-[1.4rem] border border-mcm-walnut/25 bg-mcm-cream/65 p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display text-base text-foreground">{label}</h4>
            <HelpTooltip label={label}>
              {COMPONENT_PIN_HELP[tab] || COMPONENT_PIN_HELP.ranking}
            </HelpTooltip>
            <Badge variant={selectedName ? 'secondary' : 'outline'}>
              {selectedName ? formatVersion(selectedVersion) : 'No pin'}
            </Badge>
            {stale ? <Badge variant="destructive">Stale</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Latest available revision: {latestVersion ? `v${latestVersion}` : 'not available'}.
          </p>
        </div>
        <Button asChild type="button" variant="ghost" size="sm">
          <Link
            to={href || `/strategy-configurations?tab=${tab}`}
            aria-label={`Open ${label} library`}
          >
            <ExternalLink className="h-4 w-4" />
            Open Library
          </Link>
        </Button>
      </div>

      {errorMessage ? (
        <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {errorMessage}
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_140px_auto] md:items-end">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor={`${controlId}-name`}
            label={`${label} Name`}
            tooltip={`${COMPONENT_PIN_HELP[tab] || COMPONENT_PIN_HELP.ranking} This field selects the reusable configuration object to pin.`}
          />
          <Select
            value={selectedName || NO_SELECTION}
            disabled={isLoading || Boolean(errorMessage)}
            onOpenChange={(open) => {
              if (open) {
                setHasUserOpenedSelect(true);
              }
            }}
            onValueChange={(value) => {
              const isEmptySelection = value === NO_SELECTION || value === '';
              if (isEmptySelection && selectedName && !hasUserOpenedSelect) {
                return;
              }
              onNameChange(isEmptySelection ? undefined : value);
            }}
          >
            <SelectTrigger id={`${controlId}-name`} aria-label={`${label} name`}>
              <SelectValue
                placeholder={isLoading ? 'Loading configs...' : `Select ${label.toLowerCase()}`}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_SELECTION}>No {label.toLowerCase()}</SelectItem>
              {selectedName && !selectedItemAvailable ? (
                <SelectItem value={selectedName}>
                  {selectedName} {selectedVersion ? `v${selectedVersion}` : ''}
                </SelectItem>
              ) : null}
              {items.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.name} v{item.version}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <FieldLabel
            htmlFor={`${controlId}-version`}
            label={`${label} Version`}
            tooltip="Exact saved revision pinned to the strategy. Pinning a version preserves reproducibility and prevents later library edits from silently changing this strategy."
          />
          <Input
            id={`${controlId}-version`}
            type="number"
            min={1}
            value={selectedVersion ?? ''}
            disabled={!selectedName}
            aria-label={`${label} version`}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              onVersionChange(Number.isFinite(parsed) && parsed > 0 ? parsed : undefined);
            }}
          />
        </div>

        <Button
          type="button"
          variant={stale ? 'secondary' : 'outline'}
          disabled={!selectedName || !latestVersion || selectedVersion === latestVersion}
          aria-label={`Repin ${label} to latest available revision`}
          onClick={onRepinLatest}
        >
          <RefreshCw className="h-4 w-4" />
          Repin Latest
        </Button>
      </div>
    </div>
  );
}

export function StrategyEditorWorkspace({
  mode,
  sourceStrategyName,
  strategy,
  generatedDraft,
  isHydrating,
  errorMessage,
  onCancel,
  onSaved,
  onGeneratedSaved,
  onGeneratedStrategySaved
}: StrategyEditorWorkspaceProps) {
  const queryClient = useQueryClient();
  const [isDiscardDialogOpen, setIsDiscardDialogOpen] = useState(false);
  const [loadedDraft, setLoadedDraft] = useState<StrategyDetail>(() => buildEmptyStrategy());
  const [hasUserOpenedTypeSelect, setHasUserOpenedTypeSelect] = useState(false);
  const [hasUserOpenedRebalanceSelect, setHasUserOpenedRebalanceSelect] = useState(false);
  const [saveAsGenerated, setSaveAsGenerated] = useState(false);
  const [generatedReview, setGeneratedReview] = useState<GeneratedStrategyReviewForm>(
    EMPTY_GENERATED_REVIEW_FORM
  );
  const baselineRef = useRef<StrategyDetail>(buildEmptyStrategy());

  const rankingSchemasQuery = useQuery({
    queryKey: ['ranking-schemas'],
    queryFn: ({ signal }) => rankingApi.listRankingSchemas(signal)
  });
  const universeConfigsQuery = useQuery({
    queryKey: ['universe-configs'],
    queryFn: ({ signal }) => universeApi.listUniverseConfigs(signal)
  });
  const regimeModelsQuery = useQuery({
    queryKey: ['regime-models'],
    queryFn: () => regimeApi.listModels()
  });
  const riskPoliciesQuery = useQuery({
    queryKey: ['risk-policies'],
    queryFn: ({ signal }) => riskPolicyApi.listRiskPolicies(signal)
  });
  const riskProfilesQuery = useQuery({
    queryKey: ['strategy-risk-profiles'],
    queryFn: ({ signal }) => strategyRiskProfileApi.listStrategyRiskProfiles(signal)
  });
  const rebalancePoliciesQuery = useQuery({
    queryKey: ['rebalance-policies'],
    queryFn: ({ signal }) => rebalancePolicyApi.listRebalancePolicies(signal)
  });
  const exitRuleSetsQuery = useQuery({
    queryKey: ['exit-rule-sets'],
    queryFn: ({ signal }) => exitRuleSetApi.listExitRuleSets(signal)
  });

  const {
    control,
    formState: { errors, isDirty },
    getValues,
    handleSubmit,
    register,
    reset,
    setValue
  } = useForm<StrategyDetail>({
    defaultValues: buildEmptyStrategy()
  });

  useEffect(() => {
    PROGRAMMATIC_FORM_FIELDS.forEach((field) => register(field));
  }, [register]);

  useEffect(() => {
    const effectiveStrategy = generatedDraft?.strategy ?? strategy;

    if (mode !== 'create' && !effectiveStrategy) {
      return;
    }
    const nextDraft = buildStrategyDraft(mode, effectiveStrategy);
    baselineRef.current = nextDraft;
    setLoadedDraft(nextDraft);
    reset(nextDraft);
  }, [generatedDraft, mode, reset, strategy]);

  useEffect(() => {
    if (mode === 'edit') {
      setSaveAsGenerated(false);
      setGeneratedReview(EMPTY_GENERATED_REVIEW_FORM);
    }
  }, [mode]);

  const updateGeneratedReview = (updates: Partial<GeneratedStrategyReviewForm>) => {
    setGeneratedReview((current) => ({ ...current, ...updates }));
  };

  const saveMutation = useMutation({
    mutationFn: async (payload: StrategyDetail) => {
      if (!generatedDraft) {
        await strategyApi.saveStrategy(payload);
        return { strategy: payload };
      }

      const response = await strategyApi.saveGeneratedStrategy({
        name: payload.name,
        description: payload.description || '',
        config: payload.config,
        provenance: generatedDraft.provenance
      });

      return { response, strategy: payload };
    },
    onSuccess: async (result) => {
      const savedStrategy = result.strategy;
      const normalizedSavedStrategy = normalizeStrategyDetail(savedStrategy);
      queryClient.setQueryData(strategyKeys.detail(savedStrategy.name), normalizedSavedStrategy);
      queryClient.setQueryData<StrategySummary[]>(strategyKeys.all(), (current) =>
        current?.map((strategy) =>
          strategy.name === savedStrategy.name
            ? {
                ...strategy,
                description: normalizedSavedStrategy.description,
                type: normalizedSavedStrategy.type,
                updated_at: normalizedSavedStrategy.updated_at
              }
            : strategy
        )
      );
      void queryClient.invalidateQueries({ queryKey: strategyKeys.all(), exact: true });
      toast.success(`Strategy ${mode === 'edit' ? 'updated' : 'saved'} in Postgres`);
      baselineRef.current = normalizedSavedStrategy;
      setLoadedDraft(normalizedSavedStrategy);
      reset(normalizedSavedStrategy);
      if ('response' in result && result.response) {
        onGeneratedStrategySaved?.(normalizedSavedStrategy, result.response);
      } else {
        onSaved(normalizedSavedStrategy);
      }
    },
    onError: (error) => {
      toast.error(`Failed to save strategy: ${formatSystemStatusText(error)}`);
    }
  });

  const generatedSaveMutation = useMutation({
    mutationFn: ({
      strategy: generatedStrategy,
      provenance
    }: {
      strategy: StrategyDetail;
      provenance: GeneratedStrategyProvenance;
    }) =>
      strategyApi.saveGeneratedStrategy({
        name: generatedStrategy.name,
        description: generatedStrategy.description || '',
        config: generatedStrategy.config,
        provenance
      }),
    onSuccess: async (response, { strategy: savedStrategy }) => {
      const normalizedSavedStrategy = normalizeStrategyDetail(savedStrategy);
      queryClient.setQueryData(strategyKeys.detail(response.strategyName), normalizedSavedStrategy);
      queryClient.setQueryData<StrategySummary[]>(strategyKeys.all(), (current) => {
        const summary = {
          name: response.strategyName,
          description: normalizedSavedStrategy.description,
          type: normalizedSavedStrategy.type,
          updated_at: normalizedSavedStrategy.updated_at
        };
        if (!current) {
          return [summary];
        }
        const existing = current.some((strategy) => strategy.name === response.strategyName);
        return existing
          ? current.map((strategy) =>
              strategy.name === response.strategyName ? { ...strategy, ...summary } : strategy
            )
          : [summary, ...current];
      });
      void queryClient.invalidateQueries({ queryKey: strategyKeys.all(), exact: true });
      toast.success('Generated strategy saved with provenance');
      baselineRef.current = normalizedSavedStrategy;
      setLoadedDraft(normalizedSavedStrategy);
      reset(normalizedSavedStrategy);
      onGeneratedSaved?.(response, normalizedSavedStrategy);
      onSaved(normalizedSavedStrategy);
    },
    onError: (error) => {
      toast.error(`Failed to save generated strategy: ${formatSystemStatusText(error)}`);
    }
  });

  const watchedDraft = useWatch({ control }) as StrategyDetail;
  const watchedConfig = loadedDraft.config;
  const watchedType = loadedDraft.type;
  const watchedRebalance = watchedConfig.rebalance;
  const watchedComponentRefs = watchedConfig.componentRefs;
  const watchedRegimeGates = watchedConfig.regimeGates || {};
  const watchedLongOnly = watchedConfig.longOnly;
  const draftName = watchedDraft.name ?? loadedDraft.name;

  const updateLoadedConfig = (updates: Partial<StrategyDetail['config']>) => {
    setLoadedDraft((current) => ({
      ...current,
      config: {
        ...current.config,
        ...updates
      }
    }));
  };

  const watchedUniverseRef = getPinnedRef(watchedComponentRefs, 'universe');
  const watchedRankingRef = getPinnedRef(watchedComponentRefs, 'ranking');
  const watchedRebalanceRef = getPinnedRef(watchedComponentRefs, 'rebalance');
  const watchedRiskRef = getPinnedRef(watchedComponentRefs, 'riskPolicy');
  const watchedExitRef = getPinnedRef(watchedComponentRefs, 'exitPolicy');
  const watchedUniverseName = watchedUniverseRef?.name ?? watchedConfig.universeConfigName;
  const watchedUniverseVersion = watchedUniverseRef?.version ?? watchedConfig.universeConfigVersion;
  const watchedRankingName = watchedRankingRef?.name ?? watchedConfig.rankingSchemaName;
  const watchedRankingVersion = watchedRankingRef?.version ?? watchedConfig.rankingSchemaVersion;
  const watchedRebalanceName = watchedRebalanceRef?.name ?? null;
  const watchedRebalanceVersion = watchedRebalanceRef?.version ?? null;
  const watchedRegimeSource = watchedConfig.regimeSource;
  const watchedRegimeName = watchedRegimeSource?.modelName ?? null;
  const watchedRegimeVersion = watchedRegimeSource?.modelVersion ?? null;
  const watchedRiskName = watchedRiskRef?.name ?? watchedConfig.riskPolicyName;
  const watchedRiskVersion = watchedRiskRef?.version ?? watchedConfig.riskPolicyVersion;
  const watchedRiskProfileName = watchedConfig.riskProfileName;
  const watchedExitName = watchedExitRef?.name ?? watchedConfig.exitRuleSetName;
  const watchedExitVersion = watchedExitRef?.version ?? watchedConfig.exitRuleSetVersion;
  const selectedRiskProfile = riskProfilesQuery.data?.find(
    (profile) => profile.name === watchedRiskProfileName
  );

  const isGeneratedReview = Boolean(generatedDraft);
  const editorTitle = isGeneratedReview ? 'Review Generated Strategy' : getEditorTitle(mode);
  const editorDescription = isGeneratedReview
    ? 'Review the generated draft, adjust pinned configuration, and save it before any backtest can be started.'
    : getEditorDescription(mode, sourceStrategyName);

  const headerBadge = useMemo(() => {
    if (generatedDraft) {
      return 'Generated draft';
    }
    if (mode === 'create') {
      return 'Blank draft';
    }
    if (mode === 'duplicate') {
      return 'Duplicate as new';
    }
    return 'Saved record';
  }, [generatedDraft, mode]);

  const setComponentRef = (
    key: keyof StrategyComponentRefs,
    name: string | undefined,
    version: number | null | undefined
  ) => {
    const currentRefs = getValues('config.componentRefs') || {};
    const nextRefs = {
      ...currentRefs,
      [key]: name && version ? { name, version } : undefined
    };
    setValue('config.componentRefs', nextRefs, { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({ componentRefs: nextRefs });
  };

  const setUniversePin = (name: string | undefined) => {
    const version = getLatestVersion(universeConfigsQuery.data, name);
    setComponentRef('universe', name, version);
    setValue('config.universeConfigName', name, { shouldDirty: true, shouldTouch: true });
    setValue('config.universeConfigVersion', version ?? undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    updateLoadedConfig({
      universeConfigName: name,
      universeConfigVersion: version ?? undefined
    });
  };

  const setRankingPin = (name: string | undefined) => {
    const version = getLatestVersion(rankingSchemasQuery.data, name);
    setComponentRef('ranking', name, version);
    setValue('config.rankingSchemaName', name, { shouldDirty: true, shouldTouch: true });
    setValue('config.rankingSchemaVersion', version ?? undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    updateLoadedConfig({
      rankingSchemaName: name,
      rankingSchemaVersion: version ?? undefined
    });
  };

  const setRegimeSource = (name: string | undefined) => {
    const version = getLatestVersion(regimeModelsQuery.data?.models, name);
    setValue(
      'config.regimeSource',
      name
        ? {
            modelName: name,
            modelVersion: version ?? undefined
          }
        : undefined,
      { shouldDirty: true, shouldTouch: true }
    );
    setValue('config.regimePolicyConfigName', undefined, { shouldDirty: true, shouldTouch: true });
    setValue('config.regimePolicyConfigVersion', undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    setValue('config.regimePolicy', undefined, { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({
      regimeSource: name
        ? {
            modelName: name,
            modelVersion: version ?? undefined
          }
        : undefined,
      regimePolicyConfigName: undefined,
      regimePolicyConfigVersion: undefined,
      regimePolicy: undefined
    });
  };

  const setRiskPin = (name: string | undefined) => {
    const version = getLatestVersion(riskPoliciesQuery.data, name);
    setComponentRef('riskPolicy', name, version);
    setValue('config.riskPolicyName', name, { shouldDirty: true, shouldTouch: true });
    setValue('config.riskPolicyVersion', version ?? undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    setValue('config.riskPolicy', undefined, { shouldDirty: true, shouldTouch: true });
    setValue('config.strategyRiskPolicy', undefined, { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({
      riskPolicyName: name,
      riskPolicyVersion: version ?? undefined,
      riskPolicy: undefined,
      strategyRiskPolicy: undefined
    });
  };

  const setRiskProfilePin = (name: string | undefined) => {
    const version = riskProfilesQuery.data?.find((profile) => profile.name === name)?.version;
    setValue('config.riskProfileName', name, { shouldDirty: true, shouldTouch: true });
    setValue('config.riskProfileVersion', version ?? undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    setValue('config.positionPolicy', undefined, { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({
      riskProfileName: name,
      riskProfileVersion: version ?? undefined,
      positionPolicy: undefined
    });
  };

  const setExitPin = (name: string | undefined) => {
    const version = getLatestVersion(exitRuleSetsQuery.data, name);
    setComponentRef('exitPolicy', name, version);
    setValue('config.exitRuleSetName', name, { shouldDirty: true, shouldTouch: true });
    setValue('config.exitRuleSetVersion', version ?? undefined, {
      shouldDirty: true,
      shouldTouch: true
    });
    setValue('config.exits', [], { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({
      exitRuleSetName: name,
      exitRuleSetVersion: version ?? undefined,
      exits: []
    });
  };

  const setRebalancePin = (name: string | undefined) => {
    const version = getLatestVersion(rebalancePoliciesQuery.data, name);
    setComponentRef('rebalance', name, version);
    setValue('config.rebalancePolicy', undefined, { shouldDirty: true, shouldTouch: true });
    updateLoadedConfig({ rebalancePolicy: undefined });
  };

  const onSubmit = (data: StrategyDetail) => {
    const normalizedStrategy = {
      ...data,
      config: normalizeStrategyComponentRefs(data.config)
    };

    if (saveAsGenerated) {
      try {
        generatedSaveMutation.mutate({
          strategy: normalizedStrategy,
          provenance: buildGeneratedProvenance(generatedReview)
        });
      } catch (error) {
        toast.error(formatSystemStatusText(error));
      }
      return;
    }

    saveMutation.mutate(normalizedStrategy);
  };
  const saveErrorMessage = saveMutation.error ? formatSystemStatusText(saveMutation.error) : '';

  const discardChanges = () => {
    setLoadedDraft(baselineRef.current);
    reset(baselineRef.current);
  };

  const requestCancel = () => {
    if (isDirty) {
      setIsDiscardDialogOpen(true);
      return;
    }
    onCancel();
  };

  const jumpToSection = (sectionId: (typeof SECTION_IDS)[number]) => {
    document.getElementById(sectionId)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const currentConfig = getValues('config');
  const isSaving = saveMutation.isPending || generatedSaveMutation.isPending;
  const saveButtonLabel = isSaving
    ? 'Saving...'
    : isGeneratedReview
      ? 'Save Generated Strategy'
      : saveAsGenerated
        ? 'Save Generated Draft'
        : mode === 'edit'
          ? 'Save Strategy Revision'
          : 'Save New Strategy';

  return (
    <>
      <section className="mcm-panel flex min-h-0 flex-col overflow-hidden">
        <div className="border-b border-border/40 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{headerBadge}</Badge>
                {isDirty ? <Badge variant="outline">Unsaved changes</Badge> : null}
                {mode === 'duplicate' && sourceStrategyName ? (
                  <Badge variant="outline">
                    <CopyPlus className="h-3.5 w-3.5" />
                    From {sourceStrategyName}
                  </Badge>
                ) : null}
              </div>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                  Editor Workspace
                </p>
                <h2 className="font-display text-xl text-foreground">{editorTitle}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{editorDescription}</p>
              </div>
            </div>

            <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/70 px-3 py-2 text-right">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Draft focus
              </div>
              <div className="mt-1 text-sm font-semibold text-foreground">
                {draftName?.trim() || 'Name required'}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {SECTION_IDS.map((sectionId) => (
              <Button
                key={sectionId}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => jumpToSection(sectionId)}
              >
                {SECTION_LABELS[sectionId]}
              </Button>
            ))}
          </div>
        </div>

        {isHydrating ? (
          <PageLoader text="Loading strategy draft..." className="h-80" />
        ) : errorMessage ? (
          <div className="p-5">
            <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              {errorMessage}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col">
            <div className="space-y-6 px-5 py-5">
              {generatedDraft ? (
                <section className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
                        Provenance
                      </p>
                      <h3 className="mt-1 font-display text-lg text-foreground">
                        {generatedDraft.provenance.generationRequestId}
                      </h3>
                    </div>
                    <Badge variant="secondary">{generatedDraft.provenance.model}</Badge>
                  </div>
                  <div className="mt-3 grid gap-3 text-sm text-muted-foreground lg:grid-cols-2">
                    <div className="rounded-xl border border-mcm-walnut/15 bg-background/70 p-3">
                      <div className="font-semibold text-foreground">Prompt summary</div>
                      <p className="mt-1">{generatedDraft.provenance.promptSummary}</p>
                    </div>
                    <div className="rounded-xl border border-mcm-walnut/15 bg-background/70 p-3">
                      <div className="font-semibold text-foreground">Source context</div>
                      <p className="mt-1">{generatedDraft.provenance.sourceContext}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-muted-foreground md:grid-cols-3">
                    <span>Prompt {generatedDraft.provenance.promptFingerprint}</span>
                    <span>Output {generatedDraft.provenance.outputFingerprint}</span>
                    <span>{generatedDraft.provenance.generatedAt}</span>
                  </div>
                  {generatedDraft.provenance.assumptions.length ||
                  generatedDraft.provenance.warnings.length ||
                  generatedDraft.provenance.unresolvedRequirements.length ? (
                    <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
                      <div>
                        <div className="font-semibold text-foreground">Assumptions</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                          {generatedDraft.provenance.assumptions.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">Warnings</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                          {generatedDraft.provenance.warnings.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">Unresolved</div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                          {generatedDraft.provenance.unresolvedRequirements.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : null}

              <section
                id="metadata"
                className="space-y-4 rounded-[1.8rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5"
              >
                <div>
                  <h3 className="font-display text-lg text-foreground">Metadata</h3>
                  <p className="text-sm text-muted-foreground">
                    Desk naming and strategy identity are independent from reusable library
                    revisions.
                  </p>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="name"
                      label="Strategy Name"
                      tooltip={STRATEGY_FIELD_HELP.strategyName}
                    />
                    <Input
                      id="name"
                      readOnly={mode === 'edit'}
                      {...register('name', { required: true })}
                      placeholder="e.g. quality-trend-us"
                    />
                    {errors.name ? (
                      <span className="text-xs text-destructive">Strategy name is required.</span>
                    ) : mode === 'duplicate' ? (
                      <span className="text-xs text-muted-foreground">
                        Duplication requires a new name before save.
                      </span>
                    ) : null}
                  </div>

                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="type"
                      label="Strategy Type"
                      tooltip={STRATEGY_FIELD_HELP.strategyType}
                    />
                    <Select
                      value={watchedType}
                      onOpenChange={(open) => {
                        if (open) {
                          setHasUserOpenedTypeSelect(true);
                        }
                      }}
                      onValueChange={(value) => {
                        if (!value && watchedType && !hasUserOpenedTypeSelect) {
                          return;
                        }
                        setValue('type', value, { shouldDirty: true, shouldTouch: true });
                        setLoadedDraft((current) => ({
                          ...current,
                          type: value as StrategyDetail['type']
                        }));
                      }}
                    >
                      <SelectTrigger id="type">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="configured">Configured</SelectItem>
                        <SelectItem value="code-based">Code Based</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="description"
                    label="Desk Note"
                    tooltip={STRATEGY_FIELD_HELP.deskNote}
                  />
                  <Textarea
                    id="description"
                    {...register('description')}
                    placeholder="Record the objective, market fit, or caveat that matters to the desk."
                  />
                </div>

                <div className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Sparkles className="h-4 w-4 text-mcm-teal" />
                        <h4 className="font-display text-base text-foreground">
                          Generated Draft Review
                        </h4>
                        <Badge variant={saveAsGenerated ? 'secondary' : 'outline'}>
                          {saveAsGenerated ? 'pending_review' : 'optional'}
                        </Badge>
                      </div>
                      <p className="max-w-3xl text-sm text-muted-foreground">
                        Save this draft with redacted generation provenance and route it to
                        backtesting. This records audit metadata only; it does not approve or
                        activate the strategy.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground">Generated</span>
                      <Switch
                        aria-label="Save with generated strategy provenance"
                        checked={saveAsGenerated}
                        disabled={mode === 'edit'}
                        onCheckedChange={(checked) => setSaveAsGenerated(Boolean(checked))}
                      />
                    </div>
                  </div>

                  {mode === 'edit' ? (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Generated provenance is captured when a new or duplicated draft is saved.
                      Existing strategy revisions stay immutable.
                    </p>
                  ) : null}

                  {saveAsGenerated ? (
                    <div className="mt-4 grid gap-4">
                      <div className="grid gap-4 lg:grid-cols-3">
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="generated-request-id"
                            label="Generation Request ID"
                            tooltip="Stable request identifier from the strategy generation workflow."
                          />
                          <Input
                            id="generated-request-id"
                            value={generatedReview.generationRequestId}
                            onChange={(event) =>
                              updateGeneratedReview({
                                generationRequestId: event.target.value
                              })
                            }
                            placeholder="genreq-..."
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="generated-model"
                            label="Model"
                            tooltip="Model or generator identifier used to produce the reviewed draft."
                          />
                          <Input
                            id="generated-model"
                            value={generatedReview.model}
                            onChange={(event) =>
                              updateGeneratedReview({ model: event.target.value })
                            }
                            placeholder="strategy-draft-v1"
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="generated-at"
                            label="Generated At"
                            tooltip="Timestamp for the generated output being reviewed."
                          />
                          <Input
                            id="generated-at"
                            type="datetime-local"
                            value={generatedReview.generatedAt}
                            onChange={(event) =>
                              updateGeneratedReview({ generatedAt: event.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="prompt-fingerprint"
                            label="Prompt Fingerprint"
                            tooltip="Fingerprint of the prompt or prompt bundle. Store a digest, not raw prompt text."
                          />
                          <Input
                            id="prompt-fingerprint"
                            value={generatedReview.promptFingerprint}
                            onChange={(event) =>
                              updateGeneratedReview({
                                promptFingerprint: event.target.value
                              })
                            }
                            placeholder="sha256:..."
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="output-fingerprint"
                            label="Output Fingerprint"
                            tooltip="Fingerprint of the generated strategy output reviewed by the operator."
                          />
                          <Input
                            id="output-fingerprint"
                            value={generatedReview.outputFingerprint}
                            onChange={(event) =>
                              updateGeneratedReview({
                                outputFingerprint: event.target.value
                              })
                            }
                            placeholder="sha256:..."
                          />
                        </div>
                      </div>

                      <div className="grid gap-2">
                        <FieldLabel
                          htmlFor="prompt-summary"
                          label="Redacted Prompt Summary"
                          tooltip="Human-readable prompt summary with secrets and raw sensitive prompt text removed."
                        />
                        <Textarea
                          id="prompt-summary"
                          value={generatedReview.promptSummary}
                          onChange={(event) =>
                            updateGeneratedReview({ promptSummary: event.target.value })
                          }
                          placeholder="Summarize the requested strategy without copying raw prompt text."
                        />
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="source-context"
                            label="Source Context"
                            tooltip="One source context entry per line. Use reviewable identifiers, not secrets."
                          />
                          <Textarea
                            id="source-context"
                            value={generatedReview.sourceContext}
                            onChange={(event) =>
                              updateGeneratedReview({ sourceContext: event.target.value })
                            }
                            placeholder="strategy workspace draft"
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="generated-assumptions"
                            label="Assumptions"
                            tooltip="One generated-draft assumption per line."
                          />
                          <Textarea
                            id="generated-assumptions"
                            value={generatedReview.assumptions}
                            onChange={(event) =>
                              updateGeneratedReview({ assumptions: event.target.value })
                            }
                            placeholder="monthly rebalance"
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="generated-warnings"
                            label="Warnings"
                            tooltip="One unresolved model or validation warning per line."
                          />
                          <Textarea
                            id="generated-warnings"
                            value={generatedReview.warnings}
                            onChange={(event) =>
                              updateGeneratedReview({ warnings: event.target.value })
                            }
                            placeholder="review liquidity filters before backtest"
                          />
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="unresolved-requirements"
                            label="Unresolved Requirements"
                            tooltip="One unresolved review or validation requirement per line."
                          />
                          <Textarea
                            id="unresolved-requirements"
                            value={generatedReview.unresolvedRequirements}
                            onChange={(event) =>
                              updateGeneratedReview({
                                unresolvedRequirements: event.target.value
                              })
                            }
                            placeholder="confirm benchmark"
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              <section
                id="assembly"
                className="space-y-4 rounded-[1.8rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5"
              >
                <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <h3 className="font-display text-lg text-foreground">Pinned Assembly</h3>
                    <p className="text-sm text-muted-foreground">
                      Each selector stores a config name plus exact revision. Repinning and saving
                      creates a new strategy revision.
                    </p>
                  </div>
                  <Badge variant="outline">Control-plane resolved snapshots</Badge>
                </div>

                <div className="grid gap-4 xl:grid-cols-2">
                  <VersionPinSelector
                    label="Universe"
                    tab="universe"
                    items={universeConfigsQuery.data || []}
                    selectedName={watchedUniverseName}
                    selectedVersion={watchedUniverseVersion}
                    isLoading={universeConfigsQuery.isLoading}
                    error={universeConfigsQuery.error}
                    onNameChange={setUniversePin}
                    onVersionChange={(version) => {
                      setComponentRef('universe', watchedUniverseName || undefined, version);
                      setValue('config.universeConfigVersion', version, {
                        shouldDirty: true,
                        shouldTouch: true
                      });
                      updateLoadedConfig({ universeConfigVersion: version });
                    }}
                    onRepinLatest={() => {
                      const version = getLatestVersion(
                        universeConfigsQuery.data,
                        watchedUniverseName
                      );
                      if (version) {
                        setComponentRef('universe', watchedUniverseName || undefined, version);
                        setValue('config.universeConfigVersion', version, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({ universeConfigVersion: version });
                      }
                    }}
                  />

                  <VersionPinSelector
                    label="Ranking"
                    tab="ranking"
                    items={rankingSchemasQuery.data || []}
                    selectedName={watchedRankingName}
                    selectedVersion={watchedRankingVersion}
                    isLoading={rankingSchemasQuery.isLoading}
                    error={rankingSchemasQuery.error}
                    onNameChange={setRankingPin}
                    onVersionChange={(version) => {
                      setComponentRef('ranking', watchedRankingName || undefined, version);
                      setValue('config.rankingSchemaVersion', version, {
                        shouldDirty: true,
                        shouldTouch: true
                      });
                      updateLoadedConfig({ rankingSchemaVersion: version });
                    }}
                    onRepinLatest={() => {
                      const version = getLatestVersion(
                        rankingSchemasQuery.data,
                        watchedRankingName
                      );
                      if (version) {
                        setComponentRef('ranking', watchedRankingName || undefined, version);
                        setValue('config.rankingSchemaVersion', version, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({ rankingSchemaVersion: version });
                      }
                    }}
                  />

                  <VersionPinSelector
                    label="Regime Source"
                    tab="regime-source"
                    href="/strategy-configurations?tab=regime"
                    items={regimeModelsQuery.data?.models || []}
                    selectedName={watchedRegimeName}
                    selectedVersion={watchedRegimeVersion}
                    isLoading={regimeModelsQuery.isLoading}
                    error={regimeModelsQuery.error}
                    onNameChange={setRegimeSource}
                    onVersionChange={(version) => {
                      setValue(
                        'config.regimeSource',
                        watchedRegimeName
                          ? {
                              modelName: watchedRegimeName,
                              modelVersion: version
                            }
                          : undefined,
                        {
                          shouldDirty: true,
                          shouldTouch: true
                        }
                      );
                      updateLoadedConfig({
                        regimeSource: watchedRegimeName
                          ? {
                              modelName: watchedRegimeName,
                              modelVersion: version
                            }
                          : undefined
                      });
                    }}
                    onRepinLatest={() => {
                      const version = getLatestVersion(
                        regimeModelsQuery.data?.models,
                        watchedRegimeName
                      );
                      setValue(
                        'config.regimeSource',
                        watchedRegimeName
                          ? {
                              modelName: watchedRegimeName,
                              modelVersion: version ?? undefined
                            }
                          : undefined,
                        {
                          shouldDirty: true,
                          shouldTouch: true
                        }
                      );
                      updateLoadedConfig({
                        regimeSource: watchedRegimeName
                          ? {
                              modelName: watchedRegimeName,
                              modelVersion: version ?? undefined
                            }
                          : undefined
                      });
                    }}
                  />

                  <div className="xl:col-span-2">
                    <RegimePlaybookTable
                      gates={watchedRegimeGates}
                      onChange={(regimeGates) => {
                        setValue('config.regimeGates', regimeGates, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({ regimeGates });
                      }}
                    />
                  </div>

                  <VersionPinSelector
                    label="Rebalance Policy"
                    tab="rebalance-policy"
                    items={rebalancePoliciesQuery.data || []}
                    selectedName={watchedRebalanceName}
                    selectedVersion={watchedRebalanceVersion}
                    isLoading={rebalancePoliciesQuery.isLoading}
                    error={rebalancePoliciesQuery.error}
                    onNameChange={setRebalancePin}
                    onVersionChange={(version) => {
                      setComponentRef('rebalance', watchedRebalanceName || undefined, version);
                      setValue('config.rebalancePolicy', undefined, {
                        shouldDirty: true,
                        shouldTouch: true
                      });
                    }}
                    onRepinLatest={() => {
                      const version = getLatestVersion(
                        rebalancePoliciesQuery.data,
                        watchedRebalanceName
                      );
                      if (version) {
                        setComponentRef('rebalance', watchedRebalanceName || undefined, version);
                      }
                    }}
                  />

                  <VersionPinSelector
                    label="Risk Policy"
                    tab="risk-policy"
                    items={riskPoliciesQuery.data || []}
                    selectedName={watchedRiskName}
                    selectedVersion={watchedRiskVersion}
                    isLoading={riskPoliciesQuery.isLoading}
                    error={riskPoliciesQuery.error}
                    onNameChange={setRiskPin}
                    onVersionChange={(version) => {
                      setComponentRef('riskPolicy', watchedRiskName || undefined, version);
                      setValue('config.riskPolicyVersion', version, {
                        shouldDirty: true,
                        shouldTouch: true
                      });
                      updateLoadedConfig({ riskPolicyVersion: version });
                    }}
                    onRepinLatest={() => {
                      const version = getLatestVersion(riskPoliciesQuery.data, watchedRiskName);
                      if (version) {
                        setComponentRef('riskPolicy', watchedRiskName || undefined, version);
                        setValue('config.riskPolicyVersion', version, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({ riskPolicyVersion: version });
                      }
                    }}
                  />

                  <div className="space-y-3 rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <FieldLabel
                          htmlFor="risk-profile"
                          label="Position Policy"
                          tooltip={STRATEGY_FIELD_HELP.riskProfile}
                        />
                        <p className="mt-1 text-sm text-muted-foreground">
                          Position sizing, asset scope, and volatility gating.
                        </p>
                      </div>
                      <Button asChild type="button" variant="ghost" size="sm">
                        <Link to="/strategy-configurations?tab=position-policy">
                          <ExternalLink className="h-4 w-4" />
                          Manage
                        </Link>
                      </Button>
                    </div>
                    <Select
                      value={watchedRiskProfileName || NO_SELECTION}
                      disabled={riskProfilesQuery.isLoading || Boolean(riskProfilesQuery.error)}
                      onValueChange={(value) =>
                        setRiskProfilePin(value === NO_SELECTION ? undefined : value)
                      }
                    >
                      <SelectTrigger id="risk-profile">
                        <SelectValue placeholder="Select position policy" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_SELECTION}>No position policy</SelectItem>
                        {(riskProfilesQuery.data || []).map((profile) => (
                          <SelectItem key={profile.name} value={profile.name}>
                            {profile.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {riskProfilesQuery.error
                        ? formatSystemStatusText(riskProfilesQuery.error)
                        : describeRiskProfile(selectedRiskProfile)}
                    </p>
                  </div>

                  <div className="xl:col-span-2">
                    <VersionPinSelector
                      label="Exit Rule Set"
                      tab="exit-rules"
                      items={exitRuleSetsQuery.data || []}
                      selectedName={watchedExitName}
                      selectedVersion={watchedExitVersion}
                      isLoading={exitRuleSetsQuery.isLoading}
                      error={exitRuleSetsQuery.error}
                      onNameChange={setExitPin}
                      onVersionChange={(version) => {
                        setComponentRef('exitPolicy', watchedExitName || undefined, version);
                        setValue('config.exitRuleSetVersion', version, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({ exitRuleSetVersion: version });
                      }}
                      onRepinLatest={() => {
                        const version = getLatestVersion(exitRuleSetsQuery.data, watchedExitName);
                        if (version) {
                          setComponentRef('exitPolicy', watchedExitName || undefined, version);
                          setValue('config.exitRuleSetVersion', version, {
                            shouldDirty: true,
                            shouldTouch: true
                          });
                          updateLoadedConfig({ exitRuleSetVersion: version });
                        }
                      }}
                    />
                  </div>
                </div>
              </section>

              <section
                id="execution"
                className="space-y-4 rounded-[1.8rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5"
              >
                <div>
                  <h3 className="font-display text-lg text-foreground">Execution Shape</h3>
                  <p className="text-sm text-muted-foreground">
                    These strategy-local fields remain on the strategy revision. Library configs
                    carry selection, risk, regime, and exit behavior.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="rebalance"
                      label="Rebalance Frequency"
                      tooltip={STRATEGY_FIELD_HELP.rebalanceFrequency}
                    />
                    <Select
                      value={watchedRebalance}
                      onOpenChange={(open) => {
                        if (open) {
                          setHasUserOpenedRebalanceSelect(true);
                        }
                      }}
                      onValueChange={(value) => {
                        if (!value && watchedRebalance && !hasUserOpenedRebalanceSelect) {
                          return;
                        }
                        setValue('config.rebalance', value, {
                          shouldDirty: true,
                          shouldTouch: true
                        });
                        updateLoadedConfig({
                          rebalance: value as StrategyDetail['config']['rebalance']
                        });
                      }}
                    >
                      <SelectTrigger id="rebalance">
                        <SelectValue placeholder="Select frequency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-2">
                    <FieldLabel htmlFor="top-n" label="Top N" tooltip={STRATEGY_FIELD_HELP.topN} />
                    <Input
                      id="top-n"
                      type="number"
                      min={1}
                      {...register('config.topN', { valueAsNumber: true })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="lookback"
                      label="Lookback Bars"
                      tooltip={STRATEGY_FIELD_HELP.lookbackBars}
                    />
                    <Input
                      id="lookback"
                      type="number"
                      min={1}
                      {...register('config.lookbackWindow', { valueAsNumber: true })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="holding"
                      label="Holding Bars"
                      tooltip={STRATEGY_FIELD_HELP.holdingBars}
                    />
                    <Input
                      id="holding"
                      type="number"
                      min={1}
                      {...register('config.holdingPeriod', { valueAsNumber: true })}
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="cost-model"
                      label="Cost Model"
                      tooltip={STRATEGY_FIELD_HELP.costModel}
                    />
                    <Input id="cost-model" {...register('config.costModel')} />
                  </div>
                  <div className="rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">
                          <InlineFieldHelp
                            label="Long Only"
                            tooltip={STRATEGY_FIELD_HELP.longOnly}
                          />
                        </p>
                        <p className="text-sm text-muted-foreground">Basic execution stance.</p>
                      </div>
                      <Switch
                        aria-label="Toggle long only strategy"
                        checked={Boolean(watchedLongOnly)}
                        onCheckedChange={(checked) => {
                          setValue('config.longOnly', Boolean(checked), {
                            shouldDirty: true,
                            shouldTouch: true
                          });
                          updateLoadedConfig({ longOnly: Boolean(checked) });
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-[1.5rem] border border-border/60 bg-background p-4 text-sm text-muted-foreground">
                  Current resolved snapshot fields: regime source{' '}
                  {currentConfig.regimeSource?.modelName ? 'present' : 'absent'}, risk{' '}
                  {currentConfig.strategyRiskPolicy || currentConfig.riskPolicy
                    ? 'present'
                    : 'absent'}
                  , exits {currentConfig.exits?.length || 0}. The control plane refreshes these from
                  the pinned revisions on save and evaluates blocked-regime gates against the shared
                  regime source.
                </div>
              </section>
            </div>

            <div className="border-t border-border/40 bg-mcm-paper/95 px-5 py-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="text-sm text-muted-foreground">
                    {isDirty
                      ? 'Draft has unsaved changes.'
                      : 'Draft matches the last loaded baseline.'}
                  </div>
                  {saveErrorMessage ? (
                    <div className="mt-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                      {saveErrorMessage}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={requestCancel}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={discardChanges}
                    disabled={!isDirty || isSaving}
                  >
                    Discard Changes
                  </Button>
                  <Button type="submit" disabled={isSaving}>
                    {isGeneratedReview || saveAsGenerated ? (
                      <Play className="h-4 w-4" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {saveButtonLabel}
                  </Button>
                </div>
              </div>
            </div>
          </form>
        )}
      </section>

      <AlertDialog open={isDiscardDialogOpen} onOpenChange={setIsDiscardDialogOpen}>
        <AlertDialogContent className="border-2 border-mcm-walnut bg-mcm-paper">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl text-foreground">
              Discard Draft Changes
            </AlertDialogTitle>
            <AlertDialogDescription>
              Close the editor and abandon unsaved strategy changes. The saved strategy record stays
              unchanged until you explicitly save.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <Button
              type="button"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setIsDiscardDialogOpen(false);
                onCancel();
              }}
            >
              Discard Draft
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
