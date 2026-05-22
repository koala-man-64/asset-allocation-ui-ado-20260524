import { Navigate, useSearchParams } from 'react-router-dom';

import { buildTradeMonitorPath } from '@/features/trade-desk/tradeDeskUtils';

export function TradeMonitorPage() {
  const [searchParams] = useSearchParams();
  const accountId = searchParams.get('accountId');

  return <Navigate to={buildTradeMonitorPath(accountId)} replace />;
}
