import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex, relativeLuminance } from './wcagContrast';

describe('parseHex', () => {
  it('parses 6-digit hex', () => {
    expect(parseHex('#112233')).toEqual([0x11, 0x22, 0x33]);
  });

  it('parses 3-digit shorthand', () => {
    expect(parseHex('#abc')).toEqual([0xaa, 0xbb, 0xcc]);
  });

  it('accepts uppercase', () => {
    expect(parseHex('#ABCDEF')).toEqual([0xab, 0xcd, 0xef]);
  });

  it('tolerates missing leading hash', () => {
    expect(parseHex('ff00aa')).toEqual([0xff, 0x00, 0xaa]);
  });

  it('rejects malformed input', () => {
    expect(() => parseHex('not-a-color')).toThrow();
    expect(() => parseHex('#12')).toThrow();
    expect(() => parseHex('#12g456')).toThrow();
  });
});

describe('relativeLuminance', () => {
  it('returns 0 for pure black', () => {
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 10);
  });

  it('returns 1 for pure white', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
  });
});

describe('contrastRatio', () => {
  it('black on white = 21', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });

  it('white on black = 21 (symmetric)', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
  });

  it('white on white = 1', () => {
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('black on black = 1', () => {
    expect(contrastRatio('#000000', '#000000')).toBeCloseTo(1, 5);
  });

  it('is symmetric in argument order for arbitrary colors', () => {
    const a = contrastRatio('#112233', '#ddeeff');
    const b = contrastRatio('#ddeeff', '#112233');
    expect(a).toBeCloseTo(b, 10);
  });

  it('matches a known WCAG worked example (#46c46e on #555555 ≈ 3.33:1)', () => {
    // Independently verified against several WCAG contrast calculators.
    // Tolerance is 0.05 so a regression in the formula would still trip
    // (e.g. dropping the 0.2126/0.7152/0.0722 weights produces ~2.7:1).
    expect(contrastRatio('#46c46e', '#555555')).toBeCloseTo(3.33, 1);
  });

  it('accepts 3-digit hex shorthand', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 1);
  });
});
