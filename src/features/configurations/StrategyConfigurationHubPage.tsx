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
import {
  ConfigurationLibraryTable,
  type ConfigurationLibraryTableColumn
} from '@/features/configurations/components/ConfigurationLibraryTable';
import { RegimeGateFieldset } from '@/features/configurations/components/RegimeGateFieldset';
import {
  ConfigurationEditorWithContext,
  ConfigurationMetricCard,
  ConfigurationPanelCard,
  ConfigurationStatusStrip,
  ConfigurationWorkbench
} from '@/features/configurations/components/ConfigurationWorkbench';
import { StrategyLibraryTabPanel } from '@/features/configurations/components/StrategyLibraryTabPanel';
import {
  coerceRegimeGate,
  formatRegimeCode,
  getBlockedRegimes,
  getRegimeGateLiveState,
  summarizeBlockedRegimes,
  type RegimeGateSnapshotState
} from '@/features/configurations/lib/regimeGate';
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
import {
  formatDrawdownStages,
  formatRiskPercent,
  formatVolatilityTolerance,
  isNavDrawdownStopBasis,
  POSITION_VOLATILITY_METRIC_OPTIONS,
  STRATEGY_VOLATILITY_METRIC_OPTIONS
} from '@/features/strategies/lib/riskDisplay';
import { UniverseConfigPage } from '@/features/universes/UniverseConfigPage';
import { exitRuleSetApi } from '@/services/exitRuleSetApi';
import { regimeApi } from '@/services/regimeApi';
import { rebalancePolicyApi } from '@/services/rebalancePolicyApi';
import { riskPolicyApi } from '@/services/riskPolicyApi';
import { strategyRiskProfileApi } from '@/services/strategyRiskProfileApi';
import { regimeKeys } from '@/services/queryKeyFactories';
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
  RebalancePolicySummary,
  RegimeGateConfig,
  RiskPolicyConfigDetail,
  RiskPolicyConfigSummary,
  StrategyPositionAssetClass,
  StrategyPositionPolicy,
  StrategyPositionSizeLimit,
  StrategyPositionSizeMode,
  StrategyRiskAdjustmentStatus,
  StrategyRiskCorporateActionPolicy,
  StrategyRiskOptionMode,
  StrategyRiskPolicy,
  StrategyRiskProfileDetail,
  StrategyRiskProfileSummary,
  StrategyRiskPresetClass,
  StrategyRiskSide,
  StrategyRiskStopLossAction,
  StrategyRiskStopLossBasis,
  StrategyRiskTakeProfitAction,
  StrategyRiskTakeProfitBasis,
  VolatilityTolerance
} from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const SUPPORTED_CONFIG_TABS = [
  'strategy',
  'universe',
  'ranking',
  'rebalance-policy',
  'position-policy',
  'risk-policy',
  'exit-rules'
] as const;
const VISIBLE_CONFIG_TABS = [
  'strategy',
  'universe',
  'ranking',
  'rebalance-policy',
  'position-policy',
  'risk-policy',
  'exit-rules'
] as const;
type ConfigTab = (typeof SUPPORTED_CONFIG_TABS)[number];

