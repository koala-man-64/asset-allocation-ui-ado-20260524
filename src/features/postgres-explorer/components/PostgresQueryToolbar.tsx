import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  AlertTriangle,
  Pencil,
  Play,
  RefreshCw,
  Rows3,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';

interface PostgresQueryToolbarProps {
  selectedSchema: string;
  selectedTable: string;
  limit: number;
  dataCount: number;
  queryFiltersCount: number;
  editingEnabled: boolean;
  editCapabilityLabel: string;
  loading: boolean;
  purging: boolean;
  tablesLoading: boolean;
  tableMetadataLoading: boolean;
  queryStateLabel: string;
  onLimitChange: (limit: number) => void;
  onQuery: () => void;
  onPurge: () => void;
}

export function PostgresQueryToolbar({
  selectedSchema,
  selectedTable,
  limit,
  dataCount,
  queryFiltersCount,
  editingEnabled,
  editCapabilityLabel,
  loading,
  purging,
  tablesLoading,
  tableMetadataLoading,
  queryStateLabel,
  onLimitChange,
  onQuery,
  onPurge
}: PostgresQueryToolbarProps) {
  const actionDisabled = !selectedTable || tablesLoading || tableMetadataLoading;
  const scopeLabel =
    selectedSchema && selectedTable ? `${selectedSchema}.${selectedTable}` : 'No table in focus';

  const handleLimitChange = (value: string) => {
    const parsedLimit = Number(value);
    if (!Number.isFinite(parsedLimit)) {
      return;
    }
    onLimitChange(Math.min(1000, Math.max(1, parsedLimit)));
  };

  return (
    <section
      className="postgres-query-toolbar"
      data-testid="postgres-query-toolbar"
      aria-label="Postgres query toolbar"
    >
      <div className="postgres-toolbar-command-group">
        <Button
          type="button"
          onClick={onQuery}
          disabled={loading || purging || actionDisabled}
          className="postgres-toolbar-run"
          aria-label="Execute query table"
        >
          {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {loading ? 'Executing' : 'Execute'}
        </Button>

        <label className="postgres-toolbar-limit" htmlFor="postgres-limit">
          <span>Rows</span>
          <Input
            id="postgres-limit"
            type="number"
            min={1}
            max={1000}
            value={limit}
            onChange={(event) => handleLimitChange(event.target.value)}
            disabled={loading || purging}
            className="postgres-input"
          />
        </label>
      </div>

      <div className="postgres-toolbar-readout" aria-label="Postgres query status">
        <span className="postgres-chip" title={scopeLabel}>
          <Rows3 className="h-3.5 w-3.5" />
          {scopeLabel}
        </span>
        <span className="postgres-chip">Rows {dataCount}</span>
        <span className="postgres-chip">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filters {queryFiltersCount}
        </span>
        <span
          className="postgres-chip"
          data-tone={editingEnabled ? 'live' : 'read'}
          title={editCapabilityLabel}
        >
          <Pencil className="h-3.5 w-3.5" />
          {editingEnabled ? 'Edit Live' : 'Read Only'}
        </span>
        <span className="postgres-chip" data-tone={loading || purging ? 'busy' : undefined}>
          {queryStateLabel}
        </span>
      </div>

      <div className="postgres-toolbar-danger" aria-label="Destructive table action">
        <AlertTriangle className="h-4 w-4" />
        <Button
          type="button"
          onClick={onPurge}
          disabled={loading || purging || actionDisabled}
          variant="outline"
          className="postgres-toolbar-purge"
        >
          <Trash2 className="h-4 w-4" />
          {purging ? 'Purging' : 'Purge Table'}
        </Button>
      </div>
    </section>
  );
}
