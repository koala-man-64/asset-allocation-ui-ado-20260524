/**
 * WCAG 2.x relative-luminance / contrast-ratio implementation.
 *
 * Spec references:
 *   - https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 *   - https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
 *
 * Pure module: no DOM, no IO. Safe to import from vitest.
 */

/**
 * Parse a 3- or 6-digit hex color string into an [r, g, b] triple of integers
 * in the range [0, 255]. Throws on malformed input so the test harness fails
 * loudly rather than silently scoring a token against the wrong color.
 */
export function parseHex(hex: string): [number, number, number] {
  if (typeof hex !== 'string') {
    throw new TypeError(`parseHex expected string, received ${typeof hex}`);
  }
  const trimmed = hex.trim().replace(/^#/, '');
  let normalized: string;
  if (trimmed.length === 3) {
    normalized = trimmed
      .split('')
      .map((c) => c + c)
      .join('');
  } else if (trimmed.length === 6) {
    normalized = trimmed;
  } else {
    throw new Error(`parseHex: expected 3- or 6-digit hex, received "${hex}"`);
  }
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`parseHex: non-hex characters in "${hex}"`);
  }
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return [r, g, b];
}

/**
 * Convert an 8-bit sRGB channel value to its linearized form per WCAG 2.x.
 */
function srgbChannelToLinear(channel8: number): number {
  const c = channel8 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Compute the WCAG relative luminance (Y) of an sRGB color in [0, 1].
 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  const rL = srgbChannelToLinear(r);
  const gL = srgbChannelToLinear(g);
  const bL = srgbChannelToLinear(b);
  return 0.2126 * rL + 0.7152 * gL + 0.0722 * bL;
}

/**
 * Compute the WCAG contrast ratio between two sRGB colors.
 * Returns a value in [1, 21].
 */
export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Format a contrast ratio to two decimal places. Centralized so test failure
 * messages and snapshots agree.
 */
export function formatRatio(ratio: number): string {
  return ratio.toFixed(2);
}
