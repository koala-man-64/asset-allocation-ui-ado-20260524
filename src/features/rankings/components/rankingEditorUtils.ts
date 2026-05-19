import type {
  RankingCatalogResponse,
  RankingFactor,
  RankingFieldReference,
  RankingGroup,
  RankingSchemaDetail,
  RankingTransform,
  RankingTransformType
} from '@/types/strategy';

export const TRANSFORM_OPTIONS: Array<{ value: RankingTransformType; label: string }> = [
  { value: 'percentile_rank', label: 'Percentile Rank' },
  { value: 'zscore', label: 'Z-Score' },
  { value: 'minmax', label: 'Min/Max' },
  { value: 'clip', label: 'Clip' },
  { value: 'winsorize', label: 'Winsorize' },
  { value: 'coalesce', label: 'Coalesce' },
  { value: 'log1p', label: 'Log1p' },
  { value: 'negate', label: 'Negate' },
  { value: 'abs', label: 'Absolute' }
];

export const DIRECTION_OPTIONS = [
  { value: 'desc', label: 'Higher Is Better' },
  { value: 'asc', label: 'Lower Is Better' }
] as const;

export const MISSING_POLICY_OPTIONS = [
  { value: 'exclude', label: 'Exclude Missing' },
  { value: 'zero', label: 'Fill Missing With Zero' }
] as const;

const FALLBACK_TABLE = 'market_data';
const FALLBACK_COLUMN = 'return_20d';

export function buildEmptyTransform(type: RankingTransformType = 'percentile_rank'): RankingTransform {
  return { type, params: {} };
}

function getDefaultTableName(rankingCatalog?: RankingCatalogResponse | null): string {
  return rankingCatalog?.tables[0]?.name || FALLBACK_TABLE;
}

function getDefaultColumnName(
  rankingCatalog?: RankingCatalogResponse | null,
  tableName?: string
): string {
  if (!rankingCatalog?.tables.length) return FALLBACK_COLUMN;

  const matchingTable =
    rankingCatalog.tables.find((table) => table.name === tableName) || rankingCatalog.tables[0];

  return matchingTable?.columns[0]?.name || FALLBACK_COLUMN;
}

export function buildEmptyFactor(
  groupName: string,
  rankingCatalog?: RankingCatalogResponse | null
): RankingFactor {
  const table = getDefaultTableName(rankingCatalog);

  return {
    name: `${groupName}-factor-1`,
    table,
    column: getDefaultColumnName(rankingCatalog, table),
    weight: 1,
    direction: 'desc',
    missingValuePolicy: 'exclude',
    transforms: [buildEmptyTransform('zscore')]
  };
}

export function buildEmptyGroup(
  index: number,
  rankingCatalog?: RankingCatalogResponse | null,
  includeDefaultFactor = false
): RankingGroup {
  const name = index === 0 ? 'Composite' : `group-${index + 1}`;

  return {
    name,
    weight: 1,
    transforms: [buildEmptyTransform('percentile_rank')],
    factors: includeDefaultFactor ? [buildEmptyFactor(name, rankingCatalog)] : []
  };
}

export function buildEmptySchema(rankingCatalog?: RankingCatalogResponse | null): RankingSchemaDetail {
  return {
    name: '',
    description: '',
    version: 1,
    status: 'draft',
    intendedUse: 'research',
    thesis: '',
    whatToMonitor: [],
    config: {
      universeConfigName: undefined,
      regimeGate: { blockedRegimes: [] },
      groups: [buildEmptyGroup(0, rankingCatalog, true)],
      overallTransforms: []
    }
  };
}

export function formatTimestamp(value?: string): string {
  if (!value) return 'Never updated';

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(parsed);
}

export function parseParamValue(value: string): string | number | boolean | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : trimmed;
}

