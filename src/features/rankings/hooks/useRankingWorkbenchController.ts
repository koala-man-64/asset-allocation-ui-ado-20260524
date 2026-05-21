import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useConfirmAction } from '@/app/components/common/ConfirmActionDialog';
import { coerceRegimeGate, normalizeRegimeGate } from '@/features/configurations/lib/regimeGate';
import {
  buildEmptySchema,
  serializeSchemaDetail
} from '@/features/rankings/components/rankingEditorUtils';
import { rankingKeys, strategyKeys, universeKeys } from '@/services/queryKeyFactories';
import { rankingApi } from '@/services/rankingApi';
import { strategyApi } from '@/services/strategyApi';
import { universeApi } from '@/services/universeApi';
import type {
  RankingCatalogColumn,
  RankingMaterializationSummary,
  RankingSchemaConfig,
  RankingSchemaDraftGenerationResponse,
  RankingSchemaDetail,
  RankingSchemaLibraryDetail,
  RankingSchemaRevision
} from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';
import { useRankingDraftEditor } from './useRankingDraftEditor';

function getInitialPreviewDate(): string {
  return new Date().toISOString().slice(0, 10);
}

type PendingWorkspaceLoad =
  | { kind: 'schema'; name: string }
  | { kind: 'revision'; name: string; version: number };

function normalizeRankingSchemaConfig(
  config?: RankingSchemaConfig | Partial<RankingSchemaDetail['config']> | null
): RankingSchemaDetail['config'] {
  const { regimeGate: _legacyRegimeGate, ...candidate } = (config ?? {}) as Partial<
    RankingSchemaDetail['config']
  > & { regimeGate?: unknown };

  return {
    ...candidate,
    groups: candidate.groups || [],
    overallTransforms: candidate.overallTransforms || []
  };
}

function coerceLegacyRegimeGate(source: {
  legacyRegimeGate?: unknown;
  regimeGate?: unknown;
  config?: { regimeGate?: unknown } | null;
}) {
  const candidate = source.legacyRegimeGate ?? source.regimeGate ?? source.config?.regimeGate;
  const normalized = normalizeRegimeGate(coerceRegimeGate(candidate));
  return normalized.blockedRegimes.length ? normalized : undefined;
}

