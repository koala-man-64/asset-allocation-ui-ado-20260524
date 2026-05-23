import { Link } from 'react-router-dom';
import { CopyPlus, ExternalLink, PencilLine, Play, Plus, ShieldCheck, Trash2 } from 'lucide-react';

import { PageLoader } from '@/app/components/common/PageLoader';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { cn } from '@/app/components/ui/utils';
import type { RunRecordResponse } from '@/services/backtestApi';
import type { StrategyDetail, StrategyRiskPolicy, StrategySummary } from '@/types/strategy';
import { ExitRuleVisual } from '@/features/strategies/components/ExitRuleVisual';
import { getExitRuleDescription } from '@/features/strategies/lib/strategyDraft';
import {
  formatDrawdownStages,
  formatRiskPercent,
  formatVixSpikeHalt,
  formatVolatilityTolerance
} from '@/features/strategies/lib/riskDisplay';
import {
  describeComponentRegimeGates,
  describeRegimeSource,
  describeStrategyExecution,
  describeStrategySelection,
  formatRuleType,
  formatStrategyTimestamp,
  formatStrategyType,
  getStrategyComponentPin,
  summarizeExitRule,
  summarizeExitStack
} from '@/features/strategies/lib/strategySummary';

interface StrategyEditorPanelProps {
  selectedStrategyName: string | null;
  selectedStrategy: StrategySummary | null;
  strategy: StrategyDetail | undefined;
  isLoading: boolean;
  errorMessage: string;
  detailReady: boolean;
  recentRuns: RunRecordResponse[];
  recentRunsLoading: boolean;
  recentRunsError: string;
  onCreateStrategy: () => void;
  onEditStrategy: () => void;
  onDuplicateStrategy: () => void;
  onOpenBacktest: () => void;
  onDeleteStrategy: () => void;
}

function formatRiskLabel(value?: string | null): string {
  return value ? value.replaceAll('_', ' ') : 'Unset';
}

function riskPolicyState(policy: StrategyRiskPolicy | null | undefined): string {
  if (!policy) {
    return 'Unset';
  }
  return policy.enabled ? 'Enabled' : 'Disabled';
}

function formatVersion(version?: number | null): string {
  return typeof version === 'number' && Number.isFinite(version) ? `v${version}` : 'Unpinned';
}

function PanelTile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4">
      <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-2 text-base font-semibold text-foreground">{value}</div>
      <div className="mt-2 text-sm text-muted-foreground">{detail}</div>
    </div>
  );
}