const TAB_LABELS: Record<ConfigTab, string> = {
  strategy: 'Strategy',
  universe: 'Universe',
  ranking: 'Ranking',
  'rebalance-policy': 'Rebalance',
  'position-policy': 'Position Policy',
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

const RISK_PROFILE_HELP = {
  profileName:
    'Stable identifier for a reusable position policy. Strategies pin this name and version, so saved names stay read-only.',
  description:
    'Desk-facing note describing the sizing intent, strategy family, account sleeve, and any production or backtest caveats.',
  presetClass:
    'High-level sizing posture used for review and defaults. The concrete target size, max size, and confirmation rules below are what the position policy snapshots.',
  targetMode:
    'Unit used for normal target position sizing. Percent mode is based on allocatable capital; notional mode is entered in base currency.',
  targetSize:
    'Normal intended per-position size before portfolio-level and risk-policy limits are applied.',
  maxMode:
    'Unit used for the hard per-position cap. Keep it aligned with target mode unless review explicitly expects a different basis.',
  maxSize:
    'Largest permitted per-position size for this position policy. It should be greater than or equal to the target size on the same basis.',
  maxOpenPositions:
    'Maximum number of simultaneous open positions allowed by this position policy. Lower values raise concentration; higher values dilute signal strength.',
  positionVolatilityTolerance:
    'Optional per-position volatility gate. When enabled, new entries and size increases should stay below the selected realized-vol or ATR threshold.',
  positionVolatilityMetric:
    'Volatility metric used to judge whether a single position is too volatile for new risk-taking.',
  positionVolatilityMaxPct:
    'Maximum allowed per-position volatility in percent for the selected metric. Values must be positive.',
  allowedAssetClasses:
    'Asset classes this position policy permits before strategy and account controls are considered.',
  requireOrderConfirmation:
    'Requires an explicit confirmation step before orders using this position policy can proceed. Keep enabled for production-sensitive or manually supervised strategies.',
  delete:
    'Deletes the selected custom position policy from normal selection. System policies and policies pinned by strategy revisions require extra review before removal.',
  save: 'Validates and persists the current position policy as a reusable sizing snapshot.'
} as const;

const RISK_POLICY_HELP = {
  policyName:
    'Stable identifier for a reusable NAV circuit-breaker policy. Strategies pin this name and version for reproducible risk behavior.',
  description:
    'Desk-facing note describing the limit intent, target strategy family, and production or research use.',
  policyArchetype:
    'Applies a desk-reviewed NAV policy template using the existing StrategyRiskPolicy fields. Review every populated limit before saving.',
  enabled:
    'Turns this risk policy on for strategies that pin it. Disabled policies remain saved for review but should not enforce tripwires.',
  scope:
    'Controls whether NAV tripwires apply at full strategy level or sleeve level. The selected scope defines the capital base for drawdown and gain checks.',
  maxGrossExposurePct:
    'Maximum gross exposure as a 0-100 percent limit on the applicable strategy or sleeve capital base.',
  maxNetExposurePct:
    'Maximum directional net exposure as a 0-100 percent limit after long and short exposure offset.',
  maxLongExposurePct:
    'Maximum long-side exposure as a percent of the selected capital base. Use it to separate long book size from net exposure.',
  maxShortExposurePct:
    'Maximum short-side exposure as a percent of the selected capital base. Short-enabled policies still require borrow or locate evidence.',
  maxSingleNamePct:
    'Maximum exposure allowed in one symbol as a percent of the applicable capital base.',
  maxSectorPct:
    'Maximum exposure allowed in one sector as a percent of the applicable capital base.',
  maxThemePct:
    'Limit is only enforceable when runtime supplies a theme exposure value; no current symbol-to-theme taxonomy is derived here.',
  maxCorrelatedClusterPct:
    'Limit is only enforceable when runtime supplies a correlated-cluster exposure value; no current correlation clustering is derived here.',
  maxLeverageMultiple:
    'Maximum gross leverage multiple allowed for the policy. Keep at 1.0 for unlevered books.',
  maxFactorBetaAbs:
    'Maximum absolute factor beta exposure allowed when factor-risk estimates are available.',
  dailyLossLimitPct:
    'Daily loss tripwire as a percent of the selected policy scope. Use it to stop new risk-taking after an intraday or session loss breach.',
  weeklyLossLimitPct:
    'Weekly loss tripwire as a percent of the selected policy scope. It should normally be greater than or equal to the daily loss limit.',
  drawdownReducePct:
    'Soft drawdown threshold, in percent, that should match the stop-loss threshold when NAV drawdown stop logic is enabled.',
  drawdownBlockPct:
    'Hard drawdown ceiling, in percent, that freezes new risk-taking once the reduce threshold has already been crossed.',
  strategyVolatilityTolerance:
    'Optional portfolio-volatility gate. When enabled, strategy-level realized volatility above this threshold should freeze new buys.',
  strategyVolatilityMetric:
    'Portfolio volatility metric used for strategy-level gating. ATR is intentionally excluded at this level.',
  strategyVolatilityMaxPct:
    'Maximum allowed annualized strategy volatility in percent for the selected realized-vol window. Values must be positive.',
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
  requiredAdjustmentStatuses:
    'Price adjustment statuses required before the policy trusts NAV, drawdown, and performance inputs.',
  corporateActionPolicy:
    'Action to take when corporate-action data is incomplete or conflicted: freeze, warn, or allow.',
  requireSymbolIdentityLock:
    'Requires a stable symbol identity mapping before risk checks pass. This avoids trading through ambiguous ticker or corporate-action changes.',
  requirePolicySnapshotHash:
    'Requires the saved policy snapshot to carry a reproducible hash for strategy pins and post-trade reconstruction.',
  recordTriggeredOverlays:
    'Records triggered risk overlays and circuit-breaker actions for review, surveillance, and audit replay.',
  stopEnabled:
    'Enables the stop-loss leg of this policy. When disabled, the saved stop fields remain for review but do not drive action.',
  stopRuleId:
    'Stable identifier for the stop-loss rule inside the policy snapshot and audit records.',
  stopBasis:
    'NAV basis used to measure drawdown for the stop-loss rule: full strategy NAV or sleeve NAV.',
  stopThresholdPct:
    'Drawdown threshold, entered as a 0-100 percent value, that triggers the stop-loss action. When NAV drawdown stop logic is enabled, keep it aligned with Drawdown Reduce %.',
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

const RISK_SIDE_OPTIONS: StrategyRiskSide[] = ['long', 'short'];
const RISK_ASSET_CLASS_OPTIONS: StrategyPositionAssetClass[] = ['equity', 'option'];
const RISK_PROFILE_PRESET_OPTIONS: Array<{ value: StrategyRiskPresetClass; label: string }> = [
  { value: 'conservative', label: 'Conservative' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'aggressive', label: 'Aggressive' }
];
type RiskPolicySupportLevel = 'enforced' | 'context' | 'notDerived';

const RISK_POLICY_SUPPORT_COPY: Record<
  RiskPolicySupportLevel,
  {
    label: string;
    detail: string;
    variant: 'secondary' | 'outline';
    className?: string;
  }
> = {
  enforced: {
    label: 'Enforced',
    detail: 'The active evaluator can enforce this control when the policy and runtime inputs are present.',
    variant: 'secondary'
  },
  context: {
    label: 'Context-dependent',
    detail: 'Enforcement requires the caller to supply the matching exposure, liquidity, or data-quality context.',
    variant: 'outline'
  },
  notDerived: {
    label: 'Not currently derived',
    detail: 'The active control-plane trade-desk flow does not currently derive this value.',
    variant: 'outline',
    className: 'border-amber-500/50 text-amber-700 dark:text-amber-300'
  }
};

const RISK_POLICY_EXPOSURE_SUPPORT: Partial<
  Record<keyof NonNullable<StrategyRiskPolicy['exposureLimits']>, RiskPolicySupportLevel>
> = {
  maxGrossExposurePct: 'context',
  maxNetExposurePct: 'context',
  maxLongExposurePct: 'context',
  maxShortExposurePct: 'context',
  maxSingleNamePct: 'context',
  maxSectorPct: 'context',
  maxThemePct: 'notDerived',
  maxCorrelatedClusterPct: 'notDerived',
  maxLeverageMultiple: 'context',
  maxFactorBetaAbs: 'context',
  dailyLossLimitPct: 'context',
  weeklyLossLimitPct: 'context',
  drawdownReducePct: 'enforced',
  drawdownBlockPct: 'enforced'
};

function RiskPolicySupportBadge({ level }: { level: RiskPolicySupportLevel }) {
  const support = RISK_POLICY_SUPPORT_COPY[level];
  return (
    <Badge
      variant={support.variant}
      className={support.className}
      title={support.detail}
    >
      {support.label}
    </Badge>
  );
}

function RiskPolicyFieldLabel({
  htmlFor,
  label,
  tooltip,
  support
}: {
  htmlFor: string;
  label: string;
  tooltip: string;
  support?: RiskPolicySupportLevel;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <FieldLabel htmlFor={htmlFor} label={label} tooltip={tooltip} className="min-w-0" />
      {support ? <RiskPolicySupportBadge level={support} /> : null}
    </div>
  );
}

function RiskPolicyInlineSupportHelp({
  label,
  tooltip,
  support
}: {
  label: string;
  tooltip: string;
  support?: RiskPolicySupportLevel;
}) {
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
      <InlineFieldHelp label={label} tooltip={tooltip} />
      {support ? <RiskPolicySupportBadge level={support} /> : null}
    </span>
  );
}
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
const RISK_ADJUSTMENT_STATUS_OPTIONS: Array<{
  value: StrategyRiskAdjustmentStatus;
  label: string;
}> = [
  { value: 'raw_allowed', label: 'Raw Allowed' },
  { value: 'split_adjusted', label: 'Split Adjusted' },
  { value: 'dividend_adjusted', label: 'Dividend Adjusted' },
  { value: 'corporate_action_adjusted', label: 'Corporate Action Adjusted' }
];

type RiskPolicyArchetypeKey =
  | 'research_observe_only'
  | 'paper_controlled_pilot'
  | 'core_diversified_long'
  | 'balanced_long_short'
  | 'liquidity_constrained_smid'
  | 'catalyst_event_guarded'
  | 'options_defined_risk_pilot'
  | 'production_nav_freeze'
  | 'stress_de_risk_mode';

const RISK_POLICY_ARCHETYPE_OPTIONS: Array<{
  value: RiskPolicyArchetypeKey;
  label: string;
  description: string;
}> = [
  {
    value: 'research_observe_only',
    label: 'Research Observe Only',
    description: 'Backtests, dry runs, and model observation with live order flow disabled.'
  },
  {
    value: 'paper_controlled_pilot',
    label: 'Paper Controlled Pilot',
    description: 'Paper or tiny pilot posture with lower exposure and reentry approval.'
  },
  {
    value: 'core_diversified_long',
    label: 'Core Diversified Long',
    description: 'Production-ready long-only equity book with normal diversification limits.'
  },
  {
    value: 'balanced_long_short',
    label: 'Balanced Long/Short',
    description: 'Hedged long/short sleeve with borrow locate and tighter net exposure.'
  },
  {
    value: 'liquidity_constrained_smid',
    label: 'Liquidity Constrained SMID',
    description: 'Thin-name posture with lower ADV, spread, slippage, and concentration limits.'
  },
  {
    value: 'catalyst_event_guarded',
    label: 'Catalyst Event Guarded',
    description: 'Earnings, macro, and corporate-action-sensitive risk envelope.'
  },
  {
    value: 'options_defined_risk_pilot',
    label: 'Options Defined-Risk Pilot',
    description: 'Options overlay policy limited to defined-risk structures and review.'
  },
  {
    value: 'production_nav_freeze',
    label: 'Production NAV Freeze',
    description: 'Live data-integrity policy with strict NAV, symbol, and corporate-action gates.'
  },
  {
    value: 'stress_de_risk_mode',
    label: 'Stress De-risk Mode',
    description: 'Crisis or recovery posture that allows only exposure-reducing activity.'
  }
];

function isConfigTab(value: string | null): value is ConfigTab {
  return SUPPORTED_CONFIG_TABS.includes(value as ConfigTab);
}

function getConfigTabFromSearch(search: string): ConfigTab {
  const requestedTab = new URLSearchParams(search).get('tab');
  if (requestedTab === 'regime-policy') {
    return 'ranking';
  }
  return isConfigTab(requestedTab) ? requestedTab : 'universe';
}

interface SharedRegimeStatusProps {
  currentRegimeSnapshot?: Awaited<ReturnType<typeof regimeApi.getCurrent>> | null;
  regimeSnapshotState: RegimeGateSnapshotState;
}

function ConfigTabContent({
  activeTab,
  currentRegimeSnapshot,
  regimeSnapshotState
}: { activeTab: ConfigTab } & SharedRegimeStatusProps) {
  switch (activeTab) {
    case 'strategy':
      return <StrategyLibraryTabPanel />;
    case 'universe':
      return <UniverseConfigPage embedded />;
    case 'ranking':
      return (
        <RankingConfigPage
          embedded
          currentRegimeSnapshot={currentRegimeSnapshot}
          regimeSnapshotState={regimeSnapshotState}
        />
      );
    case 'rebalance-policy':
      return (
        <RebalancePolicyPanel
          currentRegimeSnapshot={currentRegimeSnapshot}
          regimeSnapshotState={regimeSnapshotState}
        />
      );
    case 'position-policy':
      return (
        <PositionPolicyPanel
          currentRegimeSnapshot={currentRegimeSnapshot}
          regimeSnapshotState={regimeSnapshotState}
        />
      );
    case 'risk-policy':
      return (
        <RiskPolicyPanel
          currentRegimeSnapshot={currentRegimeSnapshot}
          regimeSnapshotState={regimeSnapshotState}
        />
      );
    case 'exit-rules':
      return (
        <ExitRuleSetPanel
          currentRegimeSnapshot={currentRegimeSnapshot}
          regimeSnapshotState={regimeSnapshotState}
        />
      );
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

function formatConfigToken(value?: string | null): string {
  if (!value) {
    return 'Unset';
  }

  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function normalizeNumber(value: string): number | null {
  const parsed = toOptionalNumber(value);
  return parsed === undefined ? null : parsed;
}

function buildDefaultPositionVolatilityTolerance(): VolatilityTolerance {
  return {
    metric: 'realized_vol_20d',
    maxPct: 18
  };
}

function buildDefaultStrategyVolatilityTolerance(): VolatilityTolerance {
  return {
    metric: 'realized_vol_20d',
    maxPct: 18
  };
}

function riskGate(...blockedRegimes: RegimeGateConfig['blockedRegimes']): RegimeGateConfig {
  return { blockedRegimes };
}

type RiskPolicyTemplateOverrides = Omit<
  Partial<StrategyRiskPolicy>,
  | 'stopLoss'
  | 'takeProfit'
  | 'reentry'
  | 'exposureLimits'
  | 'tradingPermissions'
  | 'liquidityLimits'
  | 'dataQualityGates'
  | 'audit'
> & {
  stopLoss?: Partial<NonNullable<StrategyRiskPolicy['stopLoss']>> | null;
  takeProfit?: Partial<NonNullable<StrategyRiskPolicy['takeProfit']>> | null;
  reentry?: Partial<StrategyRiskPolicy['reentry']>;
  exposureLimits?: Partial<NonNullable<StrategyRiskPolicy['exposureLimits']>>;
  tradingPermissions?: Partial<NonNullable<StrategyRiskPolicy['tradingPermissions']>>;
  liquidityLimits?: Partial<NonNullable<StrategyRiskPolicy['liquidityLimits']>>;
  dataQualityGates?: Partial<NonNullable<StrategyRiskPolicy['dataQualityGates']>>;
  audit?: Partial<NonNullable<StrategyRiskPolicy['audit']>>;
};

function withRiskPolicyDefaults(overrides: RiskPolicyTemplateOverrides = {}): StrategyRiskPolicy {
  const defaults = buildDefaultRiskPolicy();

  return {
    ...defaults,
    ...overrides,
    stopLoss:
      overrides.stopLoss === null
        ? null
        : {
            ...(defaults.stopLoss || {
              id: 'strategy-stop-loss',
              enabled: false,
              basis: 'strategy_nav_drawdown' as const,
              thresholdPct: 8,
              action: 'reduce_exposure' as const,
              reductionPct: 50
            }),
            ...(overrides.stopLoss || {})
          },
    takeProfit:
      overrides.takeProfit === null
        ? null
        : {
            ...(defaults.takeProfit || {
              id: 'strategy-take-profit',
              enabled: false,
              basis: 'strategy_nav_gain' as const,
              thresholdPct: 15,
              action: 'rebalance_to_target' as const,
              reductionPct: null
            }),
            ...(overrides.takeProfit || {})
          },
    reentry: {
      ...defaults.reentry,
      ...(overrides.reentry || {})
    },
    exposureLimits: {
      ...(defaults.exposureLimits || {}),
      ...(overrides.exposureLimits || {})
    },
    tradingPermissions: {
      ...(defaults.tradingPermissions || {
        allowedSides: ['long'],
        allowedAssetClasses: ['equity'],
        optionsMode: 'blocked',
        allowLiveOrders: false,
        requireOrderConfirmation: true,
        requireDifferentApprover: true,
        requireBorrowLocate: true,
        reduceOnly: false
      }),
      ...(overrides.tradingPermissions || {})
    },
    liquidityLimits: {
      ...(defaults.liquidityLimits || {}),
      ...(overrides.liquidityLimits || {})
    },
    dataQualityGates: {
      ...(defaults.dataQualityGates || {
        maxQuoteAgeSeconds: 900,
        maxSecurityMasterAgeSeconds: 86400,
        minVendorQuorum: 1,
        requireSymbolIdentityLock: true,
        corporateActionPolicy: 'freeze',
        requiredAdjustmentStatuses: ['split_adjusted'],
        minCoveragePct: 95
      }),
      ...(overrides.dataQualityGates || {})
    },
    audit: {
      ...(defaults.audit || {
        auditRetentionDays: 2555,
        requirePolicySnapshotHash: true,
        recordTriggeredOverlays: true
      }),
      ...(overrides.audit || {})
    }
  };
}

function buildRiskPolicyArchetype(value: RiskPolicyArchetypeKey): {
  name: string;
  description: string;
  thesis: string;
  whatToMonitor: string[];
  regimeGate: RegimeGateConfig;
  policy: StrategyRiskPolicy;
} {
  switch (value) {
    case 'research_observe_only':
      return {
        name: 'research_observe_only',
        description: 'Research-only NAV policy for backtests, dry runs, and model observation.',
        thesis: 'Observe risk triggers without allowing live order flow or production reentry.',
        whatToMonitor: ['Gate firing frequency', 'Data caveats', 'Ungated vs gated backtest drift'],
        regimeGate: riskGate(),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'research_observe_only',
          scope: 'strategy',
          exposureLimits: {
            maxGrossExposurePct: 100,
            maxNetExposurePct: 100,
            maxSingleNamePct: 8,
            maxSectorPct: 30,
            maxCorrelatedClusterPct: 45,
            dailyLossLimitPct: 3,
            weeklyLossLimitPct: 6,
            drawdownReducePct: 10,
            drawdownBlockPct: 15
          },
          stopLoss: { enabled: false },
          takeProfit: { enabled: false },
          tradingPermissions: {
            allowLiveOrders: false,
            reduceOnly: false,
            requireOrderConfirmation: true,
            requireDifferentApprover: true,
            optionsMode: 'blocked'
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 86400,
            maxSecurityMasterAgeSeconds: 604800,
            minVendorQuorum: 1,
            minCoveragePct: 95,
            corporateActionPolicy: 'warn',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['split_adjusted']
          }
        })
      };
    case 'paper_controlled_pilot':
      return {
        name: 'paper_controlled_pilot',
        description: 'Controlled paper or tiny-pilot NAV policy with tighter loss limits.',
        thesis: 'Prove risk gates, reentry controls, and execution assumptions before live use.',
        whatToMonitor: [
          'Gate replay evidence',
          'Reentry approvals',
          'Spread and slippage assumptions'
        ],
        regimeGate: riskGate('liquidity_stress', 'high_volatility', 'unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'paper_controlled_pilot',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_20d', maxPct: 20 },
          exposureLimits: {
            maxGrossExposurePct: 75,
            maxNetExposurePct: 75,
            maxSingleNamePct: 4,
            maxSectorPct: 18,
            maxCorrelatedClusterPct: 30,
            dailyLossLimitPct: 1.5,
            weeklyLossLimitPct: 3,
            drawdownReducePct: 6,
            drawdownBlockPct: 9
          },
          stopLoss: { enabled: true, thresholdPct: 6, action: 'reduce_exposure', reductionPct: 25 },
          reentry: { cooldownBars: 2, requireApproval: true },
          tradingPermissions: { allowLiveOrders: false, requireOrderConfirmation: true },
          liquidityLimits: {
            maxAdvParticipationPct: 3,
            minLiquidityScore: 65,
            maxExitHorizonDays: 3,
            maxBidAskSpreadBps: 50,
            maxSlippageBps: 35
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 900,
            maxSecurityMasterAgeSeconds: 86400,
            minVendorQuorum: 1,
            minCoveragePct: 97,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['split_adjusted']
          }
        })
      };
    case 'core_diversified_long':
      return {
        name: 'core_diversified_long',
        description: 'Production-ready long-only equity NAV policy for diversified core books.',
        thesis: 'Run normal long-only strategy risk with strict live-order and data-quality gates.',
        whatToMonitor: ['Single-name concentration', 'Sector exposure', 'Drawdown stage changes'],
        regimeGate: riskGate('liquidity_stress', 'unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'core_diversified_long',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_60d', maxPct: 24 },
          exposureLimits: {
            maxGrossExposurePct: 100,
            maxNetExposurePct: 100,
            maxLongExposurePct: 100,
            maxShortExposurePct: 0,
            maxSingleNamePct: 6,
            maxSectorPct: 25,
            maxThemePct: 35,
            maxCorrelatedClusterPct: 40,
            maxLeverageMultiple: 1,
            maxFactorBetaAbs: 1,
            dailyLossLimitPct: 2.5,
            weeklyLossLimitPct: 5,
            drawdownReducePct: 8,
            drawdownBlockPct: 12
          },
          stopLoss: { enabled: true, thresholdPct: 8, action: 'reduce_exposure', reductionPct: 50 },
          reentry: { cooldownBars: 1, requireApproval: true },
          tradingPermissions: {
            allowedSides: ['long'],
            allowedAssetClasses: ['equity'],
            optionsMode: 'blocked',
            allowLiveOrders: true,
            requireOrderConfirmation: true,
            requireDifferentApprover: true,
            requireBorrowLocate: true
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 60,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99.5,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted']
          }
        })
      };
    case 'balanced_long_short':
      return {
        name: 'balanced_long_short',
        description: 'Hedged long/short NAV policy with borrow locate and tighter net risk.',
        thesis:
          'Allow controlled hedge exposure while keeping net, factor, borrow, and liquidity risk bounded.',
        whatToMonitor: [
          'Borrow availability',
          'Net exposure drift',
          'Factor beta and cluster exposure'
        ],
        regimeGate: riskGate('liquidity_stress', 'unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'balanced_long_short',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_60d', maxPct: 22 },
          exposureLimits: {
            maxGrossExposurePct: 100,
            maxNetExposurePct: 50,
            maxLongExposurePct: 100,
            maxShortExposurePct: 50,
            maxSingleNamePct: 4,
            maxSectorPct: 18,
            maxThemePct: 25,
            maxCorrelatedClusterPct: 30,
            maxLeverageMultiple: 1.5,
            maxFactorBetaAbs: 0.75,
            dailyLossLimitPct: 2,
            weeklyLossLimitPct: 4,
            drawdownReducePct: 7,
            drawdownBlockPct: 11
          },
          stopLoss: { enabled: true, thresholdPct: 7, action: 'reduce_exposure', reductionPct: 50 },
          reentry: { cooldownBars: 2, requireApproval: true },
          tradingPermissions: {
            allowedSides: ['long', 'short'],
            allowedAssetClasses: ['equity'],
            optionsMode: 'blocked',
            allowLiveOrders: true,
            requireOrderConfirmation: true,
            requireDifferentApprover: true,
            requireBorrowLocate: true
          },
          liquidityLimits: {
            maxAdvParticipationPct: 5,
            minLiquidityScore: 65,
            maxExitHorizonDays: 3,
            maxBidAskSpreadBps: 60,
            maxSlippageBps: 40
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 60,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99.5,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted']
          }
        })
      };
    case 'liquidity_constrained_smid':
      return {
        name: 'liquidity_constrained_smid',
        description: 'NAV policy for SMID and thinner-name books with tight execution gates.',
        thesis: 'Keep capacity, exit horizon, spread, and slippage risk below expected edge.',
        whatToMonitor: ['ADV usage', 'Exit horizon', 'Spread and slippage breach rate'],
        regimeGate: riskGate(
          'liquidity_stress',
          'high_volatility',
          'trending_down',
          'unclassified'
        ),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'liquidity_constrained_smid',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_20d', maxPct: 18 },
          exposureLimits: {
            maxGrossExposurePct: 75,
            maxNetExposurePct: 75,
            maxSingleNamePct: 3,
            maxSectorPct: 15,
            maxThemePct: 20,
            maxCorrelatedClusterPct: 25,
            dailyLossLimitPct: 1.5,
            weeklyLossLimitPct: 3,
            drawdownReducePct: 6,
            drawdownBlockPct: 9
          },
          stopLoss: { enabled: true, thresholdPct: 6, action: 'reduce_exposure', reductionPct: 35 },
          reentry: { cooldownBars: 3, requireApproval: true },
          tradingPermissions: { allowLiveOrders: false, requireOrderConfirmation: true },
          liquidityLimits: {
            maxAdvParticipationPct: 3,
            minLiquidityScore: 70,
            maxExitHorizonDays: 3,
            maxBidAskSpreadBps: 60,
            maxSlippageBps: 40
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 300,
            maxSecurityMasterAgeSeconds: 86400,
            minVendorQuorum: 2,
            minCoveragePct: 99,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['split_adjusted']
          }
        })
      };
    case 'catalyst_event_guarded':
      return {
        name: 'catalyst_event_guarded',
        description:
          'Event-sensitive NAV policy for earnings, macro, and corporate-action windows.',
        thesis: 'Limit gap, data, and reentry risk around catalyst-heavy strategies.',
        whatToMonitor: [
          'Event calendar coverage',
          'Corporate-action conflicts',
          'Reentry approvals'
        ],
        regimeGate: riskGate('liquidity_stress', 'high_volatility', 'unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'catalyst_event_guarded',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_20d', maxPct: 18 },
          exposureLimits: {
            maxGrossExposurePct: 60,
            maxNetExposurePct: 60,
            maxSingleNamePct: 3,
            maxSectorPct: 12,
            maxThemePct: 18,
            maxCorrelatedClusterPct: 25,
            dailyLossLimitPct: 1,
            weeklyLossLimitPct: 3,
            drawdownReducePct: 5,
            drawdownBlockPct: 8
          },
          stopLoss: { enabled: true, thresholdPct: 5, action: 'freeze_buys', reductionPct: null },
          reentry: { cooldownBars: 3, requireApproval: true },
          tradingPermissions: { allowLiveOrders: false, requireOrderConfirmation: true },
          liquidityLimits: {
            maxAdvParticipationPct: 2,
            minLiquidityScore: 70,
            maxExitHorizonDays: 2,
            maxBidAskSpreadBps: 50,
            maxSlippageBps: 35
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 300,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99.5,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted']
          }
        })
      };
    case 'options_defined_risk_pilot':
      return {
        name: 'options_defined_risk_pilot',
        description: 'Options overlay pilot limited to defined-risk structures and manual review.',
        thesis:
          'Allow options research without treating generic bps gates as complete options liquidity control.',
        whatToMonitor: [
          'Defined-risk structure evidence',
          'Manual approvals',
          'Option spread and assignment risk'
        ],
        regimeGate: riskGate('liquidity_stress', 'unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'paper_controlled_pilot',
          scope: 'strategy',
          exposureLimits: {
            maxGrossExposurePct: 50,
            maxNetExposurePct: 50,
            maxSingleNamePct: 3,
            maxSectorPct: 12,
            maxCorrelatedClusterPct: 20,
            dailyLossLimitPct: 1,
            weeklyLossLimitPct: 2.5,
            drawdownReducePct: 5,
            drawdownBlockPct: 8
          },
          stopLoss: { enabled: true, thresholdPct: 5, action: 'reduce_exposure', reductionPct: 25 },
          reentry: { cooldownBars: 3, requireApproval: true },
          tradingPermissions: {
            allowedSides: ['long'],
            allowedAssetClasses: ['equity', 'option'],
            optionsMode: 'defined_risk_only',
            allowLiveOrders: false,
            requireOrderConfirmation: true,
            requireDifferentApprover: true
          },
          liquidityLimits: {
            maxAdvParticipationPct: 2,
            minLiquidityScore: 75,
            maxExitHorizonDays: 2,
            maxBidAskSpreadBps: 40,
            maxSlippageBps: 30
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 300,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted']
          }
        })
      };
    case 'production_nav_freeze':
      return {
        name: 'production_nav_freeze',
        description: 'Production live NAV freeze policy with strict data-integrity requirements.',
        thesis:
          'Fail closed on stale quotes, unresolved corporate actions, weak coverage, or unlocked symbols.',
        whatToMonitor: ['Quote freshness', 'Vendor quorum', 'Corporate-action adjustment status'],
        regimeGate: riskGate('unclassified'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'core_diversified_long',
          scope: 'strategy',
          exposureLimits: {
            maxGrossExposurePct: 100,
            maxNetExposurePct: 100,
            maxSingleNamePct: 5,
            maxSectorPct: 20,
            maxCorrelatedClusterPct: 35,
            dailyLossLimitPct: 2,
            weeklyLossLimitPct: 4,
            drawdownReducePct: 7,
            drawdownBlockPct: 10
          },
          stopLoss: { enabled: true, thresholdPct: 7, action: 'freeze_buys', reductionPct: null },
          reentry: { cooldownBars: 2, requireApproval: true },
          tradingPermissions: {
            allowLiveOrders: true,
            requireOrderConfirmation: true,
            requireDifferentApprover: true,
            requireBorrowLocate: true
          },
          liquidityLimits: {
            maxAdvParticipationPct: 5,
            minLiquidityScore: 70,
            maxExitHorizonDays: 3,
            maxBidAskSpreadBps: 50,
            maxSlippageBps: 35
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 60,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99.5,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted', 'dividend_adjusted']
          },
          audit: {
            auditRetentionDays: 2555,
            requirePolicySnapshotHash: true,
            recordTriggeredOverlays: true
          }
        })
      };
    case 'stress_de_risk_mode':
      return {
        name: 'stress_de_risk_mode',
        description: 'Stress-mode NAV policy that permits only exposure-reducing activity.',
        thesis:
          'Keep risk-reducing order flow available while blocking new exposure and requiring reentry approval.',
        whatToMonitor: ['Reduce-only order flow', 'Drawdown recovery', 'Reentry approval evidence'],
        regimeGate: riskGate('trending_up', 'low_volatility'),
        policy: withRiskPolicyDefaults({
          enabled: true,
          operatingMode: 'stress_de_risk_mode',
          scope: 'strategy',
          strategyVolatilityTolerance: { metric: 'realized_vol_20d', maxPct: 18 },
          exposureLimits: {
            maxGrossExposurePct: 50,
            maxNetExposurePct: 25,
            maxSingleNamePct: 2,
            maxSectorPct: 10,
            maxThemePct: 15,
            maxCorrelatedClusterPct: 20,
            dailyLossLimitPct: 1,
            weeklyLossLimitPct: 2,
            drawdownReducePct: 4,
            drawdownBlockPct: 6
          },
          stopLoss: { enabled: true, thresholdPct: 4, action: 'reduce_exposure', reductionPct: 50 },
          takeProfit: { enabled: false },
          reentry: { cooldownBars: 5, requireApproval: true },
          tradingPermissions: {
            allowLiveOrders: true,
            requireOrderConfirmation: true,
            requireDifferentApprover: true,
            requireBorrowLocate: true,
            reduceOnly: true
          },
          liquidityLimits: {
            maxAdvParticipationPct: 10,
            minLiquidityScore: 70,
            maxExitHorizonDays: 2,
            maxBidAskSpreadBps: 75,
            maxSlippageBps: 50
          },
          dataQualityGates: {
            maxQuoteAgeSeconds: 60,
            maxSecurityMasterAgeSeconds: 3600,
            minVendorQuorum: 2,
            minCoveragePct: 99.5,
            corporateActionPolicy: 'freeze',
            requireSymbolIdentityLock: true,
            requiredAdjustmentStatuses: ['corporate_action_adjusted']
          }
        })
      };
  }
}

