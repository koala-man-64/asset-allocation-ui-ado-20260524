// Core data types for the Strategy & Backtest Evaluation Dashboard

import type {
  ConfigReference,
  ConfigIdentity,
  ExitRuleSetConfig as ContractExitRuleSetConfig,
  RankingSchemaConfig,
  RebalancePolicy,
  RegimeCode,
  RegimePolicy,
  ReusableConfigIntendedUse,
  ReusableConfigStatus,
  StrategyConfig,
  StrategyComponentRefs,
  UniverseConditionOperator as ContractUniverseConditionOperator,
  UniverseSource,
  UniverseValue
} from '@asset-allocation/contracts';

export type {
  ConfigIdentity,
  ConfigReference,
  ExitRule,
  ExitRuleAction,
  ExitPolicyPinImpactRequest,
  ExitPolicyPinImpactResponse,
  ExitRuleAttributionResponse,
  ExitRuleAttributionRow,
  ExitRuleDiagnostic,
  ExitRuleDiagnosticCode,
  ExitRuleDiagnosticSeverity,
  ExitRulePinImpact,
  ExitRulePinImpactChangeType,
  ExitRulePriceField,
  ExitRulePreviewCandidate,
  ExitRulePreviewRequest,
  ExitRulePreviewResponse,
  ExitRulePreviewVerdict,
  ExitRuleReference,
  ExitRuleScope,
  ExitRuleType,
  ExitRuleVisualKey,
  IntrabarConflictPolicy,
  RankingDirection,
  RankingFactor,
  RankingGroup,
  RankingMissingValuePolicy,
  RankingSchemaConfig,
  RankingSchemaPreset,
  RankingTransform,
  RankingTransformType,
  RegimeActivationDecision,
  RegimeActivationReasonCode,
  RegimeActivationState,
  RebalancePolicy,
  RebalancePolicyPreset,
  RegimeCode,
  RegimePolicy,
  RegimePolicyMode,
  ReusableConfigIntendedUse,
  ReusableConfigStatus,
  ReusableRebalanceAnchor,
  ReusableRebalanceCadence,
  ReusableRebalanceDayRule,
  StrategyConfig,
  StrategyComponentRefs,
  UniverseSource,
  UniverseValue
} from '@asset-allocation/contracts';

export type UniverseConditionOperator = ContractUniverseConditionOperator;
export type RegimePolicyWithVersion = RegimePolicy & { modelVersion?: number | null };
export interface RegimeGateConfig {
  blockedRegimes: RegimeCode[];
}

export interface StrategyRegimeGatePredicate {
  requiredRegimes: RegimeCode[];
  blockedRegimes: RegimeCode[];
  requireAllRequired: boolean;
  honorModelHalt: boolean;
  blockWhenUnclassified: boolean;
}

export interface StrategyRegimeGateAllocation {
  strategyRef: ConfigReference;
  weight: number;
}

export interface StrategyRegimeGatePlan {
  when: StrategyRegimeGatePredicate;
  allocations: StrategyRegimeGateAllocation[];
}

export interface RegimeSourceRef {
  modelName: string;
  modelVersion?: number | null;
}

export type StrategyRiskPolicyScope = 'strategy' | 'sleeve';
export type StrategyRiskStopLossBasis = 'strategy_nav_drawdown' | 'sleeve_nav_drawdown';
export type StrategyRiskTakeProfitBasis = 'strategy_nav_gain' | 'sleeve_nav_gain';
export type StrategyRiskStopLossAction = 'reduce_exposure' | 'liquidate' | 'freeze_buys';
export type StrategyRiskTakeProfitAction = 'reduce_exposure' | 'rebalance_to_target';
export type RiskPolicyOperatingMode =
  | 'research_observe_only'
  | 'paper_controlled_pilot'
  | 'core_diversified_long'
  | 'balanced_long_short'
  | 'liquidity_constrained_smid'
  | 'catalyst_event_guarded'
  | 'stress_de_risk_mode';
export type StrategyRiskSide = 'long' | 'short';
export type StrategyPositionAssetClass = 'equity' | 'option';
export type StrategyPositionSizeMode = 'pct_of_allocatable_capital' | 'notional_base_ccy';
export type StrategyRiskPresetClass = 'conservative' | 'balanced' | 'aggressive';
export type StrategyVolatilityMetric =
  | 'realized_vol_20d'
  | 'realized_vol_60d'
  | 'atr_14d_pct_of_close';
