import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { APP_ROUTE_REGISTRY } from '../src/app/routeRegistry';
import { registerUiApiMocks } from './support/mockApi';

function routePathForTest(path: string): string {
  if (path === '/trade-desk') {
    return '/trade-desk?accountId=acct-paper';
  }
  if (path === '/trade-monitor') {
    return '/trade-monitor?accountId=acct-paper';
  }
  return path.replace(':ticker?', 'SPY');
}

const registeredRoutes = APP_ROUTE_REGISTRY.map(
  (route) => [route.nav?.label ?? route.key, routePathForTest(route.path)] as const
);

const redirectRoutes = [
  ['Root redirect', '/'],
  ['Wildcard redirect', '/not-a-real-route']
] as const;

const denseMobileRoutes = [
  '/trade-desk?accountId=acct-paper',
  '/trade-desk?tab=monitor&accountId=acct-paper',
  '/portfolios',
  '/stock-explorer',
  '/market-signals',
  '/system-status',
  '/data-explorer'
] as const;

const accessibilityRoutes = [
  ['System Status', '/system-status'],
  ['Stock Explorer', '/stock-explorer'],
  ['Market Signals', '/market-signals'],
  ['Strategy Configurations', '/strategy-configurations'],
  ['Trade Desk', '/trade-desk?accountId=acct-paper'],
  ['Portfolio Workspace', '/portfolios'],
  ['Postgres Explorer', '/postgres-explorer']
] as const;

const ACCESSIBILITY_SCAN_TIMEOUT_PER_ROUTE_MS = 15_000;

async function expectNoDocumentOverflow(page: Page) {
  const layout = await page.evaluate(() => ({
    bodyScrollWidth: document.body.scrollWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));

  expect(Math.max(layout.bodyScrollWidth, layout.docScrollWidth)).toBeLessThanOrEqual(
    layout.innerWidth + 1
  );
}

async function expectNoSeriousViolations(page: Page) {
  await page.waitForTimeout(350);
  const accessibilityScan = await new AxeBuilder({ page }).analyze();
  const seriousViolations = accessibilityScan.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact || '')
  );

  expect(
    seriousViolations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length,
      targets: violation.nodes.slice(0, 3).map((node) => ({
        target: node.target,
        html: node.html.slice(0, 220)
      }))
    }))
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('terminal desktop shell renders every registered route without document overflow', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const [name, path] of registeredRoutes) {
    await test.step(name, async () => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Asset Allocation Workstation')).toBeVisible();
      await expect(page.locator('[data-app-scroll-container="true"]')).toBeVisible();
      await expectNoDocumentOverflow(page);
    });
  }
});

test('terminal redirects land in the protected workstation without document overflow', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const [name, path] of redirectRoutes) {
    await test.step(name, async () => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Asset Allocation Workstation')).toBeVisible();
      await expect(page.locator('[data-app-scroll-container="true"]')).toBeVisible();
      await expectNoDocumentOverflow(page);
    });
  }
});

test('terminal mobile layout renders every registered route without document overflow', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  for (const [name, path] of registeredRoutes) {
    await test.step(name, async () => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
      await expect(page.locator('[data-app-scroll-container="true"]')).toBeVisible();
      await expectNoDocumentOverflow(page);
    });
  }
});

test('terminal dense mobile routes fit at narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });

  for (const path of denseMobileRoutes) {
    await test.step(path, async () => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
      await expect(page.locator('[data-app-scroll-container="true"]')).toBeVisible();
      await expectNoDocumentOverflow(page);
    });
  }
});

test('terminal representative pages have no serious accessibility violations', async ({ page }) => {
  test.setTimeout(accessibilityRoutes.length * ACCESSIBILITY_SCAN_TIMEOUT_PER_ROUTE_MS);
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const [name, path] of accessibilityRoutes) {
    await test.step(name, async () => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Asset Allocation Workstation')).toBeVisible();
      await expectNoSeriousViolations(page);
    });
  }
});
