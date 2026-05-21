import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Globe, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { PageHero } from '@/app/components/common/PageHero';
import { StatePanel } from '@/app/components/common/StatePanel';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import {
  ConfigurationPanelCard,
  ConfigurationStatusStrip,
  getConfigurationLibraryTableContainerProps
} from '@/features/configurations/components/ConfigurationWorkbench';
import { UniverseRuleBuilder } from '@/features/universes/components/UniverseRuleBuilder';
import {
  buildEmptyUniverse,
  collectUniverseFields,
  countUniverseConditions,
  summarizeUniverse
} from '@/features/universes/lib/universeUtils';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { Textarea } from '@/app/components/ui/textarea';
import { universeApi } from '@/services/universeApi';
import { rankingKeys, strategyKeys, universeKeys } from '@/services/queryKeyFactories';
import type {
  UniverseConfigDetail,
  UniverseConfigDraftGenerationResponse,
  UniverseConfigSummary
} from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

function buildEmptyUniverseConfig(): UniverseConfigDetail {
  return {
    name: '',
    description: '',
    version: 1,
    config: buildEmptyUniverse()
  };
}

const UNIVERSE_CONFIG_HELP = {
  universeName:
    'Stable identifier for the reusable universe. Ranking schemas and strategies reference this name, so saved names stay read-only.',
  description:
    'Desk-facing summary of the eligible symbol set, intended strategy family, and any liquidity or listing assumptions.',
  plaintextDescription:
    'Plain-English universe intent sent to the draft generator. It creates an unsaved rule tree that still requires review and explicit save.',
  definitionSummary: 'Human-readable summary of the active rule tree before save or preview.'
} as const;

