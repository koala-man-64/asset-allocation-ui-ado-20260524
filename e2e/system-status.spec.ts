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

/**
 * Assert the 6-tile KPI strip lays out cleanly at the current viewport.
 *
 * Mirrors expectSummaryCardsToFit from account-operations.spec.ts:
 *   - 6 tiles render
 *   - none overflows its own panel (scrollWidth <= clientWidth)
 *   - no two tiles overlap geometrically
 */
async function expectKpiTilesToFit(page: Page) {
  const strip = page.getByTestId('system-status-kpi-strip');
  const tiles = strip.locator(':scope > [data-testid^="kpi-"]');
  await expect(tiles).toHaveCount(6);

  const boxes = await tiles.evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        clientWidth: item.clientWidth,
        left: rect.left,
        right: rect.right,
        scrollWidth: item.scrollWidth,
        text: item.textContent?.trim() ?? '',
        top: rect.top
      };
    })
  );

  for (const box of boxes) {
    expect(
      box.scrollWidth,
      `${box.text} KPI tile should fit inside its container`
    ).toBeLessThanOrEqual(box.clientWidth + 1);
  }

  for (const [index, box] of boxes.entries()) {
    for (const next of boxes.slice(index + 1)) {
      const verticallyOverlaps = box.top < next.bottom && next.top < box.bottom;
      const horizontallyOverlaps = box.left < next.right && next.left < box.right;
      expect(
        verticallyOverlaps && horizontallyOverlaps,
        `${box.text} and ${next.text} KPI tiles should not overlap`
      ).toBe(false);
    }
  }
}

async function expectNoPageHorizontalOverflow(page: Page) {
  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }));

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
}

/**
 * Assert the Jobs Board status ToggleGroup lays out cleanly without
 * any chip overflowing its button or overlapping a neighbour. Mirrors
 * expectScopeControlsToFit from account-operations.spec.ts.
 */
async function expectJobScopeControlsToFit(page: Page) {
  const controls = page.locator('[aria-label="Job status"] [data-slot="toggle-group-item"]');
  await expect(controls).toHaveCount(4);

  const boxes = await controls.evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        clientWidth: item.clientWidth,
        left: rect.left,
        right: rect.right,
        scrollWidth: item.scrollWidth,
        text: item.textContent?.trim() ?? '',
        top: rect.top
      };
    })
  );

  for (const box of boxes) {
    expect(
      box.scrollWidth,
      `${box.text} status filter should fit inside its button`
    ).toBeLessThanOrEqual(box.clientWidth + 1);
  }

  for (const [index, box] of boxes.entries()) {
    for (const next of boxes.slice(index + 1)) {
      const verticallyOverlaps = box.top < next.bottom && next.top < box.bottom;
      const horizontallyOverlaps = box.left < next.right && next.left < box.right;
      expect(
        verticallyOverlaps && horizontallyOverlaps,
        `${box.text} and ${next.text} status filters should not overlap`
      ).toBe(false);
    }
  }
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
  await expect(page.getByTestId('system-status-kpi-strip')).toBeVisible();
  await expectKpiTilesToFit(page);
  await expect(page.getByRole('tab', { name: 'Operational' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await page.getByRole('tab', { name: 'Deployments' }).click();
  await expect(page.getByRole('heading', { name: 'Deployments by Repo' })).toBeVisible();
  await expect(page.getByText('asset-allocation-ui').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Pull Requests' }).click();
  await expect(page.getByRole('heading', { name: 'Open Pull Requests' })).toBeVisible();
  const pullRequestDesktopList = page.getByTestId('pull-request-desktop-list');
  await expect(page.getByText('needs action')).toBeVisible();
  await expect(pullRequestDesktopList.getByText('Target moved')).toBeVisible();
  await expect(pullRequestDesktopList.getByText('Approval needed')).toBeVisible();
  await expect(
    pullRequestDesktopList.getByText('AB#178 Add system status deployment provenance')
  ).toBeVisible();
  await expect(
    pullRequestDesktopList.getByRole('link', { name: 'Open approval for pull request #280' })
  ).toHaveAttribute(
    'href',
    'https://dev.azure.com/example/_git/asset-allocation-ui/pullrequest/280'
  );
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
  await expect(page.getByRole('heading', { name: 'Jobs Board' })).toBeVisible();
  const operationalJobs = page.getByTestId('jobs-board-panel');
  await expect(operationalJobs).toBeVisible();
  await expectJobScopeControlsToFit(page);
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