export type StrategyRiskOptionMode =
  | 'blocked'
  | 'covered_only'
  | 'defined_risk_only'
  | 'approval_required';
export type StrategyRiskOverlayAction =
  | 'warn'
  | 'reduce_exposure'
  | 'freeze_buys'
  | 'block_new_orders'
  | 'reduce_only'
  | 'liquidate';
export type StrategyRiskCorporateActionPolicy = 'allow' | 'warn' | 'freeze';
export type StrategyRiskAdjustmentStatus =
  | 'raw_allowed'
  | 'split_adjusted'
  | 'dividend_adjusted'
  | 'corporate_action_adjusted';

export interface StrategyRiskStopLossPolicy {
  id: string;
  enabled: boolean;
  basis: StrategyRiskStopLossBasis;
  thresholdPct: number;
  action: StrategyRiskStopLossAction;
  reductionPct?: number | null;
}

export interface StrategyRiskTakeProfitPolicy {
  id: string;
  enabled: boolean;
  basis: StrategyRiskTakeProfitBasis;
  thresholdPct: number;
  action: StrategyRiskTakeProfitAction;
  reductionPct?: number | null;
}

export interface StrategyRiskReentryPolicy {
  cooldownBars: number;
  requireApproval: boolean;
}

export interface StrategyPositionSizeLimit {
  mode: StrategyPositionSizeMode;
  value: number;
}

export interface VolatilityTolerance {
  metric: StrategyVolatilityMetric;
  maxPct: number;
}

export interface StrategyRiskVixSpikeHaltPolicy {
  threshold: number;
  streakBars: number;
  cooldownBars: number;
}

export interface StrategyPositionPolicy {
  regimeGate?: RegimeGateConfig | null;
  targetPositionSize?: StrategyPositionSizeLimit | null;
  maxPositionSize?: StrategyPositionSizeLimit | null;
  maxOpenPositions?: number | null;
  positionVolatilityTolerance?: VolatilityTolerance | null;
  allowedAssetClasses: StrategyPositionAssetClass[];
  requireOrderConfirmation: boolean;
}

export interface StrategyRiskProfileConfig {
  presetClass: StrategyRiskPresetClass;
  positionPolicy: StrategyPositionPolicy;
}

export interface StrategyRiskExposureLimits {
  maxGrossExposurePct?: number | null;
  maxNetExposurePct?: number | null;
  maxLongExposurePct?: number | null;
  maxShortExposurePct?: number | null;
  maxSingleNamePct?: number | null;
  maxSectorPct?: number | null;
  maxThemePct?: number | null;
  maxCorrelatedClusterPct?: number | null;
  maxLeverageMultiple?: number | null;
  maxFactorBetaAbs?: number | null;
  dailyLossLimitPct?: number | null;
  weeklyLossLimitPct?: number | null;
  drawdownReducePct?: number | null;
  drawdownBlockPct?: number | null;
}

export interface StrategyRiskTradingPermissions {
  allowedSides: StrategyRiskSide[];
  allowedAssetClasses: StrategyPositionAssetClass[];
  optionsMode: StrategyRiskOptionMode;
  allowLiveOrders: boolean;
  requireOrderConfirmation: boolean;
  requireDifferentApprover: boolean;
  requireBorrowLocate: boolean;
  reduceOnly: boolean;
}

export interface StrategyRiskLiquidityLimits {
  maxAdvParticipationPct?: number | null;
  minLiquidityScore?: number | null;
  maxExitHorizonDays?: number | null;
  maxBidAskSpreadBps?: number | null;
  maxSlippageBps?: number | null;
}

export interface StrategyRiskOverlayRule {
  id: string;
  enabled: boolean;
  trigger: string;
  action: StrategyRiskOverlayAction;
  exposureReductionPct?: number | null;
  cooldownBars: number;
  requireApproval: boolean;
}

export interface StrategyRiskOverlaySet {
  regime: StrategyRiskOverlayRule[];
  event: StrategyRiskOverlayRule[];
  liquidityStress: StrategyRiskOverlayRule[];
  correlationShock: StrategyRiskOverlayRule[];
  dataQuality: StrategyRiskOverlayRule[];
}