export function getTransformParamConfig(
  type: RankingTransformType
): Array<{ key: string; label: string }> {
  if (type === 'clip') {
    return [
      { key: 'lower', label: 'Lower Bound' },
      { key: 'upper', label: 'Upper Bound' }
    ];
  }

  if (type === 'winsorize') {
    return [
      { key: 'lowerQuantile', label: 'Lower Quantile' },
      { key: 'upperQuantile', label: 'Upper Quantile' }
    ];
  }

  if (type === 'coalesce') {
    return [{ key: 'value', label: 'Fallback Value' }];
  }

  return [];
}

export function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || toIndex < 0 || toIndex >= items.length) return items;

  const nextItems = items.slice();
  const [item] = nextItems.splice(fromIndex, 1);
  nextItems.splice(toIndex, 0, item);
  return nextItems;
}

function cloneTransform(transform: RankingTransform): RankingTransform {
  const { __clientId: _clientId, ...transformWithoutClientId } = transform as RankingTransform & {
    __clientId?: string;
  };

  return {
    ...transformWithoutClientId,
    params: { ...transform.params }
  };
}

function appendCopySuffix(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.toLowerCase().includes('copy') ? trimmed : `${trimmed}-copy`;
}

export function cloneFactor(factor: RankingFactor): RankingFactor {
  const { __clientId: _clientId, ...factorWithoutClientId } = factor as RankingFactor & {
    __clientId?: string;
  };

  return {
    ...factorWithoutClientId,
    name: appendCopySuffix(factor.name, 'factor-copy'),
    transforms: factor.transforms.map(cloneTransform)
  };
}

export function cloneGroup(group: RankingGroup): RankingGroup {
  const { __clientId: _clientId, ...groupWithoutClientId } = group as RankingGroup & {
    __clientId?: string;
  };

  return {
    ...groupWithoutClientId,
    name: appendCopySuffix(group.name, 'group-copy'),
    transforms: group.transforms.map(cloneTransform),
    factors: group.factors.map(cloneFactor)
  };
}

export function countFactors(groups: RankingGroup[]): number {
  return groups.reduce((sum, group) => sum + group.factors.length, 0);
}

export function serializeSchemaDetail(detail: RankingSchemaDetail): string {
  return JSON.stringify(detail);
}

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(index, length - 1);
}

export function formatTransformType(type: RankingTransformType): string {
  return TRANSFORM_OPTIONS.find((option) => option.value === type)?.label || type;
}

export function formatDirectionLabel(direction: 'asc' | 'desc'): string {
  return DIRECTION_OPTIONS.find((option) => option.value === direction)?.label || direction;
}

export function formatMissingPolicyLabel(policy: 'exclude' | 'zero'): string {
  return MISSING_POLICY_OPTIONS.find((option) => option.value === policy)?.label || policy;
}

export interface RankingDraftValidation {
  hasSchemaName: boolean;
  hasUniverseConfig: boolean;
  hasGroups: boolean;
  duplicateGroupNames: string[];
  groupsWithoutFactors: string[];
  nonPositiveGroupWeights: string[];
  duplicateFactorNamesByGroup: Array<{ groupName: string; factorNames: string[] }>;
  nonPositiveFactorWeights: Array<{ groupName: string; factorNames: string[] }>;
  issues: string[];
}

function compactName(value: string): string {
  return value.trim().toLowerCase();
}

function displayGroupName(group: RankingGroup, index: number): string {
  return group.name.trim() || `Group ${index + 1}`;
}

function displayFactorName(factor: RankingFactor, index: number): string {
  return factor.name.trim() || `Factor ${index + 1}`;
}

function uniqueNames(values: string[]): string[] {
  return Array.from(new Set(values));
}

