import { useMemo, useReducer } from 'react';
import type {
  RankingCatalogResponse,
  RankingFactor,
  RankingGroup,
  RankingSchemaDetail,
  RankingTransform
} from '@/types/strategy';
import {
  buildEmptyFactor,
  buildEmptyGroup,
  cloneFactor,
  cloneGroup,
  moveItem,
  serializeSchemaDetail
} from '../components/rankingEditorUtils';

export const RANKING_EDITOR_CLIENT_ID_KEY = '__clientId';

export interface EditableRankingTransform extends RankingTransform {
  __clientId: string;
}

export interface EditableRankingFactor extends Omit<RankingFactor, 'transforms'> {
  __clientId: string;
  transforms: EditableRankingTransform[];
}

export interface EditableRankingGroup extends Omit<RankingGroup, 'factors' | 'transforms'> {
  __clientId: string;
  factors: EditableRankingFactor[];
  transforms: EditableRankingTransform[];
}

export interface EditableRankingSchemaConfig extends Omit<
  RankingSchemaDetail['config'],
  'groups' | 'overallTransforms'
> {
  groups: EditableRankingGroup[];
  overallTransforms: EditableRankingTransform[];
}

export interface EditableRankingSchemaDetail extends Omit<RankingSchemaDetail, 'config'> {
  config: EditableRankingSchemaConfig;
}

interface DraftEditorState {
  draft: EditableRankingSchemaDetail;
  baselineSnapshot: string;
  activeGroupId: string | null;
  activeFactorId: string | null;
}

type DraftEditorAction =
  | { type: 'hydrate'; draft: RankingSchemaDetail }
  | {
      type: 'update';
      updater: (draft: EditableRankingSchemaDetail) => EditableRankingSchemaDetail;
      preferredGroupId?: string | null;
      preferredFactorId?: string | null;
    }
  | { type: 'selectGroup'; groupId: string | null }
  | { type: 'selectFactor'; factorId: string | null };

let clientIdCounter = 0;

function nextClientId(prefix: string): string {
  clientIdCounter += 1;
  return `${prefix}-${clientIdCounter}`;
}

export function getRankingEditorClientId(value: unknown): string | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const clientId = (value as { __clientId?: unknown }).__clientId;
  return typeof clientId === 'string' && clientId.length > 0 ? clientId : null;
}

function ensureEditableTransform(transform: RankingTransform): EditableRankingTransform {
  return {
    ...transform,
    __clientId: getRankingEditorClientId(transform) ?? nextClientId('transform')
  };
}

function ensureEditableFactor(factor: RankingFactor): EditableRankingFactor {
  return {
    ...factor,
    __clientId: getRankingEditorClientId(factor) ?? nextClientId('factor'),
    transforms: factor.transforms.map(ensureEditableTransform)
  };
}

function ensureEditableGroup(group: RankingGroup): EditableRankingGroup {
  return {
    ...group,
    __clientId: getRankingEditorClientId(group) ?? nextClientId('group'),
    transforms: group.transforms.map(ensureEditableTransform),
    factors: group.factors.map(ensureEditableFactor)
  };
}

function stripEditableTransform(transform: EditableRankingTransform): RankingTransform {
  return {
    type: transform.type,
    params: { ...transform.params }
  };
}

function stripEditableFactor(factor: EditableRankingFactor): RankingFactor {
  return {
    name: factor.name,
    table: factor.table,
    column: factor.column,
    weight: factor.weight,
    direction: factor.direction,
    missingValuePolicy: factor.missingValuePolicy,
    transforms: factor.transforms.map(stripEditableTransform)
  };
}

function stripEditableGroup(group: EditableRankingGroup): RankingGroup {
  return {
    name: group.name,
    weight: group.weight,
    transforms: group.transforms.map(stripEditableTransform),
    factors: group.factors.map(stripEditableFactor)
  };
}

export function hydrateEditableRankingDetail(
  detail: RankingSchemaDetail
): EditableRankingSchemaDetail {
  return {
    ...detail,
    config: {
      ...detail.config,
      groups: detail.config.groups.map(ensureEditableGroup),
      overallTransforms: detail.config.overallTransforms.map(ensureEditableTransform)
    }
  };
}

