import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CircleHelp,
  ExternalLink,
  Plus,
  Save,
  Trash2
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { PageHero } from '@/app/components/common/PageHero';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { cn } from '@/app/components/ui/utils';
import { StrategyLibraryTabPanel } from '@/features/configurations/components/StrategyLibraryTabPanel';
import { RankingConfigPage } from '@/features/rankings/RankingConfigPage';
import {
  buildDefaultRiskPolicy,
  buildExitRule,
  EXIT_RULE_OPTIONS,
  EXIT_RULE_VISUAL_OPTIONS,
  getDefaultExitRuleDescription,
  getExitRuleVisualKey,
  getNextRuleId,
  getRuleValueLabel,
  INTRABAR_OPTIONS,
  PRICE_FIELD_OPTIONS,
  toOptionalNumber
} from '@/features/strategies/lib/strategyDraft';
import { ExitRuleVisual } from '@/features/strategies/components/ExitRuleVisual';
import { UniverseConfigPage } from '@/features/universes/UniverseConfigPage';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { regimePolicyApi } from '@/services/regimePolicyApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import type {
  ExitRule,
  ExitRulePriceField,
  ExitRuleSetConfig,
  ExitRuleSetDetail,
  ExitRuleSetSummary,
  ExitRuleType,
  ExitRuleVisualKey,
  IntrabarConflictPolicy,
  RebalancePolicy,
  RebalancePolicyDetail,
  RegimePolicyConfig,
  RegimePolicyConfigDetail,
  RegimeCode,
  RiskPolicyConfigDetail,
  RiskPolicyOperatingMode,
  StrategyPositionAssetClass,
  StrategyPositionPolicy,
  StrategyPositionSizeLimit,
  StrategyPositionSizeMode,
  StrategyRiskCorporateActionPolicy,
  StrategyRiskOptionMode,
  StrategyRiskPolicy,
  StrategyRiskProfileDetail,
  StrategyRiskPresetClass,
  StrategyRiskSide,
  StrategyRiskStopLossAction,
  StrategyRiskStopLossBasis,
  StrategyRiskTakeProfitAction,
  StrategyRiskTakeProfitBasis
} from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const CONFIG_TABS = [
  'strategy',
  'universe',
  'ranking',
  'rebalance-policy',
  'regime-policy',
  'risk-policy',
  'exit-rules'
] as const;
type ConfigTab = (typeof CONFIG_TABS)[number];

const REGIME_CODE_OPTIONS: Array<{ value: RegimeCode; label: string }> = [
  { value: 'trending_up', label: 'Trending Up' },
  { value: 'trending_down', label: 'Trending Down' },
  { value: 'mean_reverting', label: 'Mean Reverting' },
  { value: 'low_volatility', label: 'Low Volatility' },
  { value: 'high_volatility', label: 'High Volatility' },
  { value: 'liquidity_stress', label: 'Liquidity Stress' },
  { value: 'macro_alignment', label: 'Macro Alignment' },
  { value: 'unclassified', label: 'Unclassified' }
];

const TAB_LABELS: Record<ConfigTab, string> = {
  strategy: 'Strategy',
  universe: 'Universe',
  ranking: 'Ranking',
  'rebalance-policy': 'Rebalance Policy',
  'regime-policy': 'Regime Policy',
  'risk-policy': 'Risk Controls',
  'exit-rules': 'Exit Rules'
};

const DEFAULT_EXIT_RULE_SET: ExitRuleSetConfig = {
  intrabarConflictPolicy: 'stop_first',
  exits: []
};

const DEFAULT_REBALANCE_POLICY: RebalancePolicy = {
  frequency: 'every_bar',
  executionTiming: 'next_bar_open',
  cadence: 'monthly',
  dayRule: 'last_trading_day',
  anchor: 'next_open',
  tradeDelayBars: 0,
  driftThresholdBps: null,
  maxTurnoverPerRebalance: null,
  intervalBars: null,
  driftThresholdPct: null,
  minTradeNotional: 0,
  cashBufferPct: 0,
  maxTurnoverPct: null,
  allowPartialRebalance: true,
  closeRemovedPositions: true
};

const REBALANCE_POLICY_HELP = {
  policyName:
    'Stable identifier used by strategies, backtests, and saved configurations to reference this reusable rebalance policy. Existing names stay read-only to avoid breaking references.',
  description:
    'Operator-facing summary of when this policy should be used, such as the strategy family, sleeve, or production/backtest intent.',
  cadence:
    'Calendar interval for scheduled rebalance checks. This editor currently uses the published reusable cadence options: daily, weekly, monthly, and quarterly.',
  dayRule:
    'Trading-calendar rule used inside the cadence window. It decides whether the policy evaluates on the first or last trading day of the period.',
  anchor:
    'Signal timing anchor for rebalance decisions. Close Signal evaluates from end-of-day data; Next Open anchors the rebalance to the next session open.',
  tradeDelayBars:
    'Number of bars to wait after the rebalance signal before execution. Use it to model operational latency or intentional execution delay.',
  driftThresholdBps:
    'Minimum allocation drift, in basis points, that must be exceeded before the policy attempts to trade back toward targets.',
  maxTurnoverRatio:
    'Per-rebalance turnover cap expressed as a 0 to 1 ratio. For example, 0.25 limits turnover to 25% of the applicable portfolio base.',
  minTradeNotional:
    'Smallest trade size, in account currency notional, that the policy should allow. It avoids noisy, uneconomic rebalance orders.',
  cashBufferPct:
    'Percent of portfolio value reserved as cash after rebalancing. This should stay below 100% so the policy can still allocate capital.',
  maxTurnoverPct:
    'Per-rebalance turnover cap expressed directly as a percent. Use this when policy review expects percent notation instead of the 0 to 1 ratio field.',
  allowPartialRebalance:
    'Allows the runtime to submit the valid part of a rebalance when constraints prevent the full target trade list from being placed.',
  closeRemovedPositions:
    'Closes holdings that have fallen out of the target universe when a scheduled rebalance runs, instead of leaving stale positions open.',
  activeVersion:
    'Current saved revision number returned by the API. Use it to confirm which policy version a strategy or review artifact references.',
  created:
    'Timestamp for the active revision returned by the API. It provides provenance for policy review and reproducibility.',
  createdBy:
    'User or service that created the active revision. It helps identify ownership and audit responsibility for the policy.',
  configHash:
    'Hash of the active policy configuration returned by the API. It supports reproducibility checks without exposing a separate approval workflow here.',
  archive:
    'Archives the selected policy so it is removed from normal reusable-policy selection. Review existing strategy references before archiving.',
  save: 'Validates and persists the current policy draft as the reusable rebalance policy configuration.'
} as const;

const STOP_LOSS_BASIS_OPTIONS: Array<{ value: StrategyRiskStopLossBasis; label: string }> = [
  { value: 'strategy_nav_drawdown', label: 'Strategy NAV Drawdown' },
  { value: 'sleeve_nav_drawdown', label: 'Sleeve NAV Drawdown' }
];

const STOP_LOSS_ACTION_OPTIONS: Array<{ value: StrategyRiskStopLossAction; label: string }> = [
  { value: 'reduce_exposure', label: 'Reduce Exposure' },
  { value: 'liquidate', label: 'Liquidate' },
  { value: 'freeze_buys', label: 'Freeze Buys' }
];

const TAKE_PROFIT_BASIS_OPTIONS: Array<{ value: StrategyRiskTakeProfitBasis; label: string }> = [
  { value: 'strategy_nav_gain', label: 'Strategy NAV Gain' },
  { value: 'sleeve_nav_gain', label: 'Sleeve NAV Gain' }
];

const TAKE_PROFIT_ACTION_OPTIONS: Array<{ value: StrategyRiskTakeProfitAction; label: string }> = [
  { value: 'reduce_exposure', label: 'Reduce Exposure' },
  { value: 'rebalance_to_target', label: 'Rebalance To Target' }
];

const RISK_OPERATING_MODE_OPTIONS: Array<{ value: RiskPolicyOperatingMode; label: string }> = [
  { value: 'research_observe_only', label: 'Research Observe Only' },
  { value: 'paper_controlled_pilot', label: 'Paper Controlled Pilot' },
  { value: 'core_diversified_long', label: 'Core Diversified Long' },
  { value: 'balanced_long_short', label: 'Balanced Long/Short' },
  { value: 'liquidity_constrained_smid', label: 'Liquidity Constrained SMID' },
  { value: 'catalyst_event_guarded', label: 'Catalyst Event Guarded' },
  { value: 'stress_de_risk_mode', label: 'Stress De-risk Mode' }
];

const RISK_SIDE_OPTIONS: StrategyRiskSide[] = ['long', 'short'];
const RISK_ASSET_CLASS_OPTIONS: StrategyPositionAssetClass[] = ['equity', 'option'];
const RISK_PROFILE_PRESET_OPTIONS: Array<{ value: StrategyRiskPresetClass; label: string }> = [
  { value: 'conservative', label: 'Conservative' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'aggressive', label: 'Aggressive' }
];
const POSITION_SIZE_MODE_OPTIONS: Array<{ value: StrategyPositionSizeMode; label: string }> = [
  { value: 'pct_of_allocatable_capital', label: 'Percent Of Allocatable Capital' },
  { value: 'notional_base_ccy', label: 'Notional Base CCY' }
];
const RISK_OPTION_MODE_OPTIONS: Array<{ value: StrategyRiskOptionMode; label: string }> = [
  { value: 'blocked', label: 'Blocked' },
  { value: 'covered_only', label: 'Covered Only' },
  { value: 'defined_risk_only', label: 'Defined Risk Only' },
  { value: 'approval_required', label: 'Approval Required' }
];

function isConfigTab(value: string | null): value is ConfigTab {
  return CONFIG_TABS.includes(value as ConfigTab);
}

function getConfigTabFromSearch(search: string): ConfigTab {
  const requestedTab = new URLSearchParams(search).get('tab');
  return isConfigTab(requestedTab) ? requestedTab : 'universe';
}

