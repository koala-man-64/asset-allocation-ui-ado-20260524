import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RankingSchemaDetail } from '@/types/strategy';
import { useRankingDraftEditor } from './useRankingDraftEditor';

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
    },
    ...overrides
  };
}

describe('useRankingDraftEditor', () => {
  it('tracks dirty state and resets it on explicit hydration', () => {
    const { result } = renderHook(() => useRankingDraftEditor(createDraft()));

    expect(result.current.hasUnsavedChanges).toBe(false);

    act(() => {
      result.current.updateDraft((draft) => ({
        ...draft,
        description: 'Changed locally'
      }));
    });

    expect(result.current.hasUnsavedChanges).toBe(true);
    expect(result.current.persistedDraft.description).toBe('Changed locally');

    act(() => {
      result.current.hydrateDraft(
        createDraft({
          description: 'Reloaded from server',
          version: 3
        })
      );
    });

    expect(result.current.hasUnsavedChanges).toBe(false);
    expect(result.current.persistedDraft.description).toBe('Reloaded from server');
    expect(result.current.persistedDraft.version).toBe(3);
  });

  it('keeps group selection stable across duplicate, move, and remove operations', () => {
    const { result } = renderHook(() => useRankingDraftEditor(createDraft()));
    const originalGroupId = result.current.activeGroupId;

    expect(originalGroupId).not.toBeNull();

    act(() => {
      result.current.duplicateGroup(String(originalGroupId));
    });

    const duplicatedGroupId = result.current.activeGroupId;

    expect(result.current.draft.config.groups).toHaveLength(2);
    expect(result.current.activeGroup?.name).toBe('quality-copy');
    expect(duplicatedGroupId).not.toBe(originalGroupId);

    act(() => {
      result.current.moveGroup(String(duplicatedGroupId), 'up');
    });

    expect(result.current.draft.config.groups[0]?.__clientId).toBe(duplicatedGroupId);
    expect(result.current.activeGroupId).toBe(duplicatedGroupId);

    act(() => {
      result.current.removeGroup(String(duplicatedGroupId));
    });

    expect(result.current.draft.config.groups).toHaveLength(1);
    expect(result.current.activeGroup?.name).toBe('quality');
  });

  it('keeps factor selection stable across duplicate, move, and remove operations', () => {
    const { result } = renderHook(() => useRankingDraftEditor(createDraft()));
    const groupId = result.current.activeGroupId;
    const factorId = result.current.activeFactorId;

    expect(groupId).not.toBeNull();
    expect(factorId).not.toBeNull();

    act(() => {
      result.current.duplicateFactor(String(groupId), String(factorId));
    });

    const duplicatedFactorId = result.current.activeFactorId;

    expect(result.current.activeFactor?.name).toBe('gross-margin-copy');
    expect(result.current.activeGroup?.factors).toHaveLength(2);

    act(() => {
      result.current.moveFactor(String(groupId), String(duplicatedFactorId), 'up');
    });

    expect(result.current.activeGroup?.factors[0]?.__clientId).toBe(duplicatedFactorId);
    expect(result.current.activeFactorId).toBe(duplicatedFactorId);

    act(() => {
      result.current.removeFactor(String(groupId), String(duplicatedFactorId));
    });

    expect(result.current.activeGroup?.factors).toHaveLength(1);
    expect(result.current.activeFactor?.name).toBe('gross-margin');
  });
});