function formatDeskTimestamp(value?: string | null) {
  if (!value) {
    return 'Unknown';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

interface UniverseConfigPageProps {
  embedded?: boolean;
}

interface UniverseLibraryTableProps {
  items: UniverseConfigSummary[];
  selectedName: string | null;
  isLoading: boolean;
  errorMessage?: string | null;
  onCreate: () => void;
  onSelect: (name: string) => void;
}

function UniverseLibraryTable({
  items,
  selectedName,
  isLoading,
  errorMessage,
  onCreate,
  onSelect
}: UniverseLibraryTableProps) {
  return (
    <ConfigurationPanelCard
      className="universe-shell-panel"
      title="Universe Library"
      kicker="Library"
      description="Saved eligibility definitions available for ranking schemas and strategy pins."
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Badge variant="secondary">{items.length} total</Badge>
          <Button type="button" variant="outline" size="sm" onClick={onCreate}>
            <Plus className="h-4 w-4" />
            New Universe
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <StatePanel
          tone="empty"
          title="Loading Universe Library"
          message="Fetching saved universe definitions."
        />
      ) : errorMessage ? (
        <StatePanel tone="error" title="Universe Library Unavailable" message={errorMessage} />
      ) : items.length === 0 ? (
        <StatePanel
          tone="empty"
          title="No Saved Universes"
          message="No saved universes yet. Start a new draft and publish it when the desk review is complete."
        />
      ) : (
        <Table
          aria-label="Universe Library"
          containerProps={getConfigurationLibraryTableContainerProps()}
        >
          <TableHeader className="sticky top-0 z-10">
            <TableRow>
              <TableHead>Status</TableHead>
              <TableHead>Universe</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Version</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const selected = selectedName === item.name;

              return (
                <TableRow key={item.name} data-state={selected ? 'selected' : undefined}>
                  <TableCell>
                    <Badge variant={selected ? 'default' : 'outline'}>
                      {selected ? 'Current' : 'Saved'}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-semibold">{item.name}</TableCell>
                  <TableCell className="max-w-[36rem] whitespace-normal text-muted-foreground">
                    {item.description || 'No desk note recorded.'}
                  </TableCell>
                  <TableCell>v{item.version}</TableCell>
                  <TableCell>{formatDeskTimestamp(item.updated_at)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant={selected ? 'secondary' : 'outline'}
                      size="sm"
                      disabled={selected}
                      aria-label={
                        selected ? `Current universe ${item.name}` : `Load universe ${item.name}`
                      }
                      onClick={() => onSelect(item.name)}
                    >
                      {selected ? 'Current' : 'Load'}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </ConfigurationPanelCard>
  );
}

export function UniverseConfigPage({ embedded = false }: UniverseConfigPageProps = {}) {
  const queryClient = useQueryClient();
  const [selectedUniverseName, setSelectedUniverseName] = useState<string | null>(null);
  const [hasAutoSelectedUniverse, setHasAutoSelectedUniverse] = useState(false);
  const [draft, setDraft] = useState<UniverseConfigDetail>(buildEmptyUniverseConfig());
  const [generationPrompt, setGenerationPrompt] = useState('');
  const [generationResult, setGenerationResult] =
    useState<UniverseConfigDraftGenerationResponse | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const {
    data: universes = [],
    isLoading,
    error
  } = useQuery({
    queryKey: universeKeys.all(),
    queryFn: () => universeApi.listUniverseConfigs()
  });

  const detailQuery = useQuery({
    queryKey: universeKeys.detail(selectedUniverseName),
    queryFn: () => universeApi.getUniverseConfigDetail(String(selectedUniverseName)),
    enabled: Boolean(selectedUniverseName)
  });

  useEffect(() => {
    if (!hasAutoSelectedUniverse && !selectedUniverseName && universes.length > 0) {
      setSelectedUniverseName(universes[0].name);
      setHasAutoSelectedUniverse(true);
    }
  }, [hasAutoSelectedUniverse, selectedUniverseName, universes]);

  useEffect(() => {
    if (detailQuery.data) {
      setDraft(detailQuery.data);
    }
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      universeApi.saveUniverseConfig({
        name: draft.name,
        description: draft.description,
        config: draft.config
      }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: universeKeys.all() }),
        queryClient.invalidateQueries({ queryKey: universeKeys.detail(draft.name) }),
        queryClient.invalidateQueries({ queryKey: rankingKeys.all() }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.all() })
      ]);
      setSelectedUniverseName(draft.name);
      setDraft((current) => ({ ...current, version: result.version }));
      toast.success(`Universe config ${draft.name} saved`);
    },
    onError: (saveError) => {
      toast.error(`Failed to save universe config: ${formatSystemStatusText(saveError)}`);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (name: string) => universeApi.deleteUniverseConfig(name),
    onSuccess: async (_, name) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: universeKeys.all() }),
        queryClient.invalidateQueries({ queryKey: universeKeys.detail(name) }),
        queryClient.invalidateQueries({ queryKey: rankingKeys.all() }),
        queryClient.invalidateQueries({ queryKey: strategyKeys.all() })
      ]);
      setSelectedUniverseName(null);
      setHasAutoSelectedUniverse(true);
      setDraft(buildEmptyUniverseConfig());
      toast.success(`Universe config ${name} archived`);
    },
    onError: (deleteError) => {
      toast.error(`Failed to delete universe config: ${formatSystemStatusText(deleteError)}`);
    }
  });

  const generateDraftMutation = useMutation({
    mutationFn: () =>
      universeApi.generateUniverseConfigDraft({
        plaintext: generationPrompt.trim(),
        nameHint: draft.name.trim() || null,
        descriptionHint: draft.description?.trim() || null,
        previewSampleLimit: 25
      }),
    onMutate: () => {
      setGenerationError(null);
      setGenerationResult(null);
    },
    onSuccess: (response) => {
      const wasEditingSavedUniverse = Boolean(selectedUniverseName);

      setSelectedUniverseName(null);
      setHasAutoSelectedUniverse(true);
      setGenerationResult(response);
      setDraft((current) => {
        const nextIdentity = response.draft.identity;
        return {
          ...current,
          name: wasEditingSavedUniverse || !current.name.trim() ? nextIdentity.name : current.name,
          description:
            wasEditingSavedUniverse || !(current.description || '').trim()
              ? nextIdentity.description
              : current.description,
          version: nextIdentity.version || 1,
          config: response.draft.config
        };
      });
      toast.success('Universe draft generated');
    },
    onError: (errorValue) => {
      setGenerationError(
        formatSystemStatusText(errorValue) || 'Failed to generate a universe draft.'
      );
    }
  });

  const handleCreateNew = () => {
    setSelectedUniverseName(null);
    setHasAutoSelectedUniverse(true);
    setGenerationResult(null);
    setGenerationError(null);
    setDraft(buildEmptyUniverseConfig());
  };

  const handleUniverseSelection = (value: string) => {
    setGenerationResult(null);
    setGenerationError(null);
    setHasAutoSelectedUniverse(true);
    setSelectedUniverseName(value);
  };

  const listError = formatSystemStatusText(error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const isSavedUniverseLoaded = Boolean(selectedUniverseName);
  const selectedUniverseLabel = selectedUniverseName || draft.name || 'New draft';
  const fieldCount = collectUniverseFields(draft.config.root).length;
  const conditionCount = countUniverseConditions(draft.config.root);
  const draftSummary = summarizeUniverse(draft.config);
  const generationPromptLength = generationPrompt.length;
  const canGenerateDraft =
    generationPrompt.trim().length > 0 &&
    generationPromptLength <= 4000 &&
    !generateDraftMutation.isPending;

  return (
    <div className={embedded ? 'space-y-6' : 'page-shell space-y-6'}>
      {!embedded && (
        <PageHero
          kicker="Universe Control Plane"
          title="Universe Configurations"
          subtitle="Define reusable symbol eligibility logic from Postgres gold data, validate the current matching set, and publish versioned definitions used by run configurations and ranking schemas."
          metrics={[
            {
              label: 'Saved Definitions',
              value: String(universes.length),
              detail: 'Versioned universes available for reuse.'
            },
            {
              label: 'Current Version',
              value: `v${draft.version || 1}`,
              detail: selectedUniverseName
                ? 'Published revision loaded in the editor.'
                : 'Draft version for a new universe.'
            },
            {
              label: 'Conditions',
              value: String(conditionCount),
              detail: 'Individual eligibility checks in the active rule tree.'
            },
            {
              label: 'Referenced Fields',
              value: String(fieldCount),
              detail: 'Public field ids currently used by the active definition.'
            }
          ]}
          metricsClassName="sm:grid-cols-2 xl:grid-cols-4"
        />
      )}

      <div className="workstation-shell">
        <ConfigurationStatusStrip
          items={[
            { label: 'Universe', value: selectedUniverseLabel, tone: 'focus' },
            {
              label: 'State',
              value: isSavedUniverseLoaded ? 'Published' : 'Unsaved',
              tone: isSavedUniverseLoaded ? 'success' : 'warning'
            },
            { label: 'Version', value: `v${draft.version || 1}` },
            { label: 'Scope', value: `${conditionCount}c / ${fieldCount}f` },
            {
              label: 'Source',
              value: draft.config.source || 'Unknown',
              tone: draft.config.source ? 'default' : 'warning'
            }
          ]}
        />

        <UniverseLibraryTable
          items={universes}
          selectedName={selectedUniverseName}
          isLoading={isLoading}
          errorMessage={listError}
          onCreate={handleCreateNew}
          onSelect={handleUniverseSelection}
        />

        <div className="space-y-2">
          {detailError ? (
            <StatePanel tone="error" title="Universe Detail Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isFetching && selectedUniverseName ? (
            <div className="rounded-lg border border-border/70 bg-muted/15 px-4 py-3 text-sm text-muted-foreground">
              Loading the selected universe definition into the editor.
            </div>
          ) : null}

          <ConfigurationPanelCard
            className="universe-shell-panel universe-shell-panel--editor"
            title="Universe Editor"
            kicker="Editor"
            description="Maintain the active definition, inspect its structure, and publish a versioned update."
            actions={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Badge variant="outline" className="w-fit gap-1.5 font-mono">
                  <Globe className="h-3.5 w-3.5" />
                  {selectedUniverseLabel}
                </Badge>
                {detailQuery.isFetching && selectedUniverseName ? (
                  <Badge variant="outline">Loading saved universe...</Badge>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending || !draft.name.trim()}
                >
                  <Save className="h-4 w-4" />
                  {saveMutation.isPending ? 'Saving...' : 'Save Universe'}
                </Button>
                {selectedUniverseName ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deleteMutation.mutate(selectedUniverseName)}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                    {deleteMutation.isPending ? 'Archiving...' : 'Archive Universe'}
                  </Button>
                ) : null}
              </div>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="universe-name"
                  label="Universe Name"
                  tooltip={UNIVERSE_CONFIG_HELP.universeName}
                />
                <Input
                  id="universe-name"
                  readOnly={Boolean(selectedUniverseName)}
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                  placeholder="e.g. large-cap-quality"
                />
              </div>
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="universe-description"
                  label="Description"
                  tooltip={UNIVERSE_CONFIG_HELP.description}
                />
                <Input
                  id="universe-description"
                  value={draft.description || ''}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value
                    }))
                  }
                  placeholder="Describe the eligible symbol set."
                />
              </div>
            </div>

            <div className="universe-summary-card rounded-xl border p-4">
              <MetadataLabel
                label="Definition summary"
                tooltip={UNIVERSE_CONFIG_HELP.definitionSummary}
                className="tracking-[0.08em]"
              />
              <div className="mt-2 text-sm font-medium text-foreground">{draftSummary}</div>
              <div className="mt-1 text-sm text-muted-foreground">
                Saved universes are reused by run configurations and ranking schemas after publish.
              </div>
            </div>
          </ConfigurationPanelCard>

          <ConfigurationPanelCard
            className="universe-section-card universe-section-card--draft"
            title="Plaintext Draft Generator"
            kicker="Draft Generator"
            description="Convert a plain-English universe description into an unsaved editor draft."
            actions={<Badge variant="outline">Unsaved Until Explicit Save</Badge>}
          >
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end">
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="universe-draft-generator-prompt"
                  label="Plaintext description"
                  tooltip={UNIVERSE_CONFIG_HELP.plaintextDescription}
                />
                <Textarea
                  id="universe-draft-generator-prompt"
                  className="min-h-[118px] border-border/70 bg-card text-sm leading-6"
                  value={generationPrompt}
                  onChange={(event) => setGenerationPrompt(event.target.value)}
                  maxLength={4000}
                  placeholder="US primary-listed active stocks with close above 10, 20-day dollar volume above 25M, and positive 126-day returns."
                />
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>Current name and description are sent as hints when present.</span>
                  <span className="font-mono">{generationPromptLength}/4000</span>
                </div>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={() => generateDraftMutation.mutate()}
                disabled={!canGenerateDraft}
              >
                <Sparkles className="h-4 w-4" />
                {generateDraftMutation.isPending ? 'Generating...' : 'Generate Draft'}
              </Button>
            </div>

            {generationError ? (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{generationError}</span>
              </div>
            ) : null}

            {generationResult ? (
              <div className="universe-result-card space-y-4 rounded-lg border p-4">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Draft applied
                    </div>
                    <p className="text-sm leading-6 text-muted-foreground">
                      {generationResult.explanation}
                    </p>
                  </div>
                  {generationResult.preview ? (
                    <Badge variant="outline" className="w-fit font-mono">
                      {generationResult.preview.symbolCount} symbols
                    </Badge>
                  ) : null}
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="universe-metric-card rounded-lg border p-3">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      Fields used
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {generationResult.fieldsUsed.length ? (
                        generationResult.fieldsUsed.map((fieldName) => (
                          <Badge
                            key={fieldName}
                            variant="outline"
                            className="max-w-full break-all font-mono"
                          >
                            {fieldName}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-sm text-muted-foreground">None</span>
                      )}
                    </div>
                  </div>

                  <div className="universe-metric-card rounded-lg border p-3">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      Assumptions
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {generationResult.assumptions.length ? (
                        generationResult.assumptions.map((assumption) => (
                          <div key={assumption}>{assumption}</div>
                        ))
                      ) : (
                        <div>No assumptions returned.</div>
                      )}
                    </div>
                  </div>

                  <div className="universe-metric-card rounded-lg border p-3">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      Warnings
                    </div>
                    <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {generationResult.warnings.length ? (
                        generationResult.warnings.map((warning) => (
                          <div key={warning}>{warning}</div>
                        ))
                      ) : (
                        <div>No warnings returned.</div>
                      )}
                    </div>
                  </div>
                </div>

                {generationResult.preview?.sampleSymbols.length ? (
                  <div className="universe-metric-card rounded-lg border p-3">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      Preview sample
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {generationResult.preview.sampleSymbols.map((symbol) => (
                        <Badge key={symbol} variant="outline" className="font-mono">
                          {symbol}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </ConfigurationPanelCard>

          <UniverseRuleBuilder
            value={draft.config}
            onChange={(nextValue) => setDraft((current) => ({ ...current, config: nextValue }))}
          />
        </div>
      </div>
    </div>
  );
}
