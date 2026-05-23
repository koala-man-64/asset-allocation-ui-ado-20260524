import type {
  ConfigReference,
  ExitRule,
  ExitRulePriceField,
  ExitRuleType,
  ExitRuleVisualKey,
  IntrabarConflictPolicy,
  RegimeCode,
  RegimeSourceRef,
  StrategyRegimeGatePlan,
  StrategyComponentRefs,
  StrategyRiskPolicy,
  StrategyDetail
} from '@/types/strategy';

export type StrategyEditorMode = 'create' | 'edit' | 'duplicate';

type StrategyDetailDraftInput = StrategyDetail;

export const EXIT_RULE_OPTIONS: Array<{ value: ExitRuleType; label: string }> = [
  { value: 'stop_loss_fixed', label: 'Fixed Stop Loss' },
  { value: 'take_profit_fixed', label: 'Fixed Take Profit' },
  { value: 'trailing_stop_pct', label: 'Trailing Stop %' },
  { value: 'trailing_stop_atr', label: 'Trailing Stop ATR' },
  { value: 'time_stop', label: 'Time Stop' },
  { value: 'rank_decay', label: 'Rank Decay' }
];

export const PRICE_FIELD_OPTIONS: Array<{ value: ExitRulePriceField; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'close', label: 'Close' }
];

export const EXIT_RULE_VISUAL_OPTIONS: Array<{ value: ExitRuleVisualKey; label: string }> = [
  { value: 'stop_loss_fixed', label: 'Fixed Stop' },
  { value: 'take_profit_fixed', label: 'Profit Target' },
  { value: 'trailing_stop_pct', label: 'Percent Trail' },
  { value: 'trailing_stop_atr', label: 'ATR Trail' },
  { value: 'time_stop', label: 'Time Window' },
  { value: 'rank_decay', label: 'Rank Decay' }
];

const EXIT_RULE_DEFAULT_DESCRIPTIONS: Record<ExitRuleType, string> = {
  stop_loss_fixed:
    'Limits single-position drawdown by exiting when the selected price field breaches the fixed loss threshold from entry. Monitor stop clustering, gap risk, and whether stop-outs rise during broad market stress.',
  take_profit_fixed:
    'Crystallizes gains when the selected price field reaches the fixed upside target from entry. Monitor missed continuation after exits, same-bar stop/profit conflicts, and whether targets are too tight for the strategy horizon.',
  trailing_stop_pct:
    'Protects open gains with a percentage trail below the highest price since entry. Monitor anchor updates, late giveback before the trail catches up, and whether volatile names need a wider buffer.',
  trailing_stop_atr:
    'Protects open gains with a volatility-scaled trail below the high-water mark using the configured ATR feature. Monitor missing ATR inputs, volatility regime shifts, and whether the ATR multiple is consistent with expected holding period.',
  time_stop:
    'Releases stale capital after the configured number of bars when no price or rank exit has fired. Monitor high time-stop frequency, signal decay, and whether capital is being recycled before the original thesis can play out.',
  rank_decay:
    'Exits names whose current rank falls below the retained-rank cutoff. Monitor ranking refresh timing, turnover spikes near the threshold, and whether factor churn is forcing avoidable exits.'
};

const EXIT_RULE_VISUAL_LABELS: Record<ExitRuleVisualKey, string> = {
  stop_loss_fixed: 'Fixed Stop',
  take_profit_fixed: 'Profit Target',
  trailing_stop_pct: 'Percent Trail',
  trailing_stop_atr: 'ATR Trail',
  time_stop: 'Time Window',
  rank_decay: 'Rank Decay'
};

export const INTRABAR_OPTIONS: Array<{ value: IntrabarConflictPolicy; label: string }> = [
  { value: 'stop_first', label: 'Stop First' },
  { value: 'take_profit_first', label: 'Take Profit First' },
  { value: 'priority_order', label: 'Priority Order' }
];

