import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Eye, Plus, Trash2 } from 'lucide-react';

import { StatePanel } from '@/app/components/common/StatePanel';
import { FieldLabel, HelpTooltip, InlineFieldHelp } from '@/app/components/common/FieldHelp';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Textarea } from '@/app/components/ui/textarea';
import { cn } from '@/app/components/ui/utils';
import { universeApi } from '@/services/universeApi';
import type {
  UniverseCatalogResponse,
  UniverseCondition,
  UniverseConditionOperator,
  UniverseDefinition,
  UniverseFieldDefinition,
  UniverseGroup,
  UniverseNode,
  UniversePreviewResponse,
  UniversePreviewRow,
  UniverseValueKind
} from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

import {
  buildEmptyUniverseCondition,
  buildEmptyUniverseGroup,
  cloneUniverse,
  collectUniverseFields,
  coerceDraftValue,
  countUniverseConditions,
  formatUniverseOperator,
  isMultiValueOperator,
  isNullOperator,
  isUniverseGroup
} from '@/features/universes/lib/universeUtils';

type NodePath = number[];

const selectClassName =
  'h-10 w-full rounded-lg border border-border bg-input-background px-3 text-sm text-foreground shadow-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50';
const compactSelectClassName = cn(selectClassName, 'h-8 rounded-sm px-2 text-xs');

const sectionClassName = 'universe-section-card rounded-xl border shadow-sm';
const surfaceClassName = 'universe-condition-card rounded-md border';

const UNIVERSE_RULE_HELP = {
  values:
    'Allowed values for a multi-value condition. Enter one value per line or comma-separated; each value is coerced to the selected field type.',
  value:
    'Comparison value for this condition. The input type follows the selected field kind from the universe catalog.',
  field:
    'Postgres gold catalog field used for symbol eligibility. This choice determines value type, allowed operators, and data lineage.',
  operator:
    'Boolean comparison applied to the selected field. Null and multi-value operators change whether a value editor is required.',
  groupOperator:
    'Controls how child clauses combine. Match all is restrictive; Match any broadens eligibility and may increase portfolio breadth.',
  previewUniverse:
    'Runs the current unsaved rule tree through the preview endpoint using latest available gold rows and a sample limit.',
  previewAsOf:
    'Timestamp or date returned by the preview endpoint. Treat sampled or stale previews as inspection aids, not complete production coverage.',
  fieldsUsed:
    'Catalog field ids referenced by the current preview result. Use them to verify lineage before saving the universe.'
} as const;

interface UniverseRuleBuilderProps {
  value: UniverseDefinition;
  onChange: (nextValue: UniverseDefinition) => void;
}

function getNodeAtPath(root: UniverseGroup, path: NodePath): UniverseNode {
  let current: UniverseNode = root;
  for (const index of path) {
    if (!isUniverseGroup(current) || !current.clauses[index]) {
      throw new Error(`Invalid universe path: ${path.join('.')}`);
    }
    current = current.clauses[index];
  }
  return current;
}

function updateNodeAtPath(
  universe: UniverseDefinition,
  path: NodePath,
  updater: (node: UniverseNode) => UniverseNode
): UniverseDefinition {
  const nextUniverse = cloneUniverse(universe);
  if (path.length === 0) {
    nextUniverse.root = updater(nextUniverse.root) as UniverseGroup;
    return nextUniverse;
  }

  const parentPath = path.slice(0, -1);
  const nodeIndex = path[path.length - 1];
  const parentNode = getNodeAtPath(nextUniverse.root, parentPath);
  if (!isUniverseGroup(parentNode)) {
    throw new Error(`Universe path does not resolve to a group: ${parentPath.join('.')}`);
  }
  parentNode.clauses[nodeIndex] = updater(parentNode.clauses[nodeIndex]);
  return nextUniverse;
}

function addClauseAtPath(
  universe: UniverseDefinition,
  path: NodePath,
  clause: UniverseNode
): UniverseDefinition {
  return updateNodeAtPath(universe, path, (node) => {
    if (!isUniverseGroup(node)) {
      throw new Error(`Cannot add a clause to a condition node: ${path.join('.')}`);
    }
    return {
      ...node,
      clauses: [...node.clauses, clause]
    };
  });
}

