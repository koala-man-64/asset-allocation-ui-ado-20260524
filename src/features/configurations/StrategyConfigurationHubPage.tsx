import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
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
import {
  FieldLabel,
  HelpTooltip,
  InlineFieldHelp,
  MetadataLabel
} from '@/app/components/common/FieldHelp';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import { cn } from '@/app/components/ui/utils';
import { ConfigurationLibraryRail } from '@/features/configurations/components/ConfigurationLibraryRail';
import {
  ConfigurationMetricCard,
  ConfigurationPanelCard,
  ConfigurationStatusStrip,
  ConfigurationWorkbench
} from '@/features/configurations/components/ConfigurationWorkbench';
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
  ExitPolicyPinImpactResponse,
  ExitRuleDiagnostic,
  ExitRulePriceField,
  ExitRulePreviewResponse,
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

const SUPPORTED_CONFIG_TABS = [
  'strategy',
  'universe',
  'ranking',
  'rebalance-policy',
  'risk-policy',
  'exit-rules'
] as const;
const VISIBLE_CONFIG_TABS = [
  'strategy',
  'universe',
  'ranking',
  'rebalance-policy',
  'risk-policy',
  'exit-rules'
] as const;
type ConfigTab = (typeof SUPPORTED_CONFIG_TABS)[number];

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
  'rebalance-policy': 'Rebalance',
  'risk-policy': 'Risk',
  'exit-rules': 'Exit'
};

const DEFAULT_EXIT_RULE_SET: ExitRuleSetConfig = {
  intrabarConflictPolicy: 'stop_first',
  exits: []
};

