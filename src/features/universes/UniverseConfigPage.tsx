import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Globe, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { PageHero } from '@/app/components/common/PageHero';
import { StatePanel } from '@/app/components/common/StatePanel';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { UniverseRuleBuilder } from '@/features/universes/components/UniverseRuleBuilder';
import {
  buildEmptyUniverse,
  collectUniverseFields,
  countUniverseConditions,
  summarizeUniverse
} from '@/features/universes/lib/universeUtils';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { Textarea } from '@/app/components/ui/textarea';
import { universeApi } from '@/services/universeApi';
import { rankingKeys, strategyKeys, universeKeys } from '@/services/queryKeyFactories';
import type { UniverseConfigDetail, UniverseConfigDraftGenerationResponse } from '@/types/strategy';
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
  savedUniverse:
    'Saved universe definition loaded into the editor. Selecting an existing universe edits a versioned symbol-eligibility rule set; New draft starts an unsaved definition.',
  universeName:
    'Stable identifier for the reusable universe. Ranking schemas and strategies reference this name, so saved names stay read-only.',
  description:
    'Desk-facing summary of the eligible symbol set, intended strategy family, and any liquidity or listing assumptions.',
  version:
    'Current saved revision loaded in the editor. Strategies and ranking schemas can pin exact versions for reproducibility.',
  source:
    'Upstream data layer used by the universe rules. This editor builds eligibility from Postgres gold data.',
  currentScope:
    'Count of active rule conditions and referenced fields. More restrictive rules narrow breadth and can raise concentration risk.',
  plaintextDescription:
    'Plain-English universe intent sent to the draft generator. It creates an unsaved rule tree that still requires review and explicit save.',
  serializedDefinition:
    'Read-only normalized JSON for the active universe rule tree. Use it to inspect exactly what will be persisted.',
  definitionSummary: 'Human-readable summary of the active rule tree before save or preview.'
} as const;