const DEFAULT_RISK_POLICY: StrategyRiskPolicy = {
  enabled: true,
  operatingMode: 'core_diversified_long',
  scope: 'strategy',
  vixSpikeHalt: {
    threshold: 32,
    streakBars: 2,
    cooldownBars: 2
  },
  stopLoss: {
    id: 'strategy-stop-loss',
    enabled: false,
    basis: 'strategy_nav_drawdown',
    thresholdPct: 8,
    action: 'reduce_exposure',
    reductionPct: 50
  },
  takeProfit: {
    id: 'strategy-take-profit',
    enabled: false,
    basis: 'strategy_nav_gain',
    thresholdPct: 15,
    action: 'rebalance_to_target',
    reductionPct: null
  },
  reentry: {
    cooldownBars: 0,
    requireApproval: false
  },
  exposureLimits: {
    maxGrossExposurePct: 100,
    maxNetExposurePct: 100,
    maxSingleNamePct: 6,
    maxSectorPct: 25,
    maxCorrelatedClusterPct: 40,
    maxLeverageMultiple: 1,
    dailyLossLimitPct: 2.5,
    weeklyLossLimitPct: 5,
    drawdownReducePct: 8,
    drawdownBlockPct: 12
  },
  tradingPermissions: {
    allowedSides: ['long'],
    allowedAssetClasses: ['equity'],
    optionsMode: 'blocked',
    allowLiveOrders: false,
    requireOrderConfirmation: true,
    requireDifferentApprover: true,
    requireBorrowLocate: true,
    reduceOnly: false
  },
  liquidityLimits: {
    maxAdvParticipationPct: 7.5,
    minLiquidityScore: 55,
    maxExitHorizonDays: 4,
    maxBidAskSpreadBps: 75,
    maxSlippageBps: 50
  },
  overlays: {
    regime: [
      {
        id: 'high-vol-de-risk',
        enabled: true,
        trigger: 'regime=high_volatility',
        action: 'reduce_exposure',
        exposureReductionPct: 50,
        cooldownBars: 0,
        requireApproval: true
      }
    ],
    event: [],
    liquidityStress: [],
    correlationShock: [],
    dataQuality: [
      {
        id: 'data-quality-freeze',
        enabled: true,
        trigger: 'data_quality=degraded',
        action: 'block_new_orders',
        exposureReductionPct: null,
        cooldownBars: 0,
        requireApproval: false
      }
    ]
  },
  dataQualityGates: {
    maxQuoteAgeSeconds: 900,
    maxSecurityMasterAgeSeconds: 86400,
    minVendorQuorum: 1,
    requireSymbolIdentityLock: true,
    corporateActionPolicy: 'freeze',
    requiredAdjustmentStatuses: ['split_adjusted'],
    minCoveragePct: 95
  },
  audit: {
    auditRetentionDays: 2555,
    requirePolicySnapshotHash: true,
    recordTriggeredOverlays: true
  }
};

function normalizeRegimeCodeList(value: unknown): RegimeCode[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(new Set(value.filter((item): item is RegimeCode => typeof item === 'string')));
}

export function buildDefaultStrategyRegimeGatePlan(): StrategyRegimeGatePlan {
  return {
    when: {
      requiredRegimes: [],
      blockedRegimes: [],
      requireAllRequired: false,
      honorModelHalt: true,
      blockWhenUnclassified: true
    },
    allocations: [
      {
        strategyRef: {
          name: '',
          version: 1
        },
        weight: 1
      }
    ]
  };
}

