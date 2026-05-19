import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { PageHero } from '@/app/components/common/PageHero';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { useConfirmAction } from '@/app/components/common/ConfirmActionDialog';
import { Button } from '@/app/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/app/components/ui/collapsible';
import { Textarea } from '@/app/components/ui/textarea';
import { RankingGroupOverview } from '@/features/rankings/components/RankingGroupOverview';
import { RankingGroupWorkspace } from '@/features/rankings/components/RankingGroupWorkspace';
import { RankingDraftGeneratorPanel } from '@/features/rankings/components/RankingDraftGeneratorPanel';
import { RankingPreviewRail } from '@/features/rankings/components/RankingPreviewRail';
import { RankingRevisionPanel } from '@/features/rankings/components/RankingRevisionPanel';
import { RankingSchemaBasics } from '@/features/rankings/components/RankingSchemaBasics';
import { RankingSchemaLibrary } from '@/features/rankings/components/RankingSchemaLibrary';
import { RankingSchemaPreviewPanel } from '@/features/rankings/components/RankingSchemaPreviewPanel';
import { RankingTransformSequenceEditor } from '@/features/rankings/components/RankingTransformSequenceEditor';
import {
  ConfigurationStatusStrip,
  ConfigurationWorkbench
} from '@/features/configurations/components/ConfigurationWorkbench';
import {
  buildEmptyFactor,
  buildEmptyGroup,
  buildEmptySchema,
  clampIndex,
  cloneFactor,
  cloneGroup,
  moveItem,
  serializeSchemaDetail,
  validateRankingDraft
} from '@/features/rankings/components/rankingEditorUtils';
import { rankingApi } from '@/services/rankingApi';
import { strategyApi } from '@/services/strategyApi';
import { universeApi } from '@/services/universeApi';
import { rankingKeys, strategyKeys, universeKeys } from '@/services/queryKeyFactories';
import {
  coerceRegimeGate,
  normalizeRegimeGate,
  type RegimeGateSnapshotState
} from '@/features/configurations/lib/regimeGate';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';
import type { RegimeSnapshot } from '@/types/regime';
import type {
  RankingCatalogColumn,
  RankingMaterializationSummary,
  RankingSchemaConfig,
  RankingSchemaDraftGenerationResponse,
  RankingSchemaDetail,
  RankingSchemaLibraryDetail,
  RankingSchemaRevision,
  RankingFactor,
  RankingGroup
} from '@/types/strategy';
import { toast } from 'sonner';

function getInitialPreviewDate(): string {
  return new Date().toISOString().slice(0, 10);
}

interface RankingConfigPageProps {
  embedded?: boolean;
  currentRegimeSnapshot?: RegimeSnapshot | null;
  regimeSnapshotState?: RegimeGateSnapshotState;
}

function normalizeRankingSchemaConfig(
  config?: RankingSchemaConfig | Partial<RankingSchemaDetail['config']> | null
): RankingSchemaDetail['config'] {
  const candidate = (config ?? {}) as Partial<RankingSchemaDetail['config']> & {
    regimeGate?: unknown;
  };

  return {
    ...candidate,
    groups: candidate.groups || [],
    overallTransforms: candidate.overallTransforms || [],
    regimeGate: normalizeRegimeGate(coerceRegimeGate(candidate.regimeGate))
  };
}

function toRankingDraft(source: RankingSchemaLibraryDetail | RankingSchemaRevision): RankingSchemaDetail {
  if ('rankingSchema' in source) {
    const activeRevision = source.activeRevision;
    return {
      name: source.rankingSchema.name,
      description: activeRevision?.description ?? source.rankingSchema.description ?? '',
      version: activeRevision?.version ?? source.rankingSchema.version ?? 1,
      status: activeRevision?.status ?? source.rankingSchema.status ?? 'draft',
      intendedUse: activeRevision?.intendedUse ?? source.rankingSchema.intendedUse ?? 'research',
      thesis: activeRevision?.thesis ?? source.rankingSchema.thesis ?? '',
      whatToMonitor: activeRevision?.whatToMonitor ?? source.rankingSchema.whatToMonitor ?? [],
      archived: source.rankingSchema.archived,
      usageCount: source.rankingSchema.usageCount,
      updatedAt: source.rankingSchema.updatedAt ?? source.rankingSchema.updated_at,
      config: normalizeRankingSchemaConfig(
        activeRevision?.config || {
          universeConfigName: undefined,
          regimeGate: source.rankingSchema.regimeGate || { blockedRegimes: [] },
          groups: [],
          overallTransforms: []
        }
      )
    };
  }

  return {
    name: source.name,
    description: source.description || '',
    version: source.version,
    status: source.status || 'draft',
    intendedUse: source.intendedUse || 'research',
    thesis: source.thesis || '',
    whatToMonitor: source.whatToMonitor || [],
    config: normalizeRankingSchemaConfig(source.config)
  };
}