interface UniverseConfigPageProps {
  embedded?: boolean;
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
    if (value === '__new__') {
      handleCreateNew();
      return;
    }
    setGenerationResult(null);
    setGenerationError(null);
    setHasAutoSelectedUniverse(true);
    setSelectedUniverseName(value);
  };

  const listError = formatSystemStatusText(error);
  const detailError = formatSystemStatusText(detailQuery.error);
  const isSavedUniverseLoaded = Boolean(selectedUniverseName);
  const selectedUniverseLabel = selectedUniverseName || draft.name || 'New draft';
  const universeSelectorValue = selectedUniverseName ?? '__new__';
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

      <Card className="universe-shell-panel universe-shell-panel--editor mcm-panel">
        <CardHeader className="universe-panel-header gap-5">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 flex-1 space-y-4">
              <div className="space-y-1">
                <CardTitle className="text-lg font-semibold">Universe Editor</CardTitle>
                <CardDescription>
                  Maintain the active definition, inspect its structure, and publish a versioned
                  update.
                </CardDescription>
              </div>

              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="universe-selector"
                  label="Saved universe"
                  tooltip={UNIVERSE_CONFIG_HELP.savedUniverse}
                />
                <Select value={universeSelectorValue} onValueChange={handleUniverseSelection}>
                  <SelectTrigger id="universe-selector" aria-label="Saved universe">
                    <SelectValue placeholder="Select a saved universe" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__new__">New draft</SelectItem>
                    {universes.map((universe) => (
                      <SelectItem key={universe.name} value={universe.name}>
                        {universe.name} (v{universe.version})
                      </SelectItem>
                    ))}
                    {isLoading && universes.length === 0 ? (
                      <SelectItem value="__loading__" disabled>
                        Loading saved universes...
                      </SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
                {listError ? (
                  <StatePanel
                    tone="error"
                    title="Saved universes unavailable"
                    message={listError}
                  />
                ) : universes.length === 0 && !isLoading ? (
                  <div className="text-sm text-muted-foreground">
                    No saved universes yet. Working in draft mode.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-3 xl:items-end">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="w-fit gap-1.5 font-mono">
                  <Globe className="h-3.5 w-3.5" />
                  {selectedUniverseLabel}
                </Badge>
                <Badge variant="outline" className="font-mono">
                  v{draft.version || 1}
                </Badge>
                <Badge variant="outline">
                  {isSavedUniverseLoaded ? 'Published definition' : 'Unsaved draft'}
                </Badge>
                {detailQuery.isFetching && selectedUniverseName ? (
                  <Badge variant="outline">Loading saved universe...</Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={handleCreateNew}>
                  <Plus className="h-4 w-4" />
                  New
                </Button>
                <Button
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending || !draft.name.trim()}
                >
                  {saveMutation.isPending ? 'Saving...' : 'Save'}
                </Button>
                {selectedUniverseName ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => deleteMutation.mutate(selectedUniverseName)}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="h-4 w-4" />
                    {deleteMutation.isPending ? 'Archiving...' : 'Archive'}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6">
          {detailError ? (
            <StatePanel tone="error" title="Universe Detail Unavailable" message={detailError} />
          ) : null}

          {detailQuery.isFetching && selectedUniverseName ? (
            <div className="rounded-lg border border-border/70 bg-muted/15 px-4 py-3 text-sm text-muted-foreground">
              Loading the selected universe definition into the editor.
            </div>
          ) : null}

          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="space-y-4">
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
                    Saved universes are reused by run configurations and ranking schemas after
                    publish.
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <div className="universe-metric-card rounded-xl border px-4 py-3">
                  <MetadataLabel
                    label="Version"
                    tooltip={UNIVERSE_CONFIG_HELP.version}
                    className="tracking-[0.08em]"
                  />
                  <div className="mt-2 font-mono text-lg font-semibold text-foreground">
                    v{draft.version || 1}
                  </div>
                </div>
                <div className="universe-metric-card rounded-xl border px-4 py-3">
                  <MetadataLabel
                    label="Source"
                    tooltip={UNIVERSE_CONFIG_HELP.source}
                    className="tracking-[0.08em]"
                  />
                  <div className="mt-2 font-mono text-lg font-semibold text-foreground">
                    {draft.config.source}
                  </div>
                </div>
                <div className="universe-metric-card rounded-xl border px-4 py-3">
                  <MetadataLabel
                    label="Current scope"
                    tooltip={UNIVERSE_CONFIG_HELP.currentScope}
                    className="tracking-[0.08em]"
                  />
                  <div className="mt-2 text-sm font-medium text-foreground">
                    {conditionCount} conditions across {fieldCount} fields
                  </div>
                </div>
              </div>
            </div>

            <div className="universe-section-card universe-section-card--draft rounded-xl border p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <Sparkles className="h-4 w-4" />
                    Plaintext Draft Generator
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Convert a plain-English universe description into an unsaved editor draft.
                  </p>
                </div>
                <Badge variant="outline" className="w-fit">
                  Unsaved until explicit save
                </Badge>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-end">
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
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{generationError}</span>
                </div>
              ) : null}

              {generationResult ? (
                <div className="universe-result-card mt-4 space-y-4 rounded-lg border p-4">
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
            </div>

            <UniverseRuleBuilder
              value={draft.config}
              onChange={(nextValue) => setDraft((current) => ({ ...current, config: nextValue }))}
            />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
              <div className="space-y-2">
                <FieldLabel
                  htmlFor="universe-config-preview"
                  label="Serialized Definition"
                  tooltip={UNIVERSE_CONFIG_HELP.serializedDefinition}
                />
                <Textarea
                  id="universe-config-preview"
                  readOnly
                  className="min-h-[220px] border-border/70 bg-background font-mono text-xs leading-5"
                  value={JSON.stringify(draft.config, null, 2)}
                />
              </div>
            </div>
          </>
        </CardContent>
      </Card>
    </div>
  );
}
