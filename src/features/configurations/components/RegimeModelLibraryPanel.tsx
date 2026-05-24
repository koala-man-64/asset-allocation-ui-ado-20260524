import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CopyPlus, ExternalLink, Plus, Save, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { CandlestickChart } from '@/app/components/CandlestickChart';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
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
import { Textarea } from '@/app/components/ui/textarea';
import {
  ConfigurationLibraryTable,
  type ConfigurationLibraryTableColumn
} from '@/features/configurations/components/ConfigurationLibraryTable';
import {
  ConfigurationEditorWithContext,
  ConfigurationMetricCard,
  ConfigurationPanelCard,
  ConfigurationStatusStrip,
  ConfigurationWorkbench
} from '@/features/configurations/components/ConfigurationWorkbench';
import {
  buildRegimeSpyPreviewRanges,
  getPreviewRegimeCodes,
  getTrailingPreviewMarketData,
  resolveDefaultPreviewRegimeCode,
  SPY_PREVIEW_BAR_LIMIT,
  SPY_PREVIEW_SYMBOL
} from '@/features/configurations/lib/regimeSpyPreview';
import { REGIME_CODE_OPTIONS, formatRegimeCode } from '@/features/configurations/lib/regimeGate';
import { DataService } from '@/services/DataService';
import { regimeApi } from '@/services/regimeApi';
import { regimeKeys } from '@/services/queryKeyFactories';
import type { MarketData } from '@/types/data';
import type {
  RegimeMetricRule,
  RegimeModelConfig,
  RegimeModelRevision,
  RegimeModelSummary,
  RegimeSignalConfig,
  RegimeSnapshot
} from '@/types/regime';
import type { RegimeCode } from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

type Comparison = RegimeMetricRule['comparison'];
type EditorMode = 'idle' | 'create' | 'revise' | 'duplicate';

interface RegimeModelDraft {
  name: string;
  description: string;
  config: RegimeModelConfig;
}

const DEFAULT_MODEL_NAME = 'default-regime';
const COMPARISON_OPTIONS: Array<{ value: Comparison; label: string }> = [
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'between', label: 'Between' },
  { value: 'bool_true', label: 'True' }
];

function formatVersion(version?: number | null): string {
  return typeof version === 'number' && Number.isFinite(version) ? `v${version}` : 'n/a';
}