export function RankingConfigPage({
  embedded = false,
  currentRegimeSnapshot,
  regimeSnapshotState = 'checking'
}: RankingConfigPageProps = {}) {
  const queryClient = useQueryClient();
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [selectedSchemaName, setSelectedSchemaName] = useState<string | null>(null);
  const [inspectedRevisionVersion, setInspectedRevisionVersion] = useState<number | null>(null);
  const [revisionVersionInput, setRevisionVersionInput] = useState('');
  const [draft, setDraft] = useState<RankingSchemaDetail>(buildEmptySchema());
  const [baselineSnapshot, setBaselineSnapshot] = useState(() =>
    serializeSchemaDetail(buildEmptySchema())
  );
  const [activeGroupIndex, setActiveGroupIndex] = useState(0);
  const [activeFactorIndex, setActiveFactorIndex] = useState(0);
  const [previewStrategyName, setPreviewStrategyName] = useState('');
  const [previewDate, setPreviewDate] = useState(getInitialPreviewDate);
  const [lastPreviewSignature, setLastPreviewSignature] = useState<string | null>(null);
  const [materializeStartDate, setMaterializeStartDate] = useState('');
  const [materializeEndDate, setMaterializeEndDate] = useState('');
  const [lastMaterializeResult, setLastMaterializeResult] =
    useState<RankingMaterializationSummary | null>(null);
  const [draftGenerationPlaintext, setDraftGenerationPlaintext] = useState('');
  const [draftGenerationNameHint, setDraftGenerationNameHint] = useState('');
  const [draftGenerationDescriptionHint, setDraftGenerationDescriptionHint] = useState('');
  const [draftGenerationUniverseHint, setDraftGenerationUniverseHint] = useState('');
  const [draftGenerationPreviewStrategyName, setDraftGenerationPreviewStrategyName] = useState('');
  const [draftGenerationPreviewDate, setDraftGenerationPreviewDate] =
    useState(getInitialPreviewDate);
  const [draftGenerationPreviewSampleLimit, setDraftGenerationPreviewSampleLimit] = useState('25');
  const [draftGenerationResult, setDraftGenerationResult] =
    useState<RankingSchemaDraftGenerationResponse | null>(null);
  const { confirmAction, confirmationDialog } = useConfirmAction();

  const {
    data: schemas = [],
    isLoading: isSchemasLoading,
    error: schemasError
  } = useQuery({
    queryKey: rankingKeys.all(),
    queryFn: () => rankingApi.listRankingSchemas()
  });

  const {
    data: rankingCatalog,
    isLoading: isCatalogLoading,
    error: rankingCatalogError
  } = useQuery({
    queryKey: rankingKeys.catalog(),
    queryFn: () => rankingApi.getRankingCatalog()
  });

  const { data: strategies = [] } = useQuery({
    queryKey: strategyKeys.all(),
    queryFn: () => strategyApi.listStrategies()
  });

  const { data: universeConfigs = [] } = useQuery({
    queryKey: universeKeys.all(),
    queryFn: () => universeApi.listUniverseConfigs()
  });

  const detailQuery = useQuery({
    queryKey: rankingKeys.detail(selectedSchemaName),
    queryFn: () => rankingApi.getRankingSchemaDetail(String(selectedSchemaName)),
    enabled: Boolean(selectedSchemaName)
  });

  const revisionQuery = useQuery({
    queryKey: rankingKeys.revision(selectedSchemaName, inspectedRevisionVersion),
    queryFn: () =>
      rankingApi.getRankingSchemaRevision(
        String(selectedSchemaName),
        Number(inspectedRevisionVersion)
      ),
    enabled: Boolean(selectedSchemaName && inspectedRevisionVersion !== null)
  });

  const selectedStrategyDetailQuery = useQuery({
    queryKey: strategyKeys.detail(previewStrategyName),
    queryFn: () => strategyApi.getStrategyDetail(previewStrategyName),
    enabled: Boolean(previewStrategyName)
  });

  const catalogByTable = useMemo(() => {
    const tableMap = new Map<string, RankingCatalogColumn[]>();
    rankingCatalog?.tables.forEach((table) => {
      tableMap.set(table.name, table.columns);
    });
    return tableMap;
  }, [rankingCatalog]);

  const previewSignature = useMemo(
    () =>
      JSON.stringify({
        strategyName: previewStrategyName,
        asOfDate: previewDate,
        schema: draft.config
      }),
    [draft.config, previewDate, previewStrategyName]
  );

  const hasUnsavedChanges = serializeSchemaDetail(draft) !== baselineSnapshot;
  const selectedSchemaLabel =
    inspectedRevisionVersion !== null
      ? `${draft.name || selectedSchemaName || 'Ranking configuration'} v${draft.version || inspectedRevisionVersion}`
      : draft.name || selectedSchemaName || 'New ranking configuration';
  const attachedSchemaName = selectedStrategyDetailQuery.data?.config.rankingSchemaName || null;
  const latestSchemaVersion =
    detailQuery.data?.rankingSchema.version ||
    schemas.find((schema) => schema.name === selectedSchemaName)?.version ||
    draft.version ||
    1;
  const isInspectingRevision = inspectedRevisionVersion !== null;
  const isPersistedSelection =
    Boolean(selectedSchemaName) && !isCreatingNew && !isInspectingRevision;

  const resetPreviewState = useCallback(() => {
    setLastPreviewSignature(null);
  }, []);

  const applyDraftWorkspace = useCallback((
    nextDraft: RankingSchemaDetail,
    options: {
      nextSelectedSchemaName: string | null;
      nextIsCreatingNew: boolean;
      nextInspectedRevisionVersion?: number | null;
      nextRevisionVersionInput?: string;
      preserveDraftGenerationResult?: boolean;
    }
  ) => {
    const normalizedDraft = {
      ...nextDraft,
      config: normalizeRankingSchemaConfig(nextDraft.config)
    };

    setDraft(normalizedDraft);
    setBaselineSnapshot(serializeSchemaDetail(normalizedDraft));
    setSelectedSchemaName(options.nextSelectedSchemaName);
    setIsCreatingNew(options.nextIsCreatingNew);
    setInspectedRevisionVersion(options.nextInspectedRevisionVersion ?? null);
    if (options.nextRevisionVersionInput !== undefined) {
      setRevisionVersionInput(options.nextRevisionVersionInput);
    }
    setActiveGroupIndex(0);
    setActiveFactorIndex(0);
    setIsAdvancedOpen(false);
    setLastMaterializeResult(null);
    resetPreviewState();
    if (!options.preserveDraftGenerationResult) {
      setDraftGenerationResult(null);
    }
  }, [resetPreviewState]);

  useEffect(() => {
    if (!selectedSchemaName && !isCreatingNew && schemas.length > 0) {
      setSelectedSchemaName(schemas[0].name);
    }
  }, [isCreatingNew, schemas, selectedSchemaName]);

  useEffect(() => {
    if (!previewStrategyName && strategies.length > 0) {
      setPreviewStrategyName(strategies[0].name);
      setDraftGenerationPreviewStrategyName(strategies[0].name);
    }
  }, [previewStrategyName, strategies]);

  useEffect(() => {
    if (!draftGenerationPreviewStrategyName && previewStrategyName) {
      setDraftGenerationPreviewStrategyName(previewStrategyName);
    }
  }, [draftGenerationPreviewStrategyName, previewStrategyName]);

  useEffect(() => {
    if (!detailQuery.data || isInspectingRevision) return;

    const nextDraft = toRankingDraft(detailQuery.data);
    applyDraftWorkspace(nextDraft, {
      nextSelectedSchemaName: detailQuery.data.rankingSchema.name,
      nextIsCreatingNew: false,
      nextRevisionVersionInput: String(nextDraft.version || 1)
    });
  }, [applyDraftWorkspace, detailQuery.data, isInspectingRevision]);

  useEffect(() => {
    if (!revisionQuery.data || inspectedRevisionVersion === null) return;

    applyDraftWorkspace(toRankingDraft(revisionQuery.data), {
      nextSelectedSchemaName: revisionQuery.data.name,
      nextIsCreatingNew: false,
      nextInspectedRevisionVersion: inspectedRevisionVersion,
      nextRevisionVersionInput: String(inspectedRevisionVersion)
    });
  }, [applyDraftWorkspace, inspectedRevisionVersion, revisionQuery.data]);

  useEffect(() => {
    setActiveGroupIndex((current) => clampIndex(current, draft.config.groups.length));
  }, [draft.config.groups.length]);

  useEffect(() => {
    const activeGroup = draft.config.groups[activeGroupIndex];
    setActiveFactorIndex((current) => clampIndex(current, activeGroup?.factors.length || 0));
  }, [activeGroupIndex, draft.config.groups]);

  const updateDraft = (updater: (current: RankingSchemaDetail) => RankingSchemaDetail) => {
    setDraft((current) => updater(current));
  };

  const confirmLeaveCurrentDraft = async (
    description = 'Discard the current unsaved ranking changes and switch workspaces?'
  ) => {
    if (!hasUnsavedChanges) return true;
    return confirmAction({
      title: 'Discard Ranking Changes',
      description,
      confirmLabel: 'Discard Changes',
      cancelLabel: 'Keep Editing',
      tone: 'destructive'
    });
  };

  const openNewDraft = async () => {
    if (!(await confirmLeaveCurrentDraft())) return;

    const emptyDraft = buildEmptySchema(rankingCatalog);
    applyDraftWorkspace(emptyDraft, {
      nextSelectedSchemaName: null,
      nextIsCreatingNew: true,
      nextRevisionVersionInput: ''
    });
    setPreviewDate(getInitialPreviewDate());
  };

  const loadSchema = async (name: string) => {
    if (!isCreatingNew && selectedSchemaName === name) {
      return;
    }

    if (!(await confirmLeaveCurrentDraft())) return;

    setSelectedSchemaName(name);
    setIsCreatingNew(false);
    setInspectedRevisionVersion(null);
    setRevisionVersionInput('');
    setIsAdvancedOpen(false);
    setLastMaterializeResult(null);
    setDraftGenerationResult(null);
    resetPreviewState();
  };

  const saveMutation = useMutation({
    mutationFn: () => rankingApi.saveRankingSchema(draft),
    onSuccess: async (result) => {
      const savedDraft = {
        ...draft,
        version: result.version
      };

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rankingKeys.all() }),
        queryClient.invalidateQueries({ queryKey: rankingKeys.detail(draft.name) }),
        queryClient.invalidateQueries({
          queryKey: rankingKeys.revision(draft.name, savedDraft.version)
        }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.all() })
      ]);

      applyDraftWorkspace(savedDraft, {
        nextSelectedSchemaName: draft.name,
        nextIsCreatingNew: false,
        nextRevisionVersionInput: String(savedDraft.version || 1)
      });
      toast.success(`Ranking schema ${draft.name} saved`);
    },
    onError: (error) => {
      toast.error(`Failed to save ranking schema: ${formatSystemStatusText(error)}`);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (name: string) => rankingApi.deleteRankingSchema(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rankingKeys.all() }),
        queryClient.invalidateQueries({ queryKey: rankingKeys.detail(name) }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.all() })
      ]);

      const nextSchemaName = schemas.find((schema) => schema.name !== name)?.name ?? null;
      const emptyDraft = buildEmptySchema(rankingCatalog);

      setSelectedSchemaName(nextSchemaName);
      setInspectedRevisionVersion(null);
      setRevisionVersionInput('');
      setIsCreatingNew(nextSchemaName === null);
      if (!nextSchemaName) {
        applyDraftWorkspace(emptyDraft, {
          nextSelectedSchemaName: null,
          nextIsCreatingNew: true,
          nextRevisionVersionInput: ''
        });
      }
      setLastMaterializeResult(null);
      resetPreviewState();
      toast.success(`Ranking schema ${name} archived`);
    },
    onError: (error) => {
      toast.error(`Failed to delete ranking schema: ${formatSystemStatusText(error)}`);
    }
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      rankingApi.previewRanking({
        strategyName: previewStrategyName,
        asOfDate: previewDate,
        schema: draft.config,
        limit: 25
      }),
    onSuccess: () => {
      setLastPreviewSignature(previewSignature);
    },
    onError: (error) => {
      toast.error(`Failed to preview rankings: ${formatSystemStatusText(error)}`);
    }
  });

  const materializeMutation = useMutation({
    mutationFn: () =>
      rankingApi.materializeRankings({
        strategyName: previewStrategyName,
        startDate: materializeStartDate || undefined,
        endDate: materializeEndDate || undefined
      }),
    onSuccess: (result) => {
      setLastMaterializeResult(result);
      toast.success(
        `Materialized ${result.rankingSchemaName} v${result.rankingSchemaVersion} for ${result.strategyName} (${result.rowCount} rows)`
      );
    },
    onError: (error) => {
      toast.error(`Failed to materialize rankings: ${formatSystemStatusText(error)}`);
    }
  });

  const generateDraftMutation = useMutation({
    mutationFn: () => {
      const trimmedUniverseHint = draftGenerationUniverseHint.trim();
      const parsedPreviewSampleLimit = Number(draftGenerationPreviewSampleLimit);
      return rankingApi.generateDraft({
        plaintext: draftGenerationPlaintext.trim(),
        nameHint: draftGenerationNameHint.trim() || null,
        descriptionHint: draftGenerationDescriptionHint.trim() || null,
        universeConfigNameHint: trimmedUniverseHint || draft.config.universeConfigName || null,
        intendedUse: 'research',
        previewStrategyName: draftGenerationPreviewStrategyName.trim() || null,
        previewAsOfDate: draftGenerationPreviewDate || null,
        previewSampleLimit:
          Number.isFinite(parsedPreviewSampleLimit) && parsedPreviewSampleLimit > 0
            ? parsedPreviewSampleLimit
            : undefined
      });
    },
    onSuccess: (result) => {
      const generatedDraft: RankingSchemaDetail = {
        name: result.draft.identity.name,
        description: result.draft.identity.description || '',
        version: result.draft.identity.version,
        status: 'draft',
        intendedUse: 'research',
        thesis: '',
        whatToMonitor: [],
        config: normalizeRankingSchemaConfig(result.draft.config)
      };

      applyDraftWorkspace(generatedDraft, {
        nextSelectedSchemaName: null,
        nextIsCreatingNew: true,
        nextRevisionVersionInput: '',
        preserveDraftGenerationResult: true
      });
      setDraftGenerationResult(result);
      toast.success(`Generated unsaved ranking draft ${generatedDraft.name}`);
    },
    onError: (error) => {
      toast.error(`Failed to generate ranking draft: ${formatSystemStatusText(error)}`);
    }
  });

  const handleGenerateDraft = async () => {
    if (!draftGenerationPlaintext.trim()) return;
    if (
      !(await confirmLeaveCurrentDraft(
        'Discard the current unsaved ranking changes and apply a generated draft?'
      ))
    ) {
      return;
    }

    generateDraftMutation.mutate();
  };

  const previewIsStale = Boolean(previewMutation.data) && lastPreviewSignature !== previewSignature;

  const listError = formatSystemStatusText(schemasError);
  const detailError = formatSystemStatusText(detailQuery.error);
  const revisionError = formatSystemStatusText(revisionQuery.error);
  const catalogError = formatSystemStatusText(rankingCatalogError);
  const strategyDetailError = formatSystemStatusText(selectedStrategyDetailQuery.error);
  const validation = validateRankingDraft(draft);
  const hasSchemaName = validation.hasSchemaName;
  const everyGroupHasFactor = validation.hasGroups && validation.groupsWithoutFactors.length === 0;
  const hasPositiveWeights =
    validation.nonPositiveGroupWeights.length === 0 &&
    validation.nonPositiveFactorWeights.length === 0;
  const hasUniqueNames =
    validation.duplicateGroupNames.length === 0 &&
    validation.duplicateFactorNamesByGroup.length === 0;
  const hasPreviewStrategy = Boolean(previewStrategyName);
  const validationIssues = validation.issues;

  const readinessItems = [
    {
      label: 'Schema name',
      detail: hasSchemaName
        ? 'The draft has a stable saved identifier.'
        : 'Name the schema before you save it.',
      ready: hasSchemaName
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
        : 'Select a strategy to preview the draft against.',
      ready: hasPreviewStrategy
    },
    {
      label: 'Materialize attachment',
      detail:
        attachedSchemaName &&
        attachedSchemaName === draft.name &&
        !hasUnsavedChanges &&
        !isInspectingRevision
          ? 'The selected strategy points at this saved schema.'
          : 'Materialize will stay blocked until the selected strategy is attached to this saved schema.',
      ready: Boolean(
        attachedSchemaName &&
        attachedSchemaName === draft.name &&
        !hasUnsavedChanges &&
        !isInspectingRevision
      )
    }
  ];

  const previewDisabled =
    previewMutation.isPending || !hasPreviewStrategy || validationIssues.length > 0;
  const saveDisabled =
    saveMutation.isPending || isInspectingRevision || !hasSchemaName || validationIssues.length > 0;
  const readyCount = readinessItems.filter((item) => item.ready).length;
  const stateLabel = isInspectingRevision
    ? 'Revision'
    : isPersistedSelection && !hasUnsavedChanges
      ? 'Saved'
      : 'Draft';

  const materializeBlockingReason = (() => {
    if (!previewStrategyName) {
      return 'Select a strategy before running materialization.';
    }

    if (selectedStrategyDetailQuery.isLoading) {
      return 'Checking which ranking schema is attached to the selected strategy.';
    }

    if (strategyDetailError) {
      return 'The strategy attachment could not be verified.';
    }

    if (isInspectingRevision) {
      return 'Load the latest saved schema or branch this revision into a new draft before materializing.';
    }

    if (!selectedSchemaName || isCreatingNew) {
      return 'Save this draft as a schema and keep it loaded before materializing.';
    }

    if (hasUnsavedChanges) {
      return 'Save the current draft before materializing through a strategy attachment.';
    }

    if (!attachedSchemaName) {
      return 'Attach a ranking schema to the selected strategy before materializing.';
    }

    if (attachedSchemaName !== draft.name) {
      return `The selected strategy is attached to ${attachedSchemaName}, not ${draft.name}.`;
    }

    return null;
  })();

  const materializeDisabled = materializeMutation.isPending || Boolean(materializeBlockingReason);
  const tableNames = rankingCatalog?.tables.map((table) => table.name) || [];
  const activeGroup = draft.config.groups[activeGroupIndex] || null;
  const factorCount = draft.config.groups.reduce((count, group) => count + group.factors.length, 0);
  const fieldReferences = draftGenerationResult?.fieldsUsed;

  const handleLoadRevision = async () => {
    if (!selectedSchemaName) return;
    const nextVersion = Number(revisionVersionInput);
    if (!Number.isInteger(nextVersion) || nextVersion < 1 || nextVersion > latestSchemaVersion) {
      toast.error(`Choose a revision between 1 and ${latestSchemaVersion}.`);
      return;
    }
    if (
      !(await confirmLeaveCurrentDraft(
        'Discard the current workspace and inspect a saved revision?'
      ))
    ) {
      return;
    }
    if (nextVersion === latestSchemaVersion) {
      setInspectedRevisionVersion(null);
      setRevisionVersionInput(String(latestSchemaVersion));
      setLastMaterializeResult(null);
      resetPreviewState();
      return;
    }
    setInspectedRevisionVersion(nextVersion);
    setLastMaterializeResult(null);
    setDraftGenerationResult(null);
    resetPreviewState();
  };

  const handleLoadLatestRevision = async () => {
    if (
      !(await confirmLeaveCurrentDraft(
        'Discard the current workspace and reload the latest saved schema?'
      ))
    ) {
      return;
    }
    setInspectedRevisionVersion(null);
    setRevisionVersionInput(String(latestSchemaVersion));
    setLastMaterializeResult(null);
    setDraftGenerationResult(null);
    resetPreviewState();
  };

  const handleBranchRevision = () => {
    const branchedDraft = JSON.parse(serializeSchemaDetail(draft)) as RankingSchemaDetail;
    applyDraftWorkspace(branchedDraft, {
      nextSelectedSchemaName: null,
      nextIsCreatingNew: true,
      nextRevisionVersionInput: ''
    });
    toast.success(`Branched ${branchedDraft.name} v${branchedDraft.version} into a new draft`);
  };

  const replaceGroup = (groupIndex: number, nextGroup: RankingGroup) => {
    updateDraft((current) => {
      const nextGroups = current.config.groups.slice();
      if (!nextGroups[groupIndex]) return current;
      nextGroups[groupIndex] = nextGroup;
      return {
        ...current,
        config: { ...current.config, groups: nextGroups }
      };
    });
  };

  const replaceFactor = (groupIndex: number, factorIndex: number, nextFactor: RankingFactor) => {
    updateDraft((current) => {
      const nextGroups = current.config.groups.slice();
      const targetGroup = nextGroups[groupIndex];
      if (!targetGroup) return current;
      const nextFactors = nextGroups[groupIndex]?.factors.slice() || [];
      nextFactors[factorIndex] = nextFactor;
      nextGroups[groupIndex] = {
        ...targetGroup,
        factors: nextFactors
      };

      return {
        ...current,
        config: { ...current.config, groups: nextGroups }
      };
    });
  };

  const handleAddGroup = () => {
    updateDraft((current) => {
      const nextGroups = [
        ...current.config.groups,
        buildEmptyGroup(current.config.groups.length, rankingCatalog)
      ];
      return {
        ...current,
        config: { ...current.config, groups: nextGroups }
      };
    });
    setActiveGroupIndex(draft.config.groups.length);
    setActiveFactorIndex(0);
  };

  const handleDuplicateGroup = (groupIndex: number) => {
    updateDraft((current) => {
      const targetGroup = current.config.groups[groupIndex];
      if (!targetGroup) return current;

      const nextGroups = current.config.groups.slice();
      nextGroups.splice(groupIndex + 1, 0, cloneGroup(targetGroup));
      return {
        ...current,
        config: { ...current.config, groups: nextGroups }
      };
    });
    setActiveGroupIndex(groupIndex + 1);
    setActiveFactorIndex(0);
  };

  const handleMoveGroup = (groupIndex: number, direction: 'up' | 'down') => {
    const nextIndex = direction === 'up' ? groupIndex - 1 : groupIndex + 1;
    updateDraft((current) => ({
      ...current,
      config: {
        ...current.config,
        groups: moveItem(current.config.groups, groupIndex, nextIndex)
      }
    }));
    setActiveGroupIndex(nextIndex);
  };

  const handleRemoveGroup = (groupIndex: number) => {
    updateDraft((current) => ({
      ...current,
      config: {
        ...current.config,
        groups: current.config.groups.filter((_, itemIndex) => itemIndex !== groupIndex)
      }
    }));
    setActiveGroupIndex((current) =>
      clampIndex(current > groupIndex ? current - 1 : current, draft.config.groups.length - 1)
    );
    setActiveFactorIndex(0);
  };

  const handleAddFactor = () => {
    if (!activeGroup) return;

    const nextFactor = buildEmptyFactor(
      activeGroup.name || `group-${activeGroupIndex + 1}`,
      rankingCatalog
    );
    replaceGroup(activeGroupIndex, {
      ...activeGroup,
      factors: [...activeGroup.factors, nextFactor]
    });
    setActiveFactorIndex(activeGroup.factors.length);
  };

  const handleDuplicateFactor = (factorIndex: number) => {
    if (!activeGroup) return;
    const targetFactor = activeGroup.factors[factorIndex];
    if (!targetFactor) return;

    const nextFactors = activeGroup.factors.slice();
    nextFactors.splice(factorIndex + 1, 0, cloneFactor(targetFactor));
    replaceGroup(activeGroupIndex, {
      ...activeGroup,
      factors: nextFactors
    });
    setActiveFactorIndex(factorIndex + 1);
  };

  const handleMoveFactor = (factorIndex: number, direction: 'up' | 'down') => {
    if (!activeGroup) return;
    const nextIndex = direction === 'up' ? factorIndex - 1 : factorIndex + 1;

    replaceGroup(activeGroupIndex, {
      ...activeGroup,
      factors: moveItem(activeGroup.factors, factorIndex, nextIndex)
    });
    setActiveFactorIndex(nextIndex);
  };

  const handleRemoveFactor = (factorIndex: number) => {
    if (!activeGroup) return;

    replaceGroup(activeGroupIndex, {
      ...activeGroup,
      factors: activeGroup.factors.filter((_, itemIndex) => itemIndex !== factorIndex)
    });
    setActiveFactorIndex((current) =>
      clampIndex(current > factorIndex ? current - 1 : current, activeGroup.factors.length - 1)
    );
  };

  const handleDeleteSchema = async () => {
    if (!selectedSchemaName) return;

    const shouldDelete = await confirmAction({
      title: 'Delete Ranking Schema',
      description: `Delete ranking schema ${selectedSchemaName}?`,
      confirmLabel: 'Delete Schema',
      cancelLabel: 'Cancel',
      tone: 'destructive',
      requiredConfirmationText: selectedSchemaName,
      confirmationLabel: `Type ${selectedSchemaName} to confirm`
    });
    if (!shouldDelete) return;

    deleteMutation.mutate(selectedSchemaName);
  };

  return (
    <div className={embedded ? 'space-y-2' : 'page-shell space-y-2'}>
      {!embedded && (
        <PageHero
          kicker="Ranking Configuration"
          title="Ranking Workbench"
          subtitle="Build ranking schemas as a guided scoring stack instead of managing one long ladder of dropdowns and nested buttons."
          actions={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void openNewDraft();
              }}
            >
              <Plus className="h-4 w-4" />
              New Draft
            </Button>
          }
          metrics={[
            {
              label: 'Saved Schemas',
              value: String(schemas.length),
              detail: 'Published ranking schemas available in the library.'
            },
            {
              label: 'Draft Status',
              value: hasUnsavedChanges ? 'Unsaved' : 'Saved',
              detail: hasUnsavedChanges
                ? 'The current workspace differs from the saved baseline.'
                : 'The current workspace matches the last saved baseline.'
            },
            {
              label: 'Structure',
              value: `${draft.config.groups.length}G / ${factorCount}F`,
              detail: 'Current groups and factors in the active workspace.'
            }
          ]}
        />
      )}

      <ConfigurationWorkbench
        libraryClassName="xl:sticky xl:top-20 self-start"
        railClassName="xl:sticky xl:top-20 self-start"
        status={
          <ConfigurationStatusStrip
            items={[
              { label: 'Schema', value: selectedSchemaLabel, tone: 'focus' },
              {
                label: 'State',
                value: stateLabel,
                tone: stateLabel === 'Saved' ? 'success' : 'warning'
              },
              {
                label: 'Ready',
                value: `${readyCount}/${readinessItems.length}`,
                tone: readyCount === readinessItems.length ? 'success' : 'warning'
              },
              {
                label: 'Universe',
                value: draft.config.universeConfigName || 'Unset',
                tone: draft.config.universeConfigName ? 'default' : 'warning'
              },
              {
                label: 'Attach',
                value: selectedStrategyDetailQuery.isLoading
                  ? 'Checking'
                  : attachedSchemaName || 'None',
                tone:
                  selectedStrategyDetailQuery.isLoading || attachedSchemaName ? 'default' : 'warning'
              }
            ]}
          />
        }
        library={
          <RankingSchemaLibrary
            className="mcm-panel min-h-[44rem]"
            schemas={schemas}
            selectedSchemaName={selectedSchemaName}
            isCreatingNew={isCreatingNew}
            hasUnsavedChanges={hasUnsavedChanges}
            draftName={draft.name}
            isLoading={isSchemasLoading}
            error={listError}
            onCreateNew={() => {
              void openNewDraft();
            }}
            onSelectSchema={(name) => {
              void loadSchema(name);
            }}
            currentRegimeSnapshot={currentRegimeSnapshot}
            regimeSnapshotState={regimeSnapshotState}
          />
        }
        editor={
          <div className="min-w-0 space-y-2">
            {detailQuery.isLoading && selectedSchemaName && !isCreatingNew ? (
              <PageLoader
                text="Loading ranking schema..."
                variant="panel"
                className="min-h-[20rem]"
              />
            ) : detailError ? (
              <StatePanel tone="error" title="Ranking Schema Unavailable" message={detailError} />
            ) : (
              <>
                <RankingSchemaBasics
                  draft={draft}
                  selectedSchemaName={selectedSchemaName}
                  hasUnsavedChanges={hasUnsavedChanges}
                  universeConfigs={universeConfigs}
                  readOnly={isInspectingRevision}
                  onNameChange={(value) => updateDraft((current) => ({ ...current, name: value }))}
                  onDescriptionChange={(value) =>
                    updateDraft((current) => ({ ...current, description: value }))
                  }
                  onUniverseConfigChange={(value) =>
                    updateDraft((current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        universeConfigName: value
                      }
                    }))
                  }
                  onRegimeGateChange={(regimeGate) =>
                    updateDraft((current) => ({
                      ...current,
                      config: {
                        ...current.config,
                        regimeGate
                      }
                    }))
                  }
                />

                <RankingGroupOverview
                  groups={draft.config.groups}
                  activeGroupIndex={activeGroupIndex}
                  readOnly={isInspectingRevision}
                  onSelectGroup={(index) => {
                    setActiveGroupIndex(index);
                    setActiveFactorIndex(0);
                  }}
                  onAddGroup={handleAddGroup}
                  onDuplicateGroup={handleDuplicateGroup}
                  onMoveGroup={handleMoveGroup}
                  onRemoveGroup={handleRemoveGroup}
                />

                {isCatalogLoading ? (
                  <PageLoader
                    text="Loading ranking catalog..."
                    variant="panel"
                    className="min-h-[12rem]"
                  />
                ) : catalogError ? (
                  <StatePanel
                    tone="error"
                    title="Ranking Catalog Unavailable"
                    message={catalogError}
                  />
                ) : undefined}

                <RankingGroupWorkspace
                  group={activeGroup}
                  groupIndex={activeGroupIndex}
                  activeFactorIndex={activeFactorIndex}
                  catalogByTable={catalogByTable}
                  tableNames={tableNames}
                  fieldReferences={fieldReferences}
                  readOnly={isInspectingRevision}
                  onChangeGroup={(nextGroup) => replaceGroup(activeGroupIndex, nextGroup)}
                  onChangeGroupTransforms={(nextTransforms) => {
                    if (!activeGroup) return;
                    replaceGroup(activeGroupIndex, {
                      ...activeGroup,
                      transforms: nextTransforms
                    });
                  }}
                  onAddFactor={handleAddFactor}
                  onSelectFactor={setActiveFactorIndex}
                  onDuplicateFactor={handleDuplicateFactor}
                  onMoveFactor={handleMoveFactor}
                  onRemoveFactor={handleRemoveFactor}
                  onChangeFactor={(factorIndex, nextFactor) =>
                    replaceFactor(activeGroupIndex, factorIndex, nextFactor)
                  }
                  onChangeFactorTransforms={(factorIndex, nextTransforms) => {
                    const nextFactor = activeGroup?.factors[factorIndex];
                    if (!nextFactor) return;
                    replaceFactor(activeGroupIndex, factorIndex, {
                      ...nextFactor,
                      transforms: nextTransforms
                    });
                  }}
                />

                <RankingTransformSequenceEditor
                  title="4. Overall Transforms"
                  description="Apply final transforms after the group scores have already been combined into the overall ranking."
                  transforms={draft.config.overallTransforms}
                  onChange={(nextTransforms) =>
                    updateDraft((current) => ({
                      ...current,
                      config: { ...current.config, overallTransforms: nextTransforms }
                    }))
                  }
                  addLabel="Add Overall Transform"
                  readOnly={isInspectingRevision}
                />

                <RankingSchemaPreviewPanel
                  draft={draft}
                  catalogByTable={catalogByTable}
                  stateLabel={stateLabel}
                  hasUnsavedChanges={hasUnsavedChanges}
                />

                <RankingRevisionPanel
                  schemaName={selectedSchemaName}
                  latestVersion={latestSchemaVersion}
                  activeVersion={draft.version || latestSchemaVersion}
                  revisionVersionInput={revisionVersionInput}
                  revisionLoading={revisionQuery.isLoading}
                  revisionError={revisionError}
                  isInspectingRevision={isInspectingRevision}
                  onRevisionVersionInputChange={setRevisionVersionInput}
                  onLoadRevision={() => {
                    void handleLoadRevision();
                  }}
                  onLoadLatest={() => {
                    void handleLoadLatestRevision();
                  }}
                  onBranchRevision={handleBranchRevision}
                />

                <RankingDraftGeneratorPanel
                  plaintext={draftGenerationPlaintext}
                  nameHint={draftGenerationNameHint}
                  descriptionHint={draftGenerationDescriptionHint}
                  universeConfigNameHint={draftGenerationUniverseHint}
                  previewStrategyName={draftGenerationPreviewStrategyName}
                  previewAsOfDate={draftGenerationPreviewDate}
                  previewSampleLimit={draftGenerationPreviewSampleLimit}
                  currentUniverseConfigName={draft.config.universeConfigName}
                  universeConfigs={universeConfigs}
                  strategies={strategies}
                  result={draftGenerationResult}
                  pending={generateDraftMutation.isPending}
                  onPlaintextChange={setDraftGenerationPlaintext}
                  onNameHintChange={setDraftGenerationNameHint}
                  onDescriptionHintChange={setDraftGenerationDescriptionHint}
                  onUniverseConfigNameHintChange={setDraftGenerationUniverseHint}
                  onPreviewStrategyNameChange={setDraftGenerationPreviewStrategyName}
                  onPreviewAsOfDateChange={setDraftGenerationPreviewDate}
                  onPreviewSampleLimitChange={setDraftGenerationPreviewSampleLimit}
                  onGenerate={() => {
                    void handleGenerateDraft();
                  }}
                />

                <div className="flex justify-between gap-3 rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-3">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Schema Lifecycle
                    </div>
                    <p className="text-xs leading-4 text-muted-foreground">
                      Delete the currently loaded saved schema only after you have moved dependent
                      strategies away from it.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      void handleDeleteSchema();
                    }}
                    disabled={!selectedSchemaName || deleteMutation.isPending}
                  >
                    {deleteMutation.isPending ? 'Archiving...' : 'Archive Schema'}
                  </Button>
                </div>

                <Collapsible open={isAdvancedOpen} onOpenChange={setIsAdvancedOpen}>
                  <div className="rounded-md border border-mcm-walnut/20 bg-mcm-paper/60">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                          Advanced
                        </div>
                        <p className="text-xs leading-4 text-muted-foreground">
                          Inspect the normalized JSON payload without keeping it in view during
                          normal editing.
                        </p>
                      </div>
                      <CollapsibleTrigger asChild>
                        <Button type="button" variant="outline">
                          {isAdvancedOpen ? 'Hide JSON Preview' : 'Show JSON Preview'}
                        </Button>
                      </CollapsibleTrigger>
                    </div>
                    <CollapsibleContent>
                      <div className="px-3 pb-3">
                        <Textarea
                          id="ranking-config-preview"
                          readOnly
                          className="min-h-[220px] font-mono text-xs"
                          value={JSON.stringify(draft.config, null, 2)}
                        />
                      </div>
                    </CollapsibleContent>
                  </div>
                </Collapsible>
              </>
            )}
          </div>
        }
        rail={
          <RankingPreviewRail
            draft={draft}
            schemaLabel={selectedSchemaLabel}
            strategies={strategies}
            previewStrategyName={previewStrategyName}
            previewDate={previewDate}
            materializeStartDate={materializeStartDate}
            materializeEndDate={materializeEndDate}
            isPersistedSelection={isPersistedSelection}
            isInspectingRevision={isInspectingRevision}
            validationIssues={validationIssues}
            onPreviewStrategyNameChange={(value) => {
              setPreviewStrategyName(value);
              resetPreviewState();
            }}
            onPreviewDateChange={(value) => {
              setPreviewDate(value);
              resetPreviewState();
            }}
            onMaterializeStartDateChange={setMaterializeStartDate}
            onMaterializeEndDateChange={setMaterializeEndDate}
            onSave={() => saveMutation.mutate()}
            saveDisabled={saveDisabled}
            savePending={saveMutation.isPending}
            onPreview={() => previewMutation.mutate()}
            previewDisabled={previewDisabled}
            previewPending={previewMutation.isPending}
            onMaterialize={() => materializeMutation.mutate()}
            materializeDisabled={materializeDisabled}
            materializePending={materializeMutation.isPending}
            materializeResult={lastMaterializeResult}
            previewResult={previewMutation.data}
            previewIsStale={previewIsStale}
            readinessItems={readinessItems}
            attachedSchemaName={attachedSchemaName}
            strategyDetailLoading={selectedStrategyDetailQuery.isLoading}
            strategyDetailError={strategyDetailError}
            materializeBlockingReason={materializeBlockingReason}
            hasUnsavedChanges={hasUnsavedChanges}
            sticky
            className="xl:top-2 xl:max-h-[calc(100vh-13rem)]"
          />
        }
      />
      {confirmationDialog}
    </div>
  );
}