type ExitRuleEditorDraft = ExitRule & {
  description?: string;
  visualKey?: ExitRuleVisualKey | null;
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

const REGIME_POLICY_HELP = {
  policyName:
    'Stable identifier for the reusable regime policy. Strategies pin this name and version, so saved names stay read-only for reproducibility.',
  description:
    'Desk-facing note describing the model source, intended strategy family, and when the regime gate should be applied.',
  modelName:
    'Name of the published regime model or monitor that supplies classifications for this policy. It ties the policy to model provenance, not to a local UI-only rule.',
  modelVersion:
    'Exact regime model revision to reference. Pinning a version keeps later model changes from silently changing strategy eligibility.',
  mode: 'Observe Only records regime context without blocking the strategy. Activation Gate can make the strategy inactive and target-zero when gate rules fail.',
  allowedRegimes:
    'Regime classifications in which the strategy may remain eligible. Empty means the policy does not add an allow-list constraint.',
  blockedRegimes:
    'Regime classifications that make the strategy inactive and target-zero when activation gating is enabled.',
  honorModelHalt:
    'Treats a halt signal from the regime model as a hard activation block. Use this when model-level stress or data-quality halts should override the allow list.',
  blockWhenUnclassified:
    'Blocks the strategy when the latest regime is unclassified. This is conservative and avoids trading when model context is missing or unresolved.',
  archive:
    'Archives the selected regime policy from normal library selection. Existing strategy revisions may still reference prior saved versions.',
  save: 'Validates and persists the current regime policy draft as a versioned reusable strategy gate.'
} as const;

const RISK_PROFILE_HELP = {
  profileName:
    'Stable identifier for a reusable position-sizing profile. Strategies pin this name and version, so saved names stay read-only.',
  description:
    'Desk-facing note describing sizing intent, strategy family, account sleeve, and any production/backtest caveats.',
  presetClass:
    'High-level sizing posture used for review and defaults. The concrete target size, max size, and confirmation rules below are what the profile snapshots.',
  targetMode:
    'Unit used for normal target position sizing. Percent mode is based on allocatable capital; notional mode is entered in base currency.',
  targetSize:
    'Normal intended per-position size before portfolio-level and risk-policy limits are applied.',
  maxMode:
    'Unit used for the hard per-position cap. Keep it aligned with target mode unless review explicitly expects a different basis.',
  maxSize:
    'Largest permitted per-position size for this profile. It should be greater than or equal to the target size on the same basis.',
  maxOpenPositions:
    'Maximum number of simultaneous open positions allowed by this sizing profile. Lower values raise concentration; higher values dilute signal strength.',
  allowedAssetClasses:
    'Asset classes this profile permits before strategy and account controls are considered.',
  requireOrderConfirmation:
    'Requires an explicit confirmation step before orders using this profile can proceed. Keep enabled for production-sensitive or manually supervised strategies.',
  delete:
    'Deletes the selected custom profile from normal selection. System profiles and profiles pinned by strategy revisions require extra review before removal.',
  save: 'Validates and persists the current position-sizing profile as a reusable snapshot.'
} as const;

const RISK_POLICY_HELP = {
  policyName:
    'Stable identifier for a reusable NAV circuit-breaker policy. Strategies pin this name and version for reproducible risk behavior.',
  description:
    'Desk-facing note describing the limit intent, target strategy family, and production or research use.',
  enabled:
    'Turns this risk policy on for strategies that pin it. Disabled policies remain saved for review but should not enforce tripwires.',
  scope:
    'Controls whether NAV tripwires apply at full strategy level or sleeve level. The selected scope defines the capital base for drawdown and gain checks.',
  operatingMode:
    'Review classification for the risk posture. It does not guarantee a specific cut in exposure by itself; concrete limits and actions below drive enforcement.',
  maxGrossExposurePct:
    'Maximum gross exposure as a 0-100 percent limit on the applicable strategy or sleeve capital base.',
  maxNetExposurePct:
    'Maximum directional net exposure as a 0-100 percent limit after long and short exposure offset.',
  maxSingleNamePct:
    'Maximum exposure allowed in one symbol as a percent of the applicable capital base.',
  maxSectorPct:
    'Maximum exposure allowed in one sector as a percent of the applicable capital base.',
  maxCorrelatedClusterPct:
    'Maximum exposure allowed across a correlated group of holdings as a percent of the applicable capital base.',
  dailyLossLimitPct:
    'Daily loss tripwire as a percent of the selected policy scope. Use it to stop new risk-taking after an intraday or session loss breach.',
  weeklyLossLimitPct:
    'Weekly loss tripwire as a percent of the selected policy scope. It should normally be greater than or equal to the daily loss limit.',
  drawdownBlockPct:
    'Drawdown level, in percent, that blocks new risk-taking or forces the selected stop behavior.',
  allowedSides:
    'Permitted trade directions before strategy and account controls are considered. Removing short can materially change hedge and alpha behavior.',
  allowedAssetClasses:
    'Asset classes this policy allows. Option modes require option to remain enabled here.',
  optionsMode:
    'Controls whether options are blocked, limited to covered or defined-risk structures, or require approval.',
  auditRetentionDays:
    'Number of days to retain risk-policy audit evidence. Longer retention improves compliance traceability at higher storage and review cost.',
  allowLiveOrders:
    'Allows this policy to support live order flow when all other controls pass. Keep off for research-only or paper-only policies.',
  requireOrderConfirmation:
    'Requires explicit confirmation before orders can pass this policy. It is a human control on top of automated limits.',
  requireDifferentApprover:
    'Requires an approver different from the requester. Use for separation of duties on production-sensitive actions.',
  requireBorrowLocate: 'Requires borrow or locate evidence before short exposure is allowed.',
  reduceOnly:
    'Restricts activity to exposure-reducing trades. This can prevent new risk while allowing exits and de-risking.',
  maxAdvParticipationPct:
    'Maximum trade participation as a percent of average daily volume. Lower values reduce market impact but may slow execution.',
  minLiquidityScore:
    'Minimum liquidity score required before a position or order passes the policy. The score source comes from upstream market-data processing.',
  maxExitHorizonDays:
    'Maximum acceptable estimated days to exit the position. Higher values permit less-liquid holdings and increase unwind risk.',
  maxBidAskSpreadBps:
    'Maximum allowed bid/ask spread in basis points. Wider spreads raise transaction-cost and slippage risk.',
  maxSlippageBps:
    'Maximum expected slippage in basis points. Use it to cap execution drag before an order is released.',
  maxQuoteAgeSeconds:
    'Maximum age of quote data allowed for risk checks. Stale quotes can produce false liquidity and exposure decisions.',
  maxSecurityMasterAgeSeconds:
    'Maximum age of security-master data allowed for identity and classification checks.',
  minVendorQuorum:
    'Minimum number of vendors that must agree or provide coverage before the data-quality gate passes.',
  minCoveragePct:
    'Minimum required data coverage percentage before the policy trusts the input set.',
  corporateActionPolicy:
    'Action to take when corporate-action data is incomplete or conflicted: freeze, warn, or allow.',
  requireSymbolIdentityLock:
    'Requires a stable symbol identity mapping before risk checks pass. This avoids trading through ambiguous ticker or corporate-action changes.',
  stopEnabled:
    'Enables the stop-loss leg of this policy. When disabled, the saved stop fields remain for review but do not drive action.',
  stopRuleId:
    'Stable identifier for the stop-loss rule inside the policy snapshot and audit records.',
  stopBasis:
    'NAV basis used to measure drawdown for the stop-loss rule: full strategy NAV or sleeve NAV.',
  stopThresholdPct:
    'Drawdown threshold, entered as a 0-100 percent value, that triggers the stop-loss action.',
  stopAction:
    'Action taken when the stop-loss threshold is breached, such as reducing exposure, liquidating, or freezing buys.',
  stopReductionPct:
    'Percent of exposure to reduce when the stop action is reduce exposure. Leave blank when the selected action does not need a reduction size.',
  takeProfitEnabled:
    'Enables the take-profit leg of this policy. When disabled, the saved take-profit fields remain for review but do not drive action.',
  takeProfitRuleId:
    'Stable identifier for the take-profit rule inside the policy snapshot and audit records.',
  takeProfitBasis:
    'NAV basis used to measure gains for the take-profit rule: full strategy NAV or sleeve NAV.',
  takeProfitThresholdPct:
    'Gain threshold, entered as a 0-100 percent value, that triggers the take-profit action.',
  takeProfitAction:
    'Action taken when the gain threshold is reached, such as reducing exposure or rebalancing back to target.',
  takeProfitReductionPct:
    'Percent of exposure to reduce when the take-profit action is reduce exposure.',
  reentryCooldownBars:
    'Number of bars to wait after a risk trigger before new entries are allowed again.',
  requireApprovalForReentry:
    'Requires explicit approval before reentry after a risk trigger, even after the cooldown period has elapsed.',
  archive:
    'Archives the selected risk policy from normal library selection. Review strategy pins before archiving.',
  save: 'Validates and persists the current risk policy as a reusable NAV circuit-breaker snapshot.'
} as const;

const EXIT_RULE_HELP = {
  ruleSetName:
    'Stable identifier for a reusable exit-rule set. Strategies pin this name and version, so saved names stay read-only.',
  description:
    'Desk-facing note explaining rule ordering, intended holding horizon, and any backtest/live interpretation caveats.',
  intrabarConflictPolicy:
    'Tie-breaker when multiple exit conditions occur inside the same bar. This affects backtest interpretation and live execution precedence.',
  newRuleType:
    'Template used for the next exit rule added to this set. Review the generated value field because each rule type uses different units.',
  ruleType:
    'Exit condition family for this row, such as fixed stop, ATR trailing stop, time stop, or rank decay.',
  ruleId:
    'Stable identifier for this exit rule within the set. It appears in audit records and should stay unique.',
  ruleDescription:
    'Operator-facing rationale for why this exit exists and when the desk should expect it to fire.',
  visualTemplate:
    'Visual explanation template shown in review surfaces. It does not change rule math; it helps operators inspect the rule quickly.',
  priority:
    'Ordering value used when rules need precedence. Lower priority rules should represent the most urgent or conservative exits.',
  minHoldBars: 'Minimum number of bars a position must be held before this rule can fire.',
  priceField:
    'Bar price field used to evaluate this rule. Low/high/close choices can materially change stop and take-profit behavior.',
  ruleValue:
    'Primary threshold for the selected rule type. Units depend on the rule: percent/ratio for price rules, bars for time stops, or rank for decay rules.',
  atrColumn:
    'Input column containing ATR values for trailing ATR stops. Disabled for rule types that do not consume ATR data.',
  archive:
    'Archives the selected exit-rule set from normal library selection. Review pinned strategy versions before archiving.',
  save: 'Validates and persists the current ordered exit-rule set as a reusable strategy component.'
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
  return SUPPORTED_CONFIG_TABS.includes(value as ConfigTab);
}

function getConfigTabFromSearch(search: string): ConfigTab {
  const requestedTab = new URLSearchParams(search).get('tab');
  return isConfigTab(requestedTab) ? requestedTab : 'universe';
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

type ExitRuleFieldKey =
  | 'id'
  | 'priority'
  | 'minHoldBars'
  | 'priceField'
  | 'value'
  | 'atrColumn'
  | 'rankThreshold';

type ExitRuleFieldErrors = Partial<Record<ExitRuleFieldKey, string>>;

function getExitRuleFieldErrors(config: ExitRuleSetConfig): ExitRuleFieldErrors[] {
  const idCounts = new Map<string, number>();
  for (const rule of config.exits) {
    const id = String(rule.id || '').trim();
    if (id) {
      idCounts.set(id, (idCounts.get(id) || 0) + 1);
    }
  }

  const priorityCounts = new Map<number, number>();
  for (const rule of config.exits) {
    if (typeof rule.priority === 'number') {
      priorityCounts.set(rule.priority, (priorityCounts.get(rule.priority) || 0) + 1);
    }
  }

  return config.exits.map((rule, index) => {
    const errors: ExitRuleFieldErrors = {};
    const id = String(rule.id || '').trim();
    const priority = rule.priority ?? index;
    const value = rule.type === 'rank_decay' ? rule.rankThreshold : rule.value;

    if (!id) {
      errors.id = 'Rule ID is required.';
    } else if ((idCounts.get(id) || 0) > 1) {
      errors.id = `Rule ID '${id}' is duplicated.`;
    }

    if (!Number.isInteger(priority) || priority < 0) {
      errors.priority = 'Priority must be a nonnegative whole number.';
    } else if ((priorityCounts.get(priority) || 0) > 1) {
      errors.priority = `Priority ${priority} is duplicated.`;
    }

    if (!Number.isInteger(rule.minHoldBars) || rule.minHoldBars < 0) {
      errors.minHoldBars = 'Min hold bars must be a nonnegative whole number.';
    }

    if (rule.type !== 'rank_decay' && !rule.priceField) {
      errors.priceField = 'Price field is required.';
    }

    if (rule.type === 'rank_decay') {
      if (!Number.isInteger(value) || Number(value) < 1) {
        errors.rankThreshold = 'Rank threshold must be a positive whole number.';
      }
    } else if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      errors.value = `${getRuleValueLabel(rule.type)} is required.`;
    } else if (Number(value) <= 0) {
      errors.value = `${getRuleValueLabel(rule.type)} must be greater than 0.`;
    } else if (rule.type === 'time_stop' && !Number.isInteger(Number(value))) {
      errors.value = 'Bars must be a positive whole number.';
    }

    if (rule.type === 'trailing_stop_atr' && !String(rule.atrColumn || '').trim()) {
      errors.atrColumn = 'ATR column is required for trailing stop ATR.';
    }

    return errors;
  });
}

function getFirstExitRuleFieldError(fieldErrors: ExitRuleFieldErrors[]): string | null {
  for (const ruleErrors of fieldErrors) {
    const message = Object.values(ruleErrors).find(Boolean);
    if (message) {
      return message;
    }
  }
  return null;
}

function validateExitRuleSet(config: ExitRuleSetConfig): string | null {
  return getFirstExitRuleFieldError(getExitRuleFieldErrors(config));
}

function buildExitRulePreviewRequest(config: ExitRuleSetConfig) {
  const sampleBar: Record<string, string | number | boolean | null> = {
    open: 100,
    high: 108,
    low: 92,
    close: 104,
    rank: 35
  };

  config.exits.forEach((rule) => {
    const atrColumn = String(rule.atrColumn || '').trim();
    if (rule.type === 'trailing_stop_atr' && atrColumn) {
      sampleBar[atrColumn] = 2.5;
    }
  });

  return {
    config: config as unknown as Record<string, unknown>,
    sampleBar,
    samplePosition: {
      entryPrice: 100,
      highestPrice: 110,
      barsHeld: 42,
      rank: 35
    }
  };
}

function normalizeExitRuleSetForSave(config: ExitRuleSetConfig): ExitRuleSetConfig {
  return {
    intrabarConflictPolicy: config.intrabarConflictPolicy,
    exits: config.exits.map((rule, priority) => ({ ...rule, priority }))
  };
}

function diagnosticBadgeVariant(severity?: ExitRuleDiagnostic['severity'] | null) {
  if (severity === 'error') return 'destructive';
  if (severity === 'warning') return 'secondary';
  return 'outline';
}

function previewVerdictBadgeVariant(verdict?: ExitRulePreviewResponse['verdict'] | null) {
  if (verdict === 'pass') return 'default';
  if (verdict === 'block') return 'destructive';
  return 'secondary';
}

function formatDiagnosticCode(code: string): string {
  return code.replaceAll('_', ' ');
}

function formatRuleImpactChange(changeType: string): string {
  return changeType.replaceAll('_', ' ');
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

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p className="text-xs font-medium text-destructive" role="alert">
      {message}
    </p>
  );
}