export interface StrategyRiskDataQualityGates {
  maxQuoteAgeSeconds?: number | null;
  maxSecurityMasterAgeSeconds?: number | null;
  minVendorQuorum?: number | null;
  requireSymbolIdentityLock: boolean;
  corporateActionPolicy: StrategyRiskCorporateActionPolicy;
  requiredAdjustmentStatuses: StrategyRiskAdjustmentStatus[];
  minCoveragePct?: number | null;
}

export interface StrategyRiskAuditPolicy {
  auditRetentionDays: number;
  requirePolicySnapshotHash: boolean;
  recordTriggeredOverlays: boolean;
}

export interface StrategyRiskPolicy {
  enabled: boolean;
  operatingMode?: RiskPolicyOperatingMode | null;
  scope: StrategyRiskPolicyScope;
  strategyVolatilityTolerance?: VolatilityTolerance | null;
  vixSpikeHalt?: StrategyRiskVixSpikeHaltPolicy | null;
  stopLoss?: StrategyRiskStopLossPolicy | null;
  takeProfit?: StrategyRiskTakeProfitPolicy | null;
  reentry: StrategyRiskReentryPolicy;
  exposureLimits?: StrategyRiskExposureLimits | null;
  tradingPermissions?: StrategyRiskTradingPermissions | null;
  liquidityLimits?: StrategyRiskLiquidityLimits | null;
  overlays?: StrategyRiskOverlaySet | null;
  dataQualityGates?: StrategyRiskDataQualityGates | null;
  audit?: StrategyRiskAuditPolicy | null;
}

export type UniverseGroupOperator = 'and' | 'or';
type StrategyConfigWithRegimeGatesCompat = Omit<StrategyConfig, 'regimeGates'> & {
  regimeGates?: Record<string, StrategyRegimeGatePlan> | null;
};

export type StrategyConfigWithRiskPolicy = StrategyConfigWithRegimeGatesCompat & {
  componentRefs?: StrategyComponentRefs | null;
  regimeSource?: RegimeSourceRef | null;
  universeConfigVersion?: number | null;
  rankingSchemaVersion?: number | null;
  regimePolicyConfigName?: string | null;
  regimePolicyConfigVersion?: number | null;
  riskPolicyName?: string | null;
  riskPolicyVersion?: number | null;
  riskProfileName?: string | null;
  riskProfileVersion?: number | null;
  positionPolicy?: StrategyPositionPolicy | null;
  exitRuleSetName?: string | null;
  exitRuleSetVersion?: number | null;
  regimePolicy?: RegimePolicyWithVersion | null;
  riskRegimeGate?: RegimeGateConfig | null;
  riskPolicy?: StrategyRiskPolicy | null;
  strategyRiskPolicy?: StrategyRiskPolicy | null;
  rebalancePolicy?: RebalancePolicyConfig | null;
  exitRegimeGate?: RegimeGateConfig | null;
};

export interface ConfigSaveResponse {
  status: string;
  message: string;
  version: number;
}

export interface ConfigMutationResponse {
  status: string;
  message: string;
}

export interface ConfigRevisionSummary<ConfigShape> {
  name: string;
  version: number;
  description?: string;
  status?: ReusableConfigStatus;
  intendedUse?: ReusableConfigIntendedUse;
  thesis?: string;
  whatToMonitor?: string[];
  config: ConfigShape;
  configHash?: string | null;
  createdAt?: string | null;
  createdBy?: string | null;
}

export interface ReusableConfigMetadata {
  status?: ReusableConfigStatus;
  intendedUse?: ReusableConfigIntendedUse;
  thesis?: string;
  whatToMonitor?: string[];
}

export interface RiskPolicyConfig {
  regimeGate?: RegimeGateConfig | null;
  policy: StrategyRiskPolicy;
}

export interface RiskPolicyConfigSummary extends ReusableConfigMetadata {
  name: string;
  description?: string;
  version: number;
  archived?: boolean;
  usageCount?: number;
  updatedAt?: string | null;
  regimeGate?: RegimeGateConfig | null;
}

export type RiskPolicyConfigRevision = ConfigRevisionSummary<RiskPolicyConfig>;

