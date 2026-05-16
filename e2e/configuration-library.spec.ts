import { expect, test } from '@playwright/test';

import { registerUiApiMocks } from './support/mockApi';

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('configuration library tabs keep rendering after visiting Universe', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=ranking');

  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toBeVisible();

  await page.getByRole('tab', { name: 'Universe' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=universe$/);
  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toBeVisible();
  await expect(page.getByLabel('Saved universe')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Exit Rules' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=exit-rules$/);
  await expect(page.getByRole('heading', { name: 'Exit Rule Set Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toHaveCount(0);
});

test('strategy library tab renders saved strategy assemblies and pinned config references', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=strategy');

  await expect(page.getByRole('heading', { name: 'Strategy Library Summary' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open strategy quality-trend' })).toBeVisible();
  await expect(page.getByText('observe_only_default')).toBeVisible();
  await expect(page.getByText('balanced-sizing')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Library' })).toHaveCount(0);
});

test('exit rule editor renders persisted descriptions and inline visual previews', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=exit-rules');

  await expect(page.getByRole('heading', { name: 'Exit Rule Set Editor' })).toBeVisible();
  await expect(page.getByLabel('Rule Description').first()).toHaveValue(
    'Limit single-name downside when low price breaches the fixed stop from entry.'
  );
  await expect(page.getByRole('img', { name: /fixed stop visual preview, 8%/i })).toBeVisible();
  await expect(page.getByRole('img', { name: /profit target visual preview, 15%/i })).toBeVisible();
  await expect(
    page.getByRole('img', { name: /rank decay visual preview, rank 40/i })
  ).toBeVisible();
});

test('plaintext universe generation applies an unsaved editor draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=universe');

  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toBeVisible();

  await page
    .getByLabel('Plaintext description')
    .fill('Liquid primary listings with close above 10.');
  await page.getByRole('button', { name: 'Generate Draft' }).click();

  await expect(page.getByText('Draft applied')).toBeVisible();
  await expect(page.getByLabel('Universe Name')).toHaveValue('generated-liquid-quality');
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'Generated liquid quality universe'
  );
  await expect(page.getByLabel('Serialized Definition')).toHaveValue(/"field": "market.close"/);
});

test('universe preview renders company rows for the active draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=universe');

  await expect(page.getByRole('heading', { name: 'Universe Preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Preview Universe' }).click();

  await expect(page.getByText('Apple Inc.')).toBeVisible();
  await expect(page.getByText('Microsoft Corp.')).toBeVisible();
  await expect(page.getByText('Rows shown 2')).toBeVisible();
});