function removeNodeAtPath(universe: UniverseDefinition, path: NodePath): UniverseDefinition {
  if (path.length === 0) {
    return universe;
  }
  const nextUniverse = cloneUniverse(universe);
  const parentPath = path.slice(0, -1);
  const nodeIndex = path[path.length - 1];
  const parentNode = getNodeAtPath(nextUniverse.root, parentPath);
  if (!isUniverseGroup(parentNode)) {
    throw new Error(`Universe path does not resolve to a group: ${parentPath.join('.')}`);
  }
  parentNode.clauses.splice(nodeIndex, 1);
  return nextUniverse;
}

function getCatalogField(
  catalog: UniverseCatalogResponse | undefined,
  fieldName: string
): UniverseFieldDefinition | null {
  return catalog?.fields.find((field) => field.id === fieldName) || null;
}

function toMultiValueText(values: UniverseCondition['values']): string {
  if (!values?.length) return '';
  return values.map((value) => String(value)).join('\n');
}

function parseMultiValueText(raw: string, kind: UniverseValueKind) {
  return raw
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => coerceDraftValue(item, kind));
}

function formatPreviewPrice(value?: number | null): string {
  if (value === null || value === undefined) return '--';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

function formatPreviewVolume(value?: number | null): string {
  if (value === null || value === undefined) return '--';
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0
  }).format(value);
}

function formatPreviewText(value?: string | null): string {
  return value?.trim() || '--';
}

function formatPreviewAsOf(value?: string | null): string {
  if (!value) return 'Latest available gold rows';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: value.includes('T') ? 'short' : undefined
  }).format(parsed);
}

function renderPreviewTableRows(
  rows: UniversePreviewRow[],
  { loading, emptyMessage }: { loading: boolean; emptyMessage: string }
) {
  if (rows.length) {
    return rows.map((row) => (
      <tr key={row.symbol} className="border-b border-border/80 last:border-b-0">
        <td className="border-r border-border/80 bg-card px-3 py-2 font-semibold text-foreground last:border-r-0">
          {row.symbol}
        </td>
        <td className="border-r border-border/80 bg-card px-3 py-2 text-foreground last:border-r-0">
          {formatPreviewText(row.name)}
        </td>
        <td className="border-r border-border/80 bg-card px-3 py-2 text-foreground last:border-r-0">
          {formatPreviewText(row.sector)}
        </td>
        <td className="border-r border-border/80 bg-card px-3 py-2 text-foreground last:border-r-0">
          {formatPreviewText(row.industry)}
        </td>
        <td className="border-r border-border/80 bg-card px-3 py-2 text-foreground last:border-r-0">
          {formatPreviewText(row.country)}
        </td>
        <td className="border-r border-border/80 bg-card px-3 py-2 text-right text-foreground last:border-r-0">
          {formatPreviewPrice(row.close)}
        </td>
        <td className="bg-card px-3 py-2 text-right text-foreground">
          {formatPreviewVolume(row.volume)}
        </td>
      </tr>
    ));
  }

  if (loading) {
    return Array.from({ length: 6 }).map((_, index) => (
      <tr key={`skeleton-${index}`} className="border-b border-border/80 last:border-b-0">
        <td colSpan={7} className="bg-card px-3 py-2">
          <div className="h-4 w-full animate-pulse rounded bg-muted/40" />
        </td>
      </tr>
    ));
  }

  return (
    <tr>
      <td colSpan={7} className="bg-card px-3 py-6 text-center text-sm text-muted-foreground">
        {emptyMessage}
      </td>
    </tr>
  );
}