function buildGeneratedDraft(result: RankingSchemaDraftGenerationResponse): RankingSchemaDetail {
  return {
    name: result.draft.identity.name,
    description: result.draft.identity.description || '',
    version: result.draft.identity.version,
    status: result.draft.identity.status || 'draft',
    intendedUse: result.draft.identity.intendedUse || 'research',
    thesis: result.draft.identity.thesis || '',
    whatToMonitor: result.draft.identity.whatToMonitor || [],
    config: normalizeRankingSchemaConfig(result.draft.config)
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
      legacyRegimeGate: coerceLegacyRegimeGate({
        legacyRegimeGate: source.rankingSchema.legacyRegimeGate,
        regimeGate: source.rankingSchema.regimeGate,
        config: activeRevision?.config
      }),
      config: normalizeRankingSchemaConfig(
        activeRevision?.config || {
          universeConfigName: undefined,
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
    legacyRegimeGate: coerceLegacyRegimeGate(source),
    config: normalizeRankingSchemaConfig(source.config)
  };
}

export interface RankingWorkbenchController {
  confirmationDialog: ReactNode;
  draftEditor: ReturnType<typeof useRankingDraftEditor>;
  isCreatingNew: boolean;
  selectedSchemaName: string | null;
  inspectedRevisionVersion: number | null;
  revisionVersionInput: string;
  previewStrategyName: string;
  previewDate: string;
  previewSignature: string;
  previewIsStale: boolean;
  lastMaterializeResult: RankingMaterializationSummary | null;
  materializeStartDate: string;
  materializeEndDate: string;
  draftGenerationPlaintext: string;
  draftGenerationNameHint: string;
  draftGenerationDescriptionHint: string;
  draftGenerationUniverseHint: string;
  draftGenerationPreviewStrategyName: string;
  draftGenerationPreviewDate: string;
  draftGenerationPreviewSampleLimit: string;
  draftGenerationResult: RankingSchemaDraftGenerationResponse | null;
  schemas: Awaited<ReturnType<typeof rankingApi.listRankingSchemas>>;
  strategies: Awaited<ReturnType<typeof strategyApi.listStrategies>>;
  universeConfigs: Awaited<ReturnType<typeof universeApi.listUniverseConfigs>>;
  rankingCatalog: Awaited<ReturnType<typeof rankingApi.getRankingCatalog>> | undefined;
  catalogByTable: Map<string, RankingCatalogColumn[]>;
  tableNames: string[];
  detailQuery: UseQueryResult<RankingSchemaLibraryDetail, Error>;
  revisionQuery: UseQueryResult<RankingSchemaRevision, Error>;
  selectedStrategyDetailQuery: UseQueryResult<
    Awaited<ReturnType<typeof strategyApi.getStrategyDetail>>,
    Error
  >;
  saveMutation: UseMutationResult<
    Awaited<ReturnType<typeof rankingApi.saveRankingSchema>>,
    Error,
    void
  >;
  deleteMutation: UseMutationResult<
    Awaited<ReturnType<typeof rankingApi.deleteRankingSchema>>,
    Error,
    string
  >;
  previewMutation: UseMutationResult<
    Awaited<ReturnType<typeof rankingApi.previewRanking>>,
    Error,
    void
  >;
  materializeMutation: UseMutationResult<
    RankingMaterializationSummary,
    Error,
    void
  >;
  generateDraftMutation: UseMutationResult<
    RankingSchemaDraftGenerationResponse,
    Error,
    void
  >;
  listError: string;
  detailError: string;
  revisionError: string;
  catalogError: string;
  strategyDetailError: string;
  latestSchemaVersion: number;
  selectedSchemaLabel: string;
  isInspectingRevision: boolean;
  isPersistedSelection: boolean;
  attachedSchemaName: string | null;
  attachedSchemaVersion: number | null;
  previewResult: Awaited<ReturnType<typeof rankingApi.previewRanking>> | undefined;
  resetPreviewState: () => void;
  openNewDraft: () => Promise<void>;
  loadSchema: (name: string) => Promise<void>;
  handleSave: () => void;
  handlePreview: () => void;
  handleMaterialize: () => void;
  handleGenerateDraft: () => Promise<void>;
  handleLoadRevision: () => Promise<void>;
  handleLoadLatestRevision: () => Promise<void>;
  handleBranchRevision: () => void;
  handleDeleteSchema: () => Promise<void>;
  setRevisionVersionInput: (value: string) => void;
  setPreviewStrategyName: (value: string) => void;
  setPreviewDate: (value: string) => void;
  setMaterializeStartDate: (value: string) => void;
  setMaterializeEndDate: (value: string) => void;
  setDraftGenerationPlaintext: (value: string) => void;
  setDraftGenerationNameHint: (value: string) => void;
  setDraftGenerationDescriptionHint: (value: string) => void;
  setDraftGenerationUniverseHint: (value: string) => void;
  setDraftGenerationPreviewStrategyName: (value: string) => void;
  setDraftGenerationPreviewDate: (value: string) => void;
  setDraftGenerationPreviewSampleLimit: (value: string) => void;
}

export function useRankingWorkbenchController(): RankingWorkbenchController {
  const queryClient = useQueryClient();
  const draftEditor = useRankingDraftEditor(buildEmptySchema());
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [selectedSchemaName, setSelectedSchemaName] = useState<string | null>(null);
  const [inspectedRevisionVersion, setInspectedRevisionVersion] = useState<number | null>(null);
  const [revisionVersionInput, setRevisionVersionInput] = useState('');
  const [previewStrategyName, setPreviewStrategyNameState] = useState('');
  const [previewDate, setPreviewDateState] = useState(getInitialPreviewDate);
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
  const [pendingWorkspaceLoad, setPendingWorkspaceLoad] = useState<PendingWorkspaceLoad | null>(
    null
  );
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

  const tableNames = rankingCatalog?.tables.map((table) => table.name) || [];

  const resetPreviewState = () => {
    setLastPreviewSignature(null);
  };

  const clearTransientState = (options?: { preserveDraftGenerationResult?: boolean }) => {
    setLastMaterializeResult(null);
    resetPreviewState();
    if (!options?.preserveDraftGenerationResult) {
      setDraftGenerationResult(null);
    }
  };

  const applyLoadedWorkspace = (
    nextDraft: RankingSchemaDetail,
    options: {
      nextSelectedSchemaName: string | null;
      nextIsCreatingNew: boolean;
      nextInspectedRevisionVersion?: number | null;
      nextRevisionVersionInput?: string;
      preserveDraftGenerationResult?: boolean;
    }
  ) => {
    draftEditor.hydrateDraft(nextDraft);
    setSelectedSchemaName(options.nextSelectedSchemaName);
    setIsCreatingNew(options.nextIsCreatingNew);
    setInspectedRevisionVersion(options.nextInspectedRevisionVersion ?? null);
    if (options.nextRevisionVersionInput !== undefined) {
      setRevisionVersionInput(options.nextRevisionVersionInput);
    }
    clearTransientState({
      preserveDraftGenerationResult: options.preserveDraftGenerationResult
    });
  };

  useEffect(() => {
    if (pendingWorkspaceLoad?.kind === 'schema' && detailQuery.data) {
      const nextDraft = toRankingDraft(detailQuery.data);
      applyLoadedWorkspace(nextDraft, {
        nextSelectedSchemaName: detailQuery.data.rankingSchema.name,
        nextIsCreatingNew: false,
        nextRevisionVersionInput: String(nextDraft.version || 1)
      });
      setPendingWorkspaceLoad(null);
    }
  }, [detailQuery.data, pendingWorkspaceLoad]);

  useEffect(() => {
    if (pendingWorkspaceLoad?.kind === 'revision' && revisionQuery.data) {
      applyLoadedWorkspace(toRankingDraft(revisionQuery.data), {
        nextSelectedSchemaName: revisionQuery.data.name,
        nextIsCreatingNew: false,
        nextInspectedRevisionVersion: pendingWorkspaceLoad.version,
        nextRevisionVersionInput: String(pendingWorkspaceLoad.version)
      });
      setPendingWorkspaceLoad(null);
    }
  }, [pendingWorkspaceLoad, revisionQuery.data]);

  useEffect(() => {
    if (!previewStrategyName && strategies.length > 0) {
      setPreviewStrategyNameState(strategies[0].name);
      setDraftGenerationPreviewStrategyName(strategies[0].name);
    }
  }, [previewStrategyName, strategies]);

  useEffect(() => {
    if (!draftGenerationPreviewStrategyName && previewStrategyName) {
      setDraftGenerationPreviewStrategyName(previewStrategyName);
    }
  }, [draftGenerationPreviewStrategyName, previewStrategyName]);

  useEffect(() => {
    if (selectedSchemaName || isCreatingNew || schemas.length === 0 || pendingWorkspaceLoad) {
      return;
    }

    const nextSchemaName = schemas[0]?.name ?? null;
    if (!nextSchemaName) {
      return;
    }

    setSelectedSchemaName(nextSchemaName);
    setPendingWorkspaceLoad({ kind: 'schema', name: nextSchemaName });
  }, [isCreatingNew, pendingWorkspaceLoad, schemas, selectedSchemaName]);

  const confirmLeaveCurrentDraft = async (
    description = 'Discard the current unsaved ranking changes and switch workspaces?'
  ) => {
    if (!draftEditor.hasUnsavedChanges) {
      return true;
    }

    return confirmAction({
      title: 'Discard Ranking Changes',
      description,
      confirmLabel: 'Discard Changes',
      cancelLabel: 'Keep Editing',
      tone: 'destructive'
    });
  };

  const openNewDraft = async () => {
    if (!(await confirmLeaveCurrentDraft())) {
      return;
    }

    const emptyDraft = buildEmptySchema(rankingCatalog);
    applyLoadedWorkspace(emptyDraft, {
      nextSelectedSchemaName: null,
      nextIsCreatingNew: true,
      nextRevisionVersionInput: ''
    });
    setPendingWorkspaceLoad(null);
    setPreviewDateState(getInitialPreviewDate());
  };

  const loadSchema = async (name: string) => {
    if (!isCreatingNew && selectedSchemaName === name && inspectedRevisionVersion === null) {
      return;
    }

    if (!(await confirmLeaveCurrentDraft())) {
      return;
    }

    setSelectedSchemaName(name);
    setIsCreatingNew(false);
    setInspectedRevisionVersion(null);
    setRevisionVersionInput('');
    setPendingWorkspaceLoad({ kind: 'schema', name });
    clearTransientState();
  };

  const previewSignature = useMemo(
    () =>
      JSON.stringify({
        strategyName: previewStrategyName,
        asOfDate: previewDate,
        schema: draftEditor.persistedDraft.config
      }),
    [draftEditor.persistedDraft.config, previewDate, previewStrategyName]
  );

  const saveMutation = useMutation({
    mutationFn: () => rankingApi.saveRankingSchema(draftEditor.persistedDraft),
    onSuccess: async (result) => {
      const savedDraft = {
        ...draftEditor.persistedDraft,
        version: result.version
      };

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rankingKeys.all() }),
        queryClient.invalidateQueries({ queryKey: rankingKeys.detail(savedDraft.name) }),
        queryClient.invalidateQueries({
          queryKey: rankingKeys.revision(savedDraft.name, savedDraft.version)
        }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.all() })
      ]);

      applyLoadedWorkspace(savedDraft, {
        nextSelectedSchemaName: savedDraft.name,
        nextIsCreatingNew: false,
        nextRevisionVersionInput: String(savedDraft.version || 1)
      });
      toast.success(`Ranking schema ${savedDraft.name} saved`);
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
      if (nextSchemaName) {
        setSelectedSchemaName(nextSchemaName);
        setPendingWorkspaceLoad({ kind: 'schema', name: nextSchemaName });
        setIsCreatingNew(false);
        setInspectedRevisionVersion(null);
        setRevisionVersionInput('');
      } else {
        applyLoadedWorkspace(buildEmptySchema(rankingCatalog), {
          nextSelectedSchemaName: null,
          nextIsCreatingNew: true,
          nextRevisionVersionInput: ''
        });
        setPendingWorkspaceLoad(null);
      }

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
        schema: draftEditor.persistedDraft.config,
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
        universeConfigNameHint:
          trimmedUniverseHint || draftEditor.persistedDraft.config.universeConfigName || null,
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
      const generatedDraft = buildGeneratedDraft(result);
      applyLoadedWorkspace(generatedDraft, {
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
    if (!draftGenerationPlaintext.trim()) {
      return;
    }
    if (
      !(await confirmLeaveCurrentDraft(
        'Discard the current unsaved ranking changes and apply a generated draft?'
      ))
    ) {
      return;
    }

    generateDraftMutation.mutate();
  };

  const listError = formatSystemStatusText(schemasError);
  const detailError = formatSystemStatusText(detailQuery.error);
  const revisionError = formatSystemStatusText(revisionQuery.error);
  const catalogError = formatSystemStatusText(rankingCatalogError);
  const strategyDetailError = formatSystemStatusText(selectedStrategyDetailQuery.error);
  const latestSchemaVersion =
    detailQuery.data?.rankingSchema.version ||
    detailQuery.data?.activeRevision?.version ||
    schemas.find((schema) => schema.name === selectedSchemaName)?.version ||
    draftEditor.persistedDraft.version ||
    1;
  const isInspectingRevision = inspectedRevisionVersion !== null;
  const isPersistedSelection =
    Boolean(selectedSchemaName) && !isCreatingNew && !isInspectingRevision;
  const selectedSchemaLabel =
    inspectedRevisionVersion !== null
      ? `${draftEditor.persistedDraft.name || selectedSchemaName || 'Ranking configuration'} v${draftEditor.persistedDraft.version || inspectedRevisionVersion}`
      : draftEditor.persistedDraft.name || selectedSchemaName || 'New ranking configuration';
  const attachedSchemaName = selectedStrategyDetailQuery.data?.config.rankingSchemaName || null;
  const attachedSchemaVersion =
    selectedStrategyDetailQuery.data?.config.componentRefs?.ranking?.version ??
    selectedStrategyDetailQuery.data?.config.rankingSchemaVersion ??
    null;
  const previewIsStale =
    Boolean(previewMutation.data) && lastPreviewSignature !== previewSignature;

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
      setPendingWorkspaceLoad({ kind: 'schema', name: selectedSchemaName });
      clearTransientState();
      return;
    }
    setInspectedRevisionVersion(nextVersion);
    setPendingWorkspaceLoad({ kind: 'revision', name: selectedSchemaName, version: nextVersion });
    clearTransientState();
  };

  const handleLoadLatestRevision = async () => {
    if (
      !(await confirmLeaveCurrentDraft(
        'Discard the current workspace and reload the latest saved schema?'
      ))
    ) {
      return;
    }

    if (!selectedSchemaName) {
      return;
    }

    setInspectedRevisionVersion(null);
    setRevisionVersionInput(String(latestSchemaVersion));
    setPendingWorkspaceLoad({ kind: 'schema', name: selectedSchemaName });
    clearTransientState();
  };

  const handleBranchRevision = () => {
    const branchedDraft = JSON.parse(
      serializeSchemaDetail(draftEditor.persistedDraft)
    ) as RankingSchemaDetail;
    applyLoadedWorkspace(branchedDraft, {
      nextSelectedSchemaName: null,
      nextIsCreatingNew: true,
      nextRevisionVersionInput: ''
    });
    toast.success(`Branched ${branchedDraft.name} v${branchedDraft.version} into a new draft`);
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

  const setPreviewStrategyName = (value: string) => {
    setPreviewStrategyNameState(value);
    resetPreviewState();
  };

  const setPreviewDate = (value: string) => {
    setPreviewDateState(value);
    resetPreviewState();
  };

  return {
    confirmationDialog,
    draftEditor,
    isCreatingNew,
    selectedSchemaName,
    inspectedRevisionVersion,
    revisionVersionInput,
    previewStrategyName,
    previewDate,
    previewSignature,
    previewIsStale,
    lastMaterializeResult,
    materializeStartDate,
    materializeEndDate,
    draftGenerationPlaintext,
    draftGenerationNameHint,
    draftGenerationDescriptionHint,
    draftGenerationUniverseHint,
    draftGenerationPreviewStrategyName,
    draftGenerationPreviewDate,
    draftGenerationPreviewSampleLimit,
    draftGenerationResult,
    schemas,
    strategies,
    universeConfigs,
    rankingCatalog,
    catalogByTable,
    tableNames,
    detailQuery,
    revisionQuery,
    selectedStrategyDetailQuery,
    saveMutation,
    deleteMutation,
    previewMutation,
    materializeMutation,
    generateDraftMutation,
    listError,
    detailError,
    revisionError,
    catalogError,
    strategyDetailError,
    latestSchemaVersion,
    selectedSchemaLabel,
    isInspectingRevision,
    isPersistedSelection,
    attachedSchemaName,
    attachedSchemaVersion,
    previewResult: previewMutation.data,
    resetPreviewState,
    openNewDraft,
    loadSchema,
    handleSave: () => saveMutation.mutate(),
    handlePreview: () => previewMutation.mutate(),
    handleMaterialize: () => materializeMutation.mutate(),
    handleGenerateDraft,
    handleLoadRevision,
    handleLoadLatestRevision,
    handleBranchRevision,
    handleDeleteSchema,
    setRevisionVersionInput,
    setPreviewStrategyName,
    setPreviewDate,
    setMaterializeStartDate,
    setMaterializeEndDate,
    setDraftGenerationPlaintext,
    setDraftGenerationNameHint,
    setDraftGenerationDescriptionHint,
    setDraftGenerationUniverseHint,
    setDraftGenerationPreviewStrategyName,
    setDraftGenerationPreviewDate,
    setDraftGenerationPreviewSampleLimit
  };
}