export interface RiskPolicyConfigDetail {
  policy: RiskPolicyConfigSummary;
  activeRevision?: RiskPolicyConfigRevision | null;
  revisions: RiskPolicyConfigRevision[];
}

export interface RiskPolicyConfigUpsertRequest extends ReusableConfigMetadata {
  name: string;
  description?: string;
  config: RiskPolicyConfig;
}

export interface StrategyRiskProfileSummary {
  name: string;
  description?: string;
  presetClass: StrategyRiskPresetClass;
  version: number;
  isSystem?: boolean;
  usageCount?: number;
  updatedAt?: string | null;
  regimeGate?: RegimeGateConfig | null;
  config?: StrategyRiskProfileConfig;
}

export interface StrategyRiskProfileDetail extends StrategyRiskProfileSummary {
  config: StrategyRiskProfileConfig;
}

export interface StrategyRiskProfileUpsertRequest {
  name: string;
  description?: string;
  config: StrategyRiskProfileConfig;
}

export type ExitRuleSetConfig = ContractExitRuleSetConfig & {
  regimeGate?: RegimeGateConfig | null;
};

export interface ExitRuleSetSummary extends ReusableConfigMetadata {
  name: string;
  description?: string;
  version: number;
  archived?: boolean;
  usageCount?: number;
  ruleCount?: number;
  updatedAt?: string | null;
  regimeGate?: RegimeGateConfig | null;
}

export type ExitRuleSetRevision = ConfigRevisionSummary<ExitRuleSetConfig>;

export interface ExitRuleSetDetail {
  ruleSet: ExitRuleSetSummary;
  activeRevision?: ExitRuleSetRevision | null;
  revisions: ExitRuleSetRevision[];
}

export interface ExitRuleSetUpsertRequest extends ReusableConfigMetadata {
  name: string;
  description?: string;
  config: ExitRuleSetConfig;
}

export type RebalancePolicyConfig = RebalancePolicy & {
  regimeGate?: RegimeGateConfig | null;
};

export interface RebalancePolicySummary extends ReusableConfigMetadata {
  name: string;
  description?: string;
  version: number;
  archived?: boolean;
  usageCount?: number;
  cadence?: RebalancePolicy['cadence'];
  dayRule?: RebalancePolicy['dayRule'];
  anchor?: RebalancePolicy['anchor'];
  updatedAt?: string | null;
  regimeGate?: RegimeGateConfig | null;
}

export type RebalancePolicyRevision = ConfigRevisionSummary<RebalancePolicyConfig>;

export interface RebalancePolicyDetail {
  policy: RebalancePolicySummary;
  activeRevision?: RebalancePolicyRevision | null;
  revisions: RebalancePolicyRevision[];
}

export interface RebalancePolicyUpsertRequest extends ReusableConfigMetadata {
  name: string;
  description?: string;
  config: RebalancePolicyConfig | { policy: RebalancePolicyConfig };
}

export type JobCategory = 'data-pipeline' | 'strategy-compute' | 'operational-support';
export type JobMetadataSource = 'tags' | 'legacy-catalog' | 'unknown';
export type JobMetadataStatus = 'valid' | 'fallback' | 'invalid';

export interface UniverseCondition {
  kind: 'condition';
  field: string;
  operator: UniverseConditionOperator;
  value?: UniverseValue;
  values?: UniverseValue[];
}

export interface UniverseGroup {
  kind: 'group';
  operator: UniverseGroupOperator;
  clauses: UniverseNode[];
}

export type UniverseNode = UniverseCondition | UniverseGroup;

