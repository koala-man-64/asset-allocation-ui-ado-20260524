import { expect, test } from '@playwright/test';

import { registerUiApiMocks } from './support/mockApi';

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('@smoke market signals renders plots and activity tape without overflow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/market-signals', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Market Signals' })).toBeVisible();
  await expect(page.getByTestId('market-signals-plot-congressional_trading')).toBeVisible();
  await expect(page.getByTestId('market-signals-plot-insider_trading')).toBeVisible();
  await expect(page.getByTestId('market-signals-plot-wall_street_bets')).toBeVisible();
  await expect(page.getByTestId('signal-activity-tape')).toContainText('AAPL');
  await expect(page.getByTestId('signal-activity-tape')).toContainText('TSLA');

  const layout = await page.evaluate(() => ({
    bodyScrollWidth: document.body.scrollWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth
  }));

  expect(Math.max(layout.bodyScrollWidth, layout.docScrollWidth)).toBeLessThanOrEqual(
    layout.innerWidth + 1
  );
});