function formatTimestamp(value?: string | null): string {
  if (!value) {
    return 'Not activated';
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(parsed);
}

function formatDate(value?: string | null): string {
  if (!value) {
    return 'n/a';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(
      new Date(year, month - 1, day)
    );
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(parsed);
}

function formatNumber(value?: number | null, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'n/a';
  }
  return Number(value)
    .toFixed(digits)
    .replace(/\.?0+$/, '');
}

function buildEmptySignalConfig(regimeCode: RegimeCode): RegimeSignalConfig {
  return {
    displayName: formatRegimeCode(regimeCode),
    requiredMetrics: [],
    rules: []
  };
}

function buildDefaultRegimeConfig(): RegimeModelConfig {
  return {
    activationThreshold: 0.6,
    haltVixThreshold: 32,
    haltVixStreakDays: 2,
    signalConfigs: REGIME_CODE_OPTIONS.reduce<Record<string, RegimeSignalConfig>>(
      (configs, option) => {
        configs[option.value] = buildEmptySignalConfig(option.value);
        return configs;
      },
      {}
    )
  };
}

function cloneConfig(config?: RegimeModelConfig | null): RegimeModelConfig {
  const base = config || buildDefaultRegimeConfig();
  const signalConfigs = REGIME_CODE_OPTIONS.reduce<Record<string, RegimeSignalConfig>>(
    (configs, option) => {
      const existing = base.signalConfigs?.[option.value];
      configs[option.value] = existing
        ? {
            displayName: existing.displayName || formatRegimeCode(option.value),
            requiredMetrics: [...(existing.requiredMetrics || [])],
            rules: (existing.rules || []).map((rule) => ({ ...rule }))
          }
        : buildEmptySignalConfig(option.value);
      return configs;
    },
    {}
  );

  return {
    activationThreshold: Number(base.activationThreshold ?? 0.6),
    haltVixThreshold: Number(base.haltVixThreshold ?? 32),
    haltVixStreakDays: Number(base.haltVixStreakDays ?? 2),
    signalConfigs
  };
}

function buildRule(): RegimeMetricRule {
  return {
    metric: '',
    comparison: 'gte',
    lower: 0,
    upper: null,
    description: ''
  };
}

function buildDraft(
  mode: Exclude<EditorMode, 'idle'>,
  selectedName?: string | null,
  revision?: RegimeModelRevision | null
): RegimeModelDraft {
  const sourceConfig = cloneConfig(revision?.config);
  if (mode === 'revise' && selectedName) {
    return {
      name: selectedName,
      description: revision?.description || '',
      config: sourceConfig
    };
  }

  const sourceName =
    selectedName && selectedName !== DEFAULT_MODEL_NAME ? selectedName : 'regime-model';
  return {
    name: mode === 'duplicate' ? `${sourceName}-copy` : '',
    description: revision?.description || '',
    config: sourceConfig
  };
}

function getSignalCount(config?: RegimeModelConfig | null): number {
  return Object.keys(config?.signalConfigs || {}).length;
}

function getRuleCount(config?: RegimeModelConfig | null): number {
  return Object.values(config?.signalConfigs || {}).reduce(
    (count, signal) => count + (signal.rules?.length || 0),
    0
  );
}

function activeRegimeLabel(snapshot?: RegimeSnapshot | null): string {
  const regimes = snapshot?.active_regimes || [];
  return regimes.length ? regimes.map(formatRegimeCode).join(', ') : 'Unclassified';
}

function selectedRevisionForDetail(
  detail: Awaited<ReturnType<typeof regimeApi.getModel>> | undefined
): RegimeModelRevision | null {
  return detail?.activeRevision || detail?.revisions?.[0] || null;
}

function validateDraft(draft: RegimeModelDraft, mode: EditorMode): string | null {
  const name = draft.name.trim();
  if (!name) {
    return 'Model name is required.';
  }
  if (name === DEFAULT_MODEL_NAME && mode !== 'revise') {
    return 'default-regime is system-managed. Duplicate it with a custom name before saving.';
  }
  if (draft.config.activationThreshold < 0 || draft.config.activationThreshold > 1) {
    return 'Activation threshold must be between 0 and 1.';
  }
  if (draft.config.haltVixThreshold <= 0) {
    return 'Halt VIX threshold must be positive.';
  }
  if (!Number.isInteger(draft.config.haltVixStreakDays) || draft.config.haltVixStreakDays < 1) {
    return 'Halt VIX streak days must be a whole number greater than zero.';
  }

  for (const option of REGIME_CODE_OPTIONS) {
    const signal = draft.config.signalConfigs[option.value];
    if (!signal?.displayName?.trim()) {
      return `${formatRegimeCode(option.value)} requires a display name.`;
    }
    for (const rule of signal.rules || []) {
      if (!rule.metric.trim()) {
        return `${signal.displayName} has a rule without a metric.`;
      }
      if (!rule.description.trim()) {
        return `${signal.displayName} has a rule without a description.`;
      }
      if (rule.comparison === 'bool_true') {
        continue;
      }
      if (rule.lower === null || rule.lower === undefined || Number.isNaN(Number(rule.lower))) {
        return `${signal.displayName} rule ${rule.metric} requires a lower threshold.`;
      }
      if (
        rule.comparison === 'between' &&
        (rule.upper === null || rule.upper === undefined || Number.isNaN(Number(rule.upper)))
      ) {
        return `${signal.displayName} rule ${rule.metric} requires an upper threshold.`;
      }
      if (
        rule.comparison === 'between' &&
        rule.upper !== null &&
        rule.upper !== undefined &&
        Number(rule.upper) < Number(rule.lower)
      ) {
        return `${signal.displayName} rule ${rule.metric} upper threshold must be >= lower.`;
      }
    }
  }

  return null;
}

export function RegimeModelLibraryPanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('idle');
  const [draft, setDraft] = useState<RegimeModelDraft>(() => buildDraft('create', null, null));

  const modelsQuery = useQuery({
    queryKey: regimeKeys.models(),
    queryFn: () => regimeApi.listModels()
  });

  const modelOptions = useMemo(() => modelsQuery.data?.models || [], [modelsQuery.data?.models]);

  useEffect(() => {
    if (selectedName || !modelOptions.length) {
      return;
    }
    setSelectedName(modelOptions[0].name);
  }, [modelOptions, selectedName]);

  const selectedModelQuery = useQuery({
    queryKey: regimeKeys.model(selectedName),
    queryFn: () => regimeApi.getModel(String(selectedName)),
    enabled: Boolean(selectedName)
  });

  const currentQuery = useQuery({
    queryKey: regimeKeys.current(selectedName),
    queryFn: () => regimeApi.getCurrent({ modelName: String(selectedName) }),
    enabled: Boolean(selectedName)
  });

  const historyQuery = useQuery({
    queryKey: regimeKeys.history(selectedName, 12),
    queryFn: () => regimeApi.getHistory({ modelName: String(selectedName), limit: 12 }),
    enabled: Boolean(selectedName)
  });

  const selectedDetail = selectedModelQuery.data;
  const selectedRevision = selectedRevisionForDetail(selectedDetail);
  const selectedModel =
    selectedDetail?.model || modelOptions.find((model) => model.name === selectedName);
  const isSystemModel = selectedName === DEFAULT_MODEL_NAME;
  const selectedConfig = selectedRevision?.config;

  const createMutation = useMutation({
    mutationFn: (payload: RegimeModelDraft) =>
      regimeApi.createModel({
        name: payload.name.trim(),
        description: payload.description.trim(),
        config: payload.config
      }),
    onSuccess: async (payload) => {
      setSelectedName(payload.model.name);
      setEditorMode('idle');
      await queryClient.invalidateQueries({ queryKey: regimeKeys.all() });
      toast.success(`Saved regime model ${payload.model.name}`);
    },
    onError: (error) => {
      toast.error(`Failed to save regime model: ${formatSystemStatusText(error)}`);
    }
  });

  const activateMutation = useMutation({
    mutationFn: ({ modelName, version }: { modelName: string; version: number }) =>
      regimeApi.activateModel(modelName, { version }),
    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: regimeKeys.all() }),
        queryClient.invalidateQueries({ queryKey: regimeKeys.model(variables.modelName) }),
        queryClient.invalidateQueries({ queryKey: regimeKeys.current(variables.modelName) }),
        queryClient.invalidateQueries({ queryKey: regimeKeys.historyRoot(variables.modelName) })
      ]);
      toast.success(`Activated ${variables.modelName} v${variables.version}`);
    },
    onError: (error) => {
      toast.error(`Failed to activate regime model: ${formatSystemStatusText(error)}`);
    }
  });

  const statusItems = [
    {
      label: 'Selection',
      value: selectedName || 'No model',
      tone: selectedName ? ('focus' as const) : ('warning' as const)
    },
    {
      label: 'Active Version',
      value: formatVersion(selectedDetail?.activeRevision?.version ?? selectedModel?.active_version)
    },
    {
      label: 'Latest Version',
      value: formatVersion(selectedModel?.version)
    },
    {
      label: 'Current Regime',
      value: activeRegimeLabel(currentQuery.data),
      tone: currentQuery.error ? ('warning' as const) : ('default' as const)
    }
  ];

  const columns: ConfigurationLibraryTableColumn<RegimeModelSummary>[] = [
    {
      id: 'model',
      header: 'Model',
      width: '21rem',
      render: (model) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-mono text-sm font-semibold">{model.name}</span>
            {model.name === DEFAULT_MODEL_NAME ? <Badge variant="secondary">System</Badge> : null}
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
            {model.description || 'No model description recorded.'}
          </p>
        </div>
      )
    },
    {
      id: 'versions',
      header: 'Versions',
      width: '10rem',
      render: (model) => (
        <div className="space-y-1 text-xs">
          <div>Latest {formatVersion(model.version)}</div>
          <div className="text-muted-foreground">Active {formatVersion(model.active_version)}</div>
        </div>
      )
    },
    {
      id: 'signals',
      header: 'Signals',
      width: '9rem',
      render: (model) => {
        const loadedConfig = model.name === selectedName ? selectedConfig : null;
        return (
          <div className="space-y-1 text-xs">
            <Badge variant="outline">
              {loadedConfig ? `${getSignalCount(loadedConfig)} signals` : 'Load for count'}
            </Badge>
            <div className="text-muted-foreground">
              {loadedConfig ? `${getRuleCount(loadedConfig)} rules` : 'Revision detail'}
            </div>
          </div>
        );
      }
    },
    {
      id: 'status',
      header: 'Status',
      width: '10rem',
      render: (model) => (
        <div className="space-y-1 text-xs">
          <Badge variant={model.active_version ? 'default' : 'outline'}>
            {model.active_version ? 'Active source' : 'Not active'}
          </Badge>
          <div className="text-muted-foreground">{formatTimestamp(model.activated_at)}</div>
        </div>
      )
    },
    {
      id: 'snapshot',
      header: 'Snapshot',
      width: '10rem',
      render: (model) => {
        const isLoaded = model.name === selectedName;
        return (
          <div className="space-y-1 text-xs">
            <div>{isLoaded ? activeRegimeLabel(currentQuery.data) : 'Load model'}</div>
            <div className="text-muted-foreground">
              {isLoaded ? formatDate(currentQuery.data?.as_of_date) : 'Current state'}
            </div>
          </div>
        );
      }
    }
  ];

  const startEditor = (mode: Exclude<EditorMode, 'idle'>) => {
    setDraft(buildDraft(mode, selectedName, selectedRevision));
    setEditorMode(mode);
  };

  const updateConfig = (updater: (current: RegimeModelConfig) => RegimeModelConfig) => {
    setDraft((current) => ({ ...current, config: updater(current.config) }));
  };

  const updateSignal = (
    regimeCode: RegimeCode,
    updater: (signal: RegimeSignalConfig) => RegimeSignalConfig
  ) => {
    updateConfig((config) => ({
      ...config,
      signalConfigs: {
        ...config.signalConfigs,
        [regimeCode]: updater(
          config.signalConfigs[regimeCode] || buildEmptySignalConfig(regimeCode)
        )
      }
    }));
  };

  const updateRule = (
    regimeCode: RegimeCode,
    index: number,
    updater: (rule: RegimeMetricRule) => RegimeMetricRule
  ) => {
    updateSignal(regimeCode, (signal) => ({
      ...signal,
      rules: signal.rules.map((rule, ruleIndex) => (ruleIndex === index ? updater(rule) : rule))
    }));
  };

  const submitDraft = () => {
    const validationError = validateDraft(draft, editorMode);
    if (validationError) {
      toast.error(`Failed to save regime model: ${validationError}`);
      return;
    }
    createMutation.mutate(draft);
  };

  const activateRevision = (revision: RegimeModelRevision) => {
    if (!selectedName) {
      return;
    }
    const confirmed = window.confirm(
      `Activate ${selectedName} v${revision.version} as the current regime source?`
    );
    if (!confirmed) {
      return;
    }
    activateMutation.mutate({ modelName: selectedName, version: revision.version });
  };

  const historyRows = historyQuery.data?.rows || [];

  return (
    <ConfigurationWorkbench
      status={<ConfigurationStatusStrip items={statusItems} />}
      library={
        <ConfigurationLibraryTable
          title="Regime Model Library"
          kicker="Regime"
          description="Versioned global sources that categorize market regimes for strategy gates and reviews."
          items={modelOptions}
          columns={columns}
          getItemName={(model) => model.name}
          selectedName={selectedName}
          isLoading={modelsQuery.isLoading}
          errorMessage={modelsQuery.error ? formatSystemStatusText(modelsQuery.error) : null}
          emptyTitle="No Regime Models"
          emptyMessage="Create a regime model source before pinning it into strategy revisions."
          createLabel="New Model"
          onCreate={() => startEditor('create')}
          onSelect={(name) => {
            setSelectedName(name);
            setEditorMode('idle');
          }}
          tableAriaLabel="Regime Model Library"
          loadingLabel="Loading regime models..."
        />
      }
      editor={
        <ConfigurationEditorWithContext
          editor={
            editorMode === 'idle' ? (
              <div className="space-y-2">
                <RegimeModelDetailPanel
                  selectedName={selectedName}
                  selectedModel={selectedModel}
                  selectedRevision={selectedRevision}
                  revisions={selectedDetail?.revisions || []}
                  currentSnapshot={currentQuery.data}
                  historyRows={historyRows}
                  isLoading={selectedModelQuery.isLoading}
                  error={selectedModelQuery.error || currentQuery.error}
                  isSystemModel={isSystemModel}
                  isActivating={activateMutation.isPending}
                  onCreate={() => startEditor('create')}
                  onRevise={() => startEditor('revise')}
                  onDuplicate={() => startEditor('duplicate')}
                  onActivate={activateRevision}
                />
                <RegimeSpyPreviewPanel
                  selectedName={selectedName}
                  currentSnapshot={currentQuery.data}
                />
              </div>
            ) : (
              <RegimeModelEditor
                mode={editorMode}
                draft={draft}
                selectedName={selectedName}
                isSaving={createMutation.isPending}
                onCancel={() => setEditorMode('idle')}
                onSave={submitDraft}
                onDraftChange={setDraft}
                onConfigChange={updateConfig}
                onSignalChange={updateSignal}
                onRuleChange={updateRule}
              />
            )
          }
          context={
            <RegimeModelContextPanel
              selectedName={selectedName}
              selectedRevision={selectedRevision}
              currentSnapshot={currentQuery.data}
              historyRows={historyRows}
              historyLoading={historyQuery.isLoading}
            />
          }
        />
      }
    />
  );
}