export interface UniverseDefinition {
  source: UniverseSource;
  root: UniverseGroup;
}
export interface StrategyRun {
  id: string;
  name: string;
  tags: string[];
  startDate: string;
  endDate: string;
  // Metrics
  cagr: number;
  annVol: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  maxDD: number;
  timeToRecovery: number; // days
  turnoverAnn: number; // %
  avgLeverage: number;
  netGrossDelta: number; // bps
  betaToBenchmark: number;
  avgCorrelation: number;
  // Flags
  regimeFragility: boolean;
  costSensitive: boolean;
  tailRisk: boolean;
  // Series data
  equityCurve: TimeSeriesPoint[];
  drawdownCurve: TimeSeriesPoint[];
  monthlyReturns: MonthlyReturn[];
  rollingMetrics: RollingMetrics;
  // Holdings
  holdings: HoldingSnapshot[];
  trades: Trade[];
  // Attribution
  contributions: Contribution[];
  // Config
  config: StrategyConfig;
  // Audit
  audit: AuditTrail;
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export interface MonthlyReturn {
  year: number;
  month: number;
  return: number;
}

export interface RollingMetrics {
  sharpe: TimeSeriesPoint[];
  volatility: TimeSeriesPoint[];
  beta: TimeSeriesPoint[];
  correlation: TimeSeriesPoint[];
  maxDD: TimeSeriesPoint[];
  turnover: TimeSeriesPoint[];
}

export interface HoldingSnapshot {
  date: string;
  symbol: string;
  weight: number;
  sector: string;
  marketCap: number;
}

export interface Trade {
  date: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  shares: number;
  price: number;
  commission: number;
  slippage: number;
  pnl?: number; // Realized P&L for this trade (for sells)
  pnlPercent?: number; // P&L as percentage of entry price
  entryPrice?: number;
  exitPrice?: number;
  exitReason?: string;
  exitRuleId?: string;
  barsHeld?: number;
  intrabarConflictCount?: number;
}

export interface Contribution {
  name: string; // symbol, sector, or factor
  type: 'symbol' | 'sector' | 'factor';
  contribution: number; // total P&L
}

export type UniverseValueKind = 'string' | 'number' | 'boolean' | 'date' | 'datetime';
export type RankingCatalogValueKind = 'number' | 'boolean';
export type UniverseFieldId = string;

export interface UniverseFieldDefinition {
  id: UniverseFieldId;
  label: string;
  valueKind: UniverseValueKind;
  operators: UniverseConditionOperator[];
}

export interface UniverseCatalogResponse {
  source: UniverseSource;
  fields: UniverseFieldDefinition[];
}

export interface UniversePreviewRow {
  symbol: string;
  name?: string | null;
  sector?: string | null;
  industry?: string | null;
  country?: string | null;
  close?: number | null;
  volume?: number | null;
}

export interface UniversePreviewResponse {
  source: UniverseSource;
  symbolCount: number;
  sampleSymbols: string[];
  fieldsUsed: UniverseFieldId[];
  warnings: string[];
  rows: UniversePreviewRow[];
  rowCount: number;
  previewLimit: number;
  truncated: boolean;
  asOf?: string | null;
}

export interface UniverseConfigPresetIdentity {
  name: string;
  version: number;
  status: 'draft' | 'active' | 'deprecated';
  description: string;
  intendedUse: ReusableConfigIntendedUse;
  thesis: string;
  whatToMonitor: string[];
}

export interface UniverseConfigPreset {
  identity: UniverseConfigPresetIdentity;
  config: UniverseDefinition;
}

export interface UniverseConfigDraftGenerationRequest {
  plaintext: string;
  nameHint?: string | null;
  descriptionHint?: string | null;
  intendedUse?: ReusableConfigIntendedUse | null;
  previewSampleLimit?: number;
}

export interface UniverseConfigDraftGenerationResponse {
  draft: UniverseConfigPreset;
  explanation: string;
  assumptions: string[];
  warnings: string[];
  fieldsUsed: UniverseFieldId[];
  preview?: UniversePreviewResponse | null;
}

export interface StrategySummary {
  name: string;
  type: string;
  description?: string;
  output_table_name?: string;
  updated_at?: string;
}

export interface StrategyDetail extends StrategySummary {
  config: StrategyConfigWithRiskPolicy;
}

export interface UniverseConfigSummary {
  name: string;
  description?: string;
  version: number;
  updated_at?: string;
}

export interface UniverseConfigDetail extends UniverseConfigSummary {
  config: UniverseDefinition;
}

export interface RankingSchemaSummary {
  name: string;
  description?: string;
  version: number;
  status?: ReusableConfigStatus;
  intendedUse?: ReusableConfigIntendedUse;
  thesis?: string;
  whatToMonitor?: string[];
  archived?: boolean;
  usageCount?: number;
  updatedAt?: string | null;
  updated_at?: string | null;
  legacyRegimeGate?: RegimeGateConfig | null;
  regimeGate?: RegimeGateConfig | null;
  schemaProfile?: RankingSchemaProfile | null;
}

export interface RankingSchemaProfile {
  groupCount: number;
  factorCount: number;
  groupNames: string[];
  sourceTables: string[];
  factorColumns: string[];
  transformTypes: string[];
  directionCounts: Record<string, number>;
  missingPolicyCounts: Record<string, number>;
}

export type RankingSchemaRevision = ConfigRevisionSummary<
  RankingSchemaConfig & { regimeGate?: RegimeGateConfig | null }
>;

export interface RankingSchemaLibraryDetail {
  rankingSchema: RankingSchemaSummary;
  activeRevision?: RankingSchemaRevision | null;
  revisions: RankingSchemaRevision[];
}

export interface RankingSchemaDetail extends ReusableConfigMetadata {
  name: string;
  description?: string;
  version: number;
  archived?: boolean;
  usageCount?: number;
  updatedAt?: string | null;
  legacyRegimeGate?: RegimeGateConfig | null;
  config: RankingSchemaConfig & { regimeGate?: RegimeGateConfig | null };
}

export interface RankingSchemaUpsertRequest extends ReusableConfigMetadata {
  name: string;
  description?: string;
  config: RankingSchemaConfig & { regimeGate?: RegimeGateConfig | null };
}

export interface RankingCatalogColumn {
  name: string;
  label?: string | null;
  dataType: string;
  valueKind: RankingCatalogValueKind;
}

export interface RankingCatalogTable {
  name: string;
  asOfColumn: string;
  columns: RankingCatalogColumn[];
}

export interface RankingCatalogResponse {
  source: UniverseSource;
  tables: RankingCatalogTable[];
}

export interface RankingFieldReference {
  table: string;
  column: string;
  label?: string | null;
  valueKind: RankingCatalogValueKind;
}

export interface RankingSchemaDraftGenerationRequest {
  plaintext: string;
  nameHint?: string | null;
  descriptionHint?: string | null;
  universeConfigNameHint?: string | null;
  intendedUse?: ReusableConfigIntendedUse | null;
  previewStrategyName?: string | null;
  previewAsOfDate?: string | null;
  previewSampleLimit?: number;
}

export interface RankingSchemaDraftGenerationResponse {
  draft: {
    identity: ConfigIdentity;
    config: RankingSchemaConfig;
  };
  explanation: string;
  assumptions: string[];
  warnings: string[];
  fieldsUsed: RankingFieldReference[];
  unmappedSignals: string[];
  preview?: RankingPreviewResponse | null;
}

export interface RankingPreviewRow {
  symbol: string;
  rank: number;
  score: number;
}

export interface RankingPreviewResponse {
  strategyName: string;
  asOfDate: string;
  rowCount: number;
  rows: RankingPreviewRow[];
  warnings: string[];
}

export interface RankingMaterializationSummary {
  runId: string;
  strategyName: string;
  rankingSchemaName: string;
  rankingSchemaVersion: number;
  outputTableName: string;
  startDate?: string | null;
  endDate?: string | null;
  rowCount: number;
  dateCount: number;
  warnings?: string[];
}

export interface AuditTrail {
  gitSha: string;
  dataVersionId: string;
  configHash: string;
  createdAt: string;
  runDate: string;
  warnings: string[];
}

export interface Drawdown {
  startDate: string;
  troughDate: string;
  endDate?: string;
  depth: number;
  duration: number; // days
  recovery?: number; // days
}

export interface StressEvent {
  name: string;
  date: string;
  strategyReturn: number;
  benchmarkReturn: number;
}

export interface DataDomain {
  name: string;
  type: 'blob' | 'delta';
  path: string;
  lastUpdated: string | null;
  status: 'healthy' | 'stale' | 'error';
  version?: number | null;
  description?: string;
  portalUrl?: string;
  jobUrl?: string | null;
  jobName?: string | null;
  triggerUrl?: string | null;
  frequency?: string;
  cron?: string;
  maxAgeSeconds?: number;
}

export interface DomainDateRange {
  min?: string | null;
  max?: string | null;
  column?: string | null;
  source?: 'partition' | 'stats' | 'artifact' | null;
}

export interface DomainMetadata {
  layer: 'bronze' | 'silver' | 'gold' | 'platinum';
  domain: string;
  container: string;
  type: 'blob' | 'delta';
  computedAt: string;
  folderLastModified?: string | null;
  cachedAt?: string | null;
  cacheSource?: 'snapshot' | 'live-refresh' | null;
  symbolCount?: number | null;
  columns?: string[];
  columnCount?: number | null;
  financeSubfolderSymbolCounts?: Record<
    'balance_sheet' | 'income_statement' | 'cash_flow' | 'valuation',
    number
  > | null;
  blacklistedSymbolCount?: number | null;
  metadataPath?: string | null;
  metadataSource?: 'artifact' | 'scan' | null;
  dateRange?: DomainDateRange | null;
  totalRows?: number | null;
  fileCount?: number | null;
  totalBytes?: number | null;
  deltaVersion?: number | null;
  tablePath?: string | null;
  prefix?: string | null;
  warnings?: string[];
}

export interface DataLayer {
  name: string;
  description: string;
  status: 'healthy' | 'stale' | 'error' | 'degraded' | 'critical' | 'warning';
  lastUpdated: string;
  dataVersion?: string;
  recordCount?: number;
  refreshFrequency: string;
  maxAgeSeconds?: number;
  nextExpectedUpdate?: string;
  domains?: DataDomain[];
  portalUrl?: string;
  jobUrl?: string;
  triggerUrl?: string;
}

export interface JobRunMetadata {
  retrySymbols?: string[];
  retrySymbolCount?: number;
  retrySymbolsTruncated?: boolean;
  retrySymbolsUpdatedAt?: string | null;
}

export interface JobRun {
  jobName: string;
  jobType: string;
  jobCategory?: JobCategory;
  jobKey?: string;
  jobRole?: string;
  triggerOwner?: string;
  metadataSource?: JobMetadataSource;
  metadataStatus?: JobMetadataStatus;
  metadataErrors?: string[];
  status: 'success' | 'warning' | 'failed' | 'stopped' | 'running' | 'pending';
  statusCode?: string;
  startTime: string;
  duration?: number; // seconds
  recordsProcessed?: number;
  gitSha?: string;
  triggeredBy: string;
  errors?: string[];
  warnings?: string[];
  metadata?: JobRunMetadata;
  executionId?: string | null;
  executionName?: string | null;
}

export interface SystemAlert {
  id?: string;
  severity: 'critical' | 'error' | 'warning' | 'info';
  title?: string;
  component: string;
  timestamp: string;
  message: string;
}

export interface ResourceHealth {
  name: string;
  resourceType: string;
  status: 'healthy' | 'warning' | 'error' | 'unknown';
  jobCategory?: JobCategory;
  jobKey?: string;
  jobRole?: string;
  triggerOwner?: string;
  metadataSource?: JobMetadataSource;
  metadataStatus?: JobMetadataStatus;
  metadataErrors?: string[];
  lastChecked: string;
  details?: string;
  azureId?: string;
  runningState?: string;
  lastModifiedAt?: string | null;
  signals?: ResourceSignal[];
}

export interface ResourceSignal {
  name: string;
  value: number | null;
  unit: string;
  timestamp: string;
  status: 'healthy' | 'warning' | 'error' | 'unknown';
  source?: 'metrics' | 'logs';
}

export interface SystemHealth {
  overall: 'healthy' | 'degraded' | 'critical';
  dataLayers: DataLayer[];
  recentJobs: JobRun[];
  alerts: SystemAlert[];
  resources?: ResourceHealth[];
}

export interface TradingSignal {
  id: string;
  date: string;
  generatedAt?: string;
  symbol: string;
  strategy?: string;
  strategyId?: string;
  strategyName?: string;
  signal?: number; // -1 to 1
  signalType?: string;
  strength?: number;
  confidence?: number;
  rank?: number;
  nSymbols?: number;
  score?: number | null;
  direction?: 'LONG' | 'SHORT' | 'FLAT';
  sector?: string;
  targetPrice?: number;
  stopLoss?: number;
  expectedReturn?: number;
  timeHorizon?: string;
  positionSize?: number;
  riskScore?: number;
  catalysts?: string[];
  currentPrice?: number;
  priceChange24h?: number;
}
