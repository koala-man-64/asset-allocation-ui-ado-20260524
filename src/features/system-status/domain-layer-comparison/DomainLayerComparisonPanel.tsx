/**
 * Thin wrapper re-export for AB#784 Story D Step 1.
 *
 * The implementation lives in {@link MedallionCoveragePanelShell}; the row /
 * cell renderer in {@link MedallionCoverageRow}; pure helpers in
 * {@link ./lib/medallionCoverageAdapter}. This file is kept so existing import
 * sites (`SystemStatusPage`, `DomainLayerComparisonPanel.test.tsx`, etc.) keep
 * working unchanged.
 *
 * Step 2 (follow-up) will strip the cell action dropdowns, add the Coverage %
 * column, and apply mcm-panel chrome — those changes intentionally land in a
 * separate PR.
 */
import {
  MedallionCoveragePanelShell,
  type MedallionCoveragePanelShellProps
} from './MedallionCoveragePanelShell';

export type DomainLayerComparisonPanelProps = MedallionCoveragePanelShellProps;

export function DomainLayerComparisonPanel(props: DomainLayerComparisonPanelProps) {
  return <MedallionCoveragePanelShell {...props} />;
}
