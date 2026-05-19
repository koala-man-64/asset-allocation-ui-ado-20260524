import { RankingWorkbenchPage } from './RankingWorkbenchPage';
import type { RegimeSnapshot } from '@/types/regime';
import type { RegimeGateSnapshotState } from '@/features/configurations/lib/regimeGate';

interface RankingConfigPageProps {
  embedded?: boolean;
  currentRegimeSnapshot?: RegimeSnapshot | null;
  regimeSnapshotState?: RegimeGateSnapshotState;
}

export function RankingConfigPage({
  embedded = false,
  currentRegimeSnapshot,
  regimeSnapshotState = 'checking'
}: RankingConfigPageProps = {}) {
  return (
    <RankingWorkbenchPage
      embedded={embedded}
      currentRegimeSnapshot={currentRegimeSnapshot}
      regimeSnapshotState={regimeSnapshotState}
    />
  );
}
