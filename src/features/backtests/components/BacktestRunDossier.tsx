import {
  AlertTriangle,
  BadgeDollarSign,
  Gauge,
  ShieldAlert,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@/app/components/ui/badge';
import { StatePanel } from '@/app/components/common/StatePanel';
import type {
  BacktestAttributionExposureResponse,
  ExitRuleAttributionResponse,
  BacktestRunDetailResponse,
  BacktestSummary
} from '@/services/backtestApi';
import {
  compactRunLabel,
  compactStrategyLabel,
  formatBps,
  formatCurrency,
  formatInteger,
  formatNumber,
  formatPercent,
  formatTimestamp,
  formatWindow,
  statusBadgeVariant,
  validationBadgeVariant
} from '@/features/backtests/lib/backtestPresentation';

function MetricTile({
  label,
  value,
  detail,
  icon
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-[1.4rem] border border-mcm-walnut/20 bg-mcm-cream/65 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </div>
        {icon}
      </div>
      <div className="mt-3 font-display text-2xl text-foreground">{value}</div>
      <div className="mt-2 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

interface BacktestRunDossierProps {
  detail?: BacktestRunDetailResponse;
  summary?: BacktestSummary;
  attribution?: BacktestAttributionExposureResponse;
  exitRuleAttribution?: ExitRuleAttributionResponse;
  loading: boolean;
  error?: string;
}

export function BacktestRunDossier({
  detail,
  summary,
  attribution,
  exitRuleAttribution,
  loading,
  error
}: BacktestRunDossierProps) {
  const run = detail?.run;
  const warnings = [
    ...(detail?.warnings ?? []),
    ...(detail?.validation?.warnings ?? []),
    ...(detail?.provenance?.warnings ?? []),
    ...(attribution?.warnings ?? [])
  ];
  const benchmarkAttribution = summary?.benchmarkAttribution ?? null;
  const benchmarkSymbol =
    benchmarkAttribution?.benchmarkSymbol || detail?.executionSettings?.benchmarkSymbol || null;

  if (loading) {
    return (
      <StatePanel
        tone="empty"
        title="Loading Run"
        message="Retrieving run detail, summary, attribution, and provenance evidence."
      />
    );
  }

  if (error) {
    return <StatePanel tone="error" title="Run Unavailable" message={error} />;
  }

  if (!run) {
    return (
      <StatePanel
        tone="empty"
        title="No Run Selected"
        message="Select a run from the inventory or validate a configuration from the right rail."
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-[2rem] border-2 border-mcm-walnut bg-mcm-paper/90 p-5 shadow-[8px_8px_0px_0px_rgba(119,63,26,0.10)]">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusBadgeVariant(run.status)}>{run.status}</Badge>
              {detail.validation ? (
                <Badge variant={validationBadgeVariant(detail.validation.verdict)}>
                  {detail.validation.verdict}
                </Badge>
              ) : null}
              {detail.provenance ? (
                <Badge variant={detail.provenance.quality === 'complete' ? 'default' : 'secondary'}>
                  provenance {detail.provenance.quality}
                </Badge>
              ) : null}
            </div>
            <h2 className="mt-3 font-display text-3xl tracking-[0.04em] text-foreground">
              {compactRunLabel(run)}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {compactStrategyLabel(run)} · {formatWindow(run)}
            </p>
          </div>
          <div className="grid min-w-[14rem] gap-2 text-sm text-muted-foreground xl:text-right">
            <span>Run ID {run.run_id}</span>
            <span>
              Schema v
              {run.results_schema_version ?? summary?.metadata?.results_schema_version ?? 'n/a'}
            </span>
            <span>{detail.owner || 'owner n/a'}</span>
          </div>
        </div>
      </section>

      {run.pins ? (
        <section className="grid gap-3 rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4 md:grid-cols-2 xl:grid-cols-4">
          <MetricTile
            label="Universe Pin"
            value={run.pins.universeName || 'n/a'}
            detail={`Revision ${run.pins.universeVersion ?? 'n/a'}.`}
            icon={<ShieldAlert className="h-4 w-4 text-mcm-walnut" />}
          />
          <MetricTile
            label="Risk Pin"
            value={run.pins.riskPolicyName || 'n/a'}
            detail={`Revision ${run.pins.riskPolicyVersion ?? 'n/a'}.`}
            icon={<Gauge className="h-4 w-4 text-mcm-olive" />}
          />
          <MetricTile
            label="Exit Pin"
            value={run.pins.exitPolicyName || exitRuleAttribution?.exitPolicyName || 'n/a'}
            detail={`Revision ${
              run.pins.exitPolicyVersion ?? exitRuleAttribution?.exitPolicyVersion ?? 'n/a'
            }.`}
            icon={<TrendingDown className="h-4 w-4 text-destructive" />}
          />
          <MetricTile
            label="Rebalance Pin"
            value={run.pins.rebalancePolicyName || 'n/a'}
            detail={`Revision ${run.pins.rebalancePolicyVersion ?? 'n/a'}.`}
            icon={<BadgeDollarSign className="h-4 w-4 text-mcm-mustard" />}
          />
        </section>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Net Return"
          value={formatPercent(summary?.total_return)}
          detail={`Gross ${formatPercent(summary?.gross_total_return)} after cost drag.`}
          icon={<TrendingUp className="h-4 w-4 text-mcm-teal" />}
        />
        <MetricTile
          label="Max Drawdown"
          value={formatPercent(summary?.max_drawdown)}
          detail="Drawdown is backend-published, not recomputed in the browser."
          icon={<TrendingDown className="h-4 w-4 text-destructive" />}
        />
        <MetricTile
          label="Sharpe / Sortino"
          value={`${formatNumber(summary?.sharpe_ratio)} / ${formatNumber(summary?.sortino_ratio)}`}
          detail={`Calmar ${formatNumber(summary?.calmar_ratio)}.`}
          icon={<Gauge className="h-4 w-4 text-mcm-olive" />}
        />
        <MetricTile
          label="Cost Drag"
          value={formatBps(summary?.cost_drag_bps)}
          detail={`${formatCurrency(summary?.total_transaction_cost)} total transaction cost.`}
          icon={<BadgeDollarSign className="h-4 w-4 text-mcm-mustard" />}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Benchmark"
          value={benchmarkSymbol || 'n/a'}
          detail={`Quality ${benchmarkAttribution?.dataQualityStatus ?? 'n/a'}.`}
          icon={<ShieldAlert className="h-4 w-4 text-mcm-walnut" />}
        />
        <MetricTile
          label="Benchmark Return"
          value={formatPercent(benchmarkAttribution?.benchmarkTotalReturn)}
          detail={benchmarkAttribution ? 'Simple total return attribution.' : 'n/a'}
          icon={<TrendingUp className="h-4 w-4 text-mcm-teal" />}
        />
        <MetricTile
          label="Excess Return"
          value={formatPercent(benchmarkAttribution?.excessTotalReturn)}
          detail={`Annualized ${formatPercent(benchmarkAttribution?.excessAnnualizedReturn)}.`}
          icon={<Gauge className="h-4 w-4 text-mcm-olive" />}
        />
        <MetricTile
          label="Benchmark Bars"
          value={formatInteger(benchmarkAttribution?.observationCount)}
          detail={`${formatTimestamp(benchmarkAttribution?.startTs)} to ${formatTimestamp(benchmarkAttribution?.endTs)}.`}
          icon={<BadgeDollarSign className="h-4 w-4 text-mcm-mustard" />}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Exposure"
          value={`${formatPercent(summary?.avg_gross_exposure)} / ${formatPercent(summary?.avg_net_exposure)}`}
          detail="Average gross and net exposure."
          icon={<ShieldAlert className="h-4 w-4 text-mcm-walnut" />}
        />
        <MetricTile
          label="Turnover"
          value={
            attribution?.turnover === null || attribution?.turnover === undefined
              ? 'n/a'
              : formatPercent(attribution.turnover)
          }
          detail="Turnover remains backend-owned when available."
          icon={<Gauge className="h-4 w-4 text-mcm-olive" />}
        />
        <MetricTile
          label="Hit Rate"
          value={formatPercent(summary?.hit_rate)}
          detail={`${formatInteger(summary?.winning_positions)} winners / ${formatInteger(summary?.closed_positions)} closed.`}
          icon={<TrendingUp className="h-4 w-4 text-mcm-teal" />}
        />
        <MetricTile
          label="Payoff / Expectancy"
          value={`${formatNumber(summary?.payoff_ratio)} / ${formatCurrency(summary?.expectancy_pnl)}`}
          detail={`Profit factor ${formatNumber(summary?.profit_factor)}.`}
          icon={<BadgeDollarSign className="h-4 w-4 text-mcm-mustard" />}
        />
        <MetricTile
          label="Exit Attribution"
          value={formatInteger(exitRuleAttribution?.rules?.length)}
          detail={`${formatInteger(exitRuleAttribution?.unattributedExitCount)} unattributed exits.`}
          icon={<TrendingDown className="h-4 w-4 text-destructive" />}
        />
      </section>

      {warnings.length ? (
        <StatePanel
          tone="warning"
          title="Desk Warnings"
          icon={<AlertTriangle className="h-4 w-4" />}
          message={
            <ul className="space-y-1">
              {warnings.slice(0, 5).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          }
        />
      ) : null}
    </div>
  );
}
