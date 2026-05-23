import { expect, test, type Locator } from '@playwright/test';

import { registerUiApiMocks } from './support/mockApi';

type BoundingBox = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

function boxesOverlap(first: BoundingBox, second: BoundingBox) {
  return !(
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
}

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('@smoke configuration library tabs keep rendering after visiting Universe', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=ranking');

  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Schema foundation' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'Quality and momentum factors'
  );

  await page.getByRole('tab', { name: 'Universe' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=universe$/);
  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Exit' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=exit-rules$/);
  await expect(page.getByRole('heading', { name: 'Exit Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toHaveCount(0);
});

test('strategy library tab renders saved strategy assemblies and pinned config references', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=strategy');

  await expect(page.getByRole('heading', { name: 'Strategy Library Summary' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open strategy quality-trend' })).toBeVisible();
  await expect(page.getByText('default-regime')).toBeVisible();
  await expect(page.getByText('balanced-sizing')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Universe Library' })).toHaveCount(0);
});

test('exit rule editor renders persisted descriptions and inline visual previews', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=exit-rules');

  await expect(page.getByRole('heading', { name: 'Exit Rule Set Editor' })).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Rule Description', exact: true }).first()
  ).toHaveValue('Limit single-name downside when low price breaches the fixed stop from entry.');
  await expect(page.getByRole('img', { name: /fixed stop visual preview, 8%/i })).toBeVisible();
  await expect(page.getByRole('img', { name: /profit target visual preview, 15%/i })).toBeVisible();
  await expect(
    page.getByRole('img', { name: /rank decay visual preview, rank 40/i })
  ).toBeVisible();
});

test('risk and position policy render as separate top-level workbenches', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=risk-policy');

  await expect(page.getByRole('tab', { name: 'Risk' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'NAV Circuit Breaker Policy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'NAV Policy Library' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Position Policy Library' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Position Policy' }).click();
  await expect(page).toHaveURL(/\/strategy-configurations\?tab=position-policy$/);
  await expect(page.getByRole('tab', { name: 'Position Policy' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(page.getByRole('heading', { name: 'Position Policy Library' })).toBeVisible();
  const positionPolicyTable = page.getByRole('table', { name: 'Position Policy Library' });
  await expect(positionPolicyTable.getByText('balanced-sizing')).toBeVisible();
  await expect(
    positionPolicyTable.getByText('Balanced position sizing profile for core long-only strategies.')
  ).toHaveCount(0);
  await expect(positionPolicyTable.getByText('v2', { exact: true })).toHaveCount(0);
  await expect(positionPolicyTable.getByRole('columnheader', { name: 'Preset' })).toHaveCount(0);
  await expect(positionPolicyTable.getByRole('columnheader', { name: 'Confirmation' })).toHaveCount(
    0
  );
  await expect(positionPolicyTable.getByRole('columnheader', { name: 'Action' })).toHaveCount(0);
  await expect(page.getByText('Published', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Regime Gate' })).toBeVisible();
  await expect(page.getByText('High Volatility').first()).toBeVisible();
  await expect(positionPolicyTable.getByText('Inactive now')).toHaveCount(0);
  await expect(positionPolicyTable.getByText('Status unavailable')).toHaveCount(0);
  await expect(positionPolicyTable.getByText('Required')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'NAV Policy Library' })).toHaveCount(0);
});

test('position policy sizing controls do not overlap at workstation width', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=position-policy');

  await expect(page.getByRole('heading', { name: 'Sizing Envelope' })).toBeVisible();

  const controls = [
    page.getByRole('combobox', { name: 'Preset Class' }),
    page.getByRole('combobox', { name: 'Target Mode' }),
    page.getByRole('spinbutton', { name: 'Target Size' }),
    page.getByRole('combobox', { name: 'Max Mode' }),
    page.getByRole('spinbutton', { name: 'Max Size' }),
    page.getByRole('spinbutton', { name: 'Max Open Positions' })
  ];

  const boxes: BoundingBox[] = [];
  for (const control of controls) {
    await expect(control).toBeVisible();
    const box = await control.boundingBox();
    expect(box).not.toBeNull();
    boxes.push(box!);
  }

  for (let index = 0; index < boxes.length; index += 1) {
    for (let nextIndex = index + 1; nextIndex < boxes.length; nextIndex += 1) {
      expect(boxesOverlap(boxes[index]!, boxes[nextIndex]!)).toBe(false);
    }
  }
});

test('plaintext universe generation applies an unsaved editor draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=universe');

  await expect(page.getByRole('heading', { name: 'Universe Editor' })).toBeVisible();

  await page
    .getByRole('textbox', { name: 'Plaintext description', exact: true })
    .fill('Liquid primary listings with close above 10.');
  await page.getByRole('button', { name: 'Generate Draft' }).click();

  await expect(page.getByText('Draft applied')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Universe Name', exact: true })).toHaveValue(
    'generated-liquid-quality'
  );
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'Generated liquid quality universe'
  );
  await expect(page.getByText('market.close').first()).toBeVisible();
});

test('universe preview renders company rows for the active draft', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=universe');

  await expect(page.getByRole('heading', { name: 'Universe Preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Preview Universe', exact: true }).click();

  await expect(page.getByText('Apple Inc.')).toBeVisible();
  await expect(page.getByText('Microsoft Corp.')).toBeVisible();
  await expect(page.getByText('Rows shown 2')).toBeVisible();
});

test('ranking configuration supports revision browse, draft generation, save, and materialize', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/strategy-configurations?tab=ranking');

  await expect(page.getByRole('heading', { name: 'Saved ranking schemas' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Schema foundation' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'Quality and momentum factors'
  );

  await page.getByRole('button', { name: 'Utilities' }).first().dispatchEvent('click');
  const utilitiesSheet = page.getByRole('dialog');
  await expect(utilitiesSheet.getByRole('heading', { name: 'Workbench Utilities' })).toBeVisible();
  await expect(utilitiesSheet.getByText('Latest available version: v2')).toBeVisible();

  await utilitiesSheet
    .getByRole('spinbutton', { name: 'Revision to inspect', exact: true })
    .fill('1');
  await utilitiesSheet.getByRole('button', { name: 'Load Revision' }).click();
  await expect(page.getByText('Historical revision loaded read-only')).toBeVisible();
  await expect(page.getByText('Revision view')).toBeVisible();
  await expect(page.getByText('Quality and momentum factors v1')).toBeVisible();

  await utilitiesSheet.getByRole('button', { name: 'Branch Revision Into Draft' }).click();
  await expect(page.getByText('Unsaved draft').first()).toBeVisible();

  await utilitiesSheet.getByRole('tab', { name: 'Generate' }).click();
  await utilitiesSheet
    .getByRole('textbox', { name: 'Ranking intent', exact: true })
    .fill('Rank large-cap names by quality and 20 day momentum.');
  await utilitiesSheet
    .getByRole('spinbutton', { name: 'Preview sample limit', exact: true })
    .fill('15');
  await utilitiesSheet.getByRole('button', { name: 'Generate Draft' }).click();

  await expect(page.getByText('Draft applied')).toBeVisible();
  await expect(page.getByText('AAPL')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Workbench Utilities' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Save Ranking Schema' }).dispatchEvent('click');
  await expect(page.getByText('Saved schema', { exact: true }).first()).toBeVisible();

  await page
    .getByRole('textbox', { name: 'Materialize start date', exact: true })
    .fill('2026-05-01');
  await page.getByRole('textbox', { name: 'Materialize end date', exact: true }).fill('2026-05-16');
  await page.getByRole('button', { name: 'Materialize Attached Schema' }).dispatchEvent('click');

  const materializeResult = page.getByRole('region', { name: /materialize result/i });
  await expect(materializeResult).toBeVisible();
  await expect(materializeResult).toContainText('quality-momentum v2');
  await expect(materializeResult).toContainText('run-playwright-ranking-materialize');
  await expect(materializeResult).toContainText('2026-05-01 to 2026-05-16');
});