function HelpTooltip({
  label,
  children,
  side = 'top'
}: {
  label: string;
  children: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`${label} help`}
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
        >
          <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-sm text-left leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

function FieldLabel({
  htmlFor,
  label,
  tooltip
}: {
  htmlFor: string;
  label: string;
  tooltip: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      <HelpTooltip label={label}>{tooltip}</HelpTooltip>
    </div>
  );
}

function MetadataLabel({ label, tooltip }: { label: string; tooltip: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-muted-foreground">
      <span>{label}</span>
      <HelpTooltip label={label}>{tooltip}</HelpTooltip>
    </div>
  );
}

function ConfigTabContent({ activeTab }: { activeTab: ConfigTab }) {
  switch (activeTab) {
    case 'strategy':
      return <StrategyLibraryTabPanel />;
    case 'universe':
      return <UniverseConfigPage embedded />;
    case 'ranking':
      return <RankingConfigPage embedded />;
    case 'rebalance-policy':
      return <RebalancePolicyPanel />;
    case 'regime-policy':
      return <RegimePolicyPanel />;
    case 'risk-policy':
      return <RiskPolicyPanel />;
    case 'exit-rules':
      return <ExitRuleSetPanel />;
  }
}

function formatTimestamp(value?: string | null): string {
  if (!value) {
    return 'Never updated';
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

function normalizeNumber(value: string): number | null {
  const parsed = toOptionalNumber(value);
  return parsed === undefined ? null : parsed;
}

function validateName(name: string): string | null {
  return name.trim() ? null : 'Name is required.';
}

function buildDefaultPositionPolicy(): StrategyPositionPolicy {
  return {
    targetPositionSize: { mode: 'pct_of_allocatable_capital', value: 5 },
    maxPositionSize: { mode: 'pct_of_allocatable_capital', value: 8 },
    maxOpenPositions: 20,
    allowedAssetClasses: ['equity'],
    requireOrderConfirmation: true
  };
}

function buildDefaultRiskProfileDetail(): StrategyRiskProfileDetail {
  return {
    name: '',
    description: '',
    presetClass: 'balanced',
    version: 1,
    isSystem: false,
    usageCount: 0,
    updatedAt: null,
    config: {
      presetClass: 'balanced',
      positionPolicy: buildDefaultPositionPolicy()
    }
  };
}

function normalizeSizeLimit(
  limit: StrategyPositionSizeLimit | null | undefined,
  fallbackValue: number
): StrategyPositionSizeLimit {
  return {
    mode: limit?.mode || 'pct_of_allocatable_capital',
    value: typeof limit?.value === 'number' ? limit.value : fallbackValue
  };
}

function validateRiskProfile(profile: StrategyRiskProfileDetail): string | null {
  const policy = profile.config.positionPolicy;
  const target = policy.targetPositionSize;
  const max = policy.maxPositionSize;

  if (!policy.allowedAssetClasses.length) {
    return 'At least one allowed asset class is required.';
  }
  if (target && target.value <= 0) {
    return 'Target position size must be positive.';
  }
  if (max && max.value <= 0) {
    return 'Maximum position size must be positive.';
  }
  if (target && max && target.mode === max.mode && max.value < target.value) {
    return 'Maximum position size must be greater than or equal to target position size.';
  }
  if (
    policy.maxOpenPositions !== null &&
    policy.maxOpenPositions !== undefined &&
    (!Number.isInteger(policy.maxOpenPositions) || policy.maxOpenPositions < 1)
  ) {
    return 'Maximum open positions must be a positive integer.';
  }

  return null;
}

function validateWholeNumber(label: string, value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!Number.isInteger(value) || value < 0) {
    return `${label} must be a whole number greater than or equal to 0.`;
  }
  return null;
}

function validateNonNegative(label: string, value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value < 0) {
    return `${label} must be greater than or equal to 0.`;
  }
  return null;
}

function validatePercent(
  label: string,
  value: number | null | undefined,
  options: { upperExclusive?: boolean } = {}
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value < 0 || (options.upperExclusive ? value >= 100 : value > 100)) {
    return `${label} must be between 0 and ${options.upperExclusive ? 'less than 100' : '100'}.`;
  }
  return null;
}

function validateRatio(label: string, value: number | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value < 0 || value > 1) {
    return `${label} must be a ratio between 0 and 1.`;
  }
  return null;
}

function validateRebalancePolicy(config: RebalancePolicy): string | null {
  const checks = [
    validateWholeNumber('Trade delay bars', config.tradeDelayBars),
    validateWholeNumber('Drift threshold bps', config.driftThresholdBps),
    validateRatio('Max turnover per rebalance', config.maxTurnoverPerRebalance),
    validatePercent('Drift threshold percent', config.driftThresholdPct),
    validateNonNegative('Minimum trade notional', config.minTradeNotional),
    validatePercent('Cash buffer percent', config.cashBufferPct, { upperExclusive: true }),
    validatePercent('Max turnover percent', config.maxTurnoverPct)
  ];

  return checks.find(Boolean) || null;
}

function validateRiskPolicy(policy: StrategyRiskPolicy): string | null {
  const ratioChecks: Array<[string, number | null | undefined]> = [
    ['stop-loss threshold', policy.stopLoss?.thresholdPct],
    ['stop-loss reduction', policy.stopLoss?.reductionPct],
    ['take-profit threshold', policy.takeProfit?.thresholdPct],
    ['take-profit reduction', policy.takeProfit?.reductionPct]
  ];

  for (const [label, value] of ratioChecks) {
    if (value === null || value === undefined) {
      continue;
    }
    if (value < 0 || value > 100) {
      return `${label} must be entered as a percentage between 0 and 100.`;
    }
  }

  if (!Number.isInteger(policy.reentry.cooldownBars) || policy.reentry.cooldownBars < 0) {
    return 'Reentry cooldown bars must be a nonnegative integer.';
  }
  if (policy.exposureLimits?.dailyLossLimitPct && policy.exposureLimits?.weeklyLossLimitPct) {
    if (policy.exposureLimits.weeklyLossLimitPct < policy.exposureLimits.dailyLossLimitPct) {
      return 'Weekly loss limit must be greater than or equal to daily loss limit.';
    }
  }
  if (policy.exposureLimits?.drawdownReducePct && policy.exposureLimits?.drawdownBlockPct) {
    if (policy.exposureLimits.drawdownBlockPct < policy.exposureLimits.drawdownReducePct) {
      return 'Drawdown block must be greater than or equal to drawdown reduce.';
    }
  }
  if (policy.tradingPermissions && !policy.tradingPermissions.allowedSides.length) {
    return 'At least one allowed side is required.';
  }
  if (policy.tradingPermissions && !policy.tradingPermissions.allowedAssetClasses.length) {
    return 'At least one allowed asset class is required.';
  }
  if (
    policy.tradingPermissions?.optionsMode &&
    policy.tradingPermissions.optionsMode !== 'blocked' &&
    !policy.tradingPermissions.allowedAssetClasses.includes('option')
  ) {
    return 'Option modes require option in allowed asset classes.';
  }
  if (
    policy.tradingPermissions?.allowLiveOrders &&
    !policy.tradingPermissions.requireOrderConfirmation
  ) {
    return 'Live orders require order confirmation.';
  }

  return null;
}

function validateExitRuleSet(config: ExitRuleSetConfig): string | null {
  const ids = new Set<string>();
  for (const rule of config.exits) {
    const id = String(rule.id || '').trim();
    if (!id) {
      return 'Every exit rule needs an id.';
    }
    if (ids.has(id)) {
      return `Exit rule id '${id}' is duplicated.`;
    }
    if (rule.type === 'rank_decay' && (!rule.rankThreshold || rule.rankThreshold < 1)) {
      return 'Rank decay exits require a positive rank threshold.';
    }
    ids.add(id);
  }
  return null;
}

function LibraryList<
  T extends {
    name: string;
    description?: string;
    version: number;
    archived?: boolean;
    isSystem?: boolean;
    updatedAt?: string | null;
  }