function validateName(name: string): string | null {
  return name.trim() ? null : 'Name is required.';
}

function gateStatusBadge(
  gate: RegimeGateConfig | null | undefined,
  currentRegimeSnapshot: SharedRegimeStatusProps['currentRegimeSnapshot'],
  regimeSnapshotState: RegimeGateSnapshotState
) {
  const liveState = getRegimeGateLiveState(gate, regimeSnapshotState, currentRegimeSnapshot);
  return (
    <Badge
      variant={
        liveState === 'inactive' ? 'destructive' : liveState === 'active' ? 'secondary' : 'outline'
      }
    >
      {liveState === 'inactive'
        ? 'Inactive now'
        : liveState === 'active'
          ? 'Active now'
          : liveState === 'unavailable'
            ? 'Status unavailable'
            : 'Checking status'}
    </Badge>
  );
}

function renderBlockedRegimeMeta(gate?: RegimeGateConfig | null) {
  const blockedRegimes = getBlockedRegimes(gate);
  return (
    <div className="flex flex-wrap gap-2">
      {blockedRegimes.length ? (
        blockedRegimes.map((regimeCode) => (
          <Badge key={regimeCode} variant="outline">
            {formatRegimeCode(regimeCode)}
          </Badge>
        ))
      ) : (
        <Badge variant="outline">No blocked regimes</Badge>
      )}
    </div>
  );
}