function normalizeStrategyRegimeGatePlan(plan: unknown): StrategyRegimeGatePlan {
  const defaults = buildDefaultStrategyRegimeGatePlan();
  const candidate = (plan || {}) as Partial<StrategyRegimeGatePlan>;
  const when = (candidate.when || {}) as Partial<StrategyRegimeGatePlan['when']>;
  const allocations = Array.isArray(candidate.allocations) ? candidate.allocations : [];

  return {
    when: {
      requiredRegimes: normalizeRegimeCodeList(when.requiredRegimes),
      blockedRegimes: normalizeRegimeCodeList(when.blockedRegimes),
      requireAllRequired: Boolean(when.requireAllRequired),
      honorModelHalt:
        typeof when.honorModelHalt === 'boolean'
          ? when.honorModelHalt
          : defaults.when.honorModelHalt,
      blockWhenUnclassified:
        typeof when.blockWhenUnclassified === 'boolean'
          ? when.blockWhenUnclassified
          : defaults.when.blockWhenUnclassified
    },
    allocations:
      allocations.length > 0
        ? allocations.map((allocation) => {
            const allocationCandidate = allocation as Partial<
              StrategyRegimeGatePlan['allocations'][number]
            >;
            const strategyRef = allocationCandidate.strategyRef || { name: '', version: 1 };
            return {
              strategyRef: {
                name: String(strategyRef.name || ''),
                version:
                  typeof strategyRef.version === 'number' &&
                  Number.isFinite(strategyRef.version) &&
                  Number.isInteger(strategyRef.version) &&
                  strategyRef.version > 0
                    ? strategyRef.version
                    : 1
              },
              weight:
                typeof allocationCandidate.weight === 'number' &&
                Number.isFinite(allocationCandidate.weight) &&
                allocationCandidate.weight > 0
                  ? allocationCandidate.weight
                  : 1
            };
          })
        : defaults.allocations
  };
}

export function normalizeStrategyRegimeGates(
  gates?: Record<string, StrategyRegimeGatePlan> | null
): Record<string, StrategyRegimeGatePlan> {
  return Object.entries(gates || {}).reduce<Record<string, StrategyRegimeGatePlan>>(
    (normalized, [name, plan]) => {
      const gateName = name.trim();
      if (!gateName) {
        return normalized;
      }
      normalized[gateName] = normalizeStrategyRegimeGatePlan(plan);
      return normalized;
    },
    {}
  );
}

type ComponentRefKey = keyof StrategyComponentRefs;

function buildConfigReference(
  name?: string | null,
  version?: number | null
): ConfigReference | undefined {
  const normalizedName = String(name || '').trim();
  if (!normalizedName || !version || version < 1) {
    return undefined;
  }
  return { name: normalizedName, version };
}

function setRef(
  refs: StrategyComponentRefs,
  key: ComponentRefKey,
  ref: ConfigReference | undefined
): StrategyComponentRefs {
  if (!ref) {
    const next = { ...refs };
    delete next[key];
    return next;
  }
  return { ...refs, [key]: ref };
}

export function normalizeStrategyComponentRefs(
  config: StrategyDetail['config']
): StrategyDetail['config'] {
  let refs: StrategyComponentRefs = { ...(config.componentRefs || {}) };
  delete refs.regimePolicy;

  refs = setRef(
    refs,
    'universe',
    refs.universe || buildConfigReference(config.universeConfigName, config.universeConfigVersion)
  );
  refs = setRef(
    refs,
    'ranking',
    refs.ranking || buildConfigReference(config.rankingSchemaName, config.rankingSchemaVersion)
  );
  refs = setRef(
    refs,
    'riskPolicy',
    refs.riskPolicy || buildConfigReference(config.riskPolicyName, config.riskPolicyVersion)
  );
  refs = setRef(
    refs,
    'exitPolicy',
    refs.exitPolicy || buildConfigReference(config.exitRuleSetName, config.exitRuleSetVersion)
  );

  return {
    ...config,
    componentRefs: refs,
    regimeGates: normalizeStrategyRegimeGates(config.regimeGates),
    universeConfigName: refs.universe?.name ?? config.universeConfigName,
    universeConfigVersion: refs.universe?.version ?? config.universeConfigVersion,
    rankingSchemaName: refs.ranking?.name ?? config.rankingSchemaName,
    rankingSchemaVersion: refs.ranking?.version ?? config.rankingSchemaVersion,
    regimePolicyConfigName: undefined,
    regimePolicyConfigVersion: undefined,
    riskPolicyName: refs.riskPolicy?.name ?? config.riskPolicyName,
    riskPolicyVersion: refs.riskPolicy?.version ?? config.riskPolicyVersion,
    exitRuleSetName: refs.exitPolicy?.name ?? config.exitRuleSetName,
    exitRuleSetVersion: refs.exitPolicy?.version ?? config.exitRuleSetVersion,
    regimePolicy: undefined
  };
}

