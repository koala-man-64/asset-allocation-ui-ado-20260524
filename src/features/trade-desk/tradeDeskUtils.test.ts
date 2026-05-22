import { describe, expect, it } from 'vitest';

import { buildTradeDeskPath, buildTradeMonitorPath } from './tradeDeskUtils';

describe('tradeDeskUtils trade workspace paths', () => {
  it('builds canonical execution and monitor deep links', () => {
    expect(buildTradeDeskPath()).toBe('/trade-desk');
    expect(buildTradeDeskPath('acct paper')).toBe('/trade-desk?accountId=acct%20paper');
    expect(buildTradeMonitorPath()).toBe('/trade-desk?tab=monitor');
    expect(buildTradeMonitorPath('acct live')).toBe(
      '/trade-desk?tab=monitor&accountId=acct%20live'
    );
  });
});
