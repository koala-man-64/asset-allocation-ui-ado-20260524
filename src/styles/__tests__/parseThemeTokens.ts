/**
 * Regex parser for the CSS custom-property tokens defined in
 * `src/styles/theme.css`. The contrast harness reads token values at test
 * time so token bumps do not require updating the test fixture.
 *
 * Scope:
 *   - Only the `:root { ... }` block is parsed. The `.dark` block is a copy
 *     of the same values (the project ships dark-only); restricting to one
 *     block prevents accidental double-counting and keeps the parser O(file).
 *   - Values that point at another token via `var(--other)` are resolved
 *     transitively up to a small depth so callers receive a literal hex.
 *   - Non-hex values (rgb()/linear-gradient/etc.) are returned unresolved;
 *     the contrast harness only asks for hex-valued tokens and asserts the
 *     hex shape itself.
 *
 * The file is read from disk with `fs.readFileSync` rather than imported as
 * a module because Vite does not currently expose `?raw` for `.css` in our
 * vitest config and we want a single source of truth.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/** Path to the canonical theme stylesheet from this test file. */
const THEME_CSS_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'theme.css'
);

/** Public: absolute path to the parsed stylesheet (used in error messages). */
export const themeCssPath = THEME_CSS_PATH;

/**
 * Extract the body of the first top-level `:root { ... }` block.
 * Brace-balanced scan keeps us correct against nested `@theme inline { ... }`
 * blocks elsewhere in the file.
 */
function extractRootBlock(css: string): string {
  const start = css.indexOf(':root');
  if (start === -1) {
    throw new Error(`parseThemeTokens: no :root block found in ${THEME_CSS_PATH}`);
  }
  const open = css.indexOf('{', start);
  if (open === -1) {
    throw new Error(`parseThemeTokens: malformed :root block in ${THEME_CSS_PATH}`);
  }
  let depth = 1;
  for (let i = open + 1; i < css.length; i += 1) {
    const c = css[i];
    if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) {
        return css.slice(open + 1, i);
      }
    }
  }
  throw new Error(`parseThemeTokens: unclosed :root block in ${THEME_CSS_PATH}`);
}

/**
 * Strip CSS block comments (/* ... *\/) so a token's raw value never contains
 * an embedded comment.
 */
function stripBlockComments(input: string): string {
  return input.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Raw `--name: value;` map extracted from the `:root` block. */
function readRawDeclarations(rootBody: string): Map<string, string> {
  const cleaned = stripBlockComments(rootBody);
  const out = new Map<string, string>();
  const re = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const name = m[1].trim();
    const value = m[2].trim();
    out.set(name, value);
  }
  return out;
}

/**
 * Resolve one level of `var(--other)` references, recursively, up to
 * `maxDepth` indirections. Returns the literal value once no further `var()`
 * substitution is possible (or `maxDepth` is exhausted).
 */
function resolveVarReferences(
  name: string,
  raw: Map<string, string>,
  maxDepth = 8
): string {
  let current = raw.get(name);
  if (current === undefined) {
    throw new Error(`parseThemeTokens: token ${name} not declared in :root`);
  }
  for (let i = 0; i < maxDepth; i += 1) {
    const m = current.match(/^var\(\s*(--[a-zA-Z0-9-]+)\s*\)$/);
    if (!m) return current;
    const next = raw.get(m[1]);
    if (next === undefined) {
      throw new Error(
        `parseThemeTokens: ${name} references undefined token ${m[1]} in ${THEME_CSS_PATH}`
      );
    }
    current = next;
  }
  throw new Error(
    `parseThemeTokens: ${name} exceeded ${maxDepth} levels of var() indirection`
  );
}

/** Lazily-built, memoized map of token-name -> resolved literal value. */
let cachedTokens: Map<string, string> | null = null;

/**
 * Parse `theme.css` and return a frozen map of every CSS custom-property
 * declared in `:root`, with `var()` references resolved to their literal
 * value where possible.
 */
export function readThemeTokens(): ReadonlyMap<string, string> {
  if (cachedTokens) return cachedTokens;
  const css = readFileSync(THEME_CSS_PATH, 'utf8');
  const root = extractRootBlock(css);
  const raw = readRawDeclarations(root);
  const resolved = new Map<string, string>();
  for (const name of raw.keys()) {
    resolved.set(name, resolveVarReferences(name, raw));
  }
  cachedTokens = resolved;
  return resolved;
}

/**
 * Get the resolved value of a single token. Throws if the token is missing
 * (we want a loud test failure, not a silent `undefined`).
 */
export function getToken(name: string): string {
  const tokens = readThemeTokens();
  const v = tokens.get(name);
  if (v === undefined) {
    throw new Error(`parseThemeTokens: token ${name} not declared in :root`);
  }
  return v;
}

/**
 * Get a token whose resolved value must be a literal hex color. Throws
 * otherwise; this gates the contrast harness against accidental aliasing
 * to a gradient or rgb()/oklch() value.
 */
export function getHexToken(name: string): string {
  const value = getToken(name);
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)) {
    throw new Error(
      `parseThemeTokens: token ${name} did not resolve to a hex color (got "${value}")`
    );
  }
  return value;
}