export function stripEditableRankingDetail(
  detail: EditableRankingSchemaDetail
): RankingSchemaDetail {
  return {
    name: detail.name,
    description: detail.description,
    version: detail.version,
    status: detail.status,
    intendedUse: detail.intendedUse,
    thesis: detail.thesis,
    whatToMonitor: detail.whatToMonitor,
    archived: detail.archived,
    usageCount: detail.usageCount,
    updatedAt: detail.updatedAt,
    legacyRegimeGate: detail.legacyRegimeGate,
    config: {
      groups: detail.config.groups.map(stripEditableGroup),
      overallTransforms: detail.config.overallTransforms.map(stripEditableTransform)
    }
  };
}

function createBaselineSnapshot(draft: EditableRankingSchemaDetail): string {
  return serializeSchemaDetail(stripEditableRankingDetail(draft));
}

function deriveSelection(
  draft: EditableRankingSchemaDetail,
  preferredGroupId: string | null,
  preferredFactorId: string | null
) {
  const groups = draft.config.groups;
  const activeGroup =
    groups.find((group) => group.__clientId === preferredGroupId) ?? groups[0] ?? null;
  const factors = activeGroup?.factors ?? [];
  const activeFactor =
    factors.find((factor) => factor.__clientId === preferredFactorId) ?? factors[0] ?? null;

  return {
    activeGroupId: activeGroup?.__clientId ?? null,
    activeFactorId: activeFactor?.__clientId ?? null
  };
}

function createStateFromDraft(detail: RankingSchemaDetail): DraftEditorState {
  const editableDraft = hydrateEditableRankingDetail(detail);
  const selection = deriveSelection(editableDraft, null, null);

  return {
    draft: editableDraft,
    baselineSnapshot: createBaselineSnapshot(editableDraft),
    activeGroupId: selection.activeGroupId,
    activeFactorId: selection.activeFactorId
  };
}

function draftEditorReducer(state: DraftEditorState, action: DraftEditorAction): DraftEditorState {
  switch (action.type) {
    case 'hydrate':
      return createStateFromDraft(action.draft);
    case 'update': {
      const nextDraft = action.updater(state.draft);
      const selection = deriveSelection(
        nextDraft,
        action.preferredGroupId ?? state.activeGroupId,
        action.preferredFactorId ?? state.activeFactorId
      );
      return {
        ...state,
        draft: nextDraft,
        activeGroupId: selection.activeGroupId,
        activeFactorId: selection.activeFactorId
      };
    }
    case 'selectGroup': {
      const selection = deriveSelection(state.draft, action.groupId, null);
      return {
        ...state,
        activeGroupId: selection.activeGroupId,
        activeFactorId: selection.activeFactorId
      };
    }
    case 'selectFactor': {
      const activeGroup =
        state.draft.config.groups.find((group) => group.__clientId === state.activeGroupId) ?? null;
      const activeFactor =
        activeGroup?.factors.find((factor) => factor.__clientId === action.factorId) ?? null;
      return {
        ...state,
        activeFactorId: activeFactor?.__clientId ?? activeGroup?.factors[0]?.__clientId ?? null
      };
    }
    default:
      return state;
  }
}

export interface RankingDraftEditorApi {
  draft: EditableRankingSchemaDetail;
  persistedDraft: RankingSchemaDetail;
  baselineSnapshot: string;
  hasUnsavedChanges: boolean;
  activeGroup: EditableRankingGroup | null;
  activeGroupIndex: number;
  activeGroupId: string | null;
  activeFactor: EditableRankingFactor | null;
  activeFactorIndex: number;
  activeFactorId: string | null;
  hydrateDraft: (detail: RankingSchemaDetail) => void;
  updateDraft: (
    updater: (draft: EditableRankingSchemaDetail) => EditableRankingSchemaDetail,
    options?: {
      preferredGroupId?: string | null;
      preferredFactorId?: string | null;
    }
  ) => void;
  selectGroup: (groupId: string | null) => void;
  selectFactor: (factorId: string | null) => void;
  replaceGroup: (groupId: string, nextGroup: RankingGroup) => void;
  replaceFactor: (groupId: string, factorId: string, nextFactor: RankingFactor) => void;
  addGroup: (rankingCatalog?: RankingCatalogResponse | null) => void;
  duplicateGroup: (groupId: string) => void;
  moveGroup: (groupId: string, direction: 'up' | 'down') => void;
  removeGroup: (groupId: string) => void;
  addFactor: (groupId: string, rankingCatalog?: RankingCatalogResponse | null) => void;
  duplicateFactor: (groupId: string, factorId: string) => void;
  moveFactor: (groupId: string, factorId: string, direction: 'up' | 'down') => void;
  removeFactor: (groupId: string, factorId: string) => void;
}

