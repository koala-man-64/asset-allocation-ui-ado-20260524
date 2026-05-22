import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { registerUiApiMocks } from './support/mockApi';

async function expectNoSeriousViolations(page: Page) {
  const accessibilityScan = await new AxeBuilder({ page }).analyze();
  const seriousViolations = accessibilityScan.violations.filter((violation) =>
    ['serious', 'critical'].includes(violation.impact || '')
  );

  expect(
    seriousViolations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length
    }))
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('trade monitor supports account drill-in and handoff into the desk', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/trade-monitor?accountId=acct-live');

  await expect(page).toHaveURL(/\/trade-desk\?tab=monitor&accountId=acct-live$/);
  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Monitor' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Core Paper')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Live Alpha' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Live Alpha in Trade Desk' })).toHaveAttribute(
    'href',
    '/trade-desk?accountId=acct-live'
  );

  await page.getByRole('tab', { name: 'Blotter' }).click();
  await expect(page.getByText('TSLA', { exact: true }).first()).toBeVisible();

  await page.getByRole('tab', { name: 'Monitor' }).click();
  await page.getByRole('link', { name: 'Open Live Alpha in Trade Desk' }).click();
  await expect(page).toHaveURL(/\/trade-desk\?accountId=acct-live$/);
  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Trade account' })).toContainText('Live Alpha');
  await expect(page.getByRole('tab', { name: 'Execute' })).toHaveAttribute('aria-selected', 'true');
});

test('trade monitor mobile layout stays accessible without document overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trade-monitor?accountId=acct-paper');

  await expect(page).toHaveURL(/\/trade-desk\?tab=monitor&accountId=acct-paper$/);
  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();

  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth);
  await expectNoSeriousViolations(page);
});
