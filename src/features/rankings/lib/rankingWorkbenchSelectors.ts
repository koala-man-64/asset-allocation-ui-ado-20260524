import type {
  RankingMaterializationSummary,
  RankingPreviewResponse,
  RankingSchemaDetail
} from '@/types/strategy';
import type { EditableRankingGroup } from '../hooks/useRankingDraftEditor';
import { validateRankingDraft } from '../components/rankingEditorUtils';

export interface RankingWorkbenchReadinessItem {
  label: string;
  detail: string;
  ready: boolean;
}

export interface RankingAttachmentSummary {
  name: string | null;
  version: number | null;
  label: string;
  matchesName: boolean;
  hasVersionDrift: boolean;
  detail: string;
}

export interface RankingWeightSummary {
  groupName: string;
  groupWeight: number;
  groupSharePercent: number;
  factorCount: number;
  effectiveFactors: Array<{
    factorName: string;
    effectiveWeight: number;
    contributionPercent: number;
  }>;
}

export interface RankingWorkbenchSummary {
  label: string;
  value: string;
  detail: string;
  tone?: 'default' | 'warning' | 'success';
}

export function buildAttachmentSummary(args: {
  attachedSchemaName?: string | null;
  attachedSchemaVersion?: number | null;
  activeSchemaName?: string | null;
  activeSchemaVersion?: number | null;
}): RankingAttachmentSummary {
  const {
    attachedSchemaName = null,
    attachedSchemaVersion = null,
    activeSchemaName = null,
    activeSchemaVersion = null
  } = args;

  if (!attachedSchemaName) {
    return {
      name: null,
      version: null,
      label: 'No strategy attachment',
      matchesName: false,
      hasVersionDrift: false,
      detail: 'Attach this schema to a strategy before promoting a materialization run.'
    };
  }

  const matchesName = Boolean(activeSchemaName && attachedSchemaName === activeSchemaName);
  const hasVersionDrift =
    matchesName &&
    attachedSchemaVersion !== null &&
    activeSchemaVersion !== null &&
    attachedSchemaVersion !== activeSchemaVersion;
  const versionLabel = attachedSchemaVersion ? ` v${attachedSchemaVersion}` : '';

  return {
    name: attachedSchemaName,
    version: attachedSchemaVersion,
    label: `${attachedSchemaName}${versionLabel}`,
    matchesName,
    hasVersionDrift,
    detail: !matchesName
      ? `The selected strategy is attached to ${attachedSchemaName}${versionLabel}, not the active workspace.`
      : hasVersionDrift
        ? `The selected strategy is pinned to v${attachedSchemaVersion} while the workspace is showing v${activeSchemaVersion}.`
        : attachedSchemaVersion
          ? `The selected strategy is pinned to ${attachedSchemaName} v${attachedSchemaVersion}.`
          : `The selected strategy is attached to ${attachedSchemaName} without an exposed version pin.`
  };
}

export function buildReadinessItems(args: {
  draft: RankingSchemaDetail;
  previewStrategyName: string;
  hasUnsavedChanges: boolean;
  isInspectingRevision: boolean;
  attachmentSummary: RankingAttachmentSummary;
}): RankingWorkbenchReadinessItem[] {
  const { draft, previewStrategyName, hasUnsavedChanges, isInspectingRevision, attachmentSummary } =
    args;
  const validation = validateRankingDraft(draft);
  const everyGroupHasFactor = validation.hasGroups && validation.groupsWithoutFactors.length === 0;
  const hasPositiveWeights =
    validation.nonPositiveGroupWeights.length === 0 &&
    validation.nonPositiveFactorWeights.length === 0;
  const hasUniqueNames =
    validation.duplicateGroupNames.length === 0 &&
    validation.duplicateFactorNamesByGroup.length === 0;
  const hasPreviewStrategy = Boolean(previewStrategyName);

  return [
    {
      label: 'Schema name',
      detail: validation.hasSchemaName
        ? 'The draft has a stable saved identifier.'
        : 'Name the schema before you save it.',
      ready: validation.hasSchemaName
    },
    {
      label: 'Ranking universe',
      detail: validation.hasUniverseConfig
        ? 'A ranking universe config is attached.'
        : 'Attach a saved ranking universe before saving or previewing.',
      ready: validation.hasUniverseConfig
    },
    {
      label: 'Structure integrity',
      detail:
        everyGroupHasFactor && hasPositiveWeights
          ? 'Each group has factors and all group and factor weights are positive.'
          : validation.groupsWithoutFactors.length > 0
            ? `Add at least one factor to: ${validation.groupsWithoutFactors.join(', ')}.`
            : 'All group and factor weights must stay above zero before save or preview.',
      ready: everyGroupHasFactor && hasPositiveWeights
    },
    {
      label: 'Naming integrity',
      detail: hasUniqueNames
        ? 'Group names and factor names within each group are unique.'
        : validation.duplicateGroupNames.length > 0
          ? `Duplicate groups: ${validation.duplicateGroupNames.join(', ')}.`
          : validation.duplicateFactorNamesByGroup
              .map(({ groupName, factorNames }) => `${groupName}: ${factorNames.join(', ')}`)
              .join(' | '),
      ready: hasUniqueNames
    },
    {
      label: 'Preview target',
      detail: hasPreviewStrategy
        ? 'A strategy is selected for preview and attachment checks.'
        : 'Select a strategy before trusting review or promotion state.',
      ready: hasPreviewStrategy
    },
    {
      label: 'Promotion target',
      detail:
        attachmentSummary.matchesName && !hasUnsavedChanges && !isInspectingRevision
          ? attachmentSummary.detail
          : 'Promotion stays blocked until the selected strategy is attached to this saved schema and the workspace is clean.',
      ready: Boolean(
        attachmentSummary.matchesName && !hasUnsavedChanges && !isInspectingRevision
      )
    }
  ];
}