export function useRankingDraftEditor(initialDraft: RankingSchemaDetail): RankingDraftEditorApi {
  const [state, dispatch] = useReducer(draftEditorReducer, initialDraft, createStateFromDraft);

  const persistedDraft = useMemo(() => stripEditableRankingDetail(state.draft), [state.draft]);
  const hasUnsavedChanges = serializeSchemaDetail(persistedDraft) !== state.baselineSnapshot;

  const activeGroupIndex = useMemo(
    () => state.draft.config.groups.findIndex((group) => group.__clientId === state.activeGroupId),
    [state.activeGroupId, state.draft.config.groups]
  );
  const activeGroup = activeGroupIndex >= 0 ? state.draft.config.groups[activeGroupIndex] : null;
  const activeFactorIndex = useMemo(
    () =>
      activeGroup?.factors.findIndex((factor) => factor.__clientId === state.activeFactorId) ?? -1,
    [activeGroup, state.activeFactorId]
  );
  const activeFactor =
    activeFactorIndex >= 0 ? (activeGroup?.factors[activeFactorIndex] ?? null) : null;

  const updateDraft = (
    updater: (draft: EditableRankingSchemaDetail) => EditableRankingSchemaDetail,
    options?: {
      preferredGroupId?: string | null;
      preferredFactorId?: string | null;
    }
  ) =>
    dispatch({
      type: 'update',
      updater,
      preferredGroupId: options?.preferredGroupId,
      preferredFactorId: options?.preferredFactorId
    });

  return {
    draft: state.draft,
    persistedDraft,
    baselineSnapshot: state.baselineSnapshot,
    hasUnsavedChanges,
    activeGroup,
    activeGroupIndex,
    activeGroupId: state.activeGroupId,
    activeFactor,
    activeFactorIndex,
    activeFactorId: state.activeFactorId,
    hydrateDraft: (detail) => dispatch({ type: 'hydrate', draft: detail }),
    updateDraft,
    selectGroup: (groupId) => dispatch({ type: 'selectGroup', groupId }),
    selectFactor: (factorId) => dispatch({ type: 'selectFactor', factorId }),
    replaceGroup: (groupId, nextGroup) => {
      updateDraft((draft) => ({
        ...draft,
        config: {
          ...draft.config,
          groups: draft.config.groups.map((group) =>
            group.__clientId === groupId ? ensureEditableGroup(nextGroup) : group
          )
        }
      }));
    },
    replaceFactor: (groupId, factorId, nextFactor) => {
      updateDraft((draft) => ({
        ...draft,
        config: {
          ...draft.config,
          groups: draft.config.groups.map((group) =>
            group.__clientId !== groupId
              ? group
              : {
                  ...group,
                  factors: group.factors.map((factor) =>
                    factor.__clientId === factorId ? ensureEditableFactor(nextFactor) : factor
                  )
                }
          )
        }
      }));
    },
    addGroup: (rankingCatalog) => {
      const nextGroup = ensureEditableGroup(
        buildEmptyGroup(state.draft.config.groups.length, rankingCatalog)
      );
      updateDraft(
        (draft) => ({
          ...draft,
          config: {
            ...draft.config,
            groups: [...draft.config.groups, nextGroup]
          }
        }),
        {
          preferredGroupId: nextGroup.__clientId,
          preferredFactorId: nextGroup.factors[0]?.__clientId ?? null
        }
      );
    },
    duplicateGroup: (groupId) => {
      const targetGroup = state.draft.config.groups.find((group) => group.__clientId === groupId);
      if (!targetGroup) return;

      const duplicatedGroup = ensureEditableGroup(cloneGroup(stripEditableGroup(targetGroup)));
      updateDraft(
        (draft) => {
          const groupIndex = draft.config.groups.findIndex((group) => group.__clientId === groupId);
          if (groupIndex < 0) {
            return draft;
          }
          const nextGroups = draft.config.groups.slice();
          nextGroups.splice(groupIndex + 1, 0, duplicatedGroup);
          return {
            ...draft,
            config: {
              ...draft.config,
              groups: nextGroups
            }
          };
        },
        {
          preferredGroupId: duplicatedGroup.__clientId,
          preferredFactorId: duplicatedGroup.factors[0]?.__clientId ?? null
        }
      );
    },
    moveGroup: (groupId, direction) => {
      updateDraft((draft) => {
        const groupIndex = draft.config.groups.findIndex((group) => group.__clientId === groupId);
        if (groupIndex < 0) {
          return draft;
        }
        const nextIndex = direction === 'up' ? groupIndex - 1 : groupIndex + 1;
        return {
          ...draft,
          config: {
            ...draft.config,
            groups: moveItem(draft.config.groups, groupIndex, nextIndex)
          }
        };
      });
    },
    removeGroup: (groupId) => {
      updateDraft((draft) => ({
        ...draft,
        config: {
          ...draft.config,
          groups: draft.config.groups.filter((group) => group.__clientId !== groupId)
        }
      }));
    },
    addFactor: (groupId, rankingCatalog) => {
      const targetGroup = state.draft.config.groups.find((group) => group.__clientId === groupId);
      if (!targetGroup) return;

      const nextFactor = ensureEditableFactor(
        buildEmptyFactor(targetGroup.name || 'group', rankingCatalog)
      );
      updateDraft(
        (draft) => ({
          ...draft,
          config: {
            ...draft.config,
            groups: draft.config.groups.map((group) =>
              group.__clientId !== groupId
                ? group
                : {
                    ...group,
                    factors: [...group.factors, nextFactor]
                  }
            )
          }
        }),
        {
          preferredGroupId: groupId,
          preferredFactorId: nextFactor.__clientId
        }
      );
    },
    duplicateFactor: (groupId, factorId) => {
      const targetGroup = state.draft.config.groups.find((group) => group.__clientId === groupId);
      const targetFactor = targetGroup?.factors.find((factor) => factor.__clientId === factorId);
      if (!targetGroup || !targetFactor) return;

      const duplicatedFactor = ensureEditableFactor(cloneFactor(stripEditableFactor(targetFactor)));
      updateDraft(
        (draft) => ({
          ...draft,
          config: {
            ...draft.config,
            groups: draft.config.groups.map((group) => {
              if (group.__clientId !== groupId) {
                return group;
              }
              const factorIndex = group.factors.findIndex(
                (factor) => factor.__clientId === factorId
              );
              if (factorIndex < 0) {
                return group;
              }
              const nextFactors = group.factors.slice();
              nextFactors.splice(factorIndex + 1, 0, duplicatedFactor);
              return {
                ...group,
                factors: nextFactors
              };
            })
          }
        }),
        {
          preferredGroupId: groupId,
          preferredFactorId: duplicatedFactor.__clientId
        }
      );
    },
    moveFactor: (groupId, factorId, direction) => {
      updateDraft((draft) => ({
        ...draft,
        config: {
          ...draft.config,
          groups: draft.config.groups.map((group) => {
            if (group.__clientId !== groupId) {
              return group;
            }
            const factorIndex = group.factors.findIndex((factor) => factor.__clientId === factorId);
            if (factorIndex < 0) {
              return group;
            }
            const nextIndex = direction === 'up' ? factorIndex - 1 : factorIndex + 1;
            return {
              ...group,
              factors: moveItem(group.factors, factorIndex, nextIndex)
            };
          })
        }
      }));
    },
    removeFactor: (groupId, factorId) => {
      updateDraft((draft) => ({
        ...draft,
        config: {
          ...draft.config,
          groups: draft.config.groups.map((group) =>
            group.__clientId !== groupId
              ? group
              : {
                  ...group,
                  factors: group.factors.filter((factor) => factor.__clientId !== factorId)
                }
          )
        }
      }));
    }
  };
}
