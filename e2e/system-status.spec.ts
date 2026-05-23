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

async function expectNoPageHorizontalOverflow(page: Page) {
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
}

test.beforeEach(async ({ page }) => {
  await registerUiApiMocks(page);
});

test('@smoke desktop smoke covers shell navigation, collapse state, and system-status accessibility', async ({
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
  await expect(page.getByRole('tab', { name: 'Operational' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await page.getByRole('tab', { name: 'Deployments' }).click();
  await expect(page.getByRole('heading', { name: 'Deployments' })).toBeVisible();
  await expect(page.getByText('asset-allocation-ui').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Pipelines' }).click();
  await expect(page.getByRole('heading', { name: 'Pipelines' })).toBeVisible();
  const pipelineDesktopList = page.getByTestId('pipeline-sync-desktop-list');
  await expect(pipelineDesktopList.getByText('asset-allocation-ui-deploy')).toBeVisible();
  await expect(pipelineDesktopList.getByText('Approval waiting')).toBeVisible();
  await expect(
    pipelineDesktopList.getByRole('button', { name: 'Approve check for asset-allocation-ui-deploy' })
  ).toBeVisible();
  await expect(
    pipelineDesktopList.getByRole('button', {
      name: 'Retry stage Deploy prod for asset-allocation-ui-deploy'
    })
  ).toBeVisible();
  await expect(
    pipelineDesktopList.getByRole('button', {
      name: 'Cancel run 1961 for asset-allocation-control-plane-ci'
    })
  ).toBeVisible();
  await expect(
    pipelineDesktopList.getByRole('link', { name: 'Open asset-allocation-ui-deploy in Azure Pipelines' })
  ).toHaveAttribute('href', 'https://dev.azure.com/example/_build?definitionId=44');
  await pipelineDesktopList
    .getByRole('button', { name: 'Show evidence for asset-allocation-ui-deploy' })
    .click();
  await expect(pipelineDesktopList.getByText('Failed Stages', { exact: true })).toBeVisible();
  await expect(pipelineDesktopList.getByText('Pending Approvals', { exact: true })).toBeVisible();
  await expectNoPageHorizontalOverflow(page);
  await page.getByRole('tab', { name: 'Pull Requests' }).click();
  await expect(page.getByRole('heading', { name: 'Open Pull Requests' })).toBeVisible();
  const pullRequestsPanel = page
    .getByRole('tabpanel')
    .filter({ has: page.getByRole('heading', { name: 'Open Pull Requests' }) });
  const pullRequestDesktopList = page.getByTestId('pull-request-desktop-list');
  await expect(pullRequestsPanel.getByText('needs action')).toBeVisible();
  await expect(pullRequestDesktopList.getByText('Target moved')).toBeVisible();
  await expect(pullRequestDesktopList.getByText('Pipeline approval')).toBeVisible();
  await expect(
    pullRequestDesktopList.getByText('AB#178 Add system status deployment provenance')
  ).toBeVisible();
  await expect(
    pullRequestDesktopList.getByRole('button', { name: 'Approve pull request #280' })
  ).toBeVisible();
  await expect(
    pullRequestDesktopList.getByRole('button', { name: 'Approve pipeline gate for pull request #280' })
  ).toBeVisible();
  await expect(
    pullRequestDesktopList.getByRole('link', { name: 'Open pull request #280 in Azure Repos' })
  ).toHaveAttribute(
    'href',
    'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280'
  );
  await expect(
    pullRequestDesktopList.getByRole('button', { name: 'Requeue failed job for pull request #282' })
  ).toBeVisible();
  await expect(
    pullRequestDesktopList.getByRole('link', { name: 'Open commit abcdef123456' })
  ).toHaveCount(0);
  await expect(pullRequestDesktopList.getByRole('link', { name: 'Open AB#178' })).toHaveAttribute(
    'href',
    'https://dev.azure.com/example/_workitems/edit/178'
  );
  await pullRequestDesktopList
    .getByRole('button', { name: 'Show evidence for pull request #280' })
    .click();
  await expect(
    pullRequestDesktopList.getByRole('link', { name: 'Open commit abcdef123456' })
  ).toBeVisible();
  await expectNoPageHorizontalOverflow(page);
  await page.getByRole('tab', { name: 'Operational' }).click();
  const operationalJobsHeading = 'Operational Workflows and Control Jobs';
  await expect(page.getByRole('heading', { name: operationalJobsHeading })).toBeVisible();
  const operationalJobs = page.getByRole('region', {
    name: operationalJobsHeading
  });
  await expect(
    operationalJobs.getByRole('button', { name: 'Refresh operational jobs' })
  ).toBeVisible();
  await expect(operationalJobs.getByText('Operational Jobs', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByText('Visible Jobs', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByText('Running Now', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByText('Completed OK', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByText('Need Attention', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByText('No Recent Run', { exact: true })).toHaveCount(0);
  await expect(operationalJobs.getByRole('button', { name: /Refresh Ops/i })).toHaveCount(0);
  await expect(operationalJobs.getByRole('button', { name: /^All\b/i })).toHaveCount(0);
  await expect(operationalJobs.getByText('aca-job-backtest-runner').first()).toBeVisible();
  await expect(operationalJobs.getByText('failed-job-recovery-job').first()).toBeVisible();
  const symbolCleanupRow = operationalJobs.getByRole('row', { name: /symbol-cleanup-job/i });
  await expect(symbolCleanupRow).toContainText(/SUCCESS/i);
  await expect(symbolCleanupRow).not.toContainText('NO RUN');
  const intradayCurrencyRow = operationalJobs.getByRole('row', {
    name: /intraday-currency-refresh-job/i
  });
  await expect(intradayCurrencyRow).toContainText(/SUCCESS/i);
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
  const switchboardHeading = page.getByRole('heading', { name: 'Container App Switchboard' });
  await expect(switchboardHeading).toBeVisible();
  const switchboard = page.getByRole('region').filter({ has: switchboardHeading });
  await expect(switchboard.getByText('1 apps tracked')).toBeVisible();
  await expect(switchboard.getByText('ui-api', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Logs' }).click();
  await page.getByRole('combobox', { name: /monitored job/i }).click();
  await expect(page.getByRole('option', { name: /failed-job-recovery-job/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Coverage' }).click();
  await expect(page.getByRole('button', { name: 'Expand market details' })).toBeVisible();

  const collapseButton = page.getByRole('button', { name: 'Collapse navigation' });
  await collapseButton.click();
  await expect(page.getByRole('button', { name: 'Expand navigation' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand navigation' }).click();

  const dataExplorerLink = page.getByRole('link', { name: 'Data Explorer' });
  const routeTransitionIndicator = page.getByTestId('route-transition-indicator');
  await expect(routeTransitionIndicator).toHaveAttribute('data-state', 'idle');
  const routeTransitionActivated = page.waitForFunction(() => {
    const indicator = document.querySelector('[data-testid="route-transition-indicator"]');
    return indicator?.getAttribute('data-state') !== 'idle';
  });

  await dataExplorerLink.focus();
  await page.keyboard.press('Enter');

  await routeTransitionActivated;
  await expect(page).toHaveURL(/\/data-explorer$/);
  await expect(page.getByRole('heading', { name: 'Data Explorer' })).toBeVisible();

  await page.getByRole('link', { name: 'System Status' }).click();
  await expect(page).toHaveURL(/\/system-status$/);

  await expectNoSeriousViolations(page);
});

test('deployments tab shows the five-repo flow and selected inspector', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/system-status');

  await page.getByRole('tab', { name: 'Deployments' }).click();
  await expect(page.getByRole('heading', { name: 'Deployments' })).toBeVisible();

  const rail = page.getByTestId('deployment-repo-rail');
  await expect(
    rail.getByRole('button', { name: /Show asset-allocation-contracts deployment evidence/ })
  ).toContainText('No live resource reported');
  await expect(
    rail.getByRole('button', { name: /Show asset-allocation-runtime-common deployment evidence/ })
  ).toContainText('No live resource reported');
  await expect(
    rail.getByRole('button', { name: /Show asset-allocation-control-plane deployment evidence/ })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('deployment-attention-strip')).toContainText('control-plane: Stale');

  const controlPlaneInspector = page.getByRole('region', {
    name: 'asset-allocation-control-plane deployment evidence'
  });
  await expect(controlPlaneInspector).toContainText(
    'asset-allocation-control-plane-prod-with-long-resource-name'
  );

  await rail
    .getByRole('button', { name: /Show asset-allocation-ui deployment evidence/ })
    .click();
  await expect(
    page.getByRole('region', { name: 'asset-allocation-ui deployment evidence' })
  ).toContainText('asset-allocation-ui');

  await expectNoPageHorizontalOverflow(page);
  await expectNoSeriousViolations(page);
});

test('deployments tab stays compact on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/system-status');

  await page.getByRole('tab', { name: 'Deployments' }).click();
  await expect(page.getByRole('heading', { name: 'Deployments' })).toBeVisible();

  const rail = page.getByTestId('deployment-repo-rail');
  await expect(
    rail.getByRole('button', { name: /Show asset-allocation-contracts deployment evidence/ })
  ).toBeVisible();
  await rail.getByRole('button', { name: /Show asset-allocation-jobs deployment evidence/ }).click();
  await expect(
    page.getByRole('region', { name: 'asset-allocation-jobs deployment evidence' })
  ).toContainText('aca-job-backtest-runner');

  await expectNoPageHorizontalOverflow(page);
  await expectNoSeriousViolations(page);
});

test('pipelines tab stays compact on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/system-status');

  await page.getByRole('tab', { name: 'Pipelines' }).click();
  await expect(page.getByRole('heading', { name: 'Pipelines' })).toBeVisible();
  const pipelineMobileList = page.getByTestId('pipeline-sync-mobile-list');
  await expect(pipelineMobileList.getByText('asset-allocation-ui-deploy')).toBeVisible();
  await expect(pipelineMobileList.getByText('main / abcdef123456')).toBeVisible();
  await expect(
    pipelineMobileList.getByRole('button', { name: 'Approve check for asset-allocation-ui-deploy' })
  ).toBeVisible();

  const evidenceButton = pipelineMobileList.getByRole('button', {
    name: /evidence for asset-allocation-ui-deploy/
  });
  await expect(evidenceButton).toHaveAttribute('aria-expanded', 'false');
  await evidenceButton.click();
  await expect(evidenceButton).toHaveAttribute('aria-expanded', 'true');
  await expect(
    pipelineMobileList.getByRole('link', { name: 'Open failed stage Deploy prod for asset-allocation-ui-deploy' })
  ).toBeVisible();
  await expectNoPageHorizontalOverflow(page);
  await expectNoSeriousViolations(page);
});

test('pull request sync panel stays compact on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/system-status');

  await page.getByRole('tab', { name: 'Pull Requests' }).click();
  await expect(page.getByRole('heading', { name: 'Open Pull Requests' })).toBeVisible();
  const pullRequestMobileList = page.getByTestId('pull-request-mobile-list');
  await expect(
    pullRequestMobileList.getByText('AB#178 Add system status deployment provenance')
  ).toBeVisible();
  await expect(
    pullRequestMobileList.getByText('codex/deployment-provenance -> main')
  ).toBeVisible();
  await expect(
    pullRequestMobileList.getByRole('button', { name: 'Approve pipeline gate for pull request #280' })
  ).toBeVisible();

  const evidenceButton = pullRequestMobileList.getByRole('button', {
    name: /evidence for pull request #280/
  });
  await expect(evidenceButton).toHaveAttribute('aria-expanded', 'false');
  await evidenceButton.click();
  await expect(evidenceButton).toHaveAttribute('aria-expanded', 'true');
  await expect(
    pullRequestMobileList.getByRole('link', { name: 'Open commit abcdef123456' })
  ).toBeVisible();
  await expectNoPageHorizontalOverflow(page);
});