export function buildDefaultRiskPolicy(): StrategyRiskPolicy {
  return {
    ...DEFAULT_RISK_POLICY,
    stopLoss: DEFAULT_RISK_POLICY.stopLoss ? { ...DEFAULT_RISK_POLICY.stopLoss } : null,
    takeProfit: DEFAULT_RISK_POLICY.takeProfit ? { ...DEFAULT_RISK_POLICY.takeProfit } : null,
    reentry: { ...DEFAULT_RISK_POLICY.reentry },
    vixSpikeHalt: DEFAULT_RISK_POLICY.vixSpikeHalt
      ? { ...DEFAULT_RISK_POLICY.vixSpikeHalt }
      : null,
    exposureLimits: DEFAULT_RISK_POLICY.exposureLimits
      ? { ...DEFAULT_RISK_POLICY.exposureLimits }
      : null,
    tradingPermissions: DEFAULT_RISK_POLICY.tradingPermissions
      ? {
          ...DEFAULT_RISK_POLICY.tradingPermissions,
          allowedSides: [...DEFAULT_RISK_POLICY.tradingPermissions.allowedSides],
          allowedAssetClasses: [...DEFAULT_RISK_POLICY.tradingPermissions.allowedAssetClasses]
        }
      : null,
    liquidityLimits: DEFAULT_RISK_POLICY.liquidityLimits
      ? { ...DEFAULT_RISK_POLICY.liquidityLimits }
      : null,
    overlays: DEFAULT_RISK_POLICY.overlays
      ? {
          regime: DEFAULT_RISK_POLICY.overlays.regime.map((item) => ({ ...item })),
          event: DEFAULT_RISK_POLICY.overlays.event.map((item) => ({ ...item })),
          liquidityStress: DEFAULT_RISK_POLICY.overlays.liquidityStress.map((item) => ({
            ...item
          })),
          correlationShock: DEFAULT_RISK_POLICY.overlays.correlationShock.map((item) => ({
            ...item
          })),
          dataQuality: DEFAULT_RISK_POLICY.overlays.dataQuality.map((item) => ({ ...item }))
        }
      : null,
    dataQualityGates: DEFAULT_RISK_POLICY.dataQualityGates
      ? {
          ...DEFAULT_RISK_POLICY.dataQualityGates,
          requiredAdjustmentStatuses: [
            ...DEFAULT_RISK_POLICY.dataQualityGates.requiredAdjustmentStatuses
          ]
        }
      : null,
    audit: DEFAULT_RISK_POLICY.audit ? { ...DEFAULT_RISK_POLICY.audit } : null
  };
}