export function validateRankingDraft(detail: RankingSchemaDetail): RankingDraftValidation {
  const duplicateGroupNameSet = new Set<string>();
  const groupsWithoutFactors: string[] = [];
  const nonPositiveGroupWeights: string[] = [];
  const duplicateFactorNamesByGroup: Array<{ groupName: string; factorNames: string[] }> = [];
  const nonPositiveFactorWeights: Array<{ groupName: string; factorNames: string[] }> = [];
  const groupNameCounts = new Map<string, string[]>();

  detail.config.groups.forEach((group, groupIndex) => {
    const normalizedGroupName = compactName(group.name);
    if (normalizedGroupName) {
      groupNameCounts.set(normalizedGroupName, [
        ...(groupNameCounts.get(normalizedGroupName) || []),
        displayGroupName(group, groupIndex)
      ]);
    }
  });

  groupNameCounts.forEach((groupNames) => {
    if (groupNames.length > 1) {
      groupNames.forEach((groupName) => duplicateGroupNameSet.add(groupName));
    }
  });

  detail.config.groups.forEach((group, groupIndex) => {
    const groupName = displayGroupName(group, groupIndex);
    if (group.weight <= 0) {
      nonPositiveGroupWeights.push(groupName);
    }
    if (group.factors.length === 0) {
      groupsWithoutFactors.push(groupName);
    }

    const factorNameCounts = new Map<string, string[]>();
    const invalidFactorWeights: string[] = [];

    group.factors.forEach((factor, factorIndex) => {
      const normalizedFactorName = compactName(factor.name);
      if (normalizedFactorName) {
        factorNameCounts.set(normalizedFactorName, [
          ...(factorNameCounts.get(normalizedFactorName) || []),
          displayFactorName(factor, factorIndex)
        ]);
      }
      if (factor.weight <= 0) {
        invalidFactorWeights.push(displayFactorName(factor, factorIndex));
      }
    });

    const duplicateFactorNames = uniqueNames(
      Array.from(factorNameCounts.values())
        .filter((factorNames) => factorNames.length > 1)
        .flat()
    );
    if (duplicateFactorNames.length > 0) {
      duplicateFactorNamesByGroup.push({ groupName, factorNames: duplicateFactorNames });
    }
    if (invalidFactorWeights.length > 0) {
      nonPositiveFactorWeights.push({ groupName, factorNames: invalidFactorWeights });
    }
  });

  const hasSchemaName = Boolean(detail.name.trim());
  const hasUniverseConfig = Boolean(detail.config.universeConfigName);
  const hasGroups = detail.config.groups.length > 0;
  const duplicateGroupNames = uniqueNames(Array.from(duplicateGroupNameSet));

  const issues: string[] = [];
  if (!hasUniverseConfig) {
    issues.push('Attach a ranking universe config before saving or previewing.');
  }
  if (!hasGroups) {
    issues.push('Add at least one scoring group before saving or previewing.');
  }
  if (duplicateGroupNames.length > 0) {
    issues.push(`Group names must be unique. Duplicate groups: ${duplicateGroupNames.join(', ')}.`);
  }
  if (groupsWithoutFactors.length > 0) {
    issues.push(`Every group must include at least one factor. Empty groups: ${groupsWithoutFactors.join(', ')}.`);
  }
  if (nonPositiveGroupWeights.length > 0) {
    issues.push(`Group weights must be positive. Invalid groups: ${nonPositiveGroupWeights.join(', ')}.`);
  }
  duplicateFactorNamesByGroup.forEach(({ groupName, factorNames }) => {
    issues.push(`Factor names must be unique within ${groupName}. Duplicates: ${factorNames.join(', ')}.`);
  });
  nonPositiveFactorWeights.forEach(({ groupName, factorNames }) => {
    issues.push(`Factor weights in ${groupName} must be positive. Invalid factors: ${factorNames.join(', ')}.`);
  });

  return {
    hasSchemaName,
    hasUniverseConfig,
    hasGroups,
    duplicateGroupNames,
    groupsWithoutFactors,
    nonPositiveGroupWeights,
    duplicateFactorNamesByGroup,
    nonPositiveFactorWeights,
    issues
  };
}

export function findFieldReferenceLabel(
  fieldsUsed: RankingFieldReference[] | undefined,
  table: string,
  column: string
): string | null {
  const fieldReference = fieldsUsed?.find(
    (field) => field.table === table && field.column === column && field.label
  );
  return fieldReference?.label || null;
}