>({
  title,
  items,
  selectedName,
  isLoading,
  error,
  emptyTitle,
  emptyMessage,
  onCreate,
  onSelect
}: {
  title: string;
  items: T[];
  selectedName: string | null;
  isLoading: boolean;
  error: unknown;
  emptyTitle: string;
  emptyMessage: string;
  onCreate: () => void;
  onSelect: (name: string) => void;
}) {
  const errorMessage = formatSystemStatusText(error);

  return (
    <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
      <CardHeader className="border-b border-border/60">
        <div className="space-y-1">
          <CardTitle className="text-lg font-semibold">{title}</CardTitle>
          <CardDescription>Versioned definitions available for strategy pins.</CardDescription>
        </div>
        <CardAction>
          <Button type="button" variant="outline" size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 pt-5">
        {isLoading ? (
          <PageLoader text={`Loading ${title.toLowerCase()}...`} variant="panel" />
        ) : errorMessage ? (
          <StatePanel tone="error" title={`${title} Unavailable`} message={errorMessage} />
        ) : items.length === 0 ? (
          <StatePanel tone="empty" title={emptyTitle} message={emptyMessage} />
        ) : (
          items.map((item) => {
            const selected = selectedName === item.name;
            return (
              <button
                key={item.name}
                type="button"
                className={cn(
                  'w-full rounded-xl border px-4 py-4 text-left transition-colors',
                  selected
                    ? 'border-primary/40 bg-accent/30 shadow-sm'
                    : 'border-border/60 bg-background hover:bg-muted/25'
                )}
                onClick={() => onSelect(item.name)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="truncate font-mono text-sm font-semibold text-foreground">
                      {item.name}
                    </div>
                    <div className="text-sm leading-5 text-muted-foreground">
                      {item.description || 'No description provided.'}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={selected ? 'default' : 'outline'}>v{item.version}</Badge>
                    {item.isSystem ? <Badge variant="secondary">System</Badge> : null}
                    {item.archived ? <Badge variant="secondary">Archived</Badge> : null}
                  </div>
                </div>
                <div className="mt-3 text-xs text-muted-foreground">
                  Updated {formatTimestamp(item.updatedAt)}
                </div>
              </button>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

function RegimePolicyPanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<RegimePolicyConfigDetail>({
    policy: { name: '', description: '', version: 1 },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: { modelName: 'default-regime', modelVersion: 1, mode: 'observe_only' }
    },
    revisions: []
  });

  const listQuery = useQuery({
    queryKey: ['regime-policies'],
    queryFn: ({ signal }) => regimePolicyApi.listRegimePolicies(signal)
  });
  const detailQuery = useQuery({
    queryKey: ['regime-policies', 'detail', selectedName],
    queryFn: ({ signal }) => regimePolicyApi.getRegimePolicyDetail(String(selectedName), signal),
    enabled: Boolean(selectedName)
  });

  useEffect(() => {
    if (!selectedName && listQuery.data?.length) {
      setSelectedName(listQuery.data[0].name);
    }
  }, [listQuery.data, selectedName]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft({
      policy: { name: '', description: '', version: 1 },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: { modelName: 'default-regime', modelVersion: 1, mode: 'observe_only' }
      },
      revisions: []
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const nameError = validateName(draft.policy.name);
      if (nameError) {
        throw new Error(nameError);
      }
      const config = draft.activeRevision?.config;
      if (!config?.modelName?.trim()) {
        throw new Error('Regime model name is required.');
      }
      if (!config.modelVersion || config.modelVersion < 1) {
        throw new Error('Regime model version must be a positive integer.');
      }
      if (config.mode === 'activation_gate' && !config.activation) {
        throw new Error('Activation gate mode requires activation rules.');
      }

      return regimePolicyApi.saveRegimePolicy({
        name: draft.policy.name.trim(),
        description: draft.policy.description || '',
        config: {
          modelName: config.modelName.trim(),
          modelVersion: config.modelVersion,
          mode: config.mode,
          activation: config.mode === 'activation_gate' ? config.activation : undefined
        }
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['regime-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(draft.policy.name.trim());
      setDraft((current) => ({
        ...current,
        policy: { ...current.policy, version: result.version }
      }));
      toast.success(`Regime policy ${draft.policy.name} saved`);
    },
    onError: (error) =>
      toast.error(`Failed to save regime policy: ${formatSystemStatusText(error)}`)
  });

  const archiveMutation = useMutation({
    mutationFn: (name: string) => regimePolicyApi.archiveRegimePolicy(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['regime-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(null);
      createDraft();
      toast.success(`Regime policy ${name} archived`);
    },
    onError: (error) =>
      toast.error(`Failed to archive regime policy: ${formatSystemStatusText(error)}`)
  });

  const config = draft.activeRevision?.config || {
    modelName: 'default-regime',
    modelVersion: 1,
    mode: 'observe_only' as const
  };
  const activation = config.activation || {
    allowedRegimes: [],
    blockedRegimes: [],
    honorModelHalt: true,
    blockWhenUnclassified: true,
    inactiveAction: 'target_zero' as const
  };
  const updateConfig = (nextConfig: RegimePolicyConfig) =>
    setDraft((current) => ({
      ...current,
      activeRevision: {
        ...(current.activeRevision || { name: current.policy.name, version: 1 }),
        config: nextConfig
      }
    }));
  const updateActivationList = (
    field: 'allowedRegimes' | 'blockedRegimes',
    regime: RegimeCode,
    checked: boolean
  ) => {
    const currentValues = new Set(activation[field] || []);
    if (checked) {
      currentValues.add(regime);
    } else {
      currentValues.delete(regime);
    }
    updateConfig({
      ...config,
      activation: {
        ...activation,
        [field]: Array.from(currentValues)
      }
    });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <LibraryList
        title="Regime Policy Library"
        items={listQuery.data || []}
        selectedName={selectedName}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        emptyTitle="No Regime Policies"
        emptyMessage="Create a policy that pins a regime model revision in observe-only mode."
        onCreate={createDraft}
        onSelect={setSelectedName}
      />

      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle className="text-lg font-semibold">Regime Policy Editor</CardTitle>
            <CardDescription>
              Reference a published regime model revision and optionally gate strategy activation.
            </CardDescription>
          </div>
          <CardAction>
            <Badge variant="outline">v{draft.policy.version || 1}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading regime policy..." variant="panel" />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="regime-policy-name">Policy Name</Label>
                  <Input
                    id="regime-policy-name"
                    readOnly={Boolean(selectedName)}
                    value={draft.policy.name}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, name: event.target.value }
                      }))
                    }
                    placeholder="e.g. observe-default-regime"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="regime-policy-description">Description</Label>
                  <Input
                    id="regime-policy-description"
                    value={draft.policy.description || ''}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, description: event.target.value }
                      }))
                    }
                    placeholder="Describe when this policy should be used."
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_180px_180px]">
                <div className="grid gap-2">
                  <Label htmlFor="regime-policy-model">Regime Model</Label>
                  <Input
                    id="regime-policy-model"
                    value={config.modelName}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        activeRevision: {
                          ...(current.activeRevision || { name: current.policy.name, version: 1 }),
                          config: { ...config, modelName: event.target.value }
                        }
                      }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="regime-policy-model-version">Model Version</Label>
                  <Input
                    id="regime-policy-model-version"
                    type="number"
                    min={1}
                    value={config.modelVersion ?? ''}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        activeRevision: {
                          ...(current.activeRevision || { name: current.policy.name, version: 1 }),
                          config: { ...config, modelVersion: normalizeNumber(event.target.value) }
                        }
                      }))
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="regime-policy-mode">Mode</Label>
                  <Select
                    value={config.mode}
                    onValueChange={(value) =>
                      updateConfig({
                        ...config,
                        mode: value as RegimePolicyConfig['mode'],
                        activation: value === 'activation_gate' ? activation : undefined
                      })
                    }
                  >
                    <SelectTrigger id="regime-policy-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="observe_only">Observe Only</SelectItem>
                      <SelectItem value="activation_gate">Activation Gate</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {config.mode === 'activation_gate' ? (
                <div className="grid gap-4 border-t border-border/60 pt-5 lg:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <Label>Allowed Regimes</Label>
                      <p className="text-xs text-muted-foreground">
                        Empty allows any regime not blocked below.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {REGIME_CODE_OPTIONS.map((option) => (
                        <label
                          key={`allowed-${option.value}`}
                          className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                        >
                          <Checkbox
                            checked={activation.allowedRegimes?.includes(option.value) || false}
                            onCheckedChange={(checked) =>
                              updateActivationList('allowedRegimes', option.value, Boolean(checked))
                            }
                          />
                          <span>{option.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <Label>Blocked Regimes</Label>
                      <p className="text-xs text-muted-foreground">
                        Blocked regimes target-zero the strategy sleeve.
                      </p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {REGIME_CODE_OPTIONS.map((option) => (
                        <label
                          key={`blocked-${option.value}`}
                          className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-sm"
                        >
                          <Checkbox
                            checked={activation.blockedRegimes?.includes(option.value) || false}
                            onCheckedChange={(checked) =>
                              updateActivationList('blockedRegimes', option.value, Boolean(checked))
                            }
                          />
                          <span>{option.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 lg:col-span-2">
                    <label className="flex items-center gap-3 rounded-md border border-border/60 px-3 py-2 text-sm">
                      <Checkbox
                        checked={activation.honorModelHalt}
                        onCheckedChange={(checked) =>
                          updateConfig({
                            ...config,
                            activation: { ...activation, honorModelHalt: Boolean(checked) }
                          })
                        }
                      />
                      <span>Honor model halt</span>
                    </label>
                    <label className="flex items-center gap-3 rounded-md border border-border/60 px-3 py-2 text-sm">
                      <Checkbox
                        checked={activation.blockWhenUnclassified}
                        onCheckedChange={(checked) =>
                          updateConfig({
                            ...config,
                            activation: { ...activation, blockWhenUnclassified: Boolean(checked) }
                          })
                        }
                      />
                      <span>Block unclassified</span>
                    </label>
                    <Badge variant="secondary">Inactive action: target zero</Badge>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap justify-between gap-3 border-t border-border/60 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedName && archiveMutation.mutate(selectedName)}
                  disabled={!selectedName || archiveMutation.isPending}
                >
                  <Archive className="h-4 w-4" />
                  {archiveMutation.isPending ? 'Archiving...' : 'Archive'}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Regime Policy'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RebalancePolicyPanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<RebalancePolicyDetail>({
    policy: { name: '', description: '', version: 1 },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: DEFAULT_REBALANCE_POLICY
    },
    revisions: []
  });

  const listQuery = useQuery({
    queryKey: ['rebalance-policies'],
    queryFn: ({ signal }) => rebalancePolicyApi.listRebalancePolicies(signal)
  });
  const detailQuery = useQuery({
    queryKey: ['rebalance-policies', 'detail', selectedName],
    queryFn: ({ signal }) =>
      rebalancePolicyApi.getRebalancePolicyDetail(String(selectedName), signal),
    enabled: Boolean(selectedName)
  });

  useEffect(() => {
    if (!selectedName && listQuery.data?.length) {
      setSelectedName(listQuery.data[0].name);
    }
  }, [listQuery.data, selectedName]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft({
      policy: { name: '', description: '', version: 1 },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: DEFAULT_REBALANCE_POLICY
      },
      revisions: []
    });
  };

  const config = draft.activeRevision?.config || DEFAULT_REBALANCE_POLICY;
  const setConfig = (patch: Partial<RebalancePolicy>) => {
    setDraft((current) => ({
      ...current,
      activeRevision: {
        ...(current.activeRevision || { name: current.policy.name, version: 1, description: '' }),
        config: {
          ...DEFAULT_REBALANCE_POLICY,
          ...config,
          ...patch
        }
      }
    }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const nameError = validateName(draft.policy.name);
      if (nameError) {
        throw new Error(nameError);
      }
      if (!config.cadence || !config.dayRule || !config.anchor) {
        throw new Error('Cadence, day rule, and anchor are required.');
      }
      const policyError = validateRebalancePolicy(config);
      if (policyError) {
        throw new Error(policyError);
      }

      return rebalancePolicyApi.saveRebalancePolicy({
        name: draft.policy.name.trim(),
        description: draft.policy.description || '',
        config: {
          ...DEFAULT_REBALANCE_POLICY,
          ...config
        }
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rebalance-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(draft.policy.name.trim());
      setDraft((current) => ({
        ...current,
        policy: { ...current.policy, version: result.version }
      }));
      toast.success(`Rebalance policy ${draft.policy.name} saved`);
    },
    onError: (error) =>
      toast.error(`Failed to save rebalance policy: ${formatSystemStatusText(error)}`)
  });

  const archiveMutation = useMutation({
    mutationFn: (name: string) => rebalancePolicyApi.archiveRebalancePolicy(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rebalance-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(null);
      createDraft();
      toast.success(`Rebalance policy ${name} archived`);
    },
    onError: (error) =>
      toast.error(`Failed to archive rebalance policy: ${formatSystemStatusText(error)}`)
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <LibraryList
        title="Rebalance Policy Library"
        items={listQuery.data || []}
        selectedName={selectedName}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        emptyTitle="No Rebalance Policies"
        emptyMessage="Create reusable daily, weekly, monthly, or quarterly rebalance policies for backtest grids."
        onCreate={createDraft}
        onSelect={setSelectedName}
      />

      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle className="text-lg font-semibold">Rebalance Policy Editor</CardTitle>
            <CardDescription>
              Define reusable calendar cadence, signal anchor, execution delay, drift, and turnover
              controls.
            </CardDescription>
          </div>
          <CardAction>
            <Badge variant="outline">v{draft.policy.version || 1}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading rebalance policy..." variant="panel" />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-name"
                    label="Policy Name"
                    tooltip={REBALANCE_POLICY_HELP.policyName}
                  />
                  <Input
                    id="rebalance-policy-name"
                    readOnly={Boolean(selectedName)}
                    value={draft.policy.name}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, name: event.target.value }
                      }))
                    }
                    placeholder="e.g. monthly_last_trading_day"
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-description"
                    label="Description"
                    tooltip={REBALANCE_POLICY_HELP.description}
                  />
                  <Input
                    id="rebalance-policy-description"
                    value={draft.policy.description || ''}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, description: event.target.value }
                      }))
                    }
                    placeholder="Describe the rebalance use case."
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-cadence"
                    label="Cadence"
                    tooltip={REBALANCE_POLICY_HELP.cadence}
                  />
                  <Select
                    value={config.cadence || 'monthly'}
                    onValueChange={(value) =>
                      setConfig({ cadence: value as RebalancePolicy['cadence'] })
                    }
                  >
                    <SelectTrigger id="rebalance-policy-cadence">
                      <SelectValue />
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
                  <FieldLabel
                    htmlFor="rebalance-policy-day-rule"
                    label="Day Rule"
                    tooltip={REBALANCE_POLICY_HELP.dayRule}
                  />
                  <Select
                    value={config.dayRule || 'last_trading_day'}
                    onValueChange={(value) =>
                      setConfig({ dayRule: value as RebalancePolicy['dayRule'] })
                    }
                  >
                    <SelectTrigger id="rebalance-policy-day-rule">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="first_trading_day">First Trading Day</SelectItem>
                      <SelectItem value="last_trading_day">Last Trading Day</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-anchor"
                    label="Anchor"
                    tooltip={REBALANCE_POLICY_HELP.anchor}
                  />
                  <Select
                    value={config.anchor || 'next_open'}
                    onValueChange={(value) =>
                      setConfig({ anchor: value as RebalancePolicy['anchor'] })
                    }
                  >
                    <SelectTrigger id="rebalance-policy-anchor">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="close">Close Signal</SelectItem>
                      <SelectItem value="next_open">Next Open</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-delay"
                    label="Trade Delay Bars"
                    tooltip={REBALANCE_POLICY_HELP.tradeDelayBars}
                  />
                  <Input
                    id="rebalance-policy-delay"
                    type="number"
                    min={0}
                    value={config.tradeDelayBars ?? 0}
                    onChange={(event) =>
                      setConfig({ tradeDelayBars: normalizeNumber(event.target.value) ?? 0 })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-drift"
                    label="Drift Threshold Bps"
                    tooltip={REBALANCE_POLICY_HELP.driftThresholdBps}
                  />
                  <Input
                    id="rebalance-policy-drift"
                    type="number"
                    min={0}
                    value={config.driftThresholdBps ?? ''}
                    onChange={(event) =>
                      setConfig({ driftThresholdBps: normalizeNumber(event.target.value) })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-turnover"
                    label="Max Turnover Ratio"
                    tooltip={REBALANCE_POLICY_HELP.maxTurnoverRatio}
                  />
                  <Input
                    id="rebalance-policy-turnover"
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    value={config.maxTurnoverPerRebalance ?? ''}
                    onChange={(event) =>
                      setConfig({ maxTurnoverPerRebalance: normalizeNumber(event.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-min-notional"
                    label="Min Trade Notional"
                    tooltip={REBALANCE_POLICY_HELP.minTradeNotional}
                  />
                  <Input
                    id="rebalance-policy-min-notional"
                    type="number"
                    min={0}
                    step={100}
                    value={config.minTradeNotional ?? 0}
                    onChange={(event) =>
                      setConfig({ minTradeNotional: normalizeNumber(event.target.value) ?? 0 })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-cash-buffer"
                    label="Cash Buffer %"
                    tooltip={REBALANCE_POLICY_HELP.cashBufferPct}
                  />
                  <Input
                    id="rebalance-policy-cash-buffer"
                    type="number"
                    min={0}
                    max={99.99}
                    step={0.01}
                    value={config.cashBufferPct ?? 0}
                    onChange={(event) =>
                      setConfig({ cashBufferPct: normalizeNumber(event.target.value) ?? 0 })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="rebalance-policy-turnover-pct"
                    label="Max Turnover %"
                    tooltip={REBALANCE_POLICY_HELP.maxTurnoverPct}
                  />
                  <Input
                    id="rebalance-policy-turnover-pct"
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    value={config.maxTurnoverPct ?? ''}
                    onChange={(event) =>
                      setConfig({ maxTurnoverPct: normalizeNumber(event.target.value) })
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2">
                <div className="flex items-start gap-3 text-sm">
                  <Checkbox
                    id="rebalance-policy-allow-partial"
                    checked={config.allowPartialRebalance}
                    onCheckedChange={(checked) =>
                      setConfig({ allowPartialRebalance: checked === true })
                    }
                  />
                  <div>
                    <FieldLabel
                      htmlFor="rebalance-policy-allow-partial"
                      label="Allow Partial Rebalance"
                      tooltip={REBALANCE_POLICY_HELP.allowPartialRebalance}
                    />
                    <span className="text-xs text-muted-foreground">
                      Permit the runtime to submit a valid subset when constraints block the full
                      trade list.
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-3 text-sm">
                  <Checkbox
                    id="rebalance-policy-close-removed"
                    checked={config.closeRemovedPositions}
                    onCheckedChange={(checked) =>
                      setConfig({ closeRemovedPositions: checked === true })
                    }
                  />
                  <div>
                    <FieldLabel
                      htmlFor="rebalance-policy-close-removed"
                      label="Close Removed Positions"
                      tooltip={REBALANCE_POLICY_HELP.closeRemovedPositions}
                    />
                    <span className="text-xs text-muted-foreground">
                      Exit holdings that leave the target universe during a scheduled rebalance.
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-4">
                <div>
                  <MetadataLabel
                    label="Active Version"
                    tooltip={REBALANCE_POLICY_HELP.activeVersion}
                  />
                  <div className="mt-1 text-sm font-medium">
                    v{draft.activeRevision?.version || draft.policy.version || 1}
                  </div>
                </div>
                <div>
                  <MetadataLabel label="Created" tooltip={REBALANCE_POLICY_HELP.created} />
                  <div className="mt-1 text-sm font-medium">
                    {formatTimestamp(draft.activeRevision?.createdAt)}
                  </div>
                </div>
                <div>
                  <MetadataLabel label="Created By" tooltip={REBALANCE_POLICY_HELP.createdBy} />
                  <div className="mt-1 text-sm font-medium">
                    {draft.activeRevision?.createdBy || 'Unknown'}
                  </div>
                </div>
                <div>
                  <MetadataLabel label="Config Hash" tooltip={REBALANCE_POLICY_HELP.configHash} />
                  <div className="mt-1 break-all font-mono text-xs">
                    {draft.activeRevision?.configHash || 'Not provided'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-3 border-t border-border/60 pt-5">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => selectedName && archiveMutation.mutate(selectedName)}
                    disabled={!selectedName || archiveMutation.isPending}
                  >
                    <Archive className="h-4 w-4" />
                    {archiveMutation.isPending ? 'Archiving...' : 'Archive'}
                  </Button>
                  <HelpTooltip label="Archive">{REBALANCE_POLICY_HELP.archive}</HelpTooltip>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => saveMutation.mutate()}
                    disabled={saveMutation.isPending}
                  >
                    <Save className="h-4 w-4" />
                    {saveMutation.isPending ? 'Saving...' : 'Save Rebalance Policy'}
                  </Button>
                  <HelpTooltip label="Save Rebalance Policy">
                    {REBALANCE_POLICY_HELP.save}
                  </HelpTooltip>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RiskProfilePanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<StrategyRiskProfileDetail>(buildDefaultRiskProfileDetail);

  const listQuery = useQuery({
    queryKey: ['strategy-risk-profiles'],
    queryFn: ({ signal }) => strategyRiskProfileApi.listStrategyRiskProfiles(signal)
  });
  const detailQuery = useQuery({
    queryKey: ['strategy-risk-profiles', 'detail', selectedName],
    queryFn: ({ signal }) =>
      strategyRiskProfileApi.getStrategyRiskProfileDetail(String(selectedName), signal),
    enabled: Boolean(selectedName)
  });

  useEffect(() => {
    if (!selectedName && listQuery.data?.length) {
      setSelectedName(listQuery.data[0].name);
    }
  }, [listQuery.data, selectedName]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft(buildDefaultRiskProfileDetail());
  };

  const rawPositionPolicy = draft.config.positionPolicy || buildDefaultPositionPolicy();
  const positionPolicy: StrategyPositionPolicy = {
    ...buildDefaultPositionPolicy(),
    ...rawPositionPolicy,
    allowedAssetClasses: rawPositionPolicy.allowedAssetClasses?.length
      ? rawPositionPolicy.allowedAssetClasses
      : buildDefaultPositionPolicy().allowedAssetClasses
  };
  const targetPositionSize = normalizeSizeLimit(positionPolicy.targetPositionSize, 5);
  const maxPositionSize = normalizeSizeLimit(positionPolicy.maxPositionSize, 8);
  const systemLocked = Boolean(selectedName && draft.isSystem);

  const updateDraft = (updates: Partial<StrategyRiskProfileDetail>) => {
    setDraft((current) => ({ ...current, ...updates }));
  };
  const updatePositionPolicy = (updates: Partial<StrategyPositionPolicy>) => {
    setDraft((current) => ({
      ...current,
      config: {
        ...current.config,
        positionPolicy: {
          ...(current.config.positionPolicy || buildDefaultPositionPolicy()),
          ...updates
        }
      }
    }));
  };
  const updateSizeLimit = (
    field: 'targetPositionSize' | 'maxPositionSize',
    updates: Partial<StrategyPositionSizeLimit>
  ) => {
    const currentLimit = normalizeSizeLimit(
      positionPolicy[field],
      field === 'targetPositionSize' ? 5 : 8
    );
    updatePositionPolicy({ [field]: { ...currentLimit, ...updates } });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const nameError = validateName(draft.name);
      if (nameError) {
        throw new Error(nameError);
      }
      const validationError = validateRiskProfile(draft);
      if (validationError) {
        throw new Error(validationError);
      }

      return strategyRiskProfileApi.saveStrategyRiskProfile({
        name: draft.name.trim(),
        description: draft.description || '',
        config: {
          presetClass: draft.config.presetClass,
          positionPolicy
        }
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['strategy-risk-profiles'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(draft.name.trim());
      setDraft((current) => ({ ...current, version: result.version, isSystem: false }));
      toast.success(`Risk profile ${draft.name} saved`);
    },
    onError: (error) => toast.error(`Failed to save risk profile: ${formatSystemStatusText(error)}`)
  });

  const deleteMutation = useMutation({
    mutationFn: (name: string) => strategyRiskProfileApi.deleteStrategyRiskProfile(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['strategy-risk-profiles'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      createDraft();
      toast.success(`Risk profile ${name} deleted`);
    },
    onError: (error) =>
      toast.error(`Failed to delete risk profile: ${formatSystemStatusText(error)}`)
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <LibraryList
        title="Risk Profile Library"
        items={listQuery.data || []}
        selectedName={selectedName}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        emptyTitle="No Risk Profiles"
        emptyMessage="Create a reusable position sizing profile for strategy revisions."
        onCreate={createDraft}
        onSelect={setSelectedName}
      />

      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle className="text-lg font-semibold">Position Sizing Profile</CardTitle>
            <CardDescription>
              Publish StrategyRiskProfileConfig snapshots for target size, maximum size, open
              position count, allowed asset classes, and order confirmation.
            </CardDescription>
          </div>
          <CardAction>
            <Badge variant={draft.isSystem ? 'secondary' : 'outline'}>
              {draft.isSystem ? 'System' : `v${draft.version || 1}`}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading risk profile..." variant="panel" />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-name">Profile Name</Label>
                  <Input
                    id="risk-profile-name"
                    readOnly={Boolean(selectedName)}
                    value={draft.name}
                    onChange={(event) => updateDraft({ name: event.target.value })}
                    placeholder="e.g. balanced-sizing"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-description">Description</Label>
                  <Input
                    id="risk-profile-description"
                    disabled={systemLocked}
                    value={draft.description || ''}
                    onChange={(event) => updateDraft({ description: event.target.value })}
                    placeholder="Describe sizing intent and desk use."
                  />
                </div>
              </div>

              <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-5">
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-preset">Preset Class</Label>
                  <Select
                    value={draft.config.presetClass}
                    disabled={systemLocked}
                    onValueChange={(value) =>
                      setDraft((current) => ({
                        ...current,
                        presetClass: value as StrategyRiskPresetClass,
                        config: {
                          ...current.config,
                          presetClass: value as StrategyRiskPresetClass
                        }
                      }))
                    }
                  >
                    <SelectTrigger id="risk-profile-preset">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RISK_PROFILE_PRESET_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-target-mode">Target Mode</Label>
                  <Select
                    value={targetPositionSize.mode}
                    disabled={systemLocked}
                    onValueChange={(value) =>
                      updateSizeLimit('targetPositionSize', {
                        mode: value as StrategyPositionSizeMode
                      })
                    }
                  >
                    <SelectTrigger id="risk-profile-target-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POSITION_SIZE_MODE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-target-value">Target Size</Label>
                  <Input
                    id="risk-profile-target-value"
                    type="number"
                    min={0}
                    step="0.1"
                    disabled={systemLocked}
                    value={String(targetPositionSize.value)}
                    onChange={(event) =>
                      updateSizeLimit('targetPositionSize', {
                        value: normalizeNumber(event.target.value) ?? 0
                      })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-max-mode">Max Mode</Label>
                  <Select
                    value={maxPositionSize.mode}
                    disabled={systemLocked}
                    onValueChange={(value) =>
                      updateSizeLimit('maxPositionSize', {
                        mode: value as StrategyPositionSizeMode
                      })
                    }
                  >
                    <SelectTrigger id="risk-profile-max-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POSITION_SIZE_MODE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-max-value">Max Size</Label>
                  <Input
                    id="risk-profile-max-value"
                    type="number"
                    min={0}
                    step="0.1"
                    disabled={systemLocked}
                    value={String(maxPositionSize.value)}
                    onChange={(event) =>
                      updateSizeLimit('maxPositionSize', {
                        value: normalizeNumber(event.target.value) ?? 0
                      })
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-profile-open-positions">Max Open Positions</Label>
                  <Input
                    id="risk-profile-open-positions"
                    type="number"
                    min={1}
                    step={1}
                    disabled={systemLocked}
                    value={positionPolicy.maxOpenPositions ?? ''}
                    onChange={(event) =>
                      updatePositionPolicy({
                        maxOpenPositions: normalizeNumber(event.target.value)
                      })
                    }
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Allowed Asset Classes</Label>
                  <div className="flex flex-wrap gap-2">
                    {RISK_ASSET_CLASS_OPTIONS.map((assetClass) => {
                      const selected = positionPolicy.allowedAssetClasses.includes(assetClass);
                      return (
                        <Button
                          key={assetClass}
                          type="button"
                          size="sm"
                          disabled={systemLocked}
                          variant={selected ? 'default' : 'outline'}
                          aria-pressed={selected}
                          onClick={() => {
                            const nextAssetClasses = selected
                              ? positionPolicy.allowedAssetClasses.filter(
                                  (value) => value !== assetClass
                                )
                              : [...positionPolicy.allowedAssetClasses, assetClass];
                            updatePositionPolicy({
                              allowedAssetClasses: Array.from(new Set(nextAssetClasses))
                            });
                          }}
                        >
                          {assetClass}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-center gap-3 self-end rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
                  <Checkbox
                    checked={positionPolicy.requireOrderConfirmation}
                    disabled={systemLocked}
                    onCheckedChange={(checked) =>
                      updatePositionPolicy({ requireOrderConfirmation: Boolean(checked) })
                    }
                  />
                  <span>Require Order Confirmation</span>
                </label>
              </div>

              <div className="flex flex-wrap justify-between gap-3 border-t border-border/60 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedName && deleteMutation.mutate(selectedName)}
                  disabled={!selectedName || systemLocked || deleteMutation.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                  {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={systemLocked || saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Risk Profile'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RiskPolicyPanel() {
  return (
    <div className="space-y-6">
      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader>
          <div>
            <CardTitle className="text-xl font-semibold">Strategy Risk Controls</CardTitle>
            <CardDescription>
              Manage position sizing profiles, NAV circuit breakers, rebalance guardrails, exit
              rules, and diagnostics as separate reusable strategy controls.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>

      <RiskProfilePanel />
      <RiskPolicyLibraryPanel />
    </div>
  );
}

function RiskPolicyLibraryPanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<RiskPolicyConfigDetail>({
    policy: { name: '', description: '', version: 1 },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: { policy: buildDefaultRiskPolicy() }
    },
    revisions: []
  });

  const listQuery = useQuery({
    queryKey: ['risk-policies'],
    queryFn: ({ signal }) => riskPolicyApi.listRiskPolicies(signal)
  });
  const detailQuery = useQuery({
    queryKey: ['risk-policies', 'detail', selectedName],
    queryFn: ({ signal }) => riskPolicyApi.getRiskPolicyDetail(String(selectedName), signal),
    enabled: Boolean(selectedName)
  });

  useEffect(() => {
    if (!selectedName && listQuery.data?.length) {
      setSelectedName(listQuery.data[0].name);
    }
  }, [listQuery.data, selectedName]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft({
      policy: { name: '', description: '', version: 1 },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: { policy: buildDefaultRiskPolicy() }
      },
      revisions: []
    });
  };

  const policy = draft.activeRevision?.config.policy || buildDefaultRiskPolicy();
  const stopLoss = policy.stopLoss || buildDefaultRiskPolicy().stopLoss;
  const takeProfit = policy.takeProfit || buildDefaultRiskPolicy().takeProfit;
  const exposureLimits = policy.exposureLimits || buildDefaultRiskPolicy().exposureLimits || {};
  const tradingPermissions =
    policy.tradingPermissions || buildDefaultRiskPolicy().tradingPermissions;
  const liquidityLimits = policy.liquidityLimits || buildDefaultRiskPolicy().liquidityLimits || {};
  const dataQualityGates = policy.dataQualityGates || buildDefaultRiskPolicy().dataQualityGates;
  const auditPolicy = policy.audit || buildDefaultRiskPolicy().audit;

  const updatePolicy = (updater: (current: StrategyRiskPolicy) => StrategyRiskPolicy) => {
    setDraft((current) => ({
      ...current,
      activeRevision: {
        ...(current.activeRevision || { name: current.policy.name, version: 1 }),
        config: {
          policy: updater(current.activeRevision?.config.policy || buildDefaultRiskPolicy())
        }
      }
    }));
  };

  const updateExposureLimit = (
    field: keyof NonNullable<StrategyRiskPolicy['exposureLimits']>,
    value: number | null
  ) =>
    updatePolicy((current) => ({
      ...current,
      exposureLimits: { ...(current.exposureLimits || exposureLimits), [field]: value }
    }));
  const updateLiquidityLimit = (
    field: keyof NonNullable<StrategyRiskPolicy['liquidityLimits']>,
    value: number | null
  ) =>
    updatePolicy((current) => ({
      ...current,
      liquidityLimits: { ...(current.liquidityLimits || liquidityLimits), [field]: value }
    }));
  const updateDataQualityGate = (
    field: keyof NonNullable<StrategyRiskPolicy['dataQualityGates']>,
    value: number | boolean | string | string[] | null
  ) =>
    updatePolicy((current) => ({
      ...current,
      dataQualityGates: {
        ...(current.dataQualityGates ||
          dataQualityGates || {
            requireSymbolIdentityLock: true,
            corporateActionPolicy: 'freeze',
            requiredAdjustmentStatuses: []
          }),
        [field]: value
      } as NonNullable<StrategyRiskPolicy['dataQualityGates']>
    }));

  const saveMutation = useMutation({
    mutationFn: () => {
      const nameError = validateName(draft.policy.name);
      if (nameError) {
        throw new Error(nameError);
      }
      const validationError = validateRiskPolicy(policy);
      if (validationError) {
        throw new Error(validationError);
      }

      return riskPolicyApi.saveRiskPolicy({
        name: draft.policy.name.trim(),
        description: draft.policy.description || '',
        config: { policy }
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['risk-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(draft.policy.name.trim());
      setDraft((current) => ({
        ...current,
        policy: { ...current.policy, version: result.version }
      }));
      toast.success(`Risk policy ${draft.policy.name} saved`);
    },
    onError: (error) => toast.error(`Failed to save risk policy: ${formatSystemStatusText(error)}`)
  });

  const archiveMutation = useMutation({
    mutationFn: (name: string) => riskPolicyApi.archiveRiskPolicy(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['risk-policies'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      createDraft();
      toast.success(`Risk policy ${name} archived`);
    },
    onError: (error) =>
      toast.error(`Failed to archive risk policy: ${formatSystemStatusText(error)}`)
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <LibraryList
        title="NAV Circuit Breaker Library"
        items={listQuery.data || []}
        selectedName={selectedName}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        emptyTitle="No Risk Policies"
        emptyMessage="Create reusable NAV tripwires for drawdown, take-profit, cooldown, and reentry approval."
        onCreate={createDraft}
        onSelect={setSelectedName}
      />

      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle className="text-lg font-semibold">NAV Circuit Breaker Policy</CardTitle>
            <CardDescription>
              Publish reusable StrategyRiskPolicy tripwires that strategies pin by version.
            </CardDescription>
          </div>
          <CardAction>
            <Badge variant="outline">v{draft.policy.version || 1}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading risk policy..." variant="panel" />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="risk-policy-name">Policy Name</Label>
                  <Input
                    id="risk-policy-name"
                    readOnly={Boolean(selectedName)}
                    value={draft.policy.name}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, name: event.target.value }
                      }))
                    }
                    placeholder="e.g. balanced-risk"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="risk-policy-description">Description</Label>
                  <Input
                    id="risk-policy-description"
                    value={draft.policy.description || ''}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        policy: { ...current.policy, description: event.target.value }
                      }))
                    }
                    placeholder="Describe limit intent and desk use."
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-background px-3 py-2 text-sm">
                  <Checkbox
                    checked={policy.enabled}
                    onCheckedChange={(checked) =>
                      updatePolicy((current) => ({ ...current, enabled: Boolean(checked) }))
                    }
                  />
                  <span>Enabled</span>
                </label>
                <div className="grid gap-2 md:col-span-2">
                  <Label htmlFor="risk-policy-scope">Scope</Label>
                  <Select
                    value={policy.scope}
                    onValueChange={(value) =>
                      updatePolicy((current) => ({
                        ...current,
                        scope: value as StrategyRiskPolicy['scope']
                      }))
                    }
                  >
                    <SelectTrigger id="risk-policy-scope">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="strategy">Strategy</SelectItem>
                      <SelectItem value="sleeve">Sleeve</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="grid gap-2 md:col-span-2">
                  <Label htmlFor="risk-policy-operating-mode">Operating Mode</Label>
                  <Select
                    value={policy.operatingMode || 'core_diversified_long'}
                    onValueChange={(value) =>
                      updatePolicy((current) => ({
                        ...current,
                        operatingMode: value as RiskPolicyOperatingMode
                      }))
                    }
                  >
                    <SelectTrigger id="risk-policy-operating-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RISK_OPERATING_MODE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {(
                  [
                    ['maxGrossExposurePct', 'Gross %'],
                    ['maxNetExposurePct', 'Net %'],
                    ['maxSingleNamePct', 'Single Name %'],
                    ['maxSectorPct', 'Sector %'],
                    ['maxCorrelatedClusterPct', 'Cluster %'],
                    ['dailyLossLimitPct', 'Daily Loss %'],
                    ['weeklyLossLimitPct', 'Weekly Loss %'],
                    ['drawdownBlockPct', 'Drawdown Block %']
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="grid gap-2">
                    <Label htmlFor={`risk-policy-${field}`}>{label}</Label>
                    <Input
                      id={`risk-policy-${field}`}
                      type="number"
                      min={0}
                      step="0.1"
                      value={exposureLimits[field] ?? ''}
                      onChange={(event) =>
                        updateExposureLimit(field, normalizeNumber(event.target.value))
                      }
                    />
                  </div>
                ))}
              </div>

              {tradingPermissions ? (
                <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Allowed Sides</Label>
                    <div className="flex flex-wrap gap-2">
                      {RISK_SIDE_OPTIONS.map((side) => {
                        const selected = tradingPermissions.allowedSides.includes(side);
                        return (
                          <Button
                            key={side}
                            type="button"
                            size="sm"
                            variant={selected ? 'default' : 'outline'}
                            aria-pressed={selected}
                            onClick={() =>
                              updatePolicy((current) => {
                                const currentPermissions =
                                  current.tradingPermissions || tradingPermissions;
                                const nextSides = selected
                                  ? currentPermissions.allowedSides.filter(
                                      (value) => value !== side
                                    )
                                  : [...currentPermissions.allowedSides, side];
                                return {
                                  ...current,
                                  tradingPermissions: {
                                    ...currentPermissions,
                                    allowedSides: Array.from(new Set(nextSides))
                                  }
                                };
                              })
                            }
                          >
                            {side}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Allowed Asset Classes</Label>
                    <div className="flex flex-wrap gap-2">
                      {RISK_ASSET_CLASS_OPTIONS.map((assetClass) => {
                        const selected =
                          tradingPermissions.allowedAssetClasses.includes(assetClass);
                        return (
                          <Button
                            key={assetClass}
                            type="button"
                            size="sm"
                            variant={selected ? 'default' : 'outline'}
                            aria-pressed={selected}
                            onClick={() =>
                              updatePolicy((current) => {
                                const currentPermissions =
                                  current.tradingPermissions || tradingPermissions;
                                const nextAssetClasses = selected
                                  ? currentPermissions.allowedAssetClasses.filter(
                                      (value) => value !== assetClass
                                    )
                                  : [...currentPermissions.allowedAssetClasses, assetClass];
                                return {
                                  ...current,
                                  tradingPermissions: {
                                    ...currentPermissions,
                                    allowedAssetClasses: Array.from(new Set(nextAssetClasses))
                                  }
                                };
                              })
                            }
                          >
                            {assetClass}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="risk-policy-options-mode">Options Mode</Label>
                    <Select
                      value={tradingPermissions.optionsMode}
                      onValueChange={(value) =>
                        updatePolicy((current) => ({
                          ...current,
                          tradingPermissions: {
                            ...(current.tradingPermissions || tradingPermissions),
                            optionsMode: value as StrategyRiskOptionMode
                          }
                        }))
                      }
                    >
                      <SelectTrigger id="risk-policy-options-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RISK_OPTION_MODE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="risk-policy-audit-retention">Audit Retention Days</Label>
                    <Input
                      id="risk-policy-audit-retention"
                      type="number"
                      min={1}
                      step={1}
                      value={auditPolicy?.auditRetentionDays ?? 2555}
                      onChange={(event) =>
                        updatePolicy((current) => ({
                          ...current,
                          audit: {
                            ...(current.audit ||
                              auditPolicy || {
                                requirePolicySnapshotHash: true,
                                recordTriggeredOverlays: true
                              }),
                            auditRetentionDays: normalizeNumber(event.target.value) ?? 2555
                          }
                        }))
                      }
                    />
                  </div>
                  {(
                    [
                      ['allowLiveOrders', 'Allow Live Orders'],
                      ['requireOrderConfirmation', 'Require Confirmation'],
                      ['requireDifferentApprover', 'Different Approver'],
                      ['requireBorrowLocate', 'Borrow/Locate Required'],
                      ['reduceOnly', 'Reduce Only']
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-sm"
                    >
                      <Checkbox
                        checked={Boolean(tradingPermissions[field])}
                        onCheckedChange={(checked) =>
                          updatePolicy((current) => ({
                            ...current,
                            tradingPermissions: {
                              ...(current.tradingPermissions || tradingPermissions),
                              [field]: Boolean(checked)
                            }
                          }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-5">
                {(
                  [
                    ['maxAdvParticipationPct', 'ADV %'],
                    ['minLiquidityScore', 'Min Liquidity'],
                    ['maxExitHorizonDays', 'Exit Days'],
                    ['maxBidAskSpreadBps', 'Spread bps'],
                    ['maxSlippageBps', 'Slippage bps']
                  ] as const
                ).map(([field, label]) => (
                  <div key={field} className="grid gap-2">
                    <Label htmlFor={`risk-policy-${field}`}>{label}</Label>
                    <Input
                      id={`risk-policy-${field}`}
                      type="number"
                      min={0}
                      step="0.1"
                      value={liquidityLimits[field] ?? ''}
                      onChange={(event) =>
                        updateLiquidityLimit(field, normalizeNumber(event.target.value))
                      }
                    />
                  </div>
                ))}
              </div>

              {dataQualityGates ? (
                <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-4">
                  {(
                    [
                      ['maxQuoteAgeSeconds', 'Quote Age Seconds'],
                      ['maxSecurityMasterAgeSeconds', 'Security Master Age Seconds'],
                      ['minVendorQuorum', 'Vendor Quorum'],
                      ['minCoveragePct', 'Coverage %']
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="grid gap-2">
                      <Label htmlFor={`risk-policy-${field}`}>{label}</Label>
                      <Input
                        id={`risk-policy-${field}`}
                        type="number"
                        min={0}
                        step={1}
                        value={dataQualityGates[field] ?? ''}
                        onChange={(event) =>
                          updateDataQualityGate(field, normalizeNumber(event.target.value))
                        }
                      />
                    </div>
                  ))}
                  <div className="grid gap-2">
                    <Label htmlFor="risk-policy-corporate-action">Corporate Action Policy</Label>
                    <Select
                      value={dataQualityGates.corporateActionPolicy}
                      onValueChange={(value) =>
                        updateDataQualityGate(
                          'corporateActionPolicy',
                          value as StrategyRiskCorporateActionPolicy
                        )
                      }
                    >
                      <SelectTrigger id="risk-policy-corporate-action">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="freeze">Freeze</SelectItem>
                        <SelectItem value="warn">Warn</SelectItem>
                        <SelectItem value="allow">Allow</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <label className="flex items-center gap-3 self-end rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
                    <Checkbox
                      checked={dataQualityGates.requireSymbolIdentityLock}
                      onCheckedChange={(checked) =>
                        updateDataQualityGate('requireSymbolIdentityLock', Boolean(checked))
                      }
                    />
                    <span>Require Symbol Identity Lock</span>
                  </label>
                </div>
              ) : null}

              {stopLoss ? (
                <div className="rounded-lg border border-border/60 bg-background p-4">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Stop Loss</h3>
                      <p className="text-xs text-muted-foreground">
                        Drawdown guardrail applied at the selected policy scope.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={stopLoss.enabled}
                        onCheckedChange={(checked) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              enabled: Boolean(checked)
                            }
                          }))
                        }
                      />
                      <span>Enabled</span>
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                    <div className="grid gap-2 xl:col-span-2">
                      <Label htmlFor="risk-policy-stop-id">Rule Id</Label>
                      <Input
                        id="risk-policy-stop-id"
                        value={stopLoss.id}
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              id: event.target.value
                            }
                          }))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-stop-basis">Basis</Label>
                      <Select
                        value={stopLoss.basis}
                        onValueChange={(value) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              basis: value as StrategyRiskStopLossBasis
                            }
                          }))
                        }
                      >
                        <SelectTrigger id="risk-policy-stop-basis">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STOP_LOSS_BASIS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-stop-threshold">Threshold %</Label>
                      <Input
                        id="risk-policy-stop-threshold"
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={String(stopLoss.thresholdPct)}
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              thresholdPct: normalizeNumber(event.target.value) ?? 0
                            }
                          }))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-stop-action">Action</Label>
                      <Select
                        value={stopLoss.action}
                        onValueChange={(value) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              action: value as StrategyRiskStopLossAction
                            }
                          }))
                        }
                      >
                        <SelectTrigger id="risk-policy-stop-action">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STOP_LOSS_ACTION_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-stop-reduction">Reduction %</Label>
                      <Input
                        id="risk-policy-stop-reduction"
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={
                          typeof stopLoss.reductionPct === 'number'
                            ? String(stopLoss.reductionPct)
                            : ''
                        }
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            stopLoss: {
                              ...(current.stopLoss || stopLoss),
                              reductionPct: normalizeNumber(event.target.value)
                            }
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {takeProfit ? (
                <div className="rounded-lg border border-border/60 bg-background p-4">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Take Profit</h3>
                      <p className="text-xs text-muted-foreground">
                        Gain guardrail applied at the selected policy scope.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={takeProfit.enabled}
                        onCheckedChange={(checked) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              enabled: Boolean(checked)
                            }
                          }))
                        }
                      />
                      <span>Enabled</span>
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                    <div className="grid gap-2 xl:col-span-2">
                      <Label htmlFor="risk-policy-profit-id">Rule Id</Label>
                      <Input
                        id="risk-policy-profit-id"
                        value={takeProfit.id}
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              id: event.target.value
                            }
                          }))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-profit-basis">Basis</Label>
                      <Select
                        value={takeProfit.basis}
                        onValueChange={(value) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              basis: value as StrategyRiskTakeProfitBasis
                            }
                          }))
                        }
                      >
                        <SelectTrigger id="risk-policy-profit-basis">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TAKE_PROFIT_BASIS_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-profit-threshold">Threshold %</Label>
                      <Input
                        id="risk-policy-profit-threshold"
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={String(takeProfit.thresholdPct)}
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              thresholdPct: normalizeNumber(event.target.value) ?? 0
                            }
                          }))
                        }
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-profit-action">Action</Label>
                      <Select
                        value={takeProfit.action}
                        onValueChange={(value) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              action: value as StrategyRiskTakeProfitAction
                            }
                          }))
                        }
                      >
                        <SelectTrigger id="risk-policy-profit-action">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TAKE_PROFIT_ACTION_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="risk-policy-profit-reduction">Reduction %</Label>
                      <Input
                        id="risk-policy-profit-reduction"
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={
                          typeof takeProfit.reductionPct === 'number'
                            ? String(takeProfit.reductionPct)
                            : ''
                        }
                        onChange={(event) =>
                          updatePolicy((current) => ({
                            ...current,
                            takeProfit: {
                              ...(current.takeProfit || takeProfit),
                              reductionPct: normalizeNumber(event.target.value)
                            }
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="risk-policy-cooldown">Reentry Cooldown Bars</Label>
                  <Input
                    id="risk-policy-cooldown"
                    type="number"
                    min={0}
                    step={1}
                    value={String(policy.reentry.cooldownBars)}
                    onChange={(event) =>
                      updatePolicy((current) => ({
                        ...current,
                        reentry: {
                          ...current.reentry,
                          cooldownBars: normalizeNumber(event.target.value) ?? 0
                        }
                      }))
                    }
                  />
                </div>
                <label className="flex items-center gap-3 self-end rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
                  <Checkbox
                    checked={policy.reentry.requireApproval}
                    onCheckedChange={(checked) =>
                      updatePolicy((current) => ({
                        ...current,
                        reentry: {
                          ...current.reentry,
                          requireApproval: Boolean(checked)
                        }
                      }))
                    }
                  />
                  <span>Require Approval For Reentry</span>
                </label>
              </div>

              <div className="flex flex-wrap justify-between gap-3 border-t border-border/60 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedName && archiveMutation.mutate(selectedName)}
                  disabled={!selectedName || archiveMutation.isPending}
                >
                  <Archive className="h-4 w-4" />
                  {archiveMutation.isPending ? 'Archiving...' : 'Archive'}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save NAV Policy'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ExitRuleSetPanel() {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [newRuleType, setNewRuleType] = useState<ExitRuleType>('stop_loss_fixed');
  const [draft, setDraft] = useState<ExitRuleSetDetail>({
    ruleSet: { name: '', description: '', version: 1, ruleCount: 0 },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: DEFAULT_EXIT_RULE_SET
    },
    revisions: []
  });

  const listQuery = useQuery({
    queryKey: ['exit-rule-sets'],
    queryFn: ({ signal }) => exitRuleSetApi.listExitRuleSets(signal)
  });
  const detailQuery = useQuery({
    queryKey: ['exit-rule-sets', 'detail', selectedName],
    queryFn: ({ signal }) => exitRuleSetApi.getExitRuleSetDetail(String(selectedName), signal),
    enabled: Boolean(selectedName)
  });

  useEffect(() => {
    if (!selectedName && listQuery.data?.length) {
      setSelectedName(listQuery.data[0].name);
    }
  }, [listQuery.data, selectedName]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft({
      ruleSet: { name: '', description: '', version: 1, ruleCount: 0 },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: DEFAULT_EXIT_RULE_SET
      },
      revisions: []
    });
  };

  const config = draft.activeRevision?.config || DEFAULT_EXIT_RULE_SET;
  const setConfig = (nextConfig: ExitRuleSetConfig) => {
    setDraft((current) => ({
      ...current,
      activeRevision: {
        ...(current.activeRevision || { name: current.ruleSet.name, version: 1 }),
        config: nextConfig
      },
      ruleSet: { ...current.ruleSet, ruleCount: nextConfig.exits.length }
    }));
  };

  const updateRule = (index: number, nextRule: ExitRule) => {
    const nextRules = config.exits.slice();
    nextRules[index] = nextRule;
    setConfig({ ...config, exits: nextRules });
  };

  const moveRule = (index: number, offset: -1 | 1) => {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= config.exits.length) {
      return;
    }
    const nextRules = config.exits.slice();
    const [rule] = nextRules.splice(index, 1);
    nextRules.splice(targetIndex, 0, rule);
    setConfig({
      ...config,
      exits: nextRules.map((item, priority) => ({ ...item, priority }))
    });
  };

  const addRule = () => {
    const id = getNextRuleId(newRuleType, config.exits);
    setConfig({
      ...config,
      exits: [...config.exits, buildExitRule(newRuleType, id, { priority: config.exits.length })]
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const nameError = validateName(draft.ruleSet.name);
      if (nameError) {
        throw new Error(nameError);
      }
      const validationError = validateExitRuleSet(config);
      if (validationError) {
        throw new Error(validationError);
      }

      return exitRuleSetApi.saveExitRuleSet({
        name: draft.ruleSet.name.trim(),
        description: draft.ruleSet.description || '',
        config: {
          intrabarConflictPolicy: config.intrabarConflictPolicy,
          exits: config.exits.map((rule, priority) => ({ ...rule, priority }))
        }
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['exit-rule-sets'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      setSelectedName(draft.ruleSet.name.trim());
      setDraft((current) => ({
        ...current,
        ruleSet: { ...current.ruleSet, version: result.version }
      }));
      toast.success(`Exit rule set ${draft.ruleSet.name} saved`);
    },
    onError: (error) =>
      toast.error(`Failed to save exit rule set: ${formatSystemStatusText(error)}`)
  });

  const archiveMutation = useMutation({
    mutationFn: (name: string) => exitRuleSetApi.archiveExitRuleSet(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['exit-rule-sets'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      createDraft();
      toast.success(`Exit rule set ${name} archived`);
    },
    onError: (error) =>
      toast.error(`Failed to archive exit rule set: ${formatSystemStatusText(error)}`)
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <LibraryList<ExitRuleSetSummary>
        title="Exit Rule Set Library"
        items={listQuery.data || []}
        selectedName={selectedName}
        isLoading={listQuery.isLoading}
        error={listQuery.error}
        emptyTitle="No Exit Rule Sets"
        emptyMessage="Create an ordered set of reusable exit rules for strategy pins."
        onCreate={createDraft}
        onSelect={setSelectedName}
      />

      <Card className="mcm-panel border border-border/60 bg-card shadow-sm">
        <CardHeader className="border-b border-border/60">
          <div>
            <CardTitle className="text-lg font-semibold">Exit Rule Set Editor</CardTitle>
            <CardDescription>
              Maintain ordered exit rules and their intrabar conflict policy as one pinned object.
            </CardDescription>
          </div>
          <CardAction>
            <Badge variant="outline">v{draft.ruleSet.version || 1}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 pt-6">
          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading exit rule set..." variant="panel" />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="exit-rule-set-name">Rule Set Name</Label>
                  <Input
                    id="exit-rule-set-name"
                    readOnly={Boolean(selectedName)}
                    value={draft.ruleSet.name}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        ruleSet: { ...current.ruleSet, name: event.target.value }
                      }))
                    }
                    placeholder="e.g. standard-exits"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="exit-rule-set-description">Description</Label>
                  <Input
                    id="exit-rule-set-description"
                    value={draft.ruleSet.description || ''}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        ruleSet: { ...current.ruleSet, description: event.target.value }
                      }))
                    }
                    placeholder="Describe rule ordering and intent."
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-[280px_minmax(0,1fr)]">
                <div className="grid gap-2">
                  <Label htmlFor="exit-rule-set-conflict">Intrabar Conflict Policy</Label>
                  <Select
                    value={config.intrabarConflictPolicy}
                    onValueChange={(value) =>
                      setConfig({
                        ...config,
                        intrabarConflictPolicy: value as IntrabarConflictPolicy
                      })
                    }
                  >
                    <SelectTrigger id="exit-rule-set-conflict">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INTRABAR_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end justify-end gap-2">
                  <Select
                    value={newRuleType}
                    onValueChange={(value) => setNewRuleType(value as ExitRuleType)}
                  >
                    <SelectTrigger className="min-w-[220px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EXIT_RULE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" onClick={addRule}>
                    <Plus className="h-4 w-4" />
                    Add Rule
                  </Button>
                </div>
              </div>

              {config.exits.length === 0 ? (
                <StatePanel
                  tone="empty"
                  title="No Exit Rules"
                  message="Add a rule before attaching this set to a strategy."
                />
              ) : (
                <div className="space-y-4">
                  {config.exits.map((rule, index) => {
                    const ruleType = rule.type;
                    const visualKey = getExitRuleVisualKey(rule);
                    return (
                      <div
                        key={`${rule.id}-${index}`}
                        className="space-y-4 rounded-xl border border-border/60 bg-background p-4"
                      >
                        <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-end">
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-type-${index}`}>Rule Type</Label>
                            <Select
                              value={ruleType}
                              onValueChange={(value) =>
                                updateRule(
                                  index,
                                  buildExitRule(value as ExitRuleType, rule.id, {
                                    priority: rule.priority,
                                    minHoldBars: rule.minHoldBars
                                  })
                                )
                              }
                            >
                              <SelectTrigger id={`exit-rule-type-${index}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {EXIT_RULE_OPTIONS.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-id-${index}`}>Rule ID</Label>
                            <Input
                              id={`exit-rule-id-${index}`}
                              value={rule.id}
                              onChange={(event) =>
                                updateRule(index, { ...rule, id: event.target.value })
                              }
                            />
                          </div>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => moveRule(index, -1)}
                              disabled={index === 0}
                              aria-label={`Move exit rule ${index + 1} up`}
                            >
                              <ArrowUp className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => moveRule(index, 1)}
                              disabled={index === config.exits.length - 1}
                              aria-label={`Move exit rule ${index + 1} down`}
                            >
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() =>
                                setConfig({
                                  ...config,
                                  exits: config.exits.filter((_, ruleIndex) => ruleIndex !== index)
                                })
                              }
                              aria-label={`Remove exit rule ${index + 1}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-description-${index}`}>
                              Rule Description
                            </Label>
                            <Textarea
                              id={`exit-rule-description-${index}`}
                              className="min-h-[124px] resize-y"
                              value={rule.description ?? getDefaultExitRuleDescription(ruleType)}
                              onChange={(event) =>
                                updateRule(index, { ...rule, description: event.target.value })
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-visual-${index}`}>Visual Template</Label>
                            <Select
                              value={visualKey}
                              onValueChange={(value) =>
                                updateRule(index, {
                                  ...rule,
                                  visualKey: value as ExitRuleVisualKey
                                })
                              }
                            >
                              <SelectTrigger id={`exit-rule-visual-${index}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {EXIT_RULE_VISUAL_OPTIONS.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <ExitRuleVisual rule={{ ...rule, visualKey }} />
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-priority-${index}`}>Priority</Label>
                            <Input
                              id={`exit-rule-priority-${index}`}
                              type="number"
                              value={rule.priority ?? index}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...rule,
                                  priority: normalizeNumber(event.target.value) ?? index
                                })
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-min-hold-${index}`}>Min Hold Bars</Label>
                            <Input
                              id={`exit-rule-min-hold-${index}`}
                              type="number"
                              min={0}
                              value={rule.minHoldBars ?? 0}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...rule,
                                  minHoldBars: normalizeNumber(event.target.value) ?? 0
                                })
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-price-field-${index}`}>Price Field</Label>
                            <Select
                              value={rule.priceField || 'close'}
                              disabled={ruleType === 'rank_decay'}
                              onValueChange={(value) =>
                                updateRule(index, {
                                  ...rule,
                                  priceField: value as ExitRulePriceField
                                })
                              }
                            >
                              <SelectTrigger id={`exit-rule-price-field-${index}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PRICE_FIELD_OPTIONS.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-value-${index}`}>
                              {getRuleValueLabel(ruleType)}
                            </Label>
                            <Input
                              id={`exit-rule-value-${index}`}
                              type="number"
                              step={
                                ruleType === 'time_stop' || ruleType === 'rank_decay' ? 1 : 0.01
                              }
                              value={
                                ruleType === 'rank_decay'
                                  ? typeof rule.rankThreshold === 'number'
                                    ? String(rule.rankThreshold)
                                    : ''
                                  : typeof rule.value === 'number'
                                    ? String(rule.value)
                                    : ''
                              }
                              onChange={(event) =>
                                updateRule(
                                  index,
                                  ruleType === 'rank_decay'
                                    ? {
                                        ...rule,
                                        rankThreshold:
                                          normalizeNumber(event.target.value) ?? undefined,
                                        value: undefined
                                      }
                                    : {
                                        ...rule,
                                        value: normalizeNumber(event.target.value) ?? undefined
                                      }
                                )
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor={`exit-rule-atr-${index}`}>ATR Column</Label>
                            <Input
                              id={`exit-rule-atr-${index}`}
                              value={rule.atrColumn || ''}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...rule,
                                  atrColumn: event.target.value || undefined
                                })
                              }
                              disabled={ruleType !== 'trailing_stop_atr'}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3 border-t border-border/60 pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedName && archiveMutation.mutate(selectedName)}
                  disabled={!selectedName || archiveMutation.isPending}
                >
                  <Archive className="h-4 w-4" />
                  {archiveMutation.isPending ? 'Archiving...' : 'Archive'}
                </Button>
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Exit Rule Set'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function StrategyConfigurationHubPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const urlTab = getConfigTabFromSearch(location.search);
  const [activeTab, setActiveTab] = useState<ConfigTab>(urlTab);

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  const handleTabChange = (value: string) => {
    if (!isConfigTab(value)) {
      return;
    }

    setActiveTab(value);

    const nextParams = new URLSearchParams(location.search);
    nextParams.set('tab', value);
    navigate(
      {
        pathname: location.pathname,
        search: `?${nextParams.toString()}`,
        hash: location.hash
      },
      { replace: true }
    );
  };

  return (
    <div className="page-shell space-y-6">
      <PageHero
        kicker="Strategy Setup"
        title="Configuration Library"
        actions={
          <Button asChild variant="outline">
            <Link to="/strategies">
              <ExternalLink className="h-4 w-4" />
              Strategy Workspace
            </Link>
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-5">
        <div className="overflow-x-auto">
          <TabsList className="h-11 w-max rounded-xl">
            {CONFIG_TABS.map((tab) => (
              <TabsTrigger key={tab} value={tab} className="px-4">
                {TAB_LABELS[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value={activeTab} forceMount className="outline-none">
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={activeTab}
              initial={
                shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, filter: 'blur(2px)' }
              }
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={
                shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, filter: 'blur(2px)' }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0.01 }
                  : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
              }
              className="will-change-[opacity,transform,filter] motion-reduce:will-change-auto"
            >
              <ConfigTabContent activeTab={activeTab} />
            </motion.div>
          </AnimatePresence>
        </TabsContent>
      </Tabs>
    </div>
  );
}
