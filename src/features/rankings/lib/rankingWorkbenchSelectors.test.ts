import { describe, expect, it } from 'vitest';
import {
  buildAttachmentSummary,
  buildReadinessItems,
  buildWeightSummaries,
  buildWorkbenchSummaries,
  getMaterializeBlockingReason
} from './rankingWorkbenchSelectors';
import { hydrateEditableRankingDetail } from '../hooks/useRankingDraftEditor';
import type { RankingSchemaDetail } from '@/types/strategy';

function createDraft(overrides?: Partial<RankingSchemaDetail>): RankingSchemaDetail {
  return {
    name: 'quality-momentum',
    description: 'Composite ranking',
    version: 2,
    config: {
      universeConfigName: 'large-cap-quality',
      groups: [
        {
          name: 'quality',
          weight: 2,
          transforms: [],
          factors: [
            {
              name: 'gross-margin',
              table: 'market_data',
              column: 'gross_margin',
              weight: 3,
              direction: 'desc',
              missingValuePolicy: 'exclude',
              transforms: []
            },
            {
              name: 'return-20d',
              table: 'market_data',
              column: 'return_20d',
              weight: 1,
              direction: 'desc',
              missingValuePolicy: 'exclude',
              transforms: []
            }
          ]
        }
      ],
      overallTransforms: []
    },
    ...overrides
  };
}

describe('rankingWorkbenchSelectors', () => {
  it('summarizes strategy attachment state and version drift', () => {
    const summary = buildAttachmentSummary({
      attachedSchemaName: 'quality-momentum',
      attachedSchemaVersion: 1,
      activeSchemaName: 'quality-momentum',
      activeSchemaVersion: 2
    });

    expect(summary.matchesName).toBe(true);
    expect(summary.hasVersionDrift).toBe(true);
    expect(summary.detail).toContain('pinned to v1');
  });

  it('builds readiness items from local draft validation and workspace state', () => {
    const attachmentSummary = buildAttachmentSummary({
      attachedSchemaName: 'quality-momentum',
      attachedSchemaVersion: 2,
      activeSchemaName: 'quality-momentum',
      activeSchemaVersion: 2
    });

    const items = buildReadinessItems({
      draft: createDraft(),
      previewStrategyName: 'mom-spy-res',
      hasUnsavedChanges: false,
      isInspectingRevision: false,
      attachmentSummary
    });

    expect(items.every((item) => item.ready)).toBe(true);
    expect(items.find((item) => item.label === 'Promotion target')?.detail).toContain(
      'quality-momentum v2'
    );
  });

  it('blocks promotion until the strategy attachment and workspace state are trustworthy', () => {
    const attachmentSummary = buildAttachmentSummary({
      attachedSchemaName: 'defensive-value',
      activeSchemaName: 'quality-momentum',
      activeSchemaVersion: 2
    });

    expect(
      getMaterializeBlockingReason({
        previewStrategyName: '',
        strategyDetailLoading: false,
        selectedSchemaName: 'quality-momentum',
        isCreatingNew: false,
        isInspectingRevision: false,
        hasUnsavedChanges: false,
        attachmentSummary
      })
    ).toContain('Select a strategy');

    expect(
      getMaterializeBlockingReason({
        previewStrategyName: 'mom-spy-res',
        strategyDetailLoading: false,
        selectedSchemaName: 'quality-momentum',
        isCreatingNew: false,
        isInspectingRevision: false,
        hasUnsavedChanges: false,
        attachmentSummary
      })
    ).toContain('defensive-value');
  });

  it('derives workbench summaries and effective factor concentration locally', () => {
    const editable = hydrateEditableRankingDetail(createDraft());
    const weightSummaries = buildWeightSummaries(editable.config.groups);
    const strip = buildWorkbenchSummaries({
      stateLabel: 'Saved',
      readyCount: 6,
      readinessTotal: 6,
      universeName: 'large-cap-quality',
      attachmentSummary: buildAttachmentSummary({
        attachedSchemaName: 'quality-momentum',
        attachedSchemaVersion: 2,
        activeSchemaName: 'quality-momentum',
        activeSchemaVersion: 2
      }),
      previewIsStale: false
    });

    expect(weightSummaries[0].effectiveFactors[0]).toMatchObject({
      factorName: 'gross-margin',
      effectiveWeight: 6
    });
    expect(strip.find((item) => item.label === 'State')).toMatchObject({
      value: 'Saved',
      tone: 'success'
    });
  });
});
