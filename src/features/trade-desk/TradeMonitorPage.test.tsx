import { afterEach, describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';

import { renderWithProviders } from '@/test/utils';
import { TradeMonitorPage } from '@/features/trade-desk/TradeMonitorPage';

describe('TradeMonitorPage', () => {
  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('redirects legacy monitor deep links to the canonical monitor tab', async () => {
    window.history.pushState({}, '', '/trade-monitor?accountId=acct-live');

    renderWithProviders(<TradeMonitorPage />);

    await waitFor(() => {
      expect(window.location.pathname).toBe('/trade-desk');
      expect(window.location.search).toBe('?tab=monitor&accountId=acct-live');
    });
  });
});
