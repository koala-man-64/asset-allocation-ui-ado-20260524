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
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        html: node.html,
        failureSummary: node.failureSummary
      }))
    }))
  ).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('desktop smoke covers shell navigation, collapse state, and system-status accessibility', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.context().route('https://portal.azure.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Azure Portal</title>'
    });
  });

  await page.goto('/');

  await expect(page).toHaveURL(/\/system-status$/);
  await expect(page.getByRole('heading', { name: 'Operations Command Deck' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Workflows' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await page.getByRole('tab', { name: 'Deployments' }).click();
  await expect(page.getByRole('heading', { name: 'Deployed Versions' })).toBeVisible();
  await expect(page.getByText('asset-allocation-ui').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Pull Requests' }).click();
  await expect(page.getByRole('heading', { name: 'Open Pull Requests' })).toBeVisible();
  await expect(page.getByText('AB#178 Add system status deployment provenance')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open commit abcdef123456' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open AB#178' })).toHaveAttribute(
    'href',
    'https://dev.azure.com/example/_workitems/edit/178'
  );
  await page.getByRole('tab', { name: 'Workflows' }).click();
  const operationalJobsHeading = 'Operational Workflows and Control Jobs';
  await expect(page.getByRole('heading', { name: operationalJobsHeading })).toBeVisible();
  const operationalJobs = page.getByRole('region', {
    name: operationalJobsHeading
  });
  await expect(operationalJobs.getByText('aca-job-backtest-runner').first()).toBeVisible();
  await expect(operationalJobs.getByText('aca-job-market-bronze')).toHaveCount(0);
  const azureJobLink = operationalJobs.getByRole('link', {
    name: 'Open aca-job-backtest-runner in Azure'
  });
  await expect(azureJobLink).toHaveAttribute(
    'href',
    'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/overview'
  );
  const azurePopupPromise = page.waitForEvent('popup');
  await azureJobLink.click();
  const azurePopup = await azurePopupPromise;
  await expect
    .poll(() => azurePopup.url())
    .toContain(
      'https://portal.azure.com/#resource/subscriptions/sub-id/resourceGroups/rg-name/providers/Microsoft.App/jobs/aca-job-backtest-runner/overview'
    );
  await azurePopup.close();
  await page.getByRole('tab', { name: 'Coverage' }).click();
  await expect(page.getByRole('button', { name: 'Expand market details' })).toBeVisible();

  const collapseButton = page.getByRole('button', { name: 'Collapse navigation' });
  await collapseButton.click();
  await expect(page.getByRole('button', { name: 'Expand navigation' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand navigation' }).click();

  const dataProfilingLink = page.getByRole('link', { name: 'Data Profiling' });
  const routeTransitionIndicator = page.getByTestId('route-transition-indicator');
  await expect(routeTransitionIndicator).toHaveAttribute('data-state', 'idle');
  const routeTransitionActivated = page.waitForFunction(() => {
    const indicator = document.querySelector('[data-testid="route-transition-indicator"]');
    return indicator?.getAttribute('data-state') !== 'idle';
  });

  await dataProfilingLink.focus();
  await page.keyboard.press('Enter');

  await routeTransitionActivated;
  await expect(page).toHaveURL(/\/data-profiling$/);
  await expect(page.getByRole('heading', { name: 'Data Profiling' })).toBeVisible();

  await page.getByRole('link', { name: 'System Status' }).click();
  await expect(page).toHaveURL(/\/system-status$/);

  await expectNoSeriousViolations(page);
});
