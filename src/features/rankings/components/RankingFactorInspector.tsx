import { AlertCircle } from 'lucide-react';
import { FieldLabel, MetadataLabel } from '@/app/components/common/FieldHelp';
import { Alert, AlertDescription, AlertTitle } from '@/app/components/ui/alert';
import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import type {
  RankingCatalogColumn,
  RankingFactor,
  RankingFieldReference,
  RankingTransform
} from '@/types/strategy';
import {
  DIRECTION_OPTIONS,
  findFieldReferenceLabel,
  MISSING_POLICY_OPTIONS
} from './rankingEditorUtils';
import { RankingTransformSequenceEditor } from './RankingTransformSequenceEditor';

const RANKING_FACTOR_HELP = {
  factorName:
    'Readable factor identifier inside this group. Keep names stable enough for review and duplicate-factor validation.',
  weight:
    'Relative contribution of this factor within its group before group-level aggregation. Higher weights increase signal influence.',
  table:
    'Gold data table that supplies the factor value. This is the lineage boundary for the selected column.',
  column:
    'Numeric gold-table column used as the factor input. Column choice determines value scale, freshness, and missing-data behavior.',
  direction:
    'Score direction for the factor. Desc means higher values rank better; asc means lower values rank better.',
  missingPolicy:
    'How rows with missing factor values are handled. Exclude removes incomplete rows; zero keeps rows but can change score distribution.',
  catalogLabel: 'Human-readable catalog label for the selected table.column field.',
  valueKind: 'Catalog value kind used by ranking validation and transform behavior.',
  dataType: 'Physical data type returned by the ranking catalog for this source column.'
} as const;

interface RankingFactorInspectorProps {
  factor: RankingFactor | null;
  catalogByTable: Map<string, RankingCatalogColumn[]>;
  tableNames: string[];
  fieldReferences?: RankingFieldReference[];
  readOnly?: boolean;
  onChange: (nextFactor: RankingFactor) => void;
  onChangeTransforms: (nextTransforms: RankingTransform[]) => void;
}

export function RankingFactorInspector({
  factor,
  catalogByTable,
  tableNames,
  fieldReferences,
  readOnly = false,
  onChange,
  onChangeTransforms
}: RankingFactorInspectorProps) {
  if (!factor) {
    return (
      <div className="rounded-md border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
        Select a factor from the roster to inspect its source column, direction, missing-value
        policy, and transform chain.
      </div>
    );
  }

  const availableColumns = catalogByTable.get(factor.table) || [];
  const selectedColumn =
    availableColumns.find((column) => column.name === factor.column) || availableColumns[0] || null;
  const selectedColumnLabel =
    selectedColumn?.label || findFieldReferenceLabel(fieldReferences, factor.table, factor.column);

  return (
    <div className="space-y-3 rounded-md border border-border/60 bg-card/85 p-3">
      <div className="space-y-0.5">
        <div className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          Factor Inspector
        </div>
        <h3 className="truncate font-mono text-sm font-semibold">
          {factor.name || 'Unnamed factor'}
        </h3>
        <p className="text-xs leading-4 text-muted-foreground">
          Tune the factor source and scoring rules without expanding the entire page.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="factor-name"
            label="Factor Name"
            tooltip={RANKING_FACTOR_HELP.factorName}
          />
          <Input
            id="factor-name"
            value={factor.name}
            onChange={(event) => onChange({ ...factor, name: event.target.value })}
            disabled={readOnly}
          />
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="factor-weight" label="Weight" tooltip={RANKING_FACTOR_HELP.weight} />
          <Input
            id="factor-weight"
            type="number"
            step="0.1"
            value={factor.weight}
            onChange={(event) =>
              onChange({
                ...factor,
                weight: Number(event.target.value) || 0
              })
            }
            disabled={readOnly}
          />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="factor-table"
            label="Gold Table"
            tooltip={RANKING_FACTOR_HELP.table}
          />
          <Select
            value={factor.table}
            onValueChange={(value) => {
              const nextColumns = catalogByTable.get(value) || [];

              onChange({
                ...factor,
                table: value,
                column: nextColumns[0]?.name || factor.column
              });
            }}
            disabled={readOnly}
          >
            <SelectTrigger id="factor-table">
              <SelectValue placeholder="Select table" />
            </SelectTrigger>
            <SelectContent>
              {tableNames.map((tableName) => (
                <SelectItem key={tableName} value={tableName}>
                  {tableName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <FieldLabel htmlFor="factor-column" label="Column" tooltip={RANKING_FACTOR_HELP.column} />
          <Select
            value={factor.column}
            onValueChange={(value) => onChange({ ...factor, column: value })}
            disabled={readOnly}
          >
            <SelectTrigger id="factor-column">
              <SelectValue placeholder="Select column" />
            </SelectTrigger>
            <SelectContent>
              {availableColumns.map((column) => (
                <SelectItem key={column.name} value={column.name}>
                  {column.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {availableColumns.length === 0 ? (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>No numeric columns</AlertTitle>
          <AlertDescription>
            The selected table does not expose any ranking-ready numeric columns in the current
            catalog.
          </AlertDescription>
        </Alert>
      ) : null}

      {selectedColumn ? (
        <div className="grid gap-3 rounded-md border border-mcm-walnut/20 bg-mcm-paper/60 p-3 md:grid-cols-3">
          {selectedColumnLabel ? (
            <div className="space-y-1">
              <MetadataLabel
                label="Catalog Label"
                tooltip={RANKING_FACTOR_HELP.catalogLabel}
                className="tracking-[0.18em]"
              />
              <div className="text-sm text-foreground">{selectedColumnLabel}</div>
            </div>
          ) : null}
          <div className="space-y-1">
            <MetadataLabel
              label="Value Kind"
              tooltip={RANKING_FACTOR_HELP.valueKind}
              className="tracking-[0.18em]"
            />
            <div className="text-sm text-foreground">{selectedColumn.valueKind}</div>
          </div>
          <div className="space-y-1">
            <MetadataLabel
              label="Data Type"
              tooltip={RANKING_FACTOR_HELP.dataType}
              className="tracking-[0.18em]"
            />
            <div className="text-sm text-foreground">{selectedColumn.dataType}</div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="factor-direction"
            label="Direction"
            tooltip={RANKING_FACTOR_HELP.direction}
          />
          <Select
            value={factor.direction}
            onValueChange={(value) => onChange({ ...factor, direction: value as 'asc' | 'desc' })}
            disabled={readOnly}
          >
            <SelectTrigger id="factor-direction">
              <SelectValue placeholder="Select direction" />
            </SelectTrigger>
            <SelectContent>
              {DIRECTION_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <FieldLabel
            htmlFor="factor-missing-policy"
            label="Missing Policy"
            tooltip={RANKING_FACTOR_HELP.missingPolicy}
          />
          <Select
            value={factor.missingValuePolicy}
            onValueChange={(value) =>
              onChange({
                ...factor,
                missingValuePolicy: value as 'exclude' | 'zero'
              })
            }
            disabled={readOnly}
          >
            <SelectTrigger id="factor-missing-policy">
              <SelectValue placeholder="Select policy" />
            </SelectTrigger>
            <SelectContent>
              {MISSING_POLICY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <RankingTransformSequenceEditor
        title="Factor Transforms"
        description="Apply factor-level transforms before the group aggregation step."
        transforms={factor.transforms}
        onChange={onChangeTransforms}
        readOnly={readOnly}
      />
    </div>
  );
}
