import { expect, test } from '@playwright/test';

import { registerUiApiMocks } from './support/mockApi';

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('strategies workspace owns editor, explorer, hidden legacy nav, and analytics evidence', async ({
  page
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategies', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Strategy Workspace' })).toBeVisible();
  await expect(page.getByText('Strategy Editor Panel')).toBeVisible();
  await expect(page.getByText('Strategy Explorer Panel')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Strategy Exploration' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Universe Configurations' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Ranking Configurations' })).toHaveCount(0);

  await expect(page.getByRole('heading', { name: 'Configuration Workspace' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pinned Configuration Revisions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Resolved Exit Rules' })).toBeVisible();
  await expect(page.getByRole('img', { name: /fixed stop visual preview, 8%/i })).toBeVisible();
  await expect(page.getByText('large-cap-quality')).toBeVisible();
  await expect(page.getByText('quality-momentum')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Resolved Risk' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Current Allocations' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trade History' })).toBeVisible();
  await expect(page.getByText('Core Paper Portfolio').first()).toBeVisible();
  await expect(page.getByText('portfolio_ledger')).toBeVisible();

  await expect(page.getByRole('link', { name: 'Open Universe library' })).toHaveAttribute(
    'href',
    '/strategy-configurations?tab=universe'
  );
  await page.getByRole('button', { name: 'Edit Pins' }).click();
  await expect(page.getByRole('heading', { name: 'Edit Strategy' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Universe name' })).toBeEnabled();
  await expect(page.getByRole('spinbutton', { name: 'Universe version' })).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Repin Universe to latest available revision' })
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel' }).click();
  const discardDraftButton = page.getByRole('button', { name: 'Discard Draft' });
  if (await discardDraftButton.isVisible().catch(() => false)) {
    await discardDraftButton.click();
  }

  await expect(page.getByRole('button', { name: 'Compare Strategies' })).toBeEnabled();
  await page.getByRole('button', { name: 'Compare Strategies' }).click();
  await expect(page.getByText('Sharpe').first()).toBeVisible();
  await expect(page.getByText('winner quality-trend')).toBeVisible();

  await page.getByRole('button', { name: 'Request Forecast' }).click();
  await expect(page.getByText('12 samples')).toBeVisible();
  await expect(page.getByText('regime_conditioned')).toBeVisible();
  await expect(page.getByText('Matched historical regime windows.')).toBeVisible();
});