function RegimeModelDetailPanel({
  selectedName,
  selectedModel,
  selectedRevision,
  revisions,
  currentSnapshot,
  historyRows,
  isLoading,
  error,
  isSystemModel,
  isActivating,
  onCreate,
  onRevise,
  onDuplicate,
  onActivate
}: {
  selectedName: string | null;
  selectedModel?: RegimeModelSummary;
  selectedRevision: RegimeModelRevision | null;
  revisions: RegimeModelRevision[];
  currentSnapshot?: RegimeSnapshot | null;
  historyRows: RegimeSnapshot[];
  isLoading: boolean;
  error: unknown;
  isSystemModel: boolean;
  isActivating: boolean;
  onCreate: () => void;
  onRevise: () => void;
  onDuplicate: () => void;
  onActivate: (revision: RegimeModelRevision) => void;
}) {
  if (!selectedName) {
    return (
      <ConfigurationPanelCard
        title="Regime Model Detail"
        description="Select a regime source to inspect its revisions and signal rules."
      >
        <StatePanel
          tone="empty"
          title="No Model Selected"
          message="Choose a model from the library."
        />
      </ConfigurationPanelCard>
    );
  }

  if (isLoading) {
    return (
      <ConfigurationPanelCard
        title="Regime Model Detail"
        description="Loading selected model revision and current snapshot."
      >
        <PageLoader text="Loading regime model detail..." variant="panel" />
      </ConfigurationPanelCard>
    );
  }

  if (error) {
    return (
      <ConfigurationPanelCard
        title="Regime Model Detail"
        description="The selected model could not be loaded."
      >
        <StatePanel
          tone="error"
          title="Regime Model Unavailable"
          message={formatSystemStatusText(error)}
        />
      </ConfigurationPanelCard>
    );
  }

  const activeRevisionNumber = selectedModel?.active_version ?? null;
  const visibleRevisions = revisions.length
    ? revisions
    : selectedRevision
      ? [selectedRevision]
      : [];
  const config = selectedRevision?.config;

  return (
    <ConfigurationPanelCard
      title="Regime Model Detail"
      kicker={selectedName}
      description="Inspect the active categorization source and create new revisions without changing backend semantics."
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onDuplicate}>
            <CopyPlus className="h-4 w-4" />
            Duplicate As New
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRevise}
            disabled={isSystemModel}
          >
            <Save className="h-4 w-4" />
            Revise Model
          </Button>
        </div>
      }
    >
      {isSystemModel ? (
        <div className="rounded-lg border border-mcm-walnut/25 bg-mcm-cream/70 p-3 text-sm text-muted-foreground">
          default-regime is system-managed. Duplicate it as a custom model before changing rules.
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <ConfigurationMetricCard label="Latest" value={formatVersion(selectedModel?.version)} />
        <ConfigurationMetricCard label="Active" value={formatVersion(activeRevisionNumber)} />
        <ConfigurationMetricCard
          label="Current Regime"
          value={activeRegimeLabel(currentSnapshot)}
          detail={formatDate(currentSnapshot?.as_of_date)}
        />
        <ConfigurationMetricCard
          label="Last Computed"
          value={formatTimestamp(currentSnapshot?.computed_at)}
        />
      </div>

      {config ? (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <ConfigurationMetricCard
              label="Activation Threshold"
              value={formatNumber(config.activationThreshold)}
            />
            <ConfigurationMetricCard
              label="VIX Halt"
              value={formatNumber(config.haltVixThreshold)}
              detail={`${config.haltVixStreakDays} day streak`}
            />
            <ConfigurationMetricCard
              label="Signals"
              value={getSignalCount(config)}
              detail={`${getRuleCount(config)} rules`}
            />
          </div>

          <div className="space-y-2">
            {REGIME_CODE_OPTIONS.map((option) => {
              const signal = config.signalConfigs?.[option.value];
              if (!signal) {
                return null;
              }
              return <SignalSummary key={option.value} regimeCode={option.value} signal={signal} />;
            })}
          </div>
        </>
      ) : (
        <StatePanel
          tone="empty"
          title="No Revision Config"
          message="This model has no active or latest revision config to inspect."
        />
      )}

      <div className="space-y-2">
        <MetadataLabel
          label="Revision Activation"
          tooltip="Activation only sets the active regime source pointer. It does not recompute or backfill regime outputs."
        />
        {visibleRevisions.length ? (
          visibleRevisions.map((revision) => (
            <div
              key={`${revision.name}-${revision.version}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-background p-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold">
                    {formatVersion(revision.version)}
                  </span>
                  {revision.version === activeRevisionNumber ? (
                    <Badge variant="default">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Active
                    </Badge>
                  ) : null}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Published {formatTimestamp(revision.published_at || revision.created_at)}
                </div>
              </div>
              <Button
                type="button"
                variant={revision.version === activeRevisionNumber ? 'secondary' : 'outline'}
                size="sm"
                disabled={revision.version === activeRevisionNumber || isActivating}
                onClick={() => onActivate(revision)}
              >
                {isActivating ? 'Activating' : 'Activate'}
              </Button>
            </div>
          ))
        ) : (
          <StatePanel
            tone="empty"
            title="No Revisions"
            message="Save a model revision before activation."
          />
        )}
      </div>

      {historyRows.length ? (
        <div className="rounded-lg border border-border/60 bg-background p-3 text-sm">
          <div className="font-semibold">Recent history</div>
          <div className="mt-1 text-muted-foreground">
            {historyRows
              .slice(0, 3)
              .map((row) => `${formatDate(row.as_of_date)}: ${activeRegimeLabel(row)}`)
              .join(' | ')}
          </div>
        </div>
      ) : null}
    </ConfigurationPanelCard>
  );
}

function SignalSummary({
  regimeCode,
  signal
}: {
  regimeCode: RegimeCode;
  signal: RegimeSignalConfig;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-semibold">{signal.displayName || formatRegimeCode(regimeCode)}</div>
          <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            {formatRegimeCode(regimeCode)}
          </div>
        </div>
        <Badge variant={signal.rules.length ? 'secondary' : 'outline'}>
          {signal.rules.length} {signal.rules.length === 1 ? 'rule' : 'rules'}
        </Badge>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        Required metrics:{' '}
        {signal.requiredMetrics.length ? signal.requiredMetrics.join(', ') : 'None'}
      </div>
      {signal.rules.length ? (
        <div className="mt-2 space-y-1">
          {signal.rules.map((rule, index) => (
            <div key={`${regimeCode}-${rule.metric}-${index}`} className="font-mono text-xs">
              {rule.metric || 'metric'} {rule.comparison}
              {rule.comparison === 'bool_true' ? '' : ` ${formatNumber(rule.lower)}`}
              {rule.comparison === 'between' ? ` and ${formatNumber(rule.upper)}` : ''}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RegimeSpyPreviewPanel({
  selectedName,
  currentSnapshot
}: {
  selectedName: string | null;
  currentSnapshot?: RegimeSnapshot | null;
}) {
  const [selectedRegimeCode, setSelectedRegimeCode] = useState<RegimeCode | null>(null);

  const spyMarketQuery = useQuery({
    queryKey: regimeKeys.spyPreviewMarket(SPY_PREVIEW_SYMBOL),
    queryFn: ({ signal }) => DataService.getMarketData(SPY_PREVIEW_SYMBOL, 'silver', signal),
    enabled: Boolean(selectedName)
  });

  const previewHistoryQuery = useQuery({
    queryKey: regimeKeys.history(selectedName, SPY_PREVIEW_BAR_LIMIT),
    queryFn: () =>
      regimeApi.getHistory({ modelName: String(selectedName), limit: SPY_PREVIEW_BAR_LIMIT }),
    enabled: Boolean(selectedName)
  });

  const previewMarketData = useMemo<MarketData[]>(
    () => getTrailingPreviewMarketData(spyMarketQuery.data || []),
    [spyMarketQuery.data]
  );
  const previewHistoryRows = useMemo(
    () => previewHistoryQuery.data?.rows || [],
    [previewHistoryQuery.data?.rows]
  );
  const availableRegimeCodes = useMemo(
    () => getPreviewRegimeCodes(previewMarketData, previewHistoryRows),
    [previewMarketData, previewHistoryRows]
  );
  const defaultRegimeCode = useMemo(
    () => resolveDefaultPreviewRegimeCode(currentSnapshot, availableRegimeCodes),
    [availableRegimeCodes, currentSnapshot]
  );

  useEffect(() => {
    setSelectedRegimeCode(null);
  }, [selectedName]);

  useEffect(() => {
    if (!selectedName || selectedRegimeCode) {
      return;
    }
    setSelectedRegimeCode(defaultRegimeCode);
  }, [defaultRegimeCode, selectedName, selectedRegimeCode]);

  const activeRegimeCode = selectedRegimeCode ?? defaultRegimeCode;
  const previewResult = useMemo(
    () => buildRegimeSpyPreviewRanges(previewMarketData, previewHistoryRows, activeRegimeCode),
    [activeRegimeCode, previewHistoryRows, previewMarketData]
  );
  const previewError = spyMarketQuery.error || previewHistoryQuery.error;
  const isPreviewLoading = spyMarketQuery.isLoading || previewHistoryQuery.isLoading;

  return (
    <ConfigurationPanelCard
      title={`${SPY_PREVIEW_SYMBOL} Saved-Regime Preview`}
      kicker="Preview"
      description="Daily SPY candles highlight dates where the selected saved model classified the chosen regime as active."
      className="overflow-hidden"
    >
      {!selectedName ? (
        <StatePanel
          tone="empty"
          title="No Model Selected"
          message="Select a regime model before loading the SPY preview."
        />
      ) : previewError ? (
        <StatePanel
          tone="error"
          title="SPY Preview Unavailable"
          message={formatSystemStatusText(previewError)}
        />
      ) : isPreviewLoading ? (
        <PageLoader
          text="Loading SPY regime preview..."
          variant="panel"
          className="min-h-[14rem]"
        />
      ) : !previewMarketData.length ? (
        <StatePanel
          tone="empty"
          title="No SPY Market Data"
          message="The silver market endpoint returned no daily SPY candles for the preview."
        />
      ) : !previewHistoryRows.length ? (
        <StatePanel
          tone="empty"
          title="No Preview History"
          message="The selected model returned no saved regime history for the one-year preview window."
        />
      ) : (
        <div className="space-y-3" data-testid="regime-spy-preview-panel">
          <div className="grid gap-3 lg:grid-cols-[minmax(11rem,0.35fr)_minmax(0,1fr)] lg:items-end">
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="regime-spy-preview-code"
                label="Highlighted Regime"
                tooltip="Saved history rows are aligned to SPY candles by as-of date. Effective dates stay in the range summary."
              />
              <Select
                value={activeRegimeCode}
                onValueChange={(value) => setSelectedRegimeCode(value as RegimeCode)}
              >
                <SelectTrigger id="regime-spy-preview-code" aria-label="Highlighted Regime">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REGIME_CODE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <ConfigurationMetricCard
                label="Window"
                value={`${formatDate(previewResult.visibleStartDate)} - ${formatDate(
                  previewResult.visibleEndDate
                )}`}
                detail={`${previewResult.visibleTradingDayCount} daily bars`}
              />
              <ConfigurationMetricCard
                label="Highlighted"
                value={
                  <span data-testid="regime-spy-highlight-count">
                    {previewResult.highlightedTradingDayCount}
                  </span>
                }
                detail={`${previewResult.ranges.length} contiguous range${
                  previewResult.ranges.length === 1 ? '' : 's'
                }`}
              />
              <ConfigurationMetricCard
                label="History Rows"
                value={previewHistoryRows.length}
                detail={`${SPY_PREVIEW_BAR_LIMIT} row request`}
              />
            </div>
          </div>

          <CandlestickChart
            data={previewMarketData}
            highlightRanges={previewResult.ranges}
            height={420}
            kicker={`${SPY_PREVIEW_SYMBOL} Regime Preview`}
            description={`Daily ${SPY_PREVIEW_SYMBOL} candles with saved ${formatRegimeCode(
              activeRegimeCode
            )} classifications highlighted from the selected model history.`}
          />

          {previewResult.ranges.length ? (
            <div
              className="grid gap-2 text-xs text-muted-foreground lg:grid-cols-2"
              data-testid="regime-spy-preview-range-summary"
            >
              {previewResult.ranges.slice(0, 4).map((range) => (
                <div
                  key={range.id}
                  className="rounded-lg border border-border/60 bg-background p-2"
                >
                  <div className="font-semibold text-foreground">
                    {formatRegimeCode(activeRegimeCode)}: {formatDate(range.startDate)} -{' '}
                    {formatDate(range.endDate)}
                  </div>
                  <div>
                    Effective {formatDate(range.effectiveStartDate)} -{' '}
                    {formatDate(range.effectiveEndDate)} | {range.tradingDayCount} trading day
                    {range.tradingDayCount === 1 ? '' : 's'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <StatePanel
              tone="empty"
              title="No Highlighted Days"
              message={`No saved history rows mark ${formatRegimeCode(
                activeRegimeCode
              )} active on the visible SPY trading dates.`}
            />
          )}
        </div>
      )}
    </ConfigurationPanelCard>
  );
}

function RegimeModelEditor({
  mode,
  draft,
  selectedName,
  isSaving,
  onCancel,
  onSave,
  onDraftChange,
  onConfigChange,
  onSignalChange,
  onRuleChange
}: {
  mode: EditorMode;
  draft: RegimeModelDraft;
  selectedName: string | null;
  isSaving: boolean;
  onCancel: () => void;
  onSave: () => void;
  onDraftChange: (draft: RegimeModelDraft) => void;
  onConfigChange: (updater: (current: RegimeModelConfig) => RegimeModelConfig) => void;
  onSignalChange: (
    regimeCode: RegimeCode,
    updater: (signal: RegimeSignalConfig) => RegimeSignalConfig
  ) => void;
  onRuleChange: (
    regimeCode: RegimeCode,
    index: number,
    updater: (rule: RegimeMetricRule) => RegimeMetricRule
  ) => void;
}) {
  const title =
    mode === 'create'
      ? 'New Regime Model'
      : mode === 'duplicate'
        ? 'Duplicate Regime Model'
        : `Revise ${selectedName || 'Regime Model'}`;

  return (
    <ConfigurationPanelCard
      title={title}
      description="Save creates a versioned regime model revision. It does not activate the model."
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={onSave} disabled={isSaving}>
            <Save className="h-4 w-4" />
            {isSaving ? 'Saving' : 'Save Revision'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="regime-model-name"
            label="Model Name"
            tooltip="Global regime source model name. Existing custom names create a new revision."
          />
          <Input
            id="regime-model-name"
            value={draft.name}
            readOnly={mode === 'revise'}
            onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="regime-model-description"
            label="Description"
            tooltip="Desk-facing purpose and intended use for this categorization model."
          />
          <Input
            id="regime-model-description"
            value={draft.description}
            onChange={(event) => onDraftChange({ ...draft, description: event.target.value })}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="regime-activation-threshold"
            label="Activation Threshold"
            tooltip="Score threshold from 0 to 1 required for a signal to become active."
          />
          <Input
            id="regime-activation-threshold"
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={draft.config.activationThreshold}
            onChange={(event) =>
              onConfigChange((config) => ({
                ...config,
                activationThreshold: Number(event.target.value)
              }))
            }
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="regime-halt-vix-threshold"
            label="Halt VIX Threshold"
            tooltip="VIX level used by the model halt guard."
          />
          <Input
            id="regime-halt-vix-threshold"
            type="number"
            min={0}
            step={0.1}
            value={draft.config.haltVixThreshold}
            onChange={(event) =>
              onConfigChange((config) => ({
                ...config,
                haltVixThreshold: Number(event.target.value)
              }))
            }
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="regime-halt-vix-streak-days"
            label="Halt VIX Streak Days"
            tooltip="Number of consecutive sessions above the VIX threshold required to mark a halt."
          />
          <Input
            id="regime-halt-vix-streak-days"
            type="number"
            min={1}
            step={1}
            value={draft.config.haltVixStreakDays}
            onChange={(event) =>
              onConfigChange((config) => ({
                ...config,
                haltVixStreakDays: Number(event.target.value)
              }))
            }
          />
        </div>
      </div>

      <div className="space-y-3">
        {REGIME_CODE_OPTIONS.map((option) => {
          const signal =
            draft.config.signalConfigs[option.value] || buildEmptySignalConfig(option.value);
          return (
            <div
              key={option.value}
              className="rounded-lg border border-border/60 bg-background p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{formatRegimeCode(option.value)}</div>
                  <div className="text-xs text-muted-foreground">
                    Configure display name, required metrics, and signal rules.
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onSignalChange(option.value, (current) => ({
                      ...current,
                      rules: [...current.rules, buildRule()]
                    }))
                  }
                >
                  <Plus className="h-4 w-4" />
                  Add Rule
                </Button>
              </div>

              <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)]">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor={`regime-${option.value}-display`}
                    label="Display Name"
                    tooltip="Operator-facing label used in snapshots and detail cards."
                  />
                  <Input
                    id={`regime-${option.value}-display`}
                    value={signal.displayName}
                    onChange={(event) =>
                      onSignalChange(option.value, (current) => ({
                        ...current,
                        displayName: event.target.value
                      }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor={`regime-${option.value}-metrics`}
                    label="Required Metrics"
                    tooltip="Comma-separated metrics that must be present before the signal can be evaluated."
                  />
                  <Input
                    id={`regime-${option.value}-metrics`}
                    value={signal.requiredMetrics.join(', ')}
                    onChange={(event) =>
                      onSignalChange(option.value, (current) => ({
                        ...current,
                        requiredMetrics: event.target.value
                          .split(',')
                          .map((metric) => metric.trim())
                          .filter(Boolean)
                      }))
                    }
                  />
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {signal.rules.length ? (
                  signal.rules.map((rule, index) => (
                    <RuleEditor
                      key={`${option.value}-${index}`}
                      regimeCode={option.value}
                      rule={rule}
                      index={index}
                      onRuleChange={onRuleChange}
                      onRemove={() =>
                        onSignalChange(option.value, (current) => ({
                          ...current,
                          rules: current.rules.filter((_, ruleIndex) => ruleIndex !== index)
                        }))
                      }
                    />
                  ))
                ) : (
                  <div className="rounded-lg border border-dashed border-border/70 p-3 text-sm text-muted-foreground">
                    No rules configured. This signal will not activate unless rules are added.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ConfigurationPanelCard>
  );
}

function RuleEditor({
  regimeCode,
  rule,
  index,
  onRuleChange,
  onRemove
}: {
  regimeCode: RegimeCode;
  rule: RegimeMetricRule;
  index: number;
  onRuleChange: (
    regimeCode: RegimeCode,
    index: number,
    updater: (rule: RegimeMetricRule) => RegimeMetricRule
  ) => void;
  onRemove: () => void;
}) {
  const boolRule = rule.comparison === 'bool_true';
  const betweenRule = rule.comparison === 'between';

  return (
    <div className="grid gap-2 rounded-lg border border-border/60 bg-card p-3 xl:grid-cols-[minmax(8rem,1fr)_8rem_7rem_7rem_minmax(12rem,1.5fr)_auto] xl:items-end">
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold text-muted-foreground">Metric</label>
        <Input
          value={rule.metric}
          onChange={(event) =>
            onRuleChange(regimeCode, index, (current) => ({
              ...current,
              metric: event.target.value
            }))
          }
        />
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold text-muted-foreground">Comparison</label>
        <Select
          value={rule.comparison}
          onValueChange={(value) =>
            onRuleChange(regimeCode, index, (current) => ({
              ...current,
              comparison: value as Comparison,
              lower: value === 'bool_true' ? null : (current.lower ?? 0),
              upper: value === 'between' ? (current.upper ?? current.lower ?? 0) : null
            }))
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPARISON_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold text-muted-foreground">Lower</label>
        <Input
          type="number"
          value={rule.lower ?? ''}
          disabled={boolRule}
          onChange={(event) =>
            onRuleChange(regimeCode, index, (current) => ({
              ...current,
              lower: event.target.value === '' ? null : Number(event.target.value)
            }))
          }
        />
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold text-muted-foreground">Upper</label>
        <Input
          type="number"
          value={rule.upper ?? ''}
          disabled={!betweenRule}
          onChange={(event) =>
            onRuleChange(regimeCode, index, (current) => ({
              ...current,
              upper: event.target.value === '' ? null : Number(event.target.value)
            }))
          }
        />
      </div>
      <div className="grid gap-1.5">
        <label className="text-xs font-semibold text-muted-foreground">Description</label>
        <Textarea
          value={rule.description}
          className="min-h-10"
          onChange={(event) =>
            onRuleChange(regimeCode, index, (current) => ({
              ...current,
              description: event.target.value
            }))
          }
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Remove ${formatRegimeCode(regimeCode)} rule ${index + 1}`}
        onClick={onRemove}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

function RegimeModelContextPanel({
  selectedName,
  selectedRevision,
  currentSnapshot,
  historyRows,
  historyLoading
}: {
  selectedName: string | null;
  selectedRevision: RegimeModelRevision | null;
  currentSnapshot?: RegimeSnapshot | null;
  historyRows: RegimeSnapshot[];
  historyLoading: boolean;
}) {
  return (
    <div className="space-y-2">
      <ConfigurationPanelCard
        title="Operational Monitor"
        kicker="Readout"
        description="Use the live monitor for deeper signal evidence and transition review."
        actions={
          <Button asChild type="button" variant="ghost" size="sm">
            <Link to="/regimes" aria-label="Open full Regime Monitor">
              <ExternalLink className="h-4 w-4" />
              Monitor
            </Link>
          </Button>
        }
      >
        <div className="grid gap-2">
          <ConfigurationMetricCard label="Selected" value={selectedName || 'No model'} />
          <ConfigurationMetricCard
            label="Revision"
            value={formatVersion(selectedRevision?.version)}
            detail={selectedRevision?.config_hash || 'No config hash'}
          />
          <ConfigurationMetricCard
            label="Active Regimes"
            value={activeRegimeLabel(currentSnapshot)}
            detail={formatDate(currentSnapshot?.effective_from_date)}
          />
        </div>
      </ConfigurationPanelCard>

      <ConfigurationPanelCard
        title="Recent Classifications"
        kicker="History"
        description="Latest regime labels returned by the existing history endpoint."
      >
        {historyLoading ? (
          <PageLoader text="Loading history..." variant="panel" className="min-h-[7rem]" />
        ) : historyRows.length ? (
          <div className="space-y-2">
            {historyRows.slice(0, 5).map((row) => (
              <div
                key={`${row.model_name}-${row.model_version}-${row.as_of_date}`}
                className="rounded-lg border border-border/60 bg-background p-2"
              >
                <div className="text-sm font-semibold">{activeRegimeLabel(row)}</div>
                <div className="text-xs text-muted-foreground">
                  {formatDate(row.as_of_date)} effective {formatDate(row.effective_from_date)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <StatePanel
            tone="empty"
            title="No History"
            message="No recent regime classifications were returned for this model."
          />
        )}
      </ConfigurationPanelCard>
    </div>
  );
}
