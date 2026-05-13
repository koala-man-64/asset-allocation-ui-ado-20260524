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
  await expect(page.getByRole('heading', { name: 'Universe Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Exit Rules' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=exit-rules$/);
  await expect(page.getByRole('heading', { name: 'Exit Rule Set Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Library' })).toHaveCount(0);
});

test('plaintext universe generation applies an unsaved editor draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=universe');

  await expect(page.getByRole('heading', { name: 'Universe Library' })).toBeVisible();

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