function normalizeRiskPolicy(
  policy: StrategyRiskPolicy | null | undefined
): StrategyRiskPolicy | undefined {
  if (!policy) {
    return undefined;
  }

  const defaults = buildDefaultRiskPolicy();
  return {
    ...defaults,
    ...policy,
    stopLoss:
      policy.stopLoss === undefined
        ? defaults.stopLoss
        : policy.stopLoss
          ? { ...(defaults.stopLoss || {}), ...policy.stopLoss }
          : policy.stopLoss,
    takeProfit:
      policy.takeProfit === undefined
        ? defaults.takeProfit
        : policy.takeProfit
          ? { ...(defaults.takeProfit || {}), ...policy.takeProfit }
          : policy.takeProfit,
    reentry: {
      ...defaults.reentry,
      ...policy.reentry
    },
    vixSpikeHalt:
      policy.vixSpikeHalt === undefined
        ? defaults.vixSpikeHalt
        : policy.vixSpikeHalt
          ? { ...(defaults.vixSpikeHalt || {}), ...policy.vixSpikeHalt }
          : policy.vixSpikeHalt,
    exposureLimits: {
      ...(defaults.exposureLimits || {}),
      ...(policy.exposureLimits || {})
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
      ...(policy.tradingPermissions || {}),
      allowedSides: policy.tradingPermissions?.allowedSides ||
        defaults.tradingPermissions?.allowedSides || ['long'],
      allowedAssetClasses: policy.tradingPermissions?.allowedAssetClasses ||
        defaults.tradingPermissions?.allowedAssetClasses || ['equity']
    },
    liquidityLimits: {
      ...(defaults.liquidityLimits || {}),
      ...(policy.liquidityLimits || {})
    },
    overlays: {
      ...(defaults.overlays || {
        regime: [],
        event: [],
        liquidityStress: [],
        correlationShock: [],
        dataQuality: []
      }),
      ...(policy.overlays || {})
    },
    dataQualityGates: {
      ...(defaults.dataQualityGates || {
        requireSymbolIdentityLock: true,
        corporateActionPolicy: 'freeze',
        requiredAdjustmentStatuses: []
      }),
      ...(policy.dataQualityGates || {}),
      requiredAdjustmentStatuses:
        policy.dataQualityGates?.requiredAdjustmentStatuses ||
        defaults.dataQualityGates?.requiredAdjustmentStatuses ||
        []
    },
    audit: {
      ...(defaults.audit || {
        auditRetentionDays: 2555,
        requirePolicySnapshotHash: true,
        recordTriggeredOverlays: true
      }),
      ...(policy.audit || {})
    }
  };
}

export function buildEmptyStrategy(): StrategyDetail {
  return {
    name: '',
    type: 'configured',
    description: '',
    config: {
      componentRefs: {},
      regimeGates: {},
      regimeSource: {
        modelName: 'default-regime',
        modelVersion: undefined
      },
      universeConfigName: undefined,
      universeConfigVersion: undefined,
      rankingSchemaName: undefined,
      rankingSchemaVersion: undefined,
      regimePolicyConfigName: undefined,
      regimePolicyConfigVersion: undefined,
      riskPolicyName: undefined,
      riskPolicyVersion: undefined,
      riskProfileName: undefined,
      riskProfileVersion: undefined,
      positionPolicy: undefined,
      exitRuleSetName: undefined,
      exitRuleSetVersion: undefined,
      rebalance: 'monthly',
      longOnly: true,
      topN: 20,
      lookbackWindow: 63,
      holdingPeriod: 21,
      costModel: 'default',
      intrabarConflictPolicy: 'stop_first',
      regimePolicy: undefined,
      riskPolicy: undefined,
      strategyRiskPolicy: undefined,
      exits: []
    }
  };
}

export function normalizeStrategyDetail(strategy: StrategyDetailDraftInput): StrategyDetail {
  const base = buildEmptyStrategy();
  const incomingRiskPolicy = strategy.config.riskPolicy || strategy.config.strategyRiskPolicy;
  const incomingRegimeSource =
    strategy.config.regimeSource ||
    (strategy.config.regimePolicy
      ? {
          modelName: strategy.config.regimePolicy.modelName,
          modelVersion: strategy.config.regimePolicy.modelVersion ?? null
        }
      : strategy.config.regimePolicyConfigName
        ? {
            modelName: strategy.config.regimePolicyConfigName,
            modelVersion: strategy.config.regimePolicyConfigVersion ?? null
          }
        : base.config.regimeSource);
  const normalizedRefsConfig = normalizeStrategyComponentRefs({
    ...base.config,
    ...strategy.config
  });
  const normalizedRiskPolicy = normalizeRiskPolicy(incomingRiskPolicy);
  const regimeGates = normalizeStrategyRegimeGates(strategy.config.regimeGates);

  return {
    ...base,
    ...strategy,
    config: {
      ...normalizedRefsConfig,
      regimeGates,
      regimeSource: { ...(incomingRegimeSource as RegimeSourceRef) },
      regimePolicy: undefined,
      riskPolicy: normalizedRiskPolicy,
      strategyRiskPolicy: normalizedRiskPolicy,
      exits: (strategy.config.exits || []).map(normalizeExitRuleMetadata)
    }
  };
}