function buildDefaultPositionPolicy(): StrategyPositionPolicy {
  return {
    regimeGate: { blockedRegimes: [] },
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
  if (policy.positionVolatilityTolerance && policy.positionVolatilityTolerance.maxPct <= 0) {
    return 'Position volatility tolerance must be greater than 0.';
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
  const hasNumber = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isFinite(value);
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
  if (
    hasNumber(policy.exposureLimits?.dailyLossLimitPct) &&
    hasNumber(policy.exposureLimits?.weeklyLossLimitPct)
  ) {
    if (policy.exposureLimits.weeklyLossLimitPct < policy.exposureLimits.dailyLossLimitPct) {
      return 'Weekly loss limit must be greater than or equal to daily loss limit.';
    }
  }
  if (
    hasNumber(policy.exposureLimits?.drawdownReducePct) &&
    hasNumber(policy.exposureLimits?.drawdownBlockPct)
  ) {
    if (policy.exposureLimits.drawdownBlockPct < policy.exposureLimits.drawdownReducePct) {
      return 'Drawdown block must be greater than or equal to drawdown reduce.';
    }
  }
  if (
    hasNumber(policy.exposureLimits?.maxGrossExposurePct) &&
    hasNumber(policy.exposureLimits?.maxNetExposurePct) &&
    policy.exposureLimits.maxNetExposurePct > policy.exposureLimits.maxGrossExposurePct
  ) {
    return 'Net exposure must be less than or equal to gross exposure.';
  }
  if (
    hasNumber(policy.exposureLimits?.maxSingleNamePct) &&
    hasNumber(policy.exposureLimits?.maxSectorPct) &&
    policy.exposureLimits.maxSingleNamePct > policy.exposureLimits.maxSectorPct
  ) {
    return 'Single-name exposure must be less than or equal to sector exposure.';
  }
  if (
    hasNumber(policy.exposureLimits?.maxSingleNamePct) &&
    hasNumber(policy.exposureLimits?.maxCorrelatedClusterPct) &&
    policy.exposureLimits.maxSingleNamePct > policy.exposureLimits.maxCorrelatedClusterPct
  ) {
    return 'Single-name exposure must be less than or equal to correlated cluster exposure.';
  }
  if (policy.strategyVolatilityTolerance) {
    if (policy.strategyVolatilityTolerance.maxPct <= 0) {
      return 'Strategy volatility tolerance must be greater than 0.';
    }
    if (policy.strategyVolatilityTolerance.metric === 'atr_14d_pct_of_close') {
      return 'Strategy volatility tolerance supports realized-vol metrics only.';
    }
  }
  if (
    policy.stopLoss?.enabled &&
    isNavDrawdownStopBasis(policy.stopLoss.basis) &&
    hasNumber(policy.exposureLimits?.drawdownReducePct) &&
    policy.stopLoss.thresholdPct !== policy.exposureLimits.drawdownReducePct
  ) {
    return 'Drawdown reduce percent must match the stop-loss threshold when NAV drawdown stop logic is enabled.';
  }
  if (policy.tradingPermissions && !policy.tradingPermissions.allowedSides.length) {
    return 'At least one allowed side is required.';
  }
  if (policy.tradingPermissions && !policy.tradingPermissions.allowedAssetClasses.length) {
    return 'At least one allowed asset class is required.';
  }
  if (
    policy.tradingPermissions?.allowedSides.includes('short') &&
    !policy.tradingPermissions.requireBorrowLocate
  ) {
    return 'Short-enabled policies require borrow/locate evidence.';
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
  if (
    policy.tradingPermissions?.allowLiveOrders &&
    !policy.tradingPermissions.requireDifferentApprover
  ) {
    return 'Live orders require a different approver.';
  }
  if (policy.tradingPermissions?.allowLiveOrders) {
    if (!policy.audit?.requirePolicySnapshotHash || !policy.audit.recordTriggeredOverlays) {
      return 'Live orders require policy snapshot hash and triggered overlay records.';
    }
    if (!hasNumber(policy.audit?.auditRetentionDays) || policy.audit.auditRetentionDays < 2555) {
      return 'Live orders require at least 2555 audit retention days.';
    }
    if (!policy.dataQualityGates?.requireSymbolIdentityLock) {
      return 'Live orders require symbol identity lock.';
    }
    if (policy.dataQualityGates?.corporateActionPolicy !== 'freeze') {
      return 'Live orders require corporate-action freeze policy.';
    }
    if (
      !hasNumber(policy.dataQualityGates?.minVendorQuorum) ||
      policy.dataQualityGates.minVendorQuorum < 2
    ) {
      return 'Live orders require vendor quorum of at least 2.';
    }
    if (
      !hasNumber(policy.dataQualityGates?.minCoveragePct) ||
      policy.dataQualityGates.minCoveragePct < 99.5
    ) {
      return 'Live orders require data coverage of at least 99.5%.';
    }
    if (
      !hasNumber(policy.dataQualityGates?.maxQuoteAgeSeconds) ||
      policy.dataQualityGates.maxQuoteAgeSeconds <= 0
    ) {
      return 'Live orders require a positive quote-age gate.';
    }
    if (
      !hasNumber(policy.dataQualityGates?.maxSecurityMasterAgeSeconds) ||
      policy.dataQualityGates.maxSecurityMasterAgeSeconds <= 0
    ) {
      return 'Live orders require a positive security-master age gate.';
    }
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
    regimeGate: config.regimeGate || { blockedRegimes: [] },
    intrabarConflictPolicy: config.intrabarConflictPolicy,
    exits: config.exits.map((rule, priority) => ({ ...rule, priority }))
  };
}

type RebalancePolicyDraftConfig = NonNullable<RebalancePolicyDetail['activeRevision']>['config'];

function normalizeRebalancePolicyConfig(
  config?: Partial<RebalancePolicyDraftConfig> | null
): RebalancePolicyDraftConfig {
  const candidate = (config ?? {}) as Partial<RebalancePolicyDraftConfig> & {
    regimeGate?: unknown;
  };

  return {
    ...DEFAULT_REBALANCE_POLICY,
    ...candidate,
    regimeGate: coerceRegimeGate(candidate.regimeGate)
  };
}

function buildEmptyRebalancePolicyDetail(): RebalancePolicyDetail {
  return {
    policy: { name: '', description: '', version: 1, regimeGate: { blockedRegimes: [] } },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: normalizeRebalancePolicyConfig()
    },
    revisions: []
  };
}

function normalizeRebalancePolicyDetail(detail: RebalancePolicyDetail): RebalancePolicyDetail {
  return {
    ...detail,
    policy: {
      ...detail.policy,
      regimeGate: coerceRegimeGate(detail.policy.regimeGate)
    },
    activeRevision: detail.activeRevision
      ? {
          ...detail.activeRevision,
          config: normalizeRebalancePolicyConfig(detail.activeRevision.config)
        }
      : null,
    revisions: detail.revisions.map((revision) => ({
      ...revision,
      config: normalizeRebalancePolicyConfig(revision.config)
    }))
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
          {preview.candidates.map((candidate: ExitRulePreviewResponse['candidates'][number]) => (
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
          ))}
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

function RebalancePolicyPanel({
  currentRegimeSnapshot,
  regimeSnapshotState
}: SharedRegimeStatusProps) {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<RebalancePolicyDetail>(buildEmptyRebalancePolicyDetail());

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
      setDraft(normalizeRebalancePolicyDetail(detailQuery.data));
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraft(buildEmptyRebalancePolicyDetail());
  };

  const config = normalizeRebalancePolicyConfig(draft.activeRevision?.config);
  const setConfig = (
    patch: Partial<NonNullable<RebalancePolicyDetail['activeRevision']>['config']>
  ) => {
    setDraft((current) => ({
      ...current,
      activeRevision: {
        ...(current.activeRevision || { name: current.policy.name, version: 1, description: '' }),
        config: normalizeRebalancePolicyConfig({
          ...normalizeRebalancePolicyConfig(current.activeRevision?.config),
          ...patch
        })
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

      const normalizedConfig = normalizeRebalancePolicyConfig(config);

      return rebalancePolicyApi.saveRebalancePolicy({
        name: draft.policy.name.trim(),
        description: draft.policy.description || '',
        status: draft.policy.status || 'draft',
        intendedUse: draft.policy.intendedUse || 'research',
        thesis: draft.policy.thesis || '',
        whatToMonitor: draft.policy.whatToMonitor || [],
        config: normalizedConfig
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
  const rebalanceColumns: ConfigurationLibraryTableColumn<RebalancePolicySummary>[] = [
    {
      id: 'policy',
      header: 'Policy',
      width: '27rem',
      cellClassName: 'configuration-library-primary align-middle',
      render: (item, { selected }) => (
        <div className="grid min-w-0 gap-1 xl:grid-cols-[minmax(11rem,0.9fr)_minmax(12rem,1fr)_auto] xl:items-center">
          <div className="min-w-0 truncate font-mono text-sm font-semibold" title={item.name}>
            {item.name}
          </div>
          <p
            className="line-clamp-1 text-xs leading-4 text-muted-foreground"
            title={item.description || 'No desk note recorded.'}
          >
            {item.description || 'No desk note recorded.'}
          </p>
          <div className="flex flex-wrap gap-1 xl:justify-end">
            <Badge variant={selected ? 'default' : 'outline'}>v{item.version}</Badge>
            {item.archived ? <Badge variant="secondary">Archived</Badge> : null}
          </div>
        </div>
      )
    },
    {
      id: 'cadence',
      header: 'Cadence',
      width: '8.5rem',
      render: (item) => <span>{formatConfigToken(item.cadence)}</span>
    },
    {
      id: 'anchor',
      header: 'Anchor',
      width: '8.5rem',
      render: (item) => <span>{formatConfigToken(item.anchor)}</span>
    },
    {
      id: 'turnover',
      header: 'Turnover',
      width: '11rem',
      render: (_item, { selected }) => (
        <span className="font-mono text-xs">{selected ? turnoverLabel : 'Load to inspect'}</span>
      )
    },
    {
      id: 'regime',
      header: 'Regime',
      width: '17rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {gateStatusBadge(item.regimeGate, currentRegimeSnapshot, regimeSnapshotState)}
          {renderBlockedRegimeMeta(item.regimeGate)}
        </div>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '12rem',
      cellClassName: 'font-mono text-xs text-muted-foreground',
      render: (item) => formatTimestamp(item.updatedAt)
    }
  ];

  return (
    <ConfigurationWorkbench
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
        <ConfigurationLibraryTable
          title="Rebalance Library"
          description="Versioned schedule and turnover policies used by strategy pins and review decks."
          items={listQuery.data || []}
          columns={rebalanceColumns}
          getItemName={(item) => item.name}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Rebalance Policies"
          emptyMessage="Create reusable daily, weekly, monthly, or quarterly rebalance policies for backtest grids."
          createLabel="New Policy"
          onCreate={createDraft}
          onSelect={setSelectedName}
          countLabel={`${listQuery.data?.length || 0} policies`}
          tableAriaLabel="Rebalance Library"
          tableClassName="min-w-[84rem]"
        />
      }
      editor={
        <ConfigurationEditorWithContext
          editor={
            <div className="space-y-2">
              {detailError ? (
                <StatePanel
                  tone="error"
                  title="Rebalance Policy Unavailable"
                  message={detailError}
                />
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
                            setConfig({
                              maxTurnoverPerRebalance: normalizeNumber(event.target.value)
                            })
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
                            setConfig({
                              minTradeNotional: normalizeNumber(event.target.value) ?? 0
                            })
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
                            Permit the runtime to submit a valid subset when constraints block the
                            full trade list.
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
                            Exit holdings that leave the target universe during a scheduled
                            rebalance.
                          </span>
                        </div>
                      </div>
                    </div>
                  </ConfigurationPanelCard>

                  <ConfigurationPanelCard
                    title="Regime Gating"
                    kicker="5. Activation"
                    description="Block this rebalance policy when the shared regime source moves into the selected regimes."
                  >
                    <RegimeGateFieldset
                      gate={config.regimeGate}
                      onChange={(regimeGate) => setConfig({ regimeGate })}
                    />
                  </ConfigurationPanelCard>
                </>
              )}
            </div>
          }
          context={
            <div className="space-y-2">
              <ConfigurationPanelCard
                title="Desk Context"
                kicker="Context"
                description="Review readiness, trigger posture, and turnover boundaries before publishing."
              >
                <div className="compact-metric-strip">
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
                    label="Blocked"
                    value={getBlockedRegimes(config.regimeGate).length || 'None'}
                    detail={summarizeBlockedRegimes(config.regimeGate)}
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
      }
    />
  );
}

function PositionPolicyPanel({
  currentRegimeSnapshot,
  regimeSnapshotState
}: SharedRegimeStatusProps) {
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
    regimeGate: coerceRegimeGate(rawPositionPolicy.regimeGate),
    allowedAssetClasses: rawPositionPolicy.allowedAssetClasses?.length
      ? rawPositionPolicy.allowedAssetClasses
      : buildDefaultPositionPolicy().allowedAssetClasses
  };
  const targetPositionSize = normalizeSizeLimit(positionPolicy.targetPositionSize, 5);
  const maxPositionSize = normalizeSizeLimit(positionPolicy.maxPositionSize, 8);
  const positionVolatilityTolerance = positionPolicy.positionVolatilityTolerance || null;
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
  const updatePositionVolatilityTolerance = (updates: Partial<VolatilityTolerance> | null) => {
    if (updates === null) {
      updatePositionPolicy({ positionVolatilityTolerance: undefined });
      return;
    }
    updatePositionPolicy({
      positionVolatilityTolerance: {
        ...(positionVolatilityTolerance || buildDefaultPositionVolatilityTolerance()),
        ...updates
      }
    });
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
      toast.success(`Position policy ${draft.name} saved`);
    },
    onError: (error) =>
      toast.error(`Failed to save position policy: ${formatSystemStatusText(error)}`)
  });

  const deleteMutation = useMutation({
    mutationFn: (name: string) => strategyRiskProfileApi.deleteStrategyRiskProfile(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['strategy-risk-profiles'] }),
        queryClient.invalidateQueries({ queryKey: ['strategies'] })
      ]);
      createDraft();
      toast.success(`Position policy ${name} deleted`);
    },
    onError: (error) =>
      toast.error(`Failed to delete position policy: ${formatSystemStatusText(error)}`)
  });

  const listError = formatSystemStatusText(listQuery.error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const positionPolicyColumns: ConfigurationLibraryTableColumn<StrategyRiskProfileSummary>[] = [
    {
      id: 'policy',
      header: 'Policy',
      width: '16rem',
      cellClassName: 'configuration-library-primary align-middle',
      render: (item) => (
        <span className="block min-w-0 truncate font-mono text-sm font-semibold" title={item.name}>
          {item.name}
        </span>
      )
    },
    {
      id: 'preset',
      header: 'Preset',
      width: '10rem',
      render: (item) => <span>{formatConfigToken(item.presetClass)}</span>
    },
    {
      id: 'volatility',
      header: 'Volatility',
      width: '10rem',
      render: (_item, { selected }) => (
        <span>{selected ? formatVolatilityTolerance(positionVolatilityTolerance) : 'Load'}</span>
      )
    },
    {
      id: 'assets',
      header: 'Assets',
      width: '7rem',
      render: (_item, { selected }) => (
        <span>{selected ? positionPolicy.allowedAssetClasses.length : 'Load'}</span>
      )
    },
    {
      id: 'confirmation',
      header: 'Confirmation',
      width: '10rem',
      render: (_item, { selected }) => (
        <Badge
          variant={selected && positionPolicy.requireOrderConfirmation ? 'secondary' : 'outline'}
        >
          {selected ? (positionPolicy.requireOrderConfirmation ? 'Required' : 'Open') : 'Load'}
        </Badge>
      )
    },
    {
      id: 'regime',
      header: 'Regime',
      width: '17rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {gateStatusBadge(item.regimeGate, currentRegimeSnapshot, regimeSnapshotState)}
          {renderBlockedRegimeMeta(item.regimeGate)}
        </div>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '12rem',
      cellClassName: 'font-mono text-xs text-muted-foreground',
      render: (item) => formatTimestamp(item.updatedAt)
    }
  ];

  return (
    <ConfigurationWorkbench
      library={
        <ConfigurationLibraryTable
          title="Position Policy Library"
          description="Reusable position policies that strategies pin by name and version."
          items={listQuery.data || []}
          columns={positionPolicyColumns}
          getItemName={(item) => item.name}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Position Policies"
          emptyMessage="Create a reusable position policy for strategy revisions."
          createLabel="New Policy"
          onCreate={createDraft}
          onSelect={setSelectedName}
          countLabel={`${listQuery.data?.length || 0} policies`}
          tableAriaLabel="Position Policy Library"
          tableClassName="min-w-[90rem]"
        />
      }
      editor={
        <ConfigurationEditorWithContext
          editor={
            <div className="space-y-2">
              {detailError ? (
                <StatePanel
                  tone="error"
                  title="Position Policy Unavailable"
                  message={detailError}
                />
              ) : null}

              {detailQuery.isLoading && selectedName ? (
                <PageLoader text="Loading position policy..." variant="panel" />
              ) : (
                <>
                  <ConfigurationPanelCard
                    title="Policy Identity"
                    kicker="1. Select Or Create"
                    description="Set the desk-facing identity for the position policy before locking in the sizing envelope."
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
                          label="Policy Name"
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
                    <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
                      <div className="grid min-w-0 gap-2">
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
                      <div className="grid min-w-0 gap-2">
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
                      <div className="grid min-w-0 gap-2">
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
                      <div className="grid min-w-0 gap-2">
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
                      <div className="grid min-w-0 gap-2">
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
                      <div className="grid min-w-0 gap-2">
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
                    title="Volatility Tolerance"
                    kicker="3. Volatility Gate"
                    description="Optionally block new entries and size increases when a position breaches the selected realized-vol or ATR threshold."
                  >
                    <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-[240px_minmax(0,1fr)]">
                      <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
                        <Checkbox
                          checked={Boolean(positionVolatilityTolerance)}
                          disabled={systemLocked}
                          onCheckedChange={(checked) =>
                            updatePositionVolatilityTolerance(
                              checked ? buildDefaultPositionVolatilityTolerance() : null
                            )
                          }
                        />
                        <InlineFieldHelp
                          label="Enable Position Volatility Tolerance"
                          tooltip={RISK_PROFILE_HELP.positionVolatilityTolerance}
                        />
                      </label>
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="risk-profile-volatility-metric"
                            label="Volatility Metric"
                            tooltip={RISK_PROFILE_HELP.positionVolatilityMetric}
                          />
                          <Select
                            value={
                              positionVolatilityTolerance?.metric ||
                              buildDefaultPositionVolatilityTolerance().metric
                            }
                            disabled={systemLocked || !positionVolatilityTolerance}
                            onValueChange={(value) =>
                              updatePositionVolatilityTolerance({
                                metric: value as VolatilityTolerance['metric']
                              })
                            }
                          >
                            <SelectTrigger id="risk-profile-volatility-metric">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {POSITION_VOLATILITY_METRIC_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="grid gap-2">
                          <FieldLabel
                            htmlFor="risk-profile-volatility-max"
                            label="Max Vol %"
                            tooltip={RISK_PROFILE_HELP.positionVolatilityMaxPct}
                          />
                          <Input
                            id="risk-profile-volatility-max"
                            type="number"
                            min={0}
                            step="0.1"
                            disabled={systemLocked || !positionVolatilityTolerance}
                            value={positionVolatilityTolerance?.maxPct ?? ''}
                            onChange={(event) =>
                              updatePositionVolatilityTolerance({
                                maxPct: normalizeNumber(event.target.value) ?? 0
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </ConfigurationPanelCard>

                  <ConfigurationPanelCard
                    title="Regime Gate"
                    kicker="4. Regime Controls"
                    description="Set regimes where this position policy becomes reduce-only for position sizing."
                  >
                    <RegimeGateFieldset
                      gate={positionPolicy.regimeGate}
                      onChange={(regimeGate) => updatePositionPolicy({ regimeGate })}
                      disabled={systemLocked}
                      title="Blocked Regimes"
                      tooltip="Blocked regimes prevent new positions and size increases while exits, reductions, and unwinds remain available."
                    />
                  </ConfigurationPanelCard>

                  <ConfigurationPanelCard
                    title="Permissions"
                    kicker="5. Review And Publish"
                    description="Confirm which asset classes can use this position policy and whether order confirmation remains mandatory."
                  >
                    <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-[minmax(0,1fr)_280px]">
                      <div className="space-y-2">
                        <InlineFieldHelp
                          label="Allowed Asset Classes"
                          tooltip={RISK_PROFILE_HELP.allowedAssetClasses}
                        />
                        <div className="flex flex-wrap gap-2">
                          {RISK_ASSET_CLASS_OPTIONS.map((assetClass) => {
                            const selected =
                              positionPolicy.allowedAssetClasses.includes(assetClass);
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
          context={
            <div className="space-y-2">
              <ConfigurationPanelCard
                title="Desk Context"
                kicker="Context"
                description="Quick read on the loaded position policy before it is pinned into a strategy revision."
              >
                <div className="compact-metric-strip">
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
                    detail="Maximum concurrent positions allowed by this position policy."
                  />
                  <ConfigurationMetricCard
                    label="Volatility"
                    value={formatVolatilityTolerance(positionVolatilityTolerance)}
                    detail="Per-position gate for new entries and size increases."
                  />
                  <ConfigurationMetricCard
                    label="Blocked Regimes"
                    value={getBlockedRegimes(positionPolicy.regimeGate).length || 'None'}
                    detail={summarizeBlockedRegimes(positionPolicy.regimeGate)}
                  />
                </div>
              </ConfigurationPanelCard>

              <ConfigurationPanelCard
                title="Lifecycle"
                kicker="Publish"
                description="Review policy metadata and save the current position policy snapshot for reuse."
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
                    <div className="mt-1 text-sm font-medium">
                      {formatTimestamp(draft.updatedAt)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Policy Class
                    </div>
                    <div className="mt-1 text-sm font-medium">
                      {draft.isSystem ? 'System policy' : 'Custom policy'}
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
                      {saveMutation.isPending ? 'Saving...' : 'Save Position Policy'}
                    </Button>
                    <HelpTooltip label="Save Position Policy">{RISK_PROFILE_HELP.save}</HelpTooltip>
                  </div>
                </div>
              </ConfigurationPanelCard>
            </div>
          }
        />
      }
    />
  );
}

function RiskPolicyPanel(props: SharedRegimeStatusProps) {
  return <RiskPolicyLibraryPanel {...props} />;
}

function RiskPolicyLibraryPanel({
  currentRegimeSnapshot,
  regimeSnapshotState
}: SharedRegimeStatusProps) {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [draft, setDraft] = useState<RiskPolicyConfigDetail>({
    policy: { name: '', description: '', version: 1, regimeGate: { blockedRegimes: [] } },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: { regimeGate: { blockedRegimes: [] }, policy: buildDefaultRiskPolicy() }
    },
    revisions: []
  });
  const [draftArchetype, setDraftArchetype] = useState<RiskPolicyArchetypeKey | ''>('');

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
      setDraftArchetype('');
    }
  }, [detailQuery.data]);

  const createDraft = () => {
    setSelectedName(null);
    setDraftArchetype('');
    setDraft({
      policy: { name: '', description: '', version: 1, regimeGate: { blockedRegimes: [] } },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: { regimeGate: { blockedRegimes: [] }, policy: buildDefaultRiskPolicy() }
      },
      revisions: []
    });
  };

  const applyRiskPolicyArchetype = (value: RiskPolicyArchetypeKey) => {
    const archetype = buildRiskPolicyArchetype(value);
    setDraftArchetype(value);
    setDraft((current) => {
      const nextName = selectedName ? current.policy.name : archetype.name;
      return {
        ...current,
        policy: {
          ...current.policy,
          name: nextName,
          description: archetype.description,
          status: 'draft',
          intendedUse: 'research',
          thesis: archetype.thesis,
          whatToMonitor: archetype.whatToMonitor,
          regimeGate: archetype.regimeGate
        },
        activeRevision: {
          ...(current.activeRevision || { name: nextName, version: 1 }),
          name: nextName,
          description: archetype.description,
          config: {
            regimeGate: archetype.regimeGate,
            policy: archetype.policy
          }
        },
        revisions: selectedName ? current.revisions : []
      };
    });
  };

  const policy = draft.activeRevision?.config.policy || buildDefaultRiskPolicy();
  const stopLoss = policy.stopLoss || buildDefaultRiskPolicy().stopLoss;
  const takeProfit = policy.takeProfit || buildDefaultRiskPolicy().takeProfit;
  const exposureLimits = policy.exposureLimits || buildDefaultRiskPolicy().exposureLimits || {};
  const strategyVolatilityTolerance = policy.strategyVolatilityTolerance || null;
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
          ...(current.activeRevision?.config || { regimeGate: { blockedRegimes: [] } }),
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
      exposureLimits: {
        ...(current.exposureLimits || exposureLimits),
        [field]: value
      },
      stopLoss:
        field === 'drawdownReducePct' &&
        current.stopLoss &&
        isNavDrawdownStopBasis(current.stopLoss.basis)
          ? {
              ...current.stopLoss,
              thresholdPct: value ?? current.stopLoss.thresholdPct
            }
          : current.stopLoss
    }));
  const updateStopLossThreshold = (value: number | null) =>
    updatePolicy((current) => {
      const nextStopLoss = current.stopLoss || stopLoss;
      if (!nextStopLoss) {
        return current;
      }

      return {
        ...current,
        stopLoss: {
          ...nextStopLoss,
          thresholdPct: value ?? 0
        },
        exposureLimits:
          current.stopLoss && isNavDrawdownStopBasis(current.stopLoss.basis)
            ? {
                ...(current.exposureLimits || exposureLimits),
                drawdownReducePct: value
              }
            : current.exposureLimits
      };
    });
  const updateStrategyVolatilityTolerance = (updates: Partial<VolatilityTolerance> | null) => {
    if (updates === null) {
      updatePolicy((current) => ({ ...current, strategyVolatilityTolerance: undefined }));
      return;
    }
    updatePolicy((current) => ({
      ...current,
      strategyVolatilityTolerance: {
        ...(current.strategyVolatilityTolerance || buildDefaultStrategyVolatilityTolerance()),
        ...updates
      }
    }));
  };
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
  const updateAuditPolicy = (
    field: keyof NonNullable<StrategyRiskPolicy['audit']>,
    value: number | boolean
  ) =>
    updatePolicy((current) => ({
      ...current,
      audit: {
        ...(current.audit ||
          auditPolicy || {
            auditRetentionDays: 2555,
            requirePolicySnapshotHash: true,
            recordTriggeredOverlays: true
          }),
        [field]: value
      } as NonNullable<StrategyRiskPolicy['audit']>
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
        status: draft.policy.status || 'draft',
        intendedUse: draft.policy.intendedUse || 'research',
        thesis: draft.policy.thesis || '',
        whatToMonitor: draft.policy.whatToMonitor || [],
        config: {
          regimeGate: draft.activeRevision?.config.regimeGate || { blockedRegimes: [] },
          policy
        }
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
  const riskPolicyColumns: ConfigurationLibraryTableColumn<RiskPolicyConfigSummary>[] = [
    {
      id: 'policy',
      header: 'Policy',
      width: '27rem',
      cellClassName: 'configuration-library-primary align-middle',
      render: (item, { selected }) => (
        <div className="grid min-w-0 gap-1 xl:grid-cols-[minmax(11rem,0.9fr)_minmax(12rem,1fr)_auto] xl:items-center">
          <div className="min-w-0 truncate font-mono text-sm font-semibold" title={item.name}>
            {item.name}
          </div>
          <p
            className="line-clamp-1 text-xs leading-4 text-muted-foreground"
            title={item.description || 'No desk note recorded.'}
          >
            {item.description || 'No desk note recorded.'}
          </p>
          <div className="flex flex-wrap gap-1 xl:justify-end">
            <Badge variant={selected ? 'default' : 'outline'}>v{item.version}</Badge>
            {item.archived ? <Badge variant="secondary">Archived</Badge> : null}
          </div>
        </div>
      )
    },
    {
      id: 'enabled',
      header: 'Enabled',
      width: '8rem',
      render: (_item, { selected }) => (
        <Badge variant={selected && policy.enabled ? 'secondary' : 'outline'}>
          {selected ? (policy.enabled ? 'On' : 'Off') : 'Load'}
        </Badge>
      )
    },
    {
      id: 'scope',
      header: 'Scope',
      width: '9rem',
      render: (_item, { selected }) => (
        <span>{selected ? formatConfigToken(policy.scope) : 'Load'}</span>
      )
    },
    {
      id: 'drawdown',
      header: 'Drawdown',
      width: '8rem',
      render: (_item, { selected }) => (
        <span>{selected ? formatRiskPercent(exposureLimits.drawdownReducePct) : 'Load'}</span>
      )
    },
    {
      id: 'block',
      header: 'Block',
      width: '8rem',
      render: (_item, { selected }) => (
        <span>{selected ? formatRiskPercent(exposureLimits.drawdownBlockPct) : 'Load'}</span>
      )
    },
    {
      id: 'regime',
      header: 'Regime',
      width: '17rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {gateStatusBadge(item.regimeGate, currentRegimeSnapshot, regimeSnapshotState)}
          {renderBlockedRegimeMeta(item.regimeGate)}
        </div>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '12rem',
      cellClassName: 'font-mono text-xs text-muted-foreground',
      render: (item) => formatTimestamp(item.updatedAt)
    }
  ];

  return (
    <ConfigurationWorkbench
      library={
        <ConfigurationLibraryTable
          title="NAV Policy Library"
          description="Reusable circuit-breaker policies for exposure, drawdown, liquidity, and data-quality gates."
          items={listQuery.data || []}
          columns={riskPolicyColumns}
          getItemName={(item) => item.name}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Risk Policies"
          emptyMessage="Create reusable NAV tripwires for drawdown, take-profit, cooldown, and reentry approval."
          createLabel="New Policy"
          onCreate={createDraft}
          onSelect={setSelectedName}
          countLabel={`${listQuery.data?.length || 0} policies`}
          tableAriaLabel="NAV Policy Library"
          tableClassName="min-w-[96rem]"
        />
      }
      editor={
        <ConfigurationEditorWithContext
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

                  <div className="grid gap-2 rounded-lg border border-border/60 bg-background p-4">
                    <FieldLabel
                      htmlFor="risk-policy-archetype"
                      label="Policy Archetype"
                      tooltip={RISK_POLICY_HELP.policyArchetype}
                    />
                    <Select
                      value={draftArchetype}
                      onValueChange={(value) =>
                        applyRiskPolicyArchetype(value as RiskPolicyArchetypeKey)
                      }
                    >
                      <SelectTrigger id="risk-policy-archetype">
                        <SelectValue placeholder="Choose desk policy archetype" />
                      </SelectTrigger>
                      <SelectContent>
                        {RISK_POLICY_ARCHETYPE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {draftArchetype ? (
                      <p className="text-xs text-muted-foreground">
                        {
                          RISK_POLICY_ARCHETYPE_OPTIONS.find(
                            (option) => option.value === draftArchetype
                          )?.description
                        }
                      </p>
                    ) : null}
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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground md:col-span-2 xl:col-span-4">
                      <span className="font-semibold uppercase text-foreground">Support</span>
                      <RiskPolicySupportBadge level="enforced" />
                      <RiskPolicySupportBadge level="context" />
                      <RiskPolicySupportBadge level="notDerived" />
                    </div>
                    {(
                      [
                        ['maxGrossExposurePct', 'Gross %', RISK_POLICY_HELP.maxGrossExposurePct],
                        ['maxNetExposurePct', 'Net %', RISK_POLICY_HELP.maxNetExposurePct],
                        ['maxLongExposurePct', 'Long %', RISK_POLICY_HELP.maxLongExposurePct],
                        ['maxShortExposurePct', 'Short %', RISK_POLICY_HELP.maxShortExposurePct],
                        ['maxSingleNamePct', 'Single Name %', RISK_POLICY_HELP.maxSingleNamePct],
                        ['maxSectorPct', 'Sector %', RISK_POLICY_HELP.maxSectorPct],
                        ['maxThemePct', 'Theme %', RISK_POLICY_HELP.maxThemePct],
                        [
                          'maxCorrelatedClusterPct',
                          'Cluster %',
                          RISK_POLICY_HELP.maxCorrelatedClusterPct
                        ],
                        ['maxLeverageMultiple', 'Leverage x', RISK_POLICY_HELP.maxLeverageMultiple],
                        ['maxFactorBetaAbs', 'Factor Beta Abs', RISK_POLICY_HELP.maxFactorBetaAbs],
                        ['dailyLossLimitPct', 'Daily Loss %', RISK_POLICY_HELP.dailyLossLimitPct],
                        [
                          'weeklyLossLimitPct',
                          'Weekly Loss %',
                          RISK_POLICY_HELP.weeklyLossLimitPct
                        ],
                        [
                          'drawdownReducePct',
                          'Drawdown Reduce %',
                          RISK_POLICY_HELP.drawdownReducePct
                        ],
                        [
                          'drawdownBlockPct',
                          'Max Drawdown / Block %',
                          RISK_POLICY_HELP.drawdownBlockPct
                        ]
                      ] as const
                    ).map(([field, label, tooltip]) => (
                      <div key={field} className="grid gap-2">
                        <RiskPolicyFieldLabel
                          htmlFor={`risk-policy-${field}`}
                          label={label}
                          tooltip={tooltip}
                          support={RISK_POLICY_EXPOSURE_SUPPORT[field]}
                        />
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

                  <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-[240px_minmax(0,1fr)]">
                    <label className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-sm">
                      <Checkbox
                        checked={Boolean(strategyVolatilityTolerance)}
                        onCheckedChange={(checked) =>
                          updateStrategyVolatilityTolerance(
                            checked ? buildDefaultStrategyVolatilityTolerance() : null
                          )
                        }
                      />
                      <RiskPolicyInlineSupportHelp
                        label="Enable Strategy Volatility Tolerance"
                        tooltip={RISK_POLICY_HELP.strategyVolatilityTolerance}
                        support="enforced"
                      />
                    </label>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <RiskPolicyFieldLabel
                          htmlFor="risk-policy-strategy-volatility-metric"
                          label="Strategy Volatility Metric"
                          tooltip={RISK_POLICY_HELP.strategyVolatilityMetric}
                          support="enforced"
                        />
                        <Select
                          value={
                            strategyVolatilityTolerance?.metric ||
                            buildDefaultStrategyVolatilityTolerance().metric
                          }
                          disabled={!strategyVolatilityTolerance}
                          onValueChange={(value) =>
                            updateStrategyVolatilityTolerance({
                              metric: value as VolatilityTolerance['metric']
                            })
                          }
                        >
                          <SelectTrigger id="risk-policy-strategy-volatility-metric">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STRATEGY_VOLATILITY_METRIC_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <RiskPolicyFieldLabel
                          htmlFor="risk-policy-strategy-volatility-max"
                          label="Strategy Max Vol %"
                          tooltip={RISK_POLICY_HELP.strategyVolatilityMaxPct}
                          support="enforced"
                        />
                        <Input
                          id="risk-policy-strategy-volatility-max"
                          type="number"
                          min={0}
                          step="0.1"
                          disabled={!strategyVolatilityTolerance}
                          value={strategyVolatilityTolerance?.maxPct ?? ''}
                          onChange={(event) =>
                            updateStrategyVolatilityTolerance({
                              maxPct: normalizeNumber(event.target.value) ?? 0
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {tradingPermissions ? (
                    <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 lg:grid-cols-2">
                      <div className="space-y-2">
                        <RiskPolicyInlineSupportHelp
                          label="Allowed Sides"
                          tooltip={RISK_POLICY_HELP.allowedSides}
                          support="enforced"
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
                        <RiskPolicyInlineSupportHelp
                          label="Allowed Asset Classes"
                          tooltip={RISK_POLICY_HELP.allowedAssetClasses}
                          support="enforced"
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
                        <RiskPolicyFieldLabel
                          htmlFor="risk-policy-options-mode"
                          label="Options Mode"
                          tooltip={RISK_POLICY_HELP.optionsMode}
                          support="enforced"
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
                            updateAuditPolicy(
                              'auditRetentionDays',
                              normalizeNumber(event.target.value) ?? 2555
                            )
                          }
                        />
                      </div>
                      {(
                        [
                          [
                            'requirePolicySnapshotHash',
                            'Require Policy Snapshot Hash',
                            RISK_POLICY_HELP.requirePolicySnapshotHash
                          ],
                          [
                            'recordTriggeredOverlays',
                            'Record Triggered Overlays',
                            RISK_POLICY_HELP.recordTriggeredOverlays
                          ]
                        ] as const
                      ).map(([field, label, tooltip]) => (
                        <label
                          key={field}
                          className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-3 py-2 text-sm"
                        >
                          <Checkbox
                            checked={Boolean(auditPolicy?.[field])}
                            onCheckedChange={(checked) =>
                              updateAuditPolicy(field, Boolean(checked))
                            }
                          />
                          <RiskPolicyInlineSupportHelp
                            label={label}
                            tooltip={tooltip}
                            support="context"
                          />
                        </label>
                      ))}
                      {(
                        [
                          [
                            'allowLiveOrders',
                            'Allow Live Orders',
                            RISK_POLICY_HELP.allowLiveOrders
                          ],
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
                          <RiskPolicyInlineSupportHelp
                            label={label}
                            tooltip={tooltip}
                            support="enforced"
                          />
                        </label>
                      ))}
                    </div>
                  ) : null}

                  <div className="grid gap-4 rounded-lg border border-border/60 bg-background p-4 md:grid-cols-2 xl:grid-cols-5">
                    {(
                      [
                        [
                          'maxAdvParticipationPct',
                          'ADV %',
                          RISK_POLICY_HELP.maxAdvParticipationPct
                        ],
                        ['minLiquidityScore', 'Min Liquidity', RISK_POLICY_HELP.minLiquidityScore],
                        ['maxExitHorizonDays', 'Exit Days', RISK_POLICY_HELP.maxExitHorizonDays],
                        ['maxBidAskSpreadBps', 'Spread bps', RISK_POLICY_HELP.maxBidAskSpreadBps],
                        ['maxSlippageBps', 'Slippage bps', RISK_POLICY_HELP.maxSlippageBps]
                      ] as const
                    ).map(([field, label, tooltip]) => (
                      <div key={field} className="grid gap-2">
                        <RiskPolicyFieldLabel
                          htmlFor={`risk-policy-${field}`}
                          label={label}
                          tooltip={tooltip}
                          support="context"
                        />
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
                          <RiskPolicyFieldLabel
                            htmlFor={`risk-policy-${field}`}
                            label={label}
                            tooltip={tooltip}
                            support="context"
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
                        <RiskPolicyFieldLabel
                          htmlFor="risk-policy-corporate-action"
                          label="Corporate Action Policy"
                          tooltip={RISK_POLICY_HELP.corporateActionPolicy}
                          support="context"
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
                        <RiskPolicyInlineSupportHelp
                          label="Require Symbol Identity Lock"
                          tooltip={RISK_POLICY_HELP.requireSymbolIdentityLock}
                          support="context"
                        />
                      </label>
                      <div className="space-y-2 md:col-span-2 xl:col-span-4">
                        <RiskPolicyInlineSupportHelp
                          label="Required Adjustment Statuses"
                          tooltip={RISK_POLICY_HELP.requiredAdjustmentStatuses}
                          support="context"
                        />
                        <div className="flex flex-wrap gap-2">
                          {RISK_ADJUSTMENT_STATUS_OPTIONS.map((status) => {
                            const selected = dataQualityGates.requiredAdjustmentStatuses.includes(
                              status.value
                            );
                            return (
                              <Button
                                key={status.value}
                                type="button"
                                size="sm"
                                variant={selected ? 'default' : 'outline'}
                                aria-pressed={selected}
                                onClick={() => {
                                  const currentStatuses =
                                    dataQualityGates.requiredAdjustmentStatuses || [];
                                  const nextStatuses = selected
                                    ? currentStatuses.filter((value) => value !== status.value)
                                    : [...currentStatuses, status.value];
                                  updateDataQualityGate(
                                    'requiredAdjustmentStatuses',
                                    Array.from(new Set(nextStatuses))
                                  );
                                }}
                              >
                                {status.label}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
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
                          <RiskPolicyInlineSupportHelp
                            label="Enabled"
                            tooltip={RISK_POLICY_HELP.stopEnabled}
                            support="enforced"
                          />
                        </label>
                      </div>
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                        <div className="grid gap-2 xl:col-span-2">
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-stop-id"
                            label="Rule Id"
                            tooltip={RISK_POLICY_HELP.stopRuleId}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-stop-basis"
                            label="Basis"
                            tooltip={RISK_POLICY_HELP.stopBasis}
                            support="enforced"
                          />
                          <Select
                            value={stopLoss.basis}
                            onValueChange={(value) =>
                              updatePolicy((current) => ({
                                ...current,
                                stopLoss: {
                                  ...(current.stopLoss || stopLoss),
                                  basis: value as StrategyRiskStopLossBasis
                                },
                                exposureLimits: isNavDrawdownStopBasis(
                                  value as StrategyRiskStopLossBasis
                                )
                                  ? {
                                      ...(current.exposureLimits || exposureLimits),
                                      drawdownReducePct:
                                        current.exposureLimits?.drawdownReducePct ??
                                        (current.stopLoss || stopLoss)?.thresholdPct
                                    }
                                  : current.exposureLimits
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-stop-threshold"
                            label="Threshold %"
                            tooltip={RISK_POLICY_HELP.stopThresholdPct}
                            support="enforced"
                          />
                          <Input
                            id="risk-policy-stop-threshold"
                            type="number"
                            min={0}
                            max={100}
                            step="0.1"
                            value={String(stopLoss.thresholdPct)}
                            onChange={(event) =>
                              updateStopLossThreshold(normalizeNumber(event.target.value))
                            }
                          />
                        </div>
                        <div className="grid gap-2">
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-stop-action"
                            label="Action"
                            tooltip={RISK_POLICY_HELP.stopAction}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-stop-reduction"
                            label="Reduction %"
                            tooltip={RISK_POLICY_HELP.stopReductionPct}
                            support="enforced"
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
                          <RiskPolicyInlineSupportHelp
                            label="Enabled"
                            tooltip={RISK_POLICY_HELP.takeProfitEnabled}
                            support="enforced"
                          />
                        </label>
                      </div>
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                        <div className="grid gap-2 xl:col-span-2">
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-profit-id"
                            label="Rule Id"
                            tooltip={RISK_POLICY_HELP.takeProfitRuleId}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-profit-basis"
                            label="Basis"
                            tooltip={RISK_POLICY_HELP.takeProfitBasis}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-profit-threshold"
                            label="Threshold %"
                            tooltip={RISK_POLICY_HELP.takeProfitThresholdPct}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-profit-action"
                            label="Action"
                            tooltip={RISK_POLICY_HELP.takeProfitAction}
                            support="enforced"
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
                          <RiskPolicyFieldLabel
                            htmlFor="risk-policy-profit-reduction"
                            label="Reduction %"
                            tooltip={RISK_POLICY_HELP.takeProfitReductionPct}
                            support="enforced"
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
                      <RiskPolicyFieldLabel
                        htmlFor="risk-policy-cooldown"
                        label="Reentry Cooldown Bars"
                        tooltip={RISK_POLICY_HELP.reentryCooldownBars}
                        support="enforced"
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
                      <RiskPolicyInlineSupportHelp
                        label="Require Approval For Reentry"
                        tooltip={RISK_POLICY_HELP.requireApprovalForReentry}
                        support="enforced"
                      />
                    </label>
                  </div>

                  <RegimeGateFieldset
                    gate={draft.activeRevision?.config.regimeGate}
                    onChange={(regimeGate) =>
                      setDraft((current) => ({
                        ...current,
                        activeRevision: {
                          ...(current.activeRevision || { name: current.policy.name, version: 1 }),
                          config: {
                            ...(current.activeRevision?.config || {
                              policy: buildDefaultRiskPolicy()
                            }),
                            regimeGate
                          }
                        }
                      }))
                    }
                  />
                </ConfigurationPanelCard>
              )}
            </div>
          }
          context={
            <div className="space-y-2">
              <ConfigurationPanelCard
                title="Desk Context"
                kicker="Context"
                description="Validate the current risk envelope before it is pinned to a strategy revision."
              >
                <div className="compact-metric-strip">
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
                    label="Volatility"
                    value={formatVolatilityTolerance(strategyVolatilityTolerance)}
                    detail="Strategy-level realized-vol gate for freezing new buys."
                  />
                  <ConfigurationMetricCard
                    label="Drawdown"
                    value={formatDrawdownStages(exposureLimits)}
                    detail="Soft reduce threshold followed by the hard block threshold."
                  />
                  <ConfigurationMetricCard
                    label="Blocked"
                    value={
                      getBlockedRegimes(draft.activeRevision?.config.regimeGate).length || 'None'
                    }
                    detail={summarizeBlockedRegimes(draft.activeRevision?.config.regimeGate)}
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
                      Drawdown
                    </div>
                    <div className="mt-1 text-sm font-medium">
                      {formatDrawdownStages(exposureLimits)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Volatility
                    </div>
                    <div className="mt-1 text-sm font-medium">
                      {formatVolatilityTolerance(strategyVolatilityTolerance)}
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
      }
    />
  );
}

function ExitRuleSetPanel({ currentRegimeSnapshot, regimeSnapshotState }: SharedRegimeStatusProps) {
  const queryClient = useQueryClient();
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [newRuleType, setNewRuleType] = useState<ExitRuleType>('stop_loss_fixed');
  const [draft, setDraft] = useState<ExitRuleSetDetail>({
    ruleSet: {
      name: '',
      description: '',
      version: 1,
      ruleCount: 0,
      regimeGate: { blockedRegimes: [] }
    },
    activeRevision: {
      name: '',
      version: 1,
      description: '',
      config: { ...DEFAULT_EXIT_RULE_SET, regimeGate: { blockedRegimes: [] } }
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
      ruleSet: {
        name: '',
        description: '',
        version: 1,
        ruleCount: 0,
        regimeGate: { blockedRegimes: [] }
      },
      activeRevision: {
        name: '',
        version: 1,
        description: '',
        config: { ...DEFAULT_EXIT_RULE_SET, regimeGate: { blockedRegimes: [] } }
      },
      revisions: []
    });
  };

  const config = draft.activeRevision?.config || {
    ...DEFAULT_EXIT_RULE_SET,
    regimeGate: { blockedRegimes: [] }
  };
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
        status: draft.ruleSet.status || 'draft',
        intendedUse: draft.ruleSet.intendedUse || 'research',
        thesis: draft.ruleSet.thesis || '',
        whatToMonitor: draft.ruleSet.whatToMonitor || [],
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
  const exitRuleSetColumns: ConfigurationLibraryTableColumn<ExitRuleSetSummary>[] = [
    {
      id: 'rule-set',
      header: 'Rule Set',
      width: '27rem',
      cellClassName: 'configuration-library-primary align-middle',
      render: (item, { selected }) => (
        <div className="grid min-w-0 gap-1 xl:grid-cols-[minmax(11rem,0.9fr)_minmax(12rem,1fr)_auto] xl:items-center">
          <div className="min-w-0 truncate font-mono text-sm font-semibold" title={item.name}>
            {item.name}
          </div>
          <p
            className="line-clamp-1 text-xs leading-4 text-muted-foreground"
            title={item.description || 'No desk note recorded.'}
          >
            {item.description || 'No desk note recorded.'}
          </p>
          <div className="flex flex-wrap gap-1 xl:justify-end">
            <Badge variant={selected ? 'default' : 'outline'}>v{item.version}</Badge>
            {item.archived ? <Badge variant="secondary">Archived</Badge> : null}
          </div>
        </div>
      )
    },
    {
      id: 'rules',
      header: 'Rules',
      width: '7rem',
      render: (item, { selected }) => (
        <span>{selected ? config.exits.length : (item.ruleCount ?? 0)}</span>
      )
    },
    {
      id: 'conflict',
      header: 'Conflict',
      width: '14rem',
      render: (_item, { selected }) => (
        <span>{selected ? formatConfigToken(config.intrabarConflictPolicy) : 'Load'}</span>
      )
    },
    {
      id: 'regime',
      header: 'Regime',
      width: '17rem',
      cellClassName: 'whitespace-normal align-middle',
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {gateStatusBadge(item.regimeGate, currentRegimeSnapshot, regimeSnapshotState)}
          {renderBlockedRegimeMeta(item.regimeGate)}
        </div>
      )
    },
    {
      id: 'updated',
      header: 'Updated',
      width: '12rem',
      cellClassName: 'font-mono text-xs text-muted-foreground',
      render: (item) => formatTimestamp(item.updatedAt)
    }
  ];

  return (
    <ConfigurationWorkbench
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
        <ConfigurationLibraryTable
          title="Exit Library"
          description="Ordered exit stacks, visual review templates, and conflict policies for pinned strategies."
          items={listQuery.data || []}
          columns={exitRuleSetColumns}
          getItemName={(item) => item.name}
          selectedName={selectedName}
          isLoading={listQuery.isLoading}
          errorMessage={listError}
          emptyTitle="No Exit Rule Sets"
          emptyMessage="Create an ordered set of reusable exit rules for strategy pins."
          createLabel="New Rule Set"
          onCreate={createDraft}
          onSelect={setSelectedName}
          countLabel={`${listQuery.data?.length || 0} rule sets`}
          tableAriaLabel="Exit Library"
          tableClassName="min-w-[82rem]"
        />
      }
      editor={
        <ConfigurationEditorWithContext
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
                                      exits: config.exits.filter(
                                        (_, ruleIndex) => ruleIndex !== index
                                      )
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
                                    editableRule.description ??
                                    getDefaultExitRuleDescription(ruleType)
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
                                <FieldError
                                  message={ruleErrors.value || ruleErrors.rankThreshold}
                                />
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

                  <RegimeGateFieldset
                    gate={config.regimeGate}
                    onChange={(regimeGate) => setConfig({ ...config, regimeGate })}
                  />
                </ConfigurationPanelCard>
              )}
            </div>
          }
          context={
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
                <div className="compact-metric-strip">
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
                    label="Blocked"
                    value={getBlockedRegimes(config.regimeGate).length || 'None'}
                    detail={summarizeBlockedRegimes(config.regimeGate)}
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
  const currentRegimeQuery = useQuery({
    queryKey: regimeKeys.current(null),
    queryFn: () => regimeApi.getCurrent()
  });

  useEffect(() => {
    setActiveTab(urlTab);
  }, [urlTab]);

  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get('tab');
    if (requestedTab !== 'regime-policy') {
      return;
    }

    const nextParams = new URLSearchParams(location.search);
    nextParams.set('tab', 'ranking');
    navigate(
      {
        pathname: location.pathname,
        search: `?${nextParams.toString()}`,
        hash: location.hash
      },
      { replace: true }
    );
  }, [location.hash, location.pathname, location.search, navigate]);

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

  const regimeSnapshotState: RegimeGateSnapshotState = currentRegimeQuery.isLoading
    ? 'checking'
    : currentRegimeQuery.error
      ? 'unavailable'
      : 'available';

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
              <ConfigTabContent
                activeTab={activeTab}
                currentRegimeSnapshot={currentRegimeQuery.data}
                regimeSnapshotState={regimeSnapshotState}
              />
            </motion.div>
          </AnimatePresence>
        </TabsContent>
      </Tabs>
    </div>
  );
}
