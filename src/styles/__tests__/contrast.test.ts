/**
 * Automated WCAG contrast token harness.
 *
 * AB#825 — locks the post-AB#817 token values in place. Token values are
 * read from `src/styles/theme.css` at test time (no fixtures, no hard-coded
 * duplicate of the palette), so a token bump only requires updating the CSS
 * — and a token regression will fail this test before it can land.
 *
 * Categories asserted:
 *   1. Text on surface (AA normal, 4.5:1) — foreground/canvas, foreground
 *      /panel, muted-foreground/canvas, muted-foreground/panel, dim/panel,
 *      dim/hover, destructive-text/canvas, destructive-text/panel,
 *      primary-foreground/primary.
 *   2. Status chip text (AA normal, 4.5:1) — status-{success,warning,danger,
 *      info}/panel.
 *   3. Non-text UI (1.4.11, 3:1) — border/panel, ring/panel. These pairs
 *      carry the UI-component visual boundary that WCAG 1.4.11 governs.
 *   4. Surface separation (~1.4:1) — input-background/card. For an input
 *      field inside a card, the UI-component boundary is carried by
 *      `--border` (asserted at strict 3:1 above); the input fill is a
 *      surface-differentiation cue, not a 1.4.11 component-boundary
 *      contrast, so a softer perceivability floor applies.
 *
 * Adding a new pair (Story 4: status tone pairs; Story 5: accent-strong) is
 * a single-line append to the `PAIRS` table below.
 */

import { describe, expect, it } from 'vitest';
import { contrastRatio, formatRatio } from './wcagContrast';
import { getHexToken } from './parseThemeTokens';

/** WCAG threshold tiers used by this harness. */
const AA_NORMAL_TEXT = 4.5;
const NON_TEXT_UI = 3.0;
/**
 * Surface-separation floor for fills that visually differentiate one surface
 * from the surface behind it WITHOUT carrying the UI-component boundary
 * contrast required by WCAG 1.4.11. The 1.4:1 figure tracks the minimum
 * perceivable luminance step on dark surfaces in informal eval; the strict
 * 3:1 component-boundary contrast for these pairs is carried by `--border`.
 */
const SURFACE_SEPARATION = 1.4;

/**
 * Declarative pair table. Each entry encodes:
 *   - `label`        : human-readable pair name, surfaced in assertion
 *                      failures and the ratio snapshot.
 *   - `category`     : groups results for the snapshot.
 *   - `fgToken` /
 *     `bgToken`      : CSS custom-property names (with leading `--`).
 *   - `minRatio`     : threshold the pair must clear.
 *
 * Story 4 / Story 5 extensions: append a new row. No other code changes.
 */
interface PairSpec {
  readonly label: string;
  readonly category:
    | 'text-on-surface'
    | 'status-chip'
    | 'non-text-ui'
    | 'surface-separation';
  readonly fgToken: string;
  readonly bgToken: string;
  readonly minRatio: number;
}

const PAIRS: readonly PairSpec[] = [
  // ---------------------------------------------------------------- text
  {
    label: 'foreground/canvas',
    category: 'text-on-surface',
    fgToken: '--terminal-text',
    bgToken: '--terminal-canvas',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'foreground/panel',
    category: 'text-on-surface',
    fgToken: '--terminal-text',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'muted-foreground/canvas',
    category: 'text-on-surface',
    fgToken: '--terminal-muted',
    bgToken: '--terminal-canvas',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'muted-foreground/panel',
    category: 'text-on-surface',
    fgToken: '--terminal-muted',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'dim/panel',
    category: 'text-on-surface',
    fgToken: '--terminal-dim',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'dim/hover',
    category: 'text-on-surface',
    fgToken: '--terminal-dim',
    bgToken: '--desk-row-hover',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'destructive-text/canvas',
    category: 'text-on-surface',
    fgToken: '--destructive-text',
    bgToken: '--terminal-canvas',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'destructive-text/panel',
    category: 'text-on-surface',
    fgToken: '--destructive-text',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'primary-foreground/primary',
    category: 'text-on-surface',
    fgToken: '--primary-foreground',
    bgToken: '--primary',
    minRatio: AA_NORMAL_TEXT
  },
  // --------------------------------------------------------- status chips
  {
    label: 'status-success/panel',
    category: 'status-chip',
    fgToken: '--status-success',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-warning/panel',
    category: 'status-chip',
    fgToken: '--status-warning',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-danger/panel',
    category: 'status-chip',
    fgToken: '--status-danger',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-info/panel',
    category: 'status-chip',
    fgToken: '--status-info',
    bgToken: '--terminal-panel',
    minRatio: AA_NORMAL_TEXT
  },
  // AB#838 — status chips appear inside hovered rows and on selected tabs,
  // so the tone tokens must clear AA on those surfaces too.
  {
    label: 'status-success/hover',
    category: 'status-chip',
    fgToken: '--status-success',
    bgToken: '--desk-row-hover',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-warning/hover',
    category: 'status-chip',
    fgToken: '--status-warning',
    bgToken: '--desk-row-hover',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-danger/hover',
    category: 'status-chip',
    fgToken: '--status-danger',
    bgToken: '--desk-row-hover',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-info/hover',
    category: 'status-chip',
    fgToken: '--status-info',
    bgToken: '--desk-row-hover',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-success/accent-strong',
    category: 'status-chip',
    fgToken: '--status-success',
    bgToken: '--accent-strong',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-warning/accent-strong',
    category: 'status-chip',
    fgToken: '--status-warning',
    bgToken: '--accent-strong',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-danger/accent-strong',
    category: 'status-chip',
    fgToken: '--status-danger',
    bgToken: '--accent-strong',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'status-info/accent-strong',
    category: 'status-chip',
    fgToken: '--status-info',
    bgToken: '--accent-strong',
    minRatio: AA_NORMAL_TEXT
  },
  // ---------------------------------------------------------- non-text UI
  // WCAG 1.4.11 component-boundary contrast: strict 3:1. These pairs are
  // the visual boundaries of UI components (input border, focus ring).
  {
    label: 'border/panel',
    category: 'non-text-ui',
    fgToken: '--border',
    bgToken: '--terminal-panel',
    minRatio: NON_TEXT_UI
  },
  {
    label: 'ring/panel',
    category: 'non-text-ui',
    fgToken: '--ring',
    bgToken: '--terminal-panel',
    minRatio: NON_TEXT_UI
  },
  // Active/selected state (Tabs, ToggleGroup) introduced in AB#846.
  {
    label: 'accent-foreground/accent-strong',
    category: 'text-on-surface',
    fgToken: '--accent-foreground',
    bgToken: '--accent-strong',
    minRatio: AA_NORMAL_TEXT
  },
  {
    label: 'ring/accent-strong',
    category: 'non-text-ui',
    fgToken: '--ring',
    bgToken: '--accent-strong',
    minRatio: NON_TEXT_UI
  },
  // ---------------------------------------------------- surface separation
  // Input fill on card: NOT a 1.4.11 component-boundary contrast (that is
  // carried by --border above). Tracked as a perceivability floor only.
  {
    label: 'input-background/card',
    category: 'surface-separation',
    fgToken: '--input-background',
    bgToken: '--card',
    minRatio: SURFACE_SEPARATION
  }
];