export function buildDuplicateStrategy(strategy: StrategyDetail): StrategyDetail {
  const normalized = normalizeStrategyDetail(strategy);
  return {
    ...normalized,
    name: '',
    updated_at: undefined,
    output_table_name: undefined
  };
}

export function buildStrategyDraft(
  mode: StrategyEditorMode,
  strategy?: StrategyDetail | null
): StrategyDetail {
  if (!strategy) {
    return buildEmptyStrategy();
  }

  if (mode === 'duplicate') {
    return buildDuplicateStrategy(strategy);
  }

  return normalizeStrategyDetail(strategy);
}

export function getNextRuleId(type: ExitRuleType, existingRules: ExitRule[]): string {
  const used = new Set(existingRules.map((rule) => rule.id));
  let counter = 1;

  while (used.has(`${type}-${counter}`)) {
    counter += 1;
  }

  return `${type}-${counter}`;
}

export function buildExitRule(
  type: ExitRuleType,
  id: string,
  overrides: Partial<ExitRule> = {}
): ExitRule {
  const baseRule: ExitRule = {
    id,
    type,
    description: getDefaultExitRuleDescription(type),
    visualKey: type,
    scope: 'position',
    action: 'exit_full',
    minHoldBars: 0,
    priority: 0
  };

  if (type === 'stop_loss_fixed') {
    return {
      ...baseRule,
      value: 0.08,
      reference: 'entry_price',
      priceField: 'low',
      ...overrides
    };
  }

  if (type === 'take_profit_fixed') {
    return {
      ...baseRule,
      value: 0.15,
      reference: 'entry_price',
      priceField: 'high',
      ...overrides
    };
  }

  if (type === 'trailing_stop_pct') {
    return {
      ...baseRule,
      value: 0.07,
      reference: 'highest_since_entry',
      priceField: 'low',
      ...overrides
    };
  }

  if (type === 'trailing_stop_atr') {
    return {
      ...baseRule,
      value: 3,
      atrColumn: 'atr_14d',
      reference: 'highest_since_entry',
      priceField: 'low',
      ...overrides
    };
  }

  if (type === 'rank_decay') {
    return {
      ...baseRule,
      rankThreshold: 50,
      ...overrides
    };
  }

  return {
    ...baseRule,
    value: 40,
    priceField: 'close',
    ...overrides
  };
}

export function getRuleValueLabel(type: ExitRuleType): string {
  if (type === 'rank_decay') {
    return 'Rank Threshold';
  }

  if (type === 'time_stop') {
    return 'Bars';
  }

  if (type === 'trailing_stop_atr') {
    return 'ATR Multiple';
  }

  return 'Value';
}

export function getDefaultExitRuleDescription(type: ExitRuleType): string {
  return EXIT_RULE_DEFAULT_DESCRIPTIONS[type];
}

export function getExitRuleDescription(rule: ExitRule): string {
  return String(rule.description || '').trim() || getDefaultExitRuleDescription(rule.type);
}

export function getExitRuleVisualKey(rule: ExitRule): ExitRuleVisualKey {
  return rule.visualKey || rule.type;
}

export function getExitRuleVisualLabel(key: ExitRuleVisualKey): string {
  return EXIT_RULE_VISUAL_LABELS[key];
}

export function normalizeExitRuleMetadata(rule: ExitRule): ExitRule {
  return {
    ...rule,
    description: String(rule.description || ''),
    visualKey: getExitRuleVisualKey(rule)
  };
}

export function toOptionalNumber(value: string): number | undefined {
  const trimmed = String(value).trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}