export function UniverseRuleBuilder({ value, onChange }: UniverseRuleBuilderProps) {
  const [preview, setPreview] = useState<UniversePreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [lastPreviewValueKey, setLastPreviewValueKey] = useState<string | null>(null);
  const conditionCount = countUniverseConditions(value.root);
  const fieldCount = collectUniverseFields(value.root).length;
  const valueKey = JSON.stringify(value);
  const previewRows = preview?.rows || [];
  const previewWarnings = preview?.warnings || [];
  const rowsShown = previewRows.length;
  const isPreviewStale = Boolean(
    preview && lastPreviewValueKey && lastPreviewValueKey !== valueKey
  );

  const catalogQuery = useQuery({
    queryKey: ['universes', 'catalog'],
    queryFn: () => universeApi.getUniverseCatalog()
  });

  const previewMutation = useMutation({
    mutationFn: ({ universe }: { universe: UniverseDefinition; valueKey: string }) =>
      universeApi.previewUniverse({
        universe,
        sampleLimit: 12
      }),
    onSuccess: (response, variables) => {
      setPreview(response);
      setPreviewError(null);
      setLastPreviewValueKey(variables.valueKey);
    },
    onError: (error) => {
      setPreviewError(formatSystemStatusText(error) || 'Unable to preview the current universe.');
    }
  });

  useEffect(() => {
    setPreviewError(null);
  }, [valueKey]);

  const showPreviewTableShell = Boolean(preview) || previewMutation.isPending;

  useEffect(() => {
    const catalog = catalogQuery.data;
    if (!catalog?.fields.length) return;
    if (value.root.clauses.length !== 1) return;
    const firstClause = value.root.clauses[0];
    if (isUniverseGroup(firstClause)) return;
    if (firstClause.field || firstClause.value !== undefined || firstClause.values?.length) {
      return;
    }

    const firstField = catalog.fields[0];
    if (!firstField) return;

    onChange({
      ...value,
      root: {
        ...value.root,
        clauses: [
          {
            ...firstClause,
            field: firstField.id,
            operator: firstField.operators[0] || 'eq'
          }
        ]
      }
    });
  }, [catalogQuery.data, onChange, value]);

  const updateUniverse = (nextUniverse: UniverseDefinition) => {
    onChange({
      source: 'postgres_gold',
      root: nextUniverse.root
    });
  };

  const setGroupOperator = (path: NodePath, operator: 'and' | 'or') => {
    updateUniverse(
      updateNodeAtPath(value, path, (node) => {
        if (!isUniverseGroup(node)) return node;
        return { ...node, operator };
      })
    );
  };

  const addCondition = (path: NodePath) => {
    updateUniverse(addClauseAtPath(value, path, buildEmptyUniverseCondition()));
  };

  const addGroup = (path: NodePath) => {
    updateUniverse(addClauseAtPath(value, path, buildEmptyUniverseGroup()));
  };

  const removeNode = (path: NodePath) => {
    updateUniverse(removeNodeAtPath(value, path));
  };

  const updateCondition = (
    path: NodePath,
    updater: (condition: UniverseCondition) => UniverseCondition
  ) => {
    updateUniverse(
      updateNodeAtPath(value, path, (node) => {
        if (isUniverseGroup(node)) return node;
        return updater(node);
      })
    );
  };

  const handleFieldChange = (path: NodePath, fieldName: string) => {
    const field = getCatalogField(catalogQuery.data, fieldName);
    updateCondition(path, (condition) => ({
      ...condition,
      field: fieldName,
      operator: (field?.operators[0] || 'eq') as UniverseConditionOperator,
      value: undefined,
      values: undefined
    }));
  };

  const handleOperatorChange = (path: NodePath, operator: UniverseConditionOperator) => {
    updateCondition(path, (condition) => ({
      ...condition,
      operator,
      value:
        isNullOperator(operator) || isMultiValueOperator(operator) ? undefined : condition.value,
      values: isMultiValueOperator(operator) ? condition.values : undefined
    }));
  };

  const handleSingleValueChange = (path: NodePath, rawValue: string, kind: UniverseValueKind) => {
    updateCondition(path, (condition) => ({
      ...condition,
      value: rawValue === '' ? undefined : coerceDraftValue(rawValue, kind),
      values: undefined
    }));
  };

  const handleBooleanValueChange = (path: NodePath, rawValue: string) => {
    updateCondition(path, (condition) => ({
      ...condition,
      value: rawValue === 'true',
      values: undefined
    }));
  };

  const handleMultiValueChange = (path: NodePath, rawValue: string, kind: UniverseValueKind) => {
    updateCondition(path, (condition) => ({
      ...condition,
      value: undefined,
      values: parseMultiValueText(rawValue, kind)
    }));
  };

  const previewUniverse = () => {
    previewMutation.mutate({ universe: value, valueKey });
  };

  const renderConditionValueEditor = (condition: UniverseCondition, path: NodePath) => {
    const field = getCatalogField(catalogQuery.data, condition.field);
    const valueKind = field?.valueKind || 'string';

    if (isNullOperator(condition.operator)) {
      return (
        <div className="flex h-8 items-center rounded-sm border border-dashed border-border/70 bg-muted/15 px-2 font-mono text-[11px] text-muted-foreground">
          No value required
        </div>
      );
    }

    if (isMultiValueOperator(condition.operator)) {
      return (
        <div className="grid gap-1.5">
          <FieldLabel
            htmlFor={`universe-values-${path.join('-')}`}
            label="Values"
            tooltip={UNIVERSE_RULE_HELP.values}
          />
          <Textarea
            id={`universe-values-${path.join('-')}`}
            className="min-h-14"
            value={toMultiValueText(condition.values)}
            onChange={(event) => handleMultiValueChange(path, event.target.value, valueKind)}
            placeholder="Enter one value per line or use commas."
          />
        </div>
      );
    }

    if (valueKind === 'boolean') {
      return (
        <div className="grid gap-1.5">
          <FieldLabel
            htmlFor={`universe-value-${path.join('-')}`}
            label="Value"
            tooltip={UNIVERSE_RULE_HELP.value}
          />
          <select
            id={`universe-value-${path.join('-')}`}
            className={compactSelectClassName}
            value={String(Boolean(condition.value))}
            onChange={(event) => handleBooleanValueChange(path, event.target.value)}
          >
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        </div>
      );
    }

    const type =
      valueKind === 'number'
        ? 'number'
        : valueKind === 'date'
          ? 'date'
          : valueKind === 'datetime'
            ? 'datetime-local'
            : 'text';

    return (
      <div className="grid gap-1.5">
        <FieldLabel
          htmlFor={`universe-value-${path.join('-')}`}
          label="Value"
          tooltip={UNIVERSE_RULE_HELP.value}
        />
        <Input
          id={`universe-value-${path.join('-')}`}
          className="h-8 rounded-sm"
          type={type}
          value={condition.value === undefined ? '' : String(condition.value)}
          onChange={(event) => handleSingleValueChange(path, event.target.value, valueKind)}
          step={valueKind === 'number' ? 'any' : undefined}
        />
      </div>
    );
  };

  const renderNode = (node: UniverseNode, path: NodePath = [], depth: number = 0) => {
    if (!isUniverseGroup(node)) {
      const selectedField = getCatalogField(catalogQuery.data, node.field);
      const availableOperators = selectedField?.operators || [];
      const isMultiValue = isMultiValueOperator(node.operator);
      const valueEditor = renderConditionValueEditor(node, path);

      return (
        <div key={path.join('-') || 'condition-root'} className={surfaceClassName}>
          <div className="grid gap-2 lg:grid-cols-[minmax(15rem,1.35fr)_minmax(8rem,0.55fr)_minmax(11rem,0.75fr)_max-content_2rem] lg:items-end">
            <div className="grid min-w-0 gap-1.5">
              <FieldLabel
                htmlFor={`universe-field-${path.join('-')}`}
                label="Field"
                tooltip={UNIVERSE_RULE_HELP.field}
              />
              <select
                id={`universe-field-${path.join('-')}`}
                className={compactSelectClassName}
                value={node.field}
                onChange={(event) => handleFieldChange(path, event.target.value)}
                disabled={catalogQuery.isLoading || !catalogQuery.data?.fields.length}
              >
                <option value="">Select a field</option>
                {(catalogQuery.data?.fields || []).map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} ({item.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid min-w-0 gap-1.5">
              <FieldLabel
                htmlFor={`universe-operator-${path.join('-')}`}
                label="Operator"
                tooltip={UNIVERSE_RULE_HELP.operator}
              />
              <select
                id={`universe-operator-${path.join('-')}`}
                className={compactSelectClassName}
                value={node.operator}
                onChange={(event) =>
                  handleOperatorChange(path, event.target.value as UniverseConditionOperator)
                }
                disabled={!selectedField}
              >
                <option value="">Select an operator</option>
                {availableOperators.map((operator) => (
                  <option key={operator} value={operator}>
                    {operator}
                  </option>
                ))}
              </select>
            </div>

            {!isMultiValue ? <div className="min-w-0">{valueEditor}</div> : null}

            <Badge
              variant="outline"
              className={cn(
                'h-8 justify-center rounded-sm px-2 font-mono text-[10px] uppercase',
                isMultiValue && 'lg:col-start-4'
              )}
            >
              {selectedField?.valueKind || 'kind'}
            </Badge>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn('size-8', isMultiValue && 'lg:col-start-5')}
              onClick={() => removeNode(path)}
              aria-label={`Remove universe condition ${path.join('.') || 'root'}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>

            {isMultiValue ? <div className="min-w-0 lg:col-span-5">{valueEditor}</div> : null}
          </div>
        </div>
      );
    }

    return (
      <div
        key={path.join('-') || 'group-root'}
        className={cn(
          'rounded-lg border',
          depth === 0 ? 'universe-rule-group' : 'universe-rule-group universe-rule-group--nested'
        )}
      >
        <div className="flex flex-col gap-2 border-b border-border/50 pb-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              {path.length === 0 ? 'Root Group' : 'Nested Group'}
            </div>
            <InlineFieldHelp
              label={formatUniverseOperator(node.operator)}
              tooltip={UNIVERSE_RULE_HELP.groupOperator}
              className="text-xs font-semibold text-foreground"
            />
            <Badge variant="outline" className="h-6 rounded-sm px-2 font-mono text-[10px]">
              {node.clauses.length} clauses
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label={`Universe group operator ${path.join('.') || 'root'}`}
              className={cn(compactSelectClassName, 'w-auto min-w-[120px]')}
              value={node.operator}
              onChange={(event) => setGroupOperator(path, event.target.value as 'and' | 'or')}
            >
              <option value="and">Match all</option>
              <option value="or">Match any</option>
            </select>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-8"
              onClick={() => addCondition(path)}
              aria-label={`Add condition to universe group ${path.join('.') || 'root'}`}
            >
              <Plus className="h-4 w-4" />
              Add Condition
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => addGroup(path)}
              aria-label={`Add group to universe group ${path.join('.') || 'root'}`}
            >
              <Plus className="h-4 w-4" />
              Add Group
            </Button>
            {path.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => removeNode(path)}
                aria-label={`Remove universe group ${path.join('.')}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          {node.clauses.length === 0 ? (
            <div className="rounded-sm border border-dashed border-border/70 bg-muted/15 px-3 py-2 text-xs text-muted-foreground">
              This group has no clauses yet.
            </div>
          ) : (
            node.clauses.map((clause, index) => renderNode(clause, [...path, index], depth + 1))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className={sectionClassName}>
        <div className="flex flex-col gap-4 border-b border-border/60 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h4 className="text-base font-semibold text-foreground">Universe Preview</h4>
            <p className="text-sm text-muted-foreground">
              Preview the companies that match the current draft using the latest available gold
              rows.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isPreviewStale ? (
              <Badge variant="outline" className="border-amber-400/60 text-amber-200">
                STALE PREVIEW
              </Badge>
            ) : null}
            {preview?.truncated ? <Badge variant="outline">Sample only</Badge> : null}
            <Button
              type="button"
              variant={isPreviewStale ? 'outline' : 'secondary'}
              onClick={previewUniverse}
              disabled={
                catalogQuery.isLoading || previewMutation.isPending || Boolean(catalogQuery.error)
              }
            >
              <Eye className="h-4 w-4" />
              {previewMutation.isPending
                ? 'Refreshing...'
                : isPreviewStale
                  ? 'Refresh Preview'
                  : 'Preview Universe'}
            </Button>
            <HelpTooltip label="Preview Universe">{UNIVERSE_RULE_HELP.previewUniverse}</HelpTooltip>
          </div>
        </div>

        <div className="space-y-4 px-5 py-5">
          {previewError ? (
            <StatePanel
              tone="error"
              title="Preview unavailable"
              message={previewError}
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={previewUniverse}
                  disabled={previewMutation.isPending || Boolean(catalogQuery.error)}
                >
                  Retry Preview
                </Button>
              }
            />
          ) : null}

          {!showPreviewTableShell && !previewError ? (
            <StatePanel
              tone="empty"
              title="Preview not run"
              message="Select or load a universe, then run preview to inspect company rows for the active draft."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={previewUniverse}
                  disabled={catalogQuery.isLoading || Boolean(catalogQuery.error)}
                >
                  Run Preview
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Matches {preview?.symbolCount ?? 0}</Badge>
                <Badge variant="outline">Fields {preview?.fieldsUsed.length ?? 0}</Badge>
                <Badge variant="outline">Rows shown {rowsShown}</Badge>
                <Badge variant="outline">Warnings {previewWarnings.length}</Badge>
              </div>

              <div className="flex flex-col gap-2 text-xs text-muted-foreground lg:flex-row lg:items-center lg:justify-between">
                <span className="inline-flex items-center gap-1.5">
                  As of {formatPreviewAsOf(preview?.asOf)}
                  <HelpTooltip label="Preview as of">{UNIVERSE_RULE_HELP.previewAsOf}</HelpTooltip>
                </span>
                <span>
                  {preview?.truncated
                    ? `Showing ${rowsShown} of ${preview.rowCount} matching companies. Preview limited to ${preview.previewLimit} rows.`
                    : preview
                      ? `${rowsShown} rows shown from ${preview.rowCount} matching companies.`
                      : 'Loading preview rows...'}
                </span>
              </div>

              {preview?.fieldsUsed.length ? (
                <div className="flex flex-wrap items-center gap-2">
                  {preview.fieldsUsed.map((fieldName) => (
                    <span key={fieldName} className="inline-flex items-center gap-1.5">
                      <Badge variant="outline">{fieldName}</Badge>
                      <HelpTooltip label={`${fieldName} field`}>
                        {UNIVERSE_RULE_HELP.fieldsUsed}
                      </HelpTooltip>
                    </span>
                  ))}
                </div>
              ) : null}

              {previewWarnings.length ? (
                <StatePanel
                  tone="warning"
                  title="Preview warnings"
                  message={previewWarnings.join(' ')}
                />
              ) : null}

              <div className="overflow-hidden rounded-sm border border-border bg-card">
                <div className="max-h-[360px] overflow-auto">
                  <table className="w-full border-collapse font-mono text-xs">
                    <thead>
                      <tr>
                        {['Symbol', 'Name', 'Sector', 'Industry', 'Country', 'Close', 'Volume'].map(
                          (label) => (
                            <th
                              key={label}
                              className="sticky top-0 z-10 border-b border-r border-border bg-[#121c32] px-3 py-2 text-left text-[10px] font-bold uppercase text-muted-foreground last:border-r-0"
                            >
                              {label}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {renderPreviewTableRows(previewRows, {
                        loading: previewMutation.isPending && !preview,
                        emptyMessage:
                          preview?.symbolCount === 0
                            ? 'No companies matched the current universe.'
                            : 'No preview rows were returned for the current draft.'
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={sectionClassName}>
        <div className="flex flex-col gap-4 border-b border-border/60 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h4 className="text-base font-semibold text-foreground">Universe Definition</h4>
            <p className="text-sm text-muted-foreground">
              Define the rule tree that determines symbol eligibility from Postgres gold data.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">Source: Postgres Gold</Badge>
            <Badge variant="outline">{conditionCount} conditions</Badge>
            <Badge variant="outline">{fieldCount} fields</Badge>
          </div>
        </div>

        {catalogQuery.isLoading ? (
          <p className="px-5 pt-5 text-sm text-muted-foreground">Loading field catalog...</p>
        ) : null}
        {catalogQuery.error ? (
          <StatePanel
            tone="error"
            title="Field catalog unavailable"
            message={
              formatSystemStatusText(catalogQuery.error) || 'Failed to load universe catalog.'
            }
            className="mx-5 mt-5"
          />
        ) : null}

        <div className="px-5 py-5">{renderNode(value.root)}</div>
      </div>
    </div>
  );
}