/**
 * Resolve each pair to its actual hex/hex/ratio triple. Memoised so the
 * snapshot test and the per-pair assertions read the same numbers.
 */
interface ResolvedPair extends PairSpec {
  readonly fgHex: string;
  readonly bgHex: string;
  readonly ratio: number;
}

let cachedResolved: readonly ResolvedPair[] | null = null;

function resolvePairs(): readonly ResolvedPair[] {
  if (cachedResolved) return cachedResolved;
  cachedResolved = PAIRS.map((p) => {
    const fgHex = getHexToken(p.fgToken);
    const bgHex = getHexToken(p.bgToken);
    return { ...p, fgHex, bgHex, ratio: contrastRatio(fgHex, bgHex) };
  });
  return cachedResolved;
}

describe('theme contrast (AB#825)', () => {
  describe('text on surface (AA normal, 4.5:1)', () => {
    for (const p of PAIRS.filter((x) => x.category === 'text-on-surface')) {
      it(p.label, () => {
        const fgHex = getHexToken(p.fgToken);
        const bgHex = getHexToken(p.bgToken);
        const ratio = contrastRatio(fgHex, bgHex);
        expect(
          ratio,
          `${p.label}: ${formatRatio(ratio)}:1 contrast on ${p.bgToken}; WCAG 1.4.11 requires 3:1 for non-text UI components.`
        ).toBeGreaterThanOrEqual(p.minRatio);
      });
    }
  });

  describe('status chip text (AA normal, 4.5:1)', () => {
    for (const p of PAIRS.filter((x) => x.category === 'status-chip')) {
      it(p.label, () => {
        const fgHex = getHexToken(p.fgToken);
        const bgHex = getHexToken(p.bgToken);
        const ratio = contrastRatio(fgHex, bgHex);
        expect(
          ratio,
          `${p.label}: ${formatRatio(ratio)}:1 contrast on ${p.bgToken}; WCAG 1.4.11 requires 3:1 for non-text UI components.`
        ).toBeGreaterThanOrEqual(p.minRatio);
      });
    }
  });

  describe('non-text UI (WCAG 1.4.11, 3:1)', () => {
    for (const p of PAIRS.filter((x) => x.category === 'non-text-ui')) {
      it(p.label, () => {
        const fgHex = getHexToken(p.fgToken);
        const bgHex = getHexToken(p.bgToken);
        const ratio = contrastRatio(fgHex, bgHex);
        expect(
          ratio,
          `${p.label}: ${formatRatio(ratio)}:1 contrast on ${p.bgToken}; WCAG 1.4.11 requires 3:1 for non-text UI components.`
        ).toBeGreaterThanOrEqual(p.minRatio);
      });
    }
  });

  describe('surface separation (perceivability floor, ~1.4:1)', () => {
    for (const p of PAIRS.filter((x) => x.category === 'surface-separation')) {
      it(p.label, () => {
        const fgHex = getHexToken(p.fgToken);
        const bgHex = getHexToken(p.bgToken);
        const ratio = contrastRatio(fgHex, bgHex);
        expect(
          ratio,
          `${p.label}: ${formatRatio(ratio)}:1 contrast on ${p.bgToken}; surface separation only — UI component boundary contrast carried by --border (WCAG 1.4.11).`
        ).toBeGreaterThanOrEqual(p.minRatio);
      });
    }
  });

  /**
   * Snapshot the rounded ratios so PRs that bump token values surface the
   * delta in review even when the pair still clears its threshold. The
   * snapshot is sorted by category then label so diffs stay stable as the
   * `PAIRS` table grows in Stories 4/5.
   */
  it('ratio snapshot', () => {
    const rows = resolvePairs()
      .slice()
      .sort((a, b) => {
        if (a.category !== b.category) return a.category.localeCompare(b.category);
        return a.label.localeCompare(b.label);
      })
      .map((p) => ({
        pair: `${p.category} :: ${p.label}`,
        fg: `${p.fgToken}=${p.fgHex}`,
        bg: `${p.bgToken}=${p.bgHex}`,
        ratio: formatRatio(p.ratio),
        threshold: p.minRatio.toFixed(2)
      }));
    expect(rows).toMatchSnapshot();
  });
});