export function getMaterializeBlockingReason(args: {
  previewStrategyName: string;
  strategyDetailLoading: boolean;
  strategyDetailError?: string;
  selectedSchemaName: string | null;
  isCreatingNew: boolean;
  isInspectingRevision: boolean;
  hasUnsavedChanges: boolean;
  attachmentSummary: RankingAttachmentSummary;
}): string | null {
  const {
    previewStrategyName,
    strategyDetailLoading,
    strategyDetailError,
    selectedSchemaName,
    isCreatingNew,
    isInspectingRevision,
    hasUnsavedChanges,
    attachmentSummary
  } = args;

  if (!previewStrategyName) {
    return 'Select a strategy before running promotion or materialization.';
  }

  if (strategyDetailLoading) {
    return 'Checking which ranking schema is attached to the selected strategy.';
  }

  if (strategyDetailError) {
    return 'The strategy attachment could not be verified.';
  }

  if (isInspectingRevision) {
    return 'Load the latest saved schema or branch this revision into a new draft before promoting it.';
  }

  if (!selectedSchemaName || isCreatingNew) {
    return 'Save this draft as a schema and keep it loaded before promoting it through a strategy.';
  }

  if (hasUnsavedChanges) {
    return 'Save the current draft before materializing through a strategy attachment.';
  }

  if (!attachmentSummary.name) {
    return 'Attach a ranking schema to the selected strategy before materializing.';
  }

  if (!attachmentSummary.matchesName) {
    return attachmentSummary.detail;
  }

  return null;
}

export function buildWorkbenchSummaries(args: {
  stateLabel: string;
  readyCount: number;
  readinessTotal: number;
  universeName?: string | null;
  attachmentSummary: RankingAttachmentSummary;
  previewIsStale: boolean;
}): RankingWorkbenchSummary[] {
  const { stateLabel, readyCount, readinessTotal, universeName, attachmentSummary, previewIsStale } =
    args;

  return [
    {
      label: 'State',
      value: stateLabel,
      detail: stateLabel === 'Saved' ? 'Workspace matches the saved baseline.' : 'Workspace requires review before promotion.',
      tone: stateLabel === 'Saved' ? 'success' : 'warning'
    },
    {
      label: 'Readiness',
      value: `${readyCount}/${readinessTotal}`,
      detail: 'Readiness checks grounded in local validation and strategy attachment state.',
      tone: readyCount === readinessTotal ? 'success' : 'warning'
    },
    {
      label: 'Universe',
      value: universeName || 'Unset',
      detail: universeName
        ? 'Ranking universe currently bound to the active draft.'
        : 'Attach a ranking universe config before saving or previewing.',
      tone: universeName ? 'default' : 'warning'
    },
    {
      label: 'Strategy Attachment',
      value: attachmentSummary.label,
      detail: attachmentSummary.detail,
      tone: attachmentSummary.matchesName && !attachmentSummary.hasVersionDrift ? 'success' : 'warning'
    },
    {
      label: 'Preview',
      value: previewIsStale ? 'Stale' : 'Current',
      detail: previewIsStale
        ? 'The draft or preview controls changed after the last preview.'
        : 'Preview evidence matches the current draft and controls.',
      tone: previewIsStale ? 'warning' : 'success'
    }
  ];
}

export function buildWeightSummaries(groups: EditableRankingGroup[]): RankingWeightSummary[] {
  const totalGroupWeight = groups.reduce(
    (sum, group) => sum + Math.max(group.weight, 0),
    0
  );
  const totalEffectiveFactorWeight = groups.reduce(
    (sum, group) =>
      sum +
      group.factors.reduce(
        (groupSum, factor) => groupSum + Math.max(group.weight, 0) * Math.max(factor.weight, 0),
        0
      ),
    0
  );

  return groups.map((group, index) => {
    const groupName = group.name.trim() || `Group ${index + 1}`;
    const groupEffectiveWeight = Math.max(group.weight, 0);
    const groupSharePercent =
      totalGroupWeight > 0 ? Math.round((groupEffectiveWeight / totalGroupWeight) * 100) : 0;

    const effectiveFactors = group.factors
      .map((factor, factorIndex) => {
        const factorEffectiveWeight = Math.max(group.weight, 0) * Math.max(factor.weight, 0);
        return {
          factorName: factor.name.trim() || `Factor ${factorIndex + 1}`,
          effectiveWeight: factorEffectiveWeight,
          contributionPercent:
            totalEffectiveFactorWeight > 0
              ? Math.round((factorEffectiveWeight / totalEffectiveFactorWeight) * 100)
              : 0
        };
      })
      .sort((left, right) => right.effectiveWeight - left.effectiveWeight);

    return {
      groupName,
      groupWeight: group.weight,
      groupSharePercent,
      factorCount: group.factors.length,
      effectiveFactors
    };
  });
}

export function buildReviewSnapshot(args: {
  previewResult?: RankingPreviewResponse;
  materializeResult?: RankingMaterializationSummary | null;
  validationIssues: string[];
  attachmentSummary: RankingAttachmentSummary;
  previewIsStale: boolean;
}) {
  const { previewResult, materializeResult, validationIssues, attachmentSummary, previewIsStale } =
    args;

  return {
    previewResult,
    materializeResult,
    validationIssues,
    attachmentSummary,
    previewIsStale
  };
}
