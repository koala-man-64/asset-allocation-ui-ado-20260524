import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { CoverageMatrixStrip } from './CoverageMatrixStrip';
import type { LayerAggregateCounts, LayerColumn } from './lib/medallionCoverageAdapter';

const LAYERS: LayerColumn[] = [
  { key: 'bronze', label: 'BRONZE' },
  { key: 'silver', label: 'SILVER' },
  { key: 'gold', label: 'GOLD' },
  { key: 'platinum', label: 'PLATINUM' }
];

function aggregatesFrom(
  entries: Array<[string, LayerAggregateCounts]>
): Map<string, LayerAggregateCounts> {
  return new Map(entries);
}

describe('CoverageMatrixStrip', () => {
  it('renders one tile per layer', () => {
    render(
      <CoverageMatrixStrip
        layerColumns={LAYERS}
        aggregates={aggregatesFrom([
          ['bronze', { ok: 5, warn: 1, fail: 0 }],
          ['silver', { ok: 3, warn: 2, fail: 1 }],
          ['gold', { ok: 0, warn: 0, fail: 0 }],
          ['platinum', { ok: 2, warn: 0, fail: 0 }]
        ])}
      />
    );

    expect(screen.getByTestId('coverage-matrix-strip')).toBeInTheDocument();
    for (const layer of LAYERS) {
      expect(
        screen.getByTestId(`coverage-matrix-strip-tile-${layer.key}`)
      ).toBeInTheDocument();
    }
  });

  it('shows the per-layer ok/warn/fail counts', () => {
    render(
      <CoverageMatrixStrip
        layerColumns={LAYERS}
        aggregates={aggregatesFrom([
          ['bronze', { ok: 5, warn: 1, fail: 0 }],
          ['silver', { ok: 3, warn: 2, fail: 1 }]
        ])}
      />
    );

    expect(screen.getByTestId('coverage-matrix-strip-ok-bronze')).toHaveTextContent('ok 5');
    expect(screen.getByTestId('coverage-matrix-strip-warn-bronze')).toHaveTextContent('warn 1');
    expect(screen.getByTestId('coverage-matrix-strip-fail-bronze')).toHaveTextContent('fail 0');

    expect(screen.getByTestId('coverage-matrix-strip-ok-silver')).toHaveTextContent('ok 3');
    expect(screen.getByTestId('coverage-matrix-strip-warn-silver')).toHaveTextContent('warn 2');
    expect(screen.getByTestId('coverage-matrix-strip-fail-silver')).toHaveTextContent('fail 1');
  });

  it('shows the healthy percent per layer with em-dash for empty layers', () => {
    render(
      <CoverageMatrixStrip
        layerColumns={LAYERS.slice(0, 2)}
        aggregates={aggregatesFrom([
          ['bronze', { ok: 3, warn: 1, fail: 0 }],
          ['silver', { ok: 0, warn: 0, fail: 0 }]
        ])}
      />
    );

    expect(screen.getByTestId('coverage-matrix-strip-percent-bronze')).toHaveTextContent('75%');
    expect(screen.getByTestId('coverage-matrix-strip-percent-silver')).toHaveTextContent('—');
  });

  it('defaults missing layer aggregates to zero counts', () => {
    render(
      <CoverageMatrixStrip layerColumns={LAYERS} aggregates={new Map()} />
    );

    for (const layer of LAYERS) {
      expect(screen.getByTestId(`coverage-matrix-strip-ok-${layer.key}`)).toHaveTextContent(
        'ok 0'
      );
      expect(screen.getByTestId(`coverage-matrix-strip-percent-${layer.key}`)).toHaveTextContent(
        '—'
      );
    }
  });

  it('renders nothing when there are no layer columns', () => {
    const { container } = render(
      <CoverageMatrixStrip layerColumns={[]} aggregates={new Map()} />
    );
    expect(container.firstChild).toBeNull();
  });
});