function ExitRuleDiagnosticsPreview({
  preview,
  isLoading,
  error
}: {
  preview?: ExitRulePreviewResponse;
  isLoading: boolean;
  error: unknown;
}) {
  if (isLoading) {
    return (
      <section className="rounded-xl border border-border/60 bg-background p-4 text-sm text-muted-foreground">
        Evaluating exit-rule preview diagnostics...
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        Preview diagnostics unavailable: {formatSystemStatusText(error)}
      </section>
    );
  }

  if (!preview) {
    return null;
  }

  return (
    <section className="space-y-3 rounded-xl border border-border/60 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {preview.verdict === 'pass' ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          Preview Diagnostics
        </div>
        <Badge variant={previewVerdictBadgeVariant(preview.verdict)}>{preview.verdict}</Badge>
      </div>

      {preview.diagnostics.length ? (
        <div className="grid gap-2 lg:grid-cols-2">
          {preview.diagnostics.map(
            (diagnostic: ExitRulePreviewResponse['diagnostics'][number], index: number) => (
            <div
              key={`${diagnostic.code}-${diagnostic.ruleId || 'set'}-${index}`}
              className="rounded-lg border border-border/60 bg-card p-3 text-sm"
            >
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <Badge variant={diagnosticBadgeVariant(diagnostic.severity)}>
                  {diagnostic.severity}
                </Badge>
                <span className="font-semibold">{formatDiagnosticCode(diagnostic.code)}</span>
                {diagnostic.ruleId ? (
                  <span className="text-xs text-muted-foreground">{diagnostic.ruleId}</span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{diagnostic.message}</p>
            </div>
            )
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No preview diagnostics returned.</p>
      )}

      {preview.candidates.length ? (
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {preview.candidates.map(
            (candidate: ExitRulePreviewResponse['candidates'][number]) => (
            <div
              key={`${candidate.ruleId}-${candidate.priority ?? 'n/a'}`}
              className="rounded-lg border border-border/60 bg-card p-3 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{candidate.ruleId}</span>
                <Badge variant={candidate.triggered ? 'default' : 'outline'}>
                  {candidate.triggered ? 'triggered' : 'clear'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {candidate.message || candidate.ruleType}
              </p>
            </div>
            )
          )}
        </div>
      ) : null}
    </section>
  );
}

function ExitRulePinImpactPreview({
  impact,
  isLoading,
  error
}: {
  impact?: ExitPolicyPinImpactResponse;
  isLoading: boolean;
  error: unknown;
}) {
  if (isLoading) {
    return (
      <section className="rounded-xl border border-border/60 bg-background p-4 text-sm text-muted-foreground">
        Calculating exit-policy revision impact...
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        Revision impact unavailable: {formatSystemStatusText(error)}
      </section>
    );
  }

  if (!impact) {
    return null;
  }

  return (
    <section className="space-y-3 rounded-xl border border-border/60 bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          <GitCompareArrows className="h-4 w-4" />
          Revision Diff
        </div>
        <Badge variant={impact.changedRuleCount ? 'secondary' : 'outline'}>
          {impact.changedRuleCount} changed
        </Badge>
      </div>

      {impact.ruleImpacts.length ? (
        <div className="grid gap-2 lg:grid-cols-2">
          {impact.ruleImpacts
            .slice(0, 6)
            .map((ruleImpact: ExitPolicyPinImpactResponse['ruleImpacts'][number]) => (
            <div
              key={`${ruleImpact.ruleId}-${ruleImpact.changeType}`}
              className="rounded-lg border border-border/60 bg-card p-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{ruleImpact.ruleId}</span>
                <Badge variant={ruleImpact.changeType === 'unchanged' ? 'outline' : 'secondary'}>
                  {formatRuleImpactChange(ruleImpact.changeType)}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Priority {ruleImpact.previousPriority ?? 'n/a'} to{' '}
                {ruleImpact.proposedPriority ?? 'n/a'}
              </p>
            </div>
            ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No rule-level revision changes detected.</p>
      )}
    </section>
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
                  <FieldLabel
                    htmlFor="regime-policy-name"
                    label="Policy Name"
                    tooltip={REGIME_POLICY_HELP.policyName}
                  />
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
                  <FieldLabel
                    htmlFor="regime-policy-description"
                    label="Description"
                    tooltip={REGIME_POLICY_HELP.description}
                  />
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
                  <FieldLabel
                    htmlFor="regime-policy-model"
                    label="Regime Model"
                    tooltip={REGIME_POLICY_HELP.modelName}
                  />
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
                  <FieldLabel
                    htmlFor="regime-policy-model-version"
                    label="Model Version"
                    tooltip={REGIME_POLICY_HELP.modelVersion}
                  />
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
                  <FieldLabel
                    htmlFor="regime-policy-mode"
                    label="Mode"
                    tooltip={REGIME_POLICY_HELP.mode}
                  />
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
                      <InlineFieldHelp
                        label="Allowed Regimes"
                        tooltip={REGIME_POLICY_HELP.allowedRegimes}
                      />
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
                      <InlineFieldHelp
                        label="Blocked Regimes"
                        tooltip={REGIME_POLICY_HELP.blockedRegimes}
                      />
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
                      <InlineFieldHelp
                        label="Honor model halt"
                        tooltip={REGIME_POLICY_HELP.honorModelHalt}
                      />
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
                      <InlineFieldHelp
                        label="Block unclassified"
                        tooltip={REGIME_POLICY_HELP.blockWhenUnclassified}
                      />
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
                <HelpTooltip label="Archive">{REGIME_POLICY_HELP.archive}</HelpTooltip>
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Regime Policy'}
                </Button>
                <HelpTooltip label="Save Regime Policy">{REGIME_POLICY_HELP.save}</HelpTooltip>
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

  const listError = formatSystemStatusText(listQuery.error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const currentPolicyLabel = selectedName || draft.policy.name || 'New draft';
  const turnoverLabel =
    typeof config.maxTurnoverPct === 'number'
      ? `${config.maxTurnoverPct}%`
      : typeof config.maxTurnoverPerRebalance === 'number'
        ? `${Math.round(config.maxTurnoverPerRebalance * 100)}%`
        : 'Open';

  return (
    <ConfigurationWorkbench
      libraryClassName="xl:sticky xl:top-20 self-start"
      railClassName="xl:sticky xl:top-20 self-start"
      status={
        <ConfigurationStatusStrip
          items={[
            { label: 'Policy', value: currentPolicyLabel, tone: 'focus' },
            {
              label: 'State',
              value: selectedName ? 'Published' : 'Unsaved',
              tone: selectedName ? 'success' : 'warning'
            },
            { label: 'Cadence', value: config.cadence || 'Unset' },
            { label: 'Anchor', value: config.anchor || 'Unset' },
            { label: 'Turnover', value: turnoverLabel }
          ]}
        />
      }
      library={
        <ConfigurationLibraryRail
          title="Rebalance Library"
          description="Versioned schedule and turnover policies used by strategy pins and review decks."
          items={listQuery.data || []}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Rebalance Policies"
          emptyMessage="Create reusable daily, weekly, monthly, or quarterly rebalance policies for backtest grids."
          createLabel="New Policy"
          onCreate={createDraft}
          onSelect={setSelectedName}
        />
      }
      editor={
        <div className="space-y-2">
          {detailError ? (
            <StatePanel tone="error" title="Rebalance Policy Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading rebalance policy..." variant="panel" />
          ) : (
            <>
              <ConfigurationPanelCard
                title="Rebalance Identity"
                kicker="1. Select Or Create"
                description="Name the reusable policy and capture the desk note that explains where it belongs."
                actions={<Badge variant="outline">v{draft.policy.version || 1}</Badge>}
              >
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
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Schedule"
                kicker="2. Schedule"
                description="Define when the policy wakes up and which session anchor it uses for portfolio changes."
              >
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
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Timing And Trigger"
                kicker="3. Timing And Trigger"
                description="Tune how much drift must accumulate before the engine actually trades."
              >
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
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Trade Constraints"
                kicker="4. Trade Constraints"
                description="Set the practical trade-size, cash, and turnover boundaries the runtime must respect."
              >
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
              </ConfigurationPanelCard>
            </>
          )}
        </div>
      }
      rail={
        <div className="space-y-2">
          <ConfigurationPanelCard
            title="Desk Context"
            kicker="Context"
            description="Review readiness, trigger posture, and turnover boundaries before publishing."
          >
            <div className="dense-metric-grid xl:grid-cols-1">
              <ConfigurationMetricCard
                label="State"
                value={selectedName ? 'Published' : 'Unsaved'}
                tone={selectedName ? 'success' : 'warning'}
                detail="Saved policies can be pinned by strategy revisions."
              />
              <ConfigurationMetricCard
                label="Cadence"
                value={config.cadence || 'Unset'}
                detail="Calendar interval used for scheduled checks."
              />
              <ConfigurationMetricCard
                label="Anchor"
                value={config.anchor || 'Unset'}
                detail="Signal timing anchor for execution."
              />
              <ConfigurationMetricCard
                label="Turnover"
                value={turnoverLabel}
                detail="Percent or ratio cap currently loaded in the draft."
              />
            </div>
          </ConfigurationPanelCard>

          <ConfigurationPanelCard
            title="Lifecycle Metadata"
            kicker="5. Review And Publish"
            description="Audit provenance and publish the current draft as the reusable rebalance configuration."
          >
            <div className="grid gap-3 rounded-lg border border-border/60 bg-background p-4">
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

            <div className="grid gap-2 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" onClick={createDraft}>
                <Plus className="h-4 w-4" />
                New Draft
              </Button>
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
          </ConfigurationPanelCard>
        </div>
      }
    />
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

  const listError = formatSystemStatusText(listQuery.error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const currentProfileLabel = selectedName || draft.name || 'New draft';

  return (
    <ConfigurationWorkbench
      libraryClassName="xl:sticky xl:top-20 self-start"
      railClassName="xl:sticky xl:top-20 self-start"
      status={
        <ConfigurationStatusStrip
          items={[
            { label: 'Profile', value: currentProfileLabel, tone: 'focus' },
            {
              label: 'State',
              value: draft.isSystem ? 'System' : selectedName ? 'Published' : 'Unsaved',
              tone: draft.isSystem ? 'default' : selectedName ? 'success' : 'warning'
            },
            { label: 'Preset', value: draft.config.presetClass },
            { label: 'Assets', value: `${positionPolicy.allowedAssetClasses.length}` },
            {
              label: 'Confirm',
              value: positionPolicy.requireOrderConfirmation ? 'Required' : 'Open'
            }
          ]}
        />
      }
      library={
        <ConfigurationLibraryRail
          title="Sizing Profile Library"
          description="Reusable position-sizing profiles that strategies pin by name and version."
          items={listQuery.data || []}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Risk Profiles"
          emptyMessage="Create a reusable position sizing profile for strategy revisions."
          createLabel="New Profile"
          onCreate={createDraft}
          onSelect={setSelectedName}
        />
      }
      editor={
        <div className="space-y-2">
          {detailError ? (
            <StatePanel tone="error" title="Risk Profile Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading risk profile..." variant="panel" />
          ) : (
            <>
              <ConfigurationPanelCard
                title="Profile Identity"
                kicker="1. Select Or Create"
                description="Set the desk-facing identity for the sizing profile before locking in position limits."
                actions={
                  <Badge variant={draft.isSystem ? 'secondary' : 'outline'}>
                    {draft.isSystem ? 'System' : `v${draft.version || 1}`}
                  </Badge>
                }
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="risk-profile-name"
                      label="Profile Name"
                      tooltip={RISK_PROFILE_HELP.profileName}
                    />
                    <Input
                      id="risk-profile-name"
                      readOnly={Boolean(selectedName)}
                      value={draft.name}
                      onChange={(event) => updateDraft({ name: event.target.value })}
                      placeholder="e.g. balanced-sizing"
                    />
                  </div>
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="risk-profile-description"
                      label="Description"
                      tooltip={RISK_PROFILE_HELP.description}
                    />
                    <Input
                      id="risk-profile-description"
                      disabled={systemLocked}
                      value={draft.description || ''}
                      onChange={(event) => updateDraft({ description: event.target.value })}
                      placeholder="Describe sizing intent and desk use."
                    />
                  </div>
                </div>
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Sizing Envelope"
                kicker="2. Size Controls"
                description="Publish the reusable target size, hard max, and open-position envelope for this strategy sleeve."
              >
                <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-5">
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor="risk-profile-preset"
                      label="Preset Class"
                      tooltip={RISK_PROFILE_HELP.presetClass}
                    />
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
                    <FieldLabel
                      htmlFor="risk-profile-target-mode"
                      label="Target Mode"
                      tooltip={RISK_PROFILE_HELP.targetMode}
                    />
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
                    <FieldLabel
                      htmlFor="risk-profile-target-value"
                      label="Target Size"
                      tooltip={RISK_PROFILE_HELP.targetSize}
                    />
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
                    <FieldLabel
                      htmlFor="risk-profile-max-mode"
                      label="Max Mode"
                      tooltip={RISK_PROFILE_HELP.maxMode}
                    />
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
                    <FieldLabel
                      htmlFor="risk-profile-max-value"
                      label="Max Size"
                      tooltip={RISK_PROFILE_HELP.maxSize}
                    />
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
                    <FieldLabel
                      htmlFor="risk-profile-open-positions"
                      label="Max Open Positions"
                      tooltip={RISK_PROFILE_HELP.maxOpenPositions}
                    />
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
                </div>
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Permissions"
                kicker="3. Review And Publish"
                description="Confirm which asset classes can use this profile and whether order confirmation remains mandatory."
              >
                <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-[minmax(0,1fr)_280px]">
                  <div className="space-y-2">
                    <InlineFieldHelp
                      label="Allowed Asset Classes"
                      tooltip={RISK_PROFILE_HELP.allowedAssetClasses}
                    />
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
                    <InlineFieldHelp
                      label="Require Order Confirmation"
                      tooltip={RISK_PROFILE_HELP.requireOrderConfirmation}
                    />
                  </label>
                </div>
              </ConfigurationPanelCard>
            </>
          )}
        </div>
      }
      rail={
        <div className="space-y-2">
          <ConfigurationPanelCard
            title="Desk Context"
            kicker="Context"
            description="Quick read on the loaded profile before it is pinned into a strategy revision."
          >
            <div className="dense-metric-grid xl:grid-cols-1">
              <ConfigurationMetricCard
                label="Preset"
                value={draft.config.presetClass}
                detail="High-level desk sizing posture."
              />
              <ConfigurationMetricCard
                label="Target"
                value={`${targetPositionSize.value} ${targetPositionSize.mode}`}
                detail="Normal per-position size before policy overlays."
              />
              <ConfigurationMetricCard
                label="Max"
                value={`${maxPositionSize.value} ${maxPositionSize.mode}`}
                detail="Hard cap for the same sleeve."
              />
              <ConfigurationMetricCard
                label="Open Positions"
                value={positionPolicy.maxOpenPositions ?? 'Unset'}
                detail="Maximum concurrent positions allowed by this profile."
              />
            </div>
          </ConfigurationPanelCard>

          <ConfigurationPanelCard
            title="Lifecycle"
            kicker="Publish"
            description="Review profile metadata and save the current sizing snapshot for reuse."
          >
            <div className="grid gap-3 rounded-lg border border-border/60 bg-background p-4">
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Version
                </div>
                <div className="mt-1 text-sm font-medium">v{draft.version || 1}</div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Usage Count
                </div>
                <div className="mt-1 text-sm font-medium">{draft.usageCount ?? 0}</div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Updated
                </div>
                <div className="mt-1 text-sm font-medium">{formatTimestamp(draft.updatedAt)}</div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Profile Class
                </div>
                <div className="mt-1 text-sm font-medium">
                  {draft.isSystem ? 'System profile' : 'Custom profile'}
                </div>
              </div>
            </div>

            <div className="grid gap-2 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" onClick={createDraft}>
                <Plus className="h-4 w-4" />
                New Draft
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => selectedName && deleteMutation.mutate(selectedName)}
                  disabled={!selectedName || systemLocked || deleteMutation.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                  {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                </Button>
                <HelpTooltip label="Delete">{RISK_PROFILE_HELP.delete}</HelpTooltip>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={systemLocked || saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Risk Profile'}
                </Button>
                <HelpTooltip label="Save Risk Profile">{RISK_PROFILE_HELP.save}</HelpTooltip>
              </div>
            </div>
          </ConfigurationPanelCard>
        </div>
      }
    />
  );
}

function RiskPolicyPanel() {
  const [activeSubview, setActiveSubview] = useState<'risk-profiles' | 'nav-policies'>(
    'risk-profiles'
  );

  return (
    <Tabs
      value={activeSubview}
      onValueChange={(value) => setActiveSubview(value as typeof activeSubview)}
    >
      <div className="space-y-2">
        <ConfigurationPanelCard
          title="Strategy Risk Controls"
          kicker="Risk Workbench"
          description="Switch between reusable position-sizing profiles and reusable NAV circuit-breaker policies without leaving the configuration library."
          actions={
            <TabsList className="h-auto w-full justify-start rounded-md border border-border/60 bg-background/60 p-1 md:w-auto">
              <TabsTrigger value="risk-profiles" className="px-3">
                Sizing Profiles
              </TabsTrigger>
              <TabsTrigger value="nav-policies" className="px-3">
                NAV Policies
              </TabsTrigger>
            </TabsList>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-border/60 bg-background p-3">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Operator Flow
              </div>
              <div className="mt-2 text-sm text-foreground">
                Select or create, set identity, define controls, review desk context, then publish.
              </div>
            </div>
            <div className="rounded-lg border border-border/60 bg-background p-3">
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                Active View
              </div>
              <div className="mt-2 text-sm font-medium text-foreground">
                {activeSubview === 'risk-profiles'
                  ? 'Sizing Profiles'
                  : 'NAV Policies'}
              </div>
            </div>
          </div>
        </ConfigurationPanelCard>

        <TabsContent value="risk-profiles" className="m-0 outline-none">
          <RiskProfilePanel />
        </TabsContent>

        <TabsContent value="nav-policies" className="m-0 outline-none">
          <RiskPolicyLibraryPanel />
        </TabsContent>
      </div>
    </Tabs>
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

  const listError = formatSystemStatusText(listQuery.error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const currentPolicyLabel = selectedName || draft.policy.name || 'New draft';

  return (
    <ConfigurationWorkbench
      libraryClassName="xl:sticky xl:top-20 self-start"
      railClassName="xl:sticky xl:top-20 self-start"
      status={
        <ConfigurationStatusStrip
          items={[
            { label: 'Policy', value: currentPolicyLabel, tone: 'focus' },
            {
              label: 'Enabled',
              value: policy.enabled ? 'On' : 'Off',
              tone: policy.enabled ? 'success' : 'warning'
            },
            { label: 'Scope', value: policy.scope },
            { label: 'Mode', value: policy.operatingMode || 'Unset' },
            {
              label: 'Drawdown',
              value:
                typeof exposureLimits.drawdownBlockPct === 'number'
                  ? `${exposureLimits.drawdownBlockPct}%`
                  : 'Unset'
            }
          ]}
        />
      }
      library={
        <ConfigurationLibraryRail
          title="NAV Policy Library"
          description="Reusable circuit-breaker policies for exposure, drawdown, liquidity, and data-quality gates."
          items={listQuery.data || []}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Risk Policies"
          emptyMessage="Create reusable NAV tripwires for drawdown, take-profit, cooldown, and reentry approval."
          createLabel="New Policy"
          onCreate={createDraft}
          onSelect={setSelectedName}
        />
      }
      editor={
        <div className="space-y-2">
          {detailError ? (
            <StatePanel tone="error" title="Risk Policy Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading risk policy..." variant="panel" />
          ) : (
            <ConfigurationPanelCard
              title="NAV Circuit Breaker Policy"
              kicker="1. Select Or Create"
              description="Publish reusable StrategyRiskPolicy tripwires that strategies pin by version."
              actions={<Badge variant="outline">v{draft.policy.version || 1}</Badge>}
              contentClassName="space-y-5"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="risk-policy-name"
                    label="Policy Name"
                    tooltip={RISK_POLICY_HELP.policyName}
                  />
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
                  <FieldLabel
                    htmlFor="risk-policy-description"
                    label="Description"
                    tooltip={RISK_POLICY_HELP.description}
                  />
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
                  <InlineFieldHelp label="Enabled" tooltip={RISK_POLICY_HELP.enabled} />
                </label>
                <div className="grid gap-2 md:col-span-2">
                  <FieldLabel
                    htmlFor="risk-policy-scope"
                    label="Scope"
                    tooltip={RISK_POLICY_HELP.scope}
                  />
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
                  <FieldLabel
                    htmlFor="risk-policy-operating-mode"
                    label="Operating Mode"
                    tooltip={RISK_POLICY_HELP.operatingMode}
                  />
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
                    ['maxGrossExposurePct', 'Gross %', RISK_POLICY_HELP.maxGrossExposurePct],
                    ['maxNetExposurePct', 'Net %', RISK_POLICY_HELP.maxNetExposurePct],
                    ['maxSingleNamePct', 'Single Name %', RISK_POLICY_HELP.maxSingleNamePct],
                    ['maxSectorPct', 'Sector %', RISK_POLICY_HELP.maxSectorPct],
                    [
                      'maxCorrelatedClusterPct',
                      'Cluster %',
                      RISK_POLICY_HELP.maxCorrelatedClusterPct
                    ],
                    ['dailyLossLimitPct', 'Daily Loss %', RISK_POLICY_HELP.dailyLossLimitPct],
                    ['weeklyLossLimitPct', 'Weekly Loss %', RISK_POLICY_HELP.weeklyLossLimitPct],
                    ['drawdownBlockPct', 'Drawdown Block %', RISK_POLICY_HELP.drawdownBlockPct]
                  ] as const
                ).map(([field, label, tooltip]) => (
                  <div key={field} className="grid gap-2">
                    <FieldLabel htmlFor={`risk-policy-${field}`} label={label} tooltip={tooltip} />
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
                    <InlineFieldHelp
                      label="Allowed Sides"
                      tooltip={RISK_POLICY_HELP.allowedSides}
                    />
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
                    <InlineFieldHelp
                      label="Allowed Asset Classes"
                      tooltip={RISK_POLICY_HELP.allowedAssetClasses}
                    />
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
                    <FieldLabel
                      htmlFor="risk-policy-options-mode"
                      label="Options Mode"
                      tooltip={RISK_POLICY_HELP.optionsMode}
                    />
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
                    <FieldLabel
                      htmlFor="risk-policy-audit-retention"
                      label="Audit Retention Days"
                      tooltip={RISK_POLICY_HELP.auditRetentionDays}
                    />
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
                      ['allowLiveOrders', 'Allow Live Orders', RISK_POLICY_HELP.allowLiveOrders],
                      [
                        'requireOrderConfirmation',
                        'Require Confirmation',
                        RISK_POLICY_HELP.requireOrderConfirmation
                      ],
                      [
                        'requireDifferentApprover',
                        'Different Approver',
                        RISK_POLICY_HELP.requireDifferentApprover
                      ],
                      [
                        'requireBorrowLocate',
                        'Borrow/Locate Required',
                        RISK_POLICY_HELP.requireBorrowLocate
                      ],
                      ['reduceOnly', 'Reduce Only', RISK_POLICY_HELP.reduceOnly]
                    ] as const
                  ).map(([field, label, tooltip]) => (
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
                      <InlineFieldHelp label={label} tooltip={tooltip} />
                    </label>
                  ))}
                </div>
              ) : null}

              <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-5">
                {(
                  [
                    ['maxAdvParticipationPct', 'ADV %', RISK_POLICY_HELP.maxAdvParticipationPct],
                    ['minLiquidityScore', 'Min Liquidity', RISK_POLICY_HELP.minLiquidityScore],
                    ['maxExitHorizonDays', 'Exit Days', RISK_POLICY_HELP.maxExitHorizonDays],
                    ['maxBidAskSpreadBps', 'Spread bps', RISK_POLICY_HELP.maxBidAskSpreadBps],
                    ['maxSlippageBps', 'Slippage bps', RISK_POLICY_HELP.maxSlippageBps]
                  ] as const
                ).map(([field, label, tooltip]) => (
                  <div key={field} className="grid gap-2">
                    <FieldLabel htmlFor={`risk-policy-${field}`} label={label} tooltip={tooltip} />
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
                      [
                        'maxQuoteAgeSeconds',
                        'Quote Age Seconds',
                        RISK_POLICY_HELP.maxQuoteAgeSeconds
                      ],
                      [
                        'maxSecurityMasterAgeSeconds',
                        'Security Master Age Seconds',
                        RISK_POLICY_HELP.maxSecurityMasterAgeSeconds
                      ],
                      ['minVendorQuorum', 'Vendor Quorum', RISK_POLICY_HELP.minVendorQuorum],
                      ['minCoveragePct', 'Coverage %', RISK_POLICY_HELP.minCoveragePct]
                    ] as const
                  ).map(([field, label, tooltip]) => (
                    <div key={field} className="grid gap-2">
                      <FieldLabel
                        htmlFor={`risk-policy-${field}`}
                        label={label}
                        tooltip={tooltip}
                      />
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
                    <FieldLabel
                      htmlFor="risk-policy-corporate-action"
                      label="Corporate Action Policy"
                      tooltip={RISK_POLICY_HELP.corporateActionPolicy}
                    />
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
                    <InlineFieldHelp
                      label="Require Symbol Identity Lock"
                      tooltip={RISK_POLICY_HELP.requireSymbolIdentityLock}
                    />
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
                      <InlineFieldHelp label="Enabled" tooltip={RISK_POLICY_HELP.stopEnabled} />
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                    <div className="grid gap-2 xl:col-span-2">
                      <FieldLabel
                        htmlFor="risk-policy-stop-id"
                        label="Rule Id"
                        tooltip={RISK_POLICY_HELP.stopRuleId}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-stop-basis"
                        label="Basis"
                        tooltip={RISK_POLICY_HELP.stopBasis}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-stop-threshold"
                        label="Threshold %"
                        tooltip={RISK_POLICY_HELP.stopThresholdPct}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-stop-action"
                        label="Action"
                        tooltip={RISK_POLICY_HELP.stopAction}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-stop-reduction"
                        label="Reduction %"
                        tooltip={RISK_POLICY_HELP.stopReductionPct}
                      />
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
                      <InlineFieldHelp
                        label="Enabled"
                        tooltip={RISK_POLICY_HELP.takeProfitEnabled}
                      />
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                    <div className="grid gap-2 xl:col-span-2">
                      <FieldLabel
                        htmlFor="risk-policy-profit-id"
                        label="Rule Id"
                        tooltip={RISK_POLICY_HELP.takeProfitRuleId}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-profit-basis"
                        label="Basis"
                        tooltip={RISK_POLICY_HELP.takeProfitBasis}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-profit-threshold"
                        label="Threshold %"
                        tooltip={RISK_POLICY_HELP.takeProfitThresholdPct}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-profit-action"
                        label="Action"
                        tooltip={RISK_POLICY_HELP.takeProfitAction}
                      />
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
                      <FieldLabel
                        htmlFor="risk-policy-profit-reduction"
                        label="Reduction %"
                        tooltip={RISK_POLICY_HELP.takeProfitReductionPct}
                      />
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
                  <FieldLabel
                    htmlFor="risk-policy-cooldown"
                    label="Reentry Cooldown Bars"
                    tooltip={RISK_POLICY_HELP.reentryCooldownBars}
                  />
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
                  <InlineFieldHelp
                    label="Require Approval For Reentry"
                    tooltip={RISK_POLICY_HELP.requireApprovalForReentry}
                  />
                </label>
              </div>
            </ConfigurationPanelCard>
          )}
        </div>
      }
      rail={
        <div className="space-y-2">
          <ConfigurationPanelCard
            title="Desk Context"
            kicker="Context"
            description="Validate the current risk envelope before it is pinned to a strategy revision."
          >
            <div className="dense-metric-grid xl:grid-cols-1">
              <ConfigurationMetricCard
                label="Enabled"
                value={policy.enabled ? 'On' : 'Off'}
                tone={policy.enabled ? 'success' : 'warning'}
                detail="Controls whether the saved circuit-breaker is active."
              />
              <ConfigurationMetricCard
                label="Scope"
                value={policy.scope}
                detail="Capital base used for the tripwire set."
              />
              <ConfigurationMetricCard
                label="Mode"
                value={policy.operatingMode || 'Unset'}
                detail="Desk operating posture for the loaded policy."
              />
              <ConfigurationMetricCard
                label="Liquidity Guard"
                value={
                  typeof liquidityLimits.maxBidAskSpreadBps === 'number'
                    ? `${liquidityLimits.maxBidAskSpreadBps} bps`
                    : 'Open'
                }
                detail="Current bid/ask spread tolerance."
              />
            </div>
          </ConfigurationPanelCard>

          <ConfigurationPanelCard
            title="Lifecycle"
            kicker="2. Review And Publish"
            description="Create, archive, or save the current NAV policy after desk review."
          >
            <div className="grid gap-3 rounded-lg border border-border/60 bg-background p-4">
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Version
                </div>
                <div className="mt-1 text-sm font-medium">v{draft.policy.version || 1}</div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Stop Loss
                </div>
                <div className="mt-1 text-sm font-medium">
                  {stopLoss?.enabled ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Take Profit
                </div>
                <div className="mt-1 text-sm font-medium">
                  {takeProfit?.enabled ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Cooldown Bars
                </div>
                <div className="mt-1 text-sm font-medium">{policy.reentry.cooldownBars}</div>
              </div>
            </div>

            <div className="grid gap-2 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" onClick={createDraft}>
                <Plus className="h-4 w-4" />
                New Draft
              </Button>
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
                <HelpTooltip label="Archive">{RISK_POLICY_HELP.archive}</HelpTooltip>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save NAV Policy'}
                </Button>
                <HelpTooltip label="Save NAV Policy">{RISK_POLICY_HELP.save}</HelpTooltip>
              </div>
            </div>
          </ConfigurationPanelCard>
        </div>
      }
    />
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
  const fieldErrors = getExitRuleFieldErrors(config);
  const blockingFieldError = getFirstExitRuleFieldError(fieldErrors);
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

  const previewQuery = useQuery({
    queryKey: ['exit-rule-sets', 'preview', config],
    queryFn: ({ signal }) =>
      exitRuleSetApi.previewExitRuleSet(buildExitRulePreviewRequest(config), signal),
    enabled: config.exits.length > 0,
    staleTime: 30_000
  });

  const pinImpactQuery = useQuery({
    queryKey: [
      'exit-rule-sets',
      'pin-impact',
      selectedName,
      draft.ruleSet.name,
      draft.ruleSet.version,
      config
    ],
    queryFn: ({ signal }) =>
      exitRuleSetApi.previewExitPolicyPinImpact(
        {
          strategyName: draft.ruleSet.name.trim() || 'draft-exit-policy',
          strategyVersion: null,
          currentExitPolicyName: selectedName,
          currentExitPolicyVersion: detailQuery.data?.activeRevision?.version ?? null,
          proposedExitPolicyName: draft.ruleSet.name.trim() || 'draft-exit-policy',
          proposedExitPolicyVersion: (draft.ruleSet.version || 1) + 1,
          currentConfig: detailQuery.data?.activeRevision?.config ?? null,
          proposedConfig: normalizeExitRuleSetForSave(config)
        },
        signal
      ),
    enabled: Boolean(draft.ruleSet.name.trim()) && config.exits.length > 0 && !blockingFieldError,
    staleTime: 30_000
  });

  const updateRule = (index: number, nextRule: ExitRuleEditorDraft) => {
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
        config: normalizeExitRuleSetForSave(config)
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

  const listError = formatSystemStatusText(listQuery.error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const currentRuleSetLabel = selectedName || draft.ruleSet.name || 'New draft';

  return (
    <ConfigurationWorkbench
      libraryClassName="xl:sticky xl:top-20 self-start"
      railClassName="xl:sticky xl:top-20 self-start"
      status={
        <ConfigurationStatusStrip
          items={[
            { label: 'Rule Set', value: currentRuleSetLabel, tone: 'focus' },
            {
              label: 'State',
              value: selectedName ? 'Published' : 'Unsaved',
              tone: selectedName ? 'success' : 'warning'
            },
            { label: 'Rules', value: config.exits.length },
            { label: 'Conflict', value: config.intrabarConflictPolicy },
            {
              label: 'Preview',
              value: previewQuery.data?.verdict || (config.exits.length ? 'Pending' : 'Idle')
            }
          ]}
        />
      }
      library={
        <ConfigurationLibraryRail
          title="Exit Library"
          description="Ordered exit stacks, visual review templates, and conflict policies for pinned strategies."
          items={listQuery.data || []}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Exit Rule Sets"
          emptyMessage="Create an ordered set of reusable exit rules for strategy pins."
          createLabel="New Rule Set"
          onCreate={createDraft}
          onSelect={setSelectedName}
        />
      }
      editor={
        <div className="space-y-2">
          {detailError ? (
            <StatePanel tone="error" title="Exit Rule Set Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isLoading && selectedName ? (
            <PageLoader text="Loading exit rule set..." variant="panel" />
          ) : (
            <ConfigurationPanelCard
              title="Exit Rule Set Editor"
              kicker="1. Select Or Create"
              description="Maintain ordered exit rules and their intrabar conflict policy as one pinned object."
              actions={<Badge variant="outline">v{draft.ruleSet.version || 1}</Badge>}
              contentClassName="space-y-5"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <FieldLabel
                    htmlFor="exit-rule-set-name"
                    label="Rule Set Name"
                    tooltip={EXIT_RULE_HELP.ruleSetName}
                  />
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
                  <FieldLabel
                    htmlFor="exit-rule-set-description"
                    label="Description"
                    tooltip={EXIT_RULE_HELP.description}
                  />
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
                  <FieldLabel
                    htmlFor="exit-rule-set-conflict"
                    label="Intrabar Conflict Policy"
                    tooltip={EXIT_RULE_HELP.intrabarConflictPolicy}
                  />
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
                  <HelpTooltip label="New Rule Type">{EXIT_RULE_HELP.newRuleType}</HelpTooltip>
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
                    const editableRule = rule as ExitRuleEditorDraft;
                    const ruleType = editableRule.type;
                    const visualKey = getExitRuleVisualKey(editableRule);
                    const ruleErrors = fieldErrors[index] || {};
                    return (
                      <div
                        key={`${editableRule.id}-${index}`}
                        className="space-y-4 rounded-xl border border-border/60 bg-background p-4"
                      >
                        <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto] md:items-end">
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-type-${index}`}
                              label="Rule Type"
                              tooltip={EXIT_RULE_HELP.ruleType}
                            />
                            <Select
                              value={ruleType}
                              onValueChange={(value) =>
                                updateRule(
                                  index,
                                  buildExitRule(value as ExitRuleType, editableRule.id, {
                                    priority: editableRule.priority,
                                    minHoldBars: editableRule.minHoldBars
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
                            <FieldLabel
                              htmlFor={`exit-rule-id-${index}`}
                              label="Rule ID"
                              tooltip={EXIT_RULE_HELP.ruleId}
                            />
                            <Input
                              id={`exit-rule-id-${index}`}
                              value={editableRule.id}
                              onChange={(event) =>
                                updateRule(index, { ...editableRule, id: event.target.value })
                              }
                            />
                            <FieldError message={ruleErrors.id} />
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
                            <FieldLabel
                              htmlFor={`exit-rule-description-${index}`}
                              label="Rule Description"
                              tooltip={EXIT_RULE_HELP.ruleDescription}
                            />
                            <Textarea
                              id={`exit-rule-description-${index}`}
                              className="min-h-[124px] resize-y"
                              value={
                                editableRule.description ?? getDefaultExitRuleDescription(ruleType)
                              }
                              onChange={(event) =>
                                updateRule(index, {
                                  ...editableRule,
                                  description: event.target.value
                                })
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-visual-${index}`}
                              label="Visual Template"
                              tooltip={EXIT_RULE_HELP.visualTemplate}
                            />
                            <Select
                              value={visualKey}
                              onValueChange={(value) =>
                                updateRule(index, {
                                  ...editableRule,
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
                            <ExitRuleVisual rule={{ ...editableRule, visualKey } as ExitRule} />
                          </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-priority-${index}`}
                              label="Priority"
                              tooltip={EXIT_RULE_HELP.priority}
                            />
                            <Input
                              id={`exit-rule-priority-${index}`}
                              type="number"
                              value={editableRule.priority ?? index}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...editableRule,
                                  priority: normalizeNumber(event.target.value) ?? index
                                })
                              }
                            />
                            <FieldError message={ruleErrors.priority} />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-min-hold-${index}`}
                              label="Min Hold Bars"
                              tooltip={EXIT_RULE_HELP.minHoldBars}
                            />
                            <Input
                              id={`exit-rule-min-hold-${index}`}
                              type="number"
                              min={0}
                              value={editableRule.minHoldBars ?? 0}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...editableRule,
                                  minHoldBars: normalizeNumber(event.target.value) ?? 0
                                })
                              }
                            />
                            <FieldError message={ruleErrors.minHoldBars} />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-price-field-${index}`}
                              label="Price Field"
                              tooltip={EXIT_RULE_HELP.priceField}
                            />
                            <Select
                              value={editableRule.priceField || 'close'}
                              disabled={ruleType === 'rank_decay'}
                              onValueChange={(value) =>
                                updateRule(index, {
                                  ...editableRule,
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
                            <FieldError message={ruleErrors.priceField} />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-value-${index}`}
                              label={getRuleValueLabel(ruleType)}
                              tooltip={EXIT_RULE_HELP.ruleValue}
                            />
                            <Input
                              id={`exit-rule-value-${index}`}
                              type="number"
                              step={
                                ruleType === 'time_stop' || ruleType === 'rank_decay' ? 1 : 0.01
                              }
                              value={
                                ruleType === 'rank_decay'
                                  ? typeof editableRule.rankThreshold === 'number'
                                    ? String(editableRule.rankThreshold)
                                    : ''
                                  : typeof editableRule.value === 'number'
                                    ? String(editableRule.value)
                                    : ''
                              }
                              onChange={(event) =>
                                updateRule(
                                  index,
                                  ruleType === 'rank_decay'
                                    ? {
                                        ...editableRule,
                                        rankThreshold:
                                          normalizeNumber(event.target.value) ?? undefined,
                                        value: undefined
                                      }
                                    : {
                                        ...editableRule,
                                        value: normalizeNumber(event.target.value) ?? undefined
                                      }
                                )
                              }
                            />
                            <FieldError message={ruleErrors.value || ruleErrors.rankThreshold} />
                          </div>
                          <div className="grid gap-2">
                            <FieldLabel
                              htmlFor={`exit-rule-atr-${index}`}
                              label="ATR Column"
                              tooltip={EXIT_RULE_HELP.atrColumn}
                            />
                            <Input
                              id={`exit-rule-atr-${index}`}
                              value={editableRule.atrColumn || ''}
                              onChange={(event) =>
                                updateRule(index, {
                                  ...editableRule,
                                  atrColumn: event.target.value || undefined
                                })
                              }
                              disabled={ruleType !== 'trailing_stop_atr'}
                            />
                            <FieldError message={ruleErrors.atrColumn} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ConfigurationPanelCard>
          )}
        </div>
      }
      rail={
        <div className="space-y-2">
          <ConfigurationPanelCard
            title="Diagnostics"
            kicker="Context"
            description="Preview how the current stack evaluates and what will change when this revision is published."
          >
            {blockingFieldError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                Save blocked: {blockingFieldError}
              </div>
            ) : null}
            <ExitRuleDiagnosticsPreview
              preview={previewQuery.data}
              isLoading={previewQuery.isLoading}
              error={previewQuery.error}
            />
            <ExitRulePinImpactPreview
              impact={pinImpactQuery.data}
              isLoading={pinImpactQuery.isLoading}
              error={pinImpactQuery.error}
            />
          </ConfigurationPanelCard>

          <ConfigurationPanelCard
            title="Lifecycle"
            kicker="2. Review And Publish"
            description="Review rule-stack readiness, then create, archive, or save the reusable exit definition."
          >
            <div className="dense-metric-grid xl:grid-cols-1">
              <ConfigurationMetricCard
                label="Rule Count"
                value={config.exits.length}
                detail="Ordered rules currently in the working stack."
              />
              <ConfigurationMetricCard
                label="Conflict Policy"
                value={config.intrabarConflictPolicy}
                detail="Tie-breaker when multiple rules trigger in one bar."
              />
              <ConfigurationMetricCard
                label="Preview Verdict"
                value={previewQuery.data?.verdict || 'Idle'}
                tone={
                  previewQuery.data?.verdict === 'block'
                    ? 'danger'
                    : previewQuery.data?.verdict === 'pass'
                      ? 'success'
                      : 'default'
                }
                detail="Current preview engine verdict for this draft."
              />
            </div>

            <div className="grid gap-2 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" onClick={createDraft}>
                <Plus className="h-4 w-4" />
                New Draft
              </Button>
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
                <HelpTooltip label="Archive">{EXIT_RULE_HELP.archive}</HelpTooltip>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Exit Rule Set'}
                </Button>
                <HelpTooltip label="Save Exit Rule Set">{EXIT_RULE_HELP.save}</HelpTooltip>
              </div>
            </div>
          </ConfigurationPanelCard>
        </div>
      }
    />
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
            {VISIBLE_CONFIG_TABS.map((tab) => (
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
