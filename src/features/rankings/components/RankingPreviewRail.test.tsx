import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RankingPreviewRail } from './RankingPreviewRail';
import type { RankingSchemaDetail } from '@/types/strategy';

const draft: RankingSchemaDetail = {
  name: 'quality-momentum',
  description: 'Composite ranking',
  version: 2,
  config: {
    universeConfigName: 'large-cap-quality',
    groups: [
      {
        name: 'quality',
        weight: 1,
        transforms: [],
        factors: [
          {
            name: 'gross-margin',
            table: 'market_data',
            column: 'gross_margin',
            weight: 1,
            direction: 'desc',
            missingValuePolicy: 'exclude',
            transforms: []
          }
        ]
      }
    ],
    overallTransforms: []
  }
};

describe('RankingPreviewRail', () => {
  it('renders the promote blocking reason and disables materialization controls when provided', () => {
    render(
      <RankingPreviewRail
        draft={draft}
        schemaLabel="quality-momentum"
        strategies={[{ name: 'mom-spy-res', type: 'configured', updated_at: '2026-03-08' }]}
        previewStrategyName="mom-spy-res"
        previewDate="2026-03-08"
        materializeStartDate=""
        materializeEndDate=""
        isPersistedSelection
        isInspectingRevision={false}
        validationIssues={[]}
        onPreviewStrategyNameChange={vi.fn()}
        onPreviewDateChange={vi.fn()}
        onMaterializeStartDateChange={vi.fn()}
        onMaterializeEndDateChange={vi.fn()}
        onSave={vi.fn()}
        saveDisabled={false}
        savePending={false}
        onPreview={vi.fn()}
        previewDisabled={false}
        previewPending={false}
        onMaterialize={vi.fn()}
        materializeDisabled
        materializePending={false}
        previewIsStale={false}
        readinessItems={[
          { label: 'Schema name', detail: 'ready', ready: true },
          { label: 'Promotion target', detail: 'blocked', ready: false }
        ]}
        attachedSchemaName="defensive-value"
        attachedSchemaVersion={5}
        strategyDetailLoading={false}
        materializeBlockingReason="The selected strategy is attached to defensive-value, not the active workspace."
        hasUnsavedChanges={false}
      />
    );

    expect(screen.getByText('Promote blocked')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The selected strategy is attached to defensive-value, not the active workspace.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Materialize Attached Schema/i })).toBeDisabled();
    expect(screen.getByText('defensive-value v5')).toBeInTheDocument();
  });
});