function EmptySection({ children }: { children: string }) {
  return (
    <div className="rounded-[1.5rem] border border-dashed border-mcm-walnut/35 bg-mcm-cream/70 p-4 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function PinnedConfigCard({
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
    <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            {label}
          </div>
          <div className="mt-2 truncate font-mono text-sm font-semibold text-foreground">
            {name || 'Not pinned'}
          </div>
        </div>
        <Badge variant={name ? 'secondary' : 'outline'}>{formatVersion(version)}</Badge>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{detail}</p>
      <Button asChild type="button" variant="ghost" size="sm" className="mt-3 px-0">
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

export function StrategyEditorPanel({
  selectedStrategyName,
  selectedStrategy,
  strategy,
  isLoading,
  errorMessage,
  detailReady,
  recentRuns,
  recentRunsLoading,
  recentRunsError,
  onCreateStrategy,
  onEditStrategy,
  onDuplicateStrategy,
  onOpenBacktest,
  onDeleteStrategy
}: StrategyEditorPanelProps) {
  const riskPolicy = strategy?.config.strategyRiskPolicy || strategy?.config.riskPolicy || null;
  const positionVolatilityTolerance = strategy?.config.positionPolicy?.positionVolatilityTolerance;
  const hasRiskSnapshot = Boolean(riskPolicy || strategy?.config.positionPolicy);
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
      className={cn(
        'mcm-panel flex min-h-0 flex-col overflow-hidden',
        selectedStrategyName ? 'xl:max-h-[calc(100vh_-_11rem)]' : ''
      )}
    >
      <div className="border-b border-border/40 px-4 py-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">
              Strategy Editor Panel
            </p>
            <h2 className="font-display text-lg text-foreground">Configuration Workspace</h2>
            <p className="text-xs leading-4 text-muted-foreground">
              Strategy assembly pins reusable library revisions. Edit library objects from the
              configuration hub; edit strategy pins here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onCreateStrategy}>
              <Plus className="h-4 w-4" />
              Create Strategy
            </Button>
            <Button variant="secondary" onClick={onEditStrategy} disabled={!detailReady}>
              <PencilLine className="h-4 w-4" />
              Edit Pins
            </Button>
            <Button variant="outline" onClick={onDuplicateStrategy} disabled={!detailReady}>
              <CopyPlus className="h-4 w-4" />
              Duplicate As New
            </Button>
            <Button variant="outline" onClick={onOpenBacktest} disabled={!selectedStrategy}>
              <Play className="h-4 w-4" />
              Launch Backtest
            </Button>
            <Button asChild variant="secondary">
              <Link
                to={`/backtests${selectedStrategyName ? `?strategy=${encodeURIComponent(selectedStrategyName)}` : ''}`}
              >
                <Play className="h-4 w-4" />
                Backtests
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3 overflow-auto p-4">
        {!selectedStrategyName ? (
          <EmptySection>
            Select a strategy from the library or create a new one to begin.
          </EmptySection>
        ) : isLoading ? (
          <PageLoader text="Loading strategy workspace..." className="h-80" />
        ) : errorMessage ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {errorMessage}
          </div>
        ) : strategy ? (
          <>
            <div className="rounded-[2rem] border-2 border-mcm-walnut bg-mcm-paper/90 px-6 py-6 shadow-[8px_8px_0px_0px_rgba(119,63,26,0.10)]">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={strategy.type === 'configured' ? 'default' : 'outline'}>
                      {formatStrategyType(strategy.type)}
                    </Badge>
                    <Badge
                      variant={strategy.config.regimeSource?.modelName ? 'secondary' : 'outline'}
                    >
                      {strategy.config.regimeSource?.modelName
                        ? 'Regime source set'
                        : 'No regime source'}
                    </Badge>
                    <Badge variant={riskPolicy ? 'secondary' : 'outline'}>
                      {riskPolicy ? 'Risk snapshot' : 'No risk snapshot'}
                    </Badge>
                  </div>
                  <div>
                    <h3 className="font-display text-3xl tracking-[0.04em] text-foreground">
                      {strategy.name}
                    </h3>
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
                      {strategy.description || 'No desk note recorded for this strategy yet.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 text-sm text-muted-foreground xl:text-right">
                  <span>Updated {formatStrategyTimestamp(strategy.updated_at)}</span>
                  <span>{summarizeExitStack(strategy)}</span>
                  <Button
                    variant="outline"
                    className="border-destructive/60 text-destructive hover:bg-destructive/10 xl:self-end"
                    onClick={onDeleteStrategy}
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Strategy
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <PanelTile
                label="Selection"
                value={describeStrategySelection(strategy)}
                detail={describeStrategyExecution(strategy)}
              />
              <PanelTile
                label="Regime Source"
                value={strategy.config.regimeSource?.modelName || 'Not configured'}
                detail={describeRegimeSource(strategy)}
              />
              <PanelTile
                label="Exit Snapshot"
                value={`${strategy.config.exits?.length || 0} rules`}
                detail={summarizeExitStack(strategy)}
              />
              <PanelTile
                label="Risk Snapshot"
                value={riskPolicy ? 'Resolved' : 'Disabled'}
                detail="Resolved from the pinned risk policy when the strategy revision was saved."
              />
            </div>

            <section className="space-y-4 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                <div>
                  <h4 className="font-display text-lg text-foreground">
                    Pinned Configuration Revisions
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    These pins define the library revisions used to resolve the immutable strategy
                    snapshot.
                  </p>
                </div>
                <Button variant="secondary" onClick={onEditStrategy}>
                  <PencilLine className="h-4 w-4" />
                  Repin Strategy
                </Button>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <PinnedConfigCard
                  label="Universe"
                  name={universePin.name}
                  version={universePin.version}
                  detail="Eligibility universe pinned for this strategy revision."
                  tab="universe"
                />
                <PinnedConfigCard
                  label="Ranking"
                  name={rankingPin.name}
                  version={rankingPin.version}
                  detail="Ranking schema revision used for scoring and materialization."
                  tab="ranking"
                />
                <PinnedConfigCard
                  label="Rebalance Policy"
                  name={rebalancePin.name}
                  version={rebalancePin.version}
                  detail="Reusable cadence and execution policy resolved for backtests."
                  tab="rebalance-policy"
                />
                <PinnedConfigCard
                  label="Risk Policy"
                  name={riskPin.name}
                  version={riskPin.version}
                  detail="Risk limits resolved into the snapshot."
                  tab="risk-policy"
                />
                <PinnedConfigCard
                  label="Regime Source"
                  name={strategy.config.regimeSource?.modelName}
                  version={strategy.config.regimeSource?.modelVersion}
                  detail="Shared regime model used to evaluate blocked-regime component gates."
                  tab="regime"
                  href="/strategy-configurations?tab=regime"
                />
                <PinnedConfigCard
                  label="Exit Rule Set"
                  name={exitPin.name}
                  version={exitPin.version}
                  detail="Ordered exit rule revision resolved into the snapshot."
                  tab="exit-rules"
                />
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-2">
              <div className="space-y-4 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5">
                <div>
                  <h4 className="font-display text-lg text-foreground">Regime Routing</h4>
                  <p className="text-sm text-muted-foreground">
                    Component gates read from the shared regime source rather than a standalone
                    regime library pin.
                  </p>
                </div>
                <div className="grid gap-3">
                  <PanelTile
                    label="Source"
                    value={strategy.config.regimeSource?.modelName || 'Not configured'}
                    detail={
                      strategy.config.regimeSource?.modelVersion
                        ? `Model revision ${formatVersion(strategy.config.regimeSource?.modelVersion)}`
                        : 'Version not pinned.'
                    }
                  />
                  <PanelTile
                    label="Component Gates"
                    value={describeComponentRegimeGates(strategy)}
                    detail="Rebalance, risk, and exit gates are evaluated against the shared regime source."
                  />
                </div>
              </div>

              <div className="space-y-4 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-1 h-5 w-5 text-mcm-walnut" />
                  <div>
                    <h4 className="font-display text-lg text-foreground">Resolved Risk</h4>
                    <p className="text-sm text-muted-foreground">
                      Risk limits shown here are the snapshot saved on the strategy revision.
                    </p>
                  </div>
                </div>
                {hasRiskSnapshot ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <PanelTile
                      label="State"
                      value={riskPolicyState(riskPolicy)}
                      detail={
                        riskPolicy
                          ? `Scope: ${formatRiskLabel(riskPolicy.scope)}.`
                          : 'No risk-policy snapshot is attached to this strategy revision.'
                      }
                    />
                    <PanelTile
                      label="Position Volatility"
                      value={formatVolatilityTolerance(positionVolatilityTolerance)}
                      detail="Per-position gate resolved from the pinned risk profile snapshot."
                    />
                    <PanelTile
                      label="Strategy Volatility"
                      value={formatVolatilityTolerance(riskPolicy?.strategyVolatilityTolerance)}
                      detail="Strategy-level realized-vol gate resolved from the pinned risk policy."
                    />
                    <PanelTile
                      label="Drawdown Ladder"
                      value={formatDrawdownStages(riskPolicy?.exposureLimits)}
                      detail="Reduce threshold mirrors the stop trigger; block threshold freezes new buys."
                    />
                    <PanelTile
                      label="VIX Spike Halt"
                      value={formatVixSpikeHalt(riskPolicy?.vixSpikeHalt)}
                      detail="Configured VIX threshold, streak, and cooldown bars."
                    />
                    <PanelTile
                      label="Stop Loss"
                      value={
                        riskPolicy?.stopLoss?.enabled
                          ? formatRiskPercent(riskPolicy.stopLoss.thresholdPct)
                          : 'Disabled'
                      }
                      detail={`Action: ${formatRiskLabel(riskPolicy?.stopLoss?.action)}.`}
                    />
                    <PanelTile
                      label="Take Profit"
                      value={
                        riskPolicy?.takeProfit?.enabled
                          ? formatRiskPercent(riskPolicy.takeProfit.thresholdPct)
                          : 'Disabled'
                      }
                      detail={`Action: ${formatRiskLabel(riskPolicy?.takeProfit?.action)}.`}
                    />
                    <PanelTile
                      label="Reentry"
                      value={riskPolicy ? `${riskPolicy.reentry.cooldownBars} bars` : 'Unset'}
                      detail={
                        riskPolicy
                          ? riskPolicy.reentry.requireApproval
                            ? 'Manual approval required.'
                            : 'Automatic reentry allowed.'
                          : 'No risk-policy snapshot is attached to this strategy revision.'
                      }
                    />
                  </div>
                ) : (
                  <EmptySection>
                    No risk policy or risk profile snapshot is attached to this strategy revision.
                  </EmptySection>
                )}
              </div>
            </section>

            <section className="space-y-4 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-lg text-foreground">Resolved Exit Rules</h4>
                  <p className="text-sm text-muted-foreground">
                    Persisted descriptions and visual templates are shown with the resolved rule
                    values.
                  </p>
                </div>
                <Badge variant="secondary">{strategy.config.exits?.length || 0} rules</Badge>
              </div>

              {strategy.config.exits?.length ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {strategy.config.exits.map((rule) => (
                    <div
                      key={rule.id}
                      className="grid gap-4 rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4 md:grid-cols-[minmax(0,1fr)_170px]"
                    >
                      <div className="min-w-0">
                        <div className="font-display text-base text-foreground">{rule.id}</div>
                        <div className="mt-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                          {formatRuleType(rule.type)} | priority {rule.priority ?? 'auto'}
                        </div>
                        <div className="mt-3 text-sm text-foreground">
                          {summarizeExitRule(rule)}
                          {rule.minHoldBars > 0 ? ` | minimum hold ${rule.minHoldBars} bars` : ''}
                        </div>
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">
                          {getExitRuleDescription(rule)}
                        </p>
                      </div>
                      <ExitRuleVisual rule={rule} compact />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptySection>No exit rules are resolved on this strategy revision.</EmptySection>
              )}
            </section>

            <section className="space-y-4 rounded-[2rem] border border-mcm-walnut/25 bg-mcm-paper/85 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-lg text-foreground">Recent Backtest Runs</h4>
                  <p className="text-sm text-muted-foreground">
                    Historical runs stay tied to their strategy revision and resolved config
                    snapshot.
                  </p>
                </div>
                <Badge variant="secondary">{recentRuns.length} runs</Badge>
              </div>

              {recentRunsLoading ? (
                <EmptySection>Loading recent runs...</EmptySection>
              ) : recentRunsError ? (
                <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                  {recentRunsError}
                </div>
              ) : recentRuns.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Run</TableHead>
                        <TableHead>Window</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentRuns.map((run) => (
                        <TableRow key={run.run_id}>
                          <TableCell className="font-medium">
                            {run.run_name || run.run_id}
                          </TableCell>
                          <TableCell>{`${run.start_date || 'Unknown'} to ${run.end_date || 'Unknown'}`}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                run.status === 'completed'
                                  ? 'default'
                                  : run.status === 'failed'
                                    ? 'destructive'
                                    : 'outline'
                              }
                            >
                              {run.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptySection>No backtests have been submitted for this strategy yet.</EmptySection>
              )}
            </section>
          </>
        ) : null}
      </div>
    </section>
  );
}
