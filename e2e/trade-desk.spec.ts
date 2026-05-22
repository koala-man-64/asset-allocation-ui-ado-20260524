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

test('trade desk supports preview, warning acknowledgement, submit, and cancel with mock API', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/trade-desk?accountId=acct-paper');

  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Trade account' })).toContainText('Core Paper');
  await expect(page.getByRole('link', { name: 'View in Trade Monitor' })).toHaveAttribute(
    'href',
    '/trade-desk?tab=monitor&accountId=acct-paper'
  );
  await expect(page.getByRole('tab', { name: 'Execute' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Options Capability' }).click();
  await expect(page.getByTestId('options-review-panel')).toContainText('Research Ladder');
  await expect(page.getByRole('button', { name: 'Options Submit Blocked' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Open Orders' }).click();

  await page.locator('#trade-symbol').fill('msft');
  await page.locator('#trade-quantity').fill('1');
  await page.getByRole('button', { name: 'Preview' }).click();

  await expect(page.getByText('Preview Ready')).toBeVisible();
  await expect(page.getByText('Price band', { exact: true })).toBeVisible();

  const submitButton = page.getByTestId('trade-ticket-submit');
  await expect(submitButton).toBeDisabled();

  await page.getByTestId('trade-ticket-risk-ack-risk-warning-1').click();
  await expect(submitButton).toBeEnabled();
  await submitButton.click();

  await expect(page.getByText('Order Submitted')).toBeVisible();
  await expect(page.getByText('The order was accepted for execution.')).toBeVisible();
  await expect(page.getByTestId('trade-order-receipt-panel')).toContainText('Order Received');

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Cancel Requested')).toBeVisible();
  await expect(page.getByText('The cancel request was accepted.')).toBeVisible();
});

test('trade desk requires live cancel confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/trade-desk?accountId=acct-live');

  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Trade account' })).toContainText('Live Alpha');

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Confirm Live Cancel')).toBeVisible();
  await expect(page.getByText('Cancel Requested')).toBeHidden();

  await page.getByRole('button', { name: 'Confirm Cancel' }).click();
  await expect(page.getByText('Cancel Requested')).toBeVisible();
});

test('trade desk renders account, order, and position query failures instead of empty states', async ({
  page
}) => {
  await page.route('**/api/trade-accounts/acct-paper', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Account detail temporarily unavailable' })
    });
  });
  await page.route('**/api/trade-accounts/acct-paper/orders', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Open orders feed unavailable' })
    });
  });
  await page.route('**/api/trade-accounts/acct-paper/positions', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Positions feed unavailable' })
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/trade-desk?accountId=acct-paper');

  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();
  await expect(page.getByText('Account Detail Unavailable')).toBeVisible();
  await expect(page.getByText('Open Orders Unavailable')).toBeVisible();
  await expect(
    page.getByText('No open orders are currently staged for this account.')
  ).toBeHidden();

  await page.getByLabel('Trade workspace sections').getByRole('tab', { name: 'Positions' }).click();
  await expect(
    page.getByRole('tabpanel', { name: 'Positions' }).getByText('Positions Unavailable')
  ).toBeVisible();
});

test('trade desk mobile layout stays accessible without document overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trade-desk?accountId=acct-paper');

  await expect(page.getByRole('heading', { name: 'Trade Desk' })).toBeVisible();

  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth);
  await expectNoSeriousViolations(page);
});
