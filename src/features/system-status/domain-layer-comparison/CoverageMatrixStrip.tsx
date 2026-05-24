import {
  getLayerVisual,
  type LayerAggregateCounts,
  type LayerColumn
} from './lib/medallionCoverageAdapter';

export interface CoverageMatrixStripProps {
  layerColumns: LayerColumn[];
  /** Map of per-layer ok/warn/fail counts produced by the panel shell. */
  aggregates: Map<string, LayerAggregateCounts>;
  className?: string;
}

function pct(healthy: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((healthy / total) * 100)}%`;
}

/**
 * Compact "at-a-glance" rollup strip rendered above the domain layer
 * coverage table. One tile per layer summarising how many configured
 * domains in that layer are currently OK, warn, or fail, plus an overall
 * healthy percentage.
 *
 * The strip reuses the existing per-layer aggregates produced by
 * {@link MedallionCoveragePanelShell}; it does not recompute anything so the
 * numbers stay in sync with the in-row chips by construction.
 */
export function CoverageMatrixStrip({
  layerColumns,
  aggregates,
  className
}: CoverageMatrixStripProps) {
  if (!layerColumns.length) return null;
  return (
    <div
      data-testid="coverage-matrix-strip"
      className={
        className ??
        'grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]'
      }
    >
      {layerColumns.map((layer) => {
        const aggregate = aggregates.get(layer.key) ?? { ok: 0, warn: 0, fail: 0 };
        const total = aggregate.ok + aggregate.warn + aggregate.fail;
        const visual = getLayerVisual(layer.key);
        return (
          <div
            key={`coverage-matrix-strip-${layer.key}`}
            data-testid={`coverage-matrix-strip-tile-${layer.key}`}
            className="rounded-[1rem] border px-3 py-2"
            style={{
              backgroundColor: visual.strongBg,
              borderColor: visual.border,
              color: visual.mutedText
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-widest"
                style={{
                  backgroundColor: visual.chipBg,
                  color: visual.accent,
                  borderColor: visual.border
                }}
              >
                {layer.label}
              </span>
              <span
                className="font-mono text-base font-semibold leading-none"
                data-testid={`coverage-matrix-strip-percent-${layer.key}`}
                style={{ color: visual.accent }}
              >
                {pct(aggregate.ok, total)}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]">
              <span data-testid={`coverage-matrix-strip-ok-${layer.key}`}>
                ok {aggregate.ok}
              </span>
              <span data-testid={`coverage-matrix-strip-warn-${layer.key}`}>
                warn {aggregate.warn}
              </span>
              <span data-testid={`coverage-matrix-strip-fail-${layer.key}`}>
                fail {aggregate.fail}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
