import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Database, ExternalLink, Filter, RefreshCw, Search } from 'lucide-react';

import { DataTable } from '@/app/components/common/DataTable';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { PostgresDockWindow } from '@/features/postgres-explorer/components/PostgresDockWindow';
import '@/features/postgres-explorer/PostgresExplorer.css';
import {
  normalizeFieldValue,
  type RowData
} from '@/features/postgres-explorer/lib/postgresExplorer';
import {
  buildQuiverGoldQueryFilters,
  chooseDefaultQuiverGoldTable,
  getNumericColumns,
  getQuiverGoldDataset,
  getQuiverGoldTables,
  type QuiverGoldFilterState
} from '@/features/quiver-gold/lib/quiverGoldExplorer';
import { buildStockDetailPath } from '@/features/stocks/stockRoutes';
import {
  PostgresService,
  type PostgresColumnMetadata,
  type PostgresTableMetadata
} from '@/services/PostgresService';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const GOLD_SCHEMA = 'gold';
const DEFAULT_LIMIT = 250;
const MAX_LIMIT = 1000;

const EMPTY_FILTERS: QuiverGoldFilterState = {
  symbol: '',
  startDate: '',
  endDate: '',
  numericFilters: {}
};

function cloneFilters(filters: QuiverGoldFilterState): QuiverGoldFilterState {
  return {
    ...filters,
    numericFilters: Object.fromEntries(
      Object.entries(filters.numericFilters).map(([column, range]) => [
        column,
        { min: range.min, max: range.max }
      ])
    )
  };
}

function formatError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return formatSystemStatusText(error.message);
  }
  return fallback;
}

function formatDisplayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  if (typeof value === 'number') {
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 4
    }).format(value);
  }
  return normalizeFieldValue(value);
}

function getRowSymbol(row: RowData | null): string | null {
  const value = row?.symbol;
  return typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : null;
}

function buildColumns(metadata: PostgresTableMetadata | null, rows: RowData[]) {
  const metadataColumns = metadata?.columns.map((column) => ({
    header: column.name,
    accessorKey: column.name
  }));

  if (metadataColumns?.length) {
    return metadataColumns;
  }

  return rows[0]
    ? Object.keys(rows[0]).map((key) => ({
        header: key,
        accessorKey: key
      }))
    : [];
}

export const QuiverGoldExplorerPage: React.FC = () => {
  const [tables, setTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [tableMetadata, setTableMetadata] = useState<PostgresTableMetadata | null>(null);
  const [rows, setRows] = useState<RowData[]>([]);
  const [selectedRow, setSelectedRow] = useState<RowData | null>(null);
  const [draftFilters, setDraftFilters] = useState<QuiverGoldFilterState>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<QuiverGoldFilterState>(EMPTY_FILTERS);
  const [limit, setLimit] = useState<number>(DEFAULT_LIMIT);
  const [tablesLoading, setTablesLoading] = useState<boolean>(false);
  const [metadataLoading, setMetadataLoading] = useState<boolean>(false);
  const [rowsLoading, setRowsLoading] = useState<boolean>(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [metadataError, setMetadataError] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [queryFilterCount, setQueryFilterCount] = useState<number>(0);

  const selectedDataset = selectedTable ? getQuiverGoldDataset(selectedTable) : null;
  const numericColumns = useMemo(() => getNumericColumns(tableMetadata), [tableMetadata]);
  const tableColumns = useMemo(() => buildColumns(tableMetadata, rows), [rows, tableMetadata]);
  const selectedSymbol = getRowSymbol(selectedRow);

  const resetFilters = useCallback(() => {
    setDraftFilters(cloneFilters(EMPTY_FILTERS));
    setAppliedFilters(cloneFilters(EMPTY_FILTERS));
  }, []);

  const handleTableChange = useCallback(
    (table: string) => {
      setSelectedTable(table);
      setSelectedRow(null);
      setRows([]);
      setStatusMessage(null);
      resetFilters();
    },
    [resetFilters]
  );

  const updateNumericFilter = useCallback((column: string, side: 'min' | 'max', value: string) => {
    setDraftFilters((current) => ({
      ...current,
      numericFilters: {
        ...current.numericFilters,
        [column]: {
          min: current.numericFilters[column]?.min ?? '',
          max: current.numericFilters[column]?.max ?? '',
          [side]: value
        }
      }
    }));
  }, []);

  const applyFilters = useCallback(() => {
    setAppliedFilters(cloneFilters(draftFilters));
  }, [draftFilters]);

  useEffect(() => {
    let active = true;

    async function loadTables() {
      setTablesLoading(true);
      setTableError(null);
      try {
        const availableTables = await PostgresService.listTables(GOLD_SCHEMA);
        if (!active) {
          return;
        }
        const quiverTables = getQuiverGoldTables(availableTables);
        setTables(quiverTables);
        setSelectedTable((current) => current || chooseDefaultQuiverGoldTable(quiverTables));
      } catch (error) {
        if (active) {
          setTableError(formatError(error, 'Failed to load Quiver gold tables.'));
        }
      } finally {
        if (active) {
          setTablesLoading(false);
        }
      }
    }

    void loadTables();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedTable) {
      setTableMetadata(null);
      return;
    }

    let active = true;

    async function loadMetadata() {
      setMetadataLoading(true);
      setMetadataError(null);
      setQueryError(null);
      setStatusMessage(null);
      setTableMetadata(null);
      setRows([]);
      setSelectedRow(null);
      try {
        const metadata = await PostgresService.getTableMetadata(GOLD_SCHEMA, selectedTable);
        if (active) {
          setTableMetadata(metadata);
        }
      } catch (error) {
        if (active) {
          setMetadataError(
            formatError(error, `Failed to load metadata for ${GOLD_SCHEMA}.${selectedTable}.`)
          );
        }
      } finally {
        if (active) {
          setMetadataLoading(false);
        }
      }
    }

    void loadMetadata();
    return () => {
      active = false;
    };
  }, [selectedTable]);

  useEffect(() => {
    if (!selectedTable || !tableMetadata) {
      return;
    }

    let active = true;

    async function queryRows() {
      setRowsLoading(true);
      setQueryError(null);
      setStatusMessage(null);
      try {
        const filters = buildQuiverGoldQueryFilters(appliedFilters, tableMetadata);
        const data = await PostgresService.queryTable({
          schema_name: GOLD_SCHEMA,
          table_name: selectedTable,
          limit,
          offset: 0,
          filters
        });
        if (!active) {
          return;
        }
        setRows(data);
        setSelectedRow(data[0] ?? null);
        setQueryFilterCount(filters.length);
        setStatusMessage(
          `${data.length} row${data.length === 1 ? '' : 's'} loaded from ${
            getQuiverGoldDataset(selectedTable).label
          }.`
        );
      } catch (error) {
        if (active) {
          setRows([]);
          setSelectedRow(null);
          setQueryFilterCount(0);
          setQueryError(formatError(error, 'Failed to query Quiver gold rows.'));
        }
      } finally {
        if (active) {
          setRowsLoading(false);
        }
      }
    }

    void queryRows();
    return () => {
      active = false;
    };
  }, [appliedFilters, limit, selectedTable, tableMetadata]);

  const renderNumericFilter = (column: PostgresColumnMetadata) => {
    const range = draftFilters.numericFilters[column.name] ?? { min: '', max: '' };

    return (
      <div key={column.name} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-2">
        <label className="min-w-0 text-[11px] font-semibold uppercase text-muted-foreground">
          <span className="block truncate">{column.name}</span>
          <span className="block truncate font-normal normal-case">{column.data_type}</span>
        </label>
        <Input
          aria-label={`${column.name} minimum`}
          className="postgres-input"
          value={range.min}
          onChange={(event) => updateNumericFilter(column.name, 'min', event.target.value)}
          placeholder="Min"
          inputMode="decimal"
        />
        <Input
          aria-label={`${column.name} maximum`}
          className="postgres-input"
          value={range.max}
          onChange={(event) => updateNumericFilter(column.name, 'max', event.target.value)}
          placeholder="Max"
          inputMode="decimal"
        />
      </div>
    );
  };

  const renderSelectedRowDossier = () => {
    if (!selectedRow) {
      return (
        <div className="postgres-empty-surface">
          {rowsLoading
            ? 'Querying Quiver gold rows...'
            : 'Select a result row for the feature snapshot.'}
        </div>
      );
    }

    const metricValues = numericColumns.filter((column) => selectedRow[column.name] !== undefined);

    return (
      <div className="grid gap-3">
        <div className="postgres-meta-grid">
          <div className="postgres-meta-row">
            <span>Symbol</span>
            <strong>{selectedSymbol ?? '-'}</strong>
          </div>
          <div className="postgres-meta-row">
            <span>As of</span>
            <strong>{formatDisplayValue(selectedRow.as_of_date)}</strong>
          </div>
          <div className="postgres-meta-row">
            <span>Dataset</span>
            <strong>{selectedDataset?.label ?? selectedTable}</strong>
          </div>
          <div className="postgres-meta-row">
            <span>Columns</span>
            <strong>{tableMetadata?.columns.length ?? 0}</strong>
          </div>
        </div>

        {selectedSymbol ? (
          <Button asChild variant="outline" size="sm" className="justify-self-start">
            <Link to={buildStockDetailPath(selectedSymbol)}>
              <ExternalLink className="h-4 w-4" />
              Stock Detail
            </Link>
          </Button>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {metricValues.length === 0 ? (
            <div className="postgres-empty-surface">No numeric feature values on this row.</div>
          ) : (
            metricValues.map((column) => (
              <div key={column.name} className="postgres-meta-row min-h-16 flex-col items-start">
                <span>{column.name}</span>
                <strong>{formatDisplayValue(selectedRow[column.name])}</strong>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  const queryStateLabel = rowsLoading || metadataLoading || tablesLoading ? 'Loading' : 'Ready';
  const activeError = tableError || metadataError || queryError;

  return (
    <div className="postgres-page-shell" data-testid="quiver-gold-explorer">
      <div className="postgres-command-strip" data-testid="quiver-gold-command-strip">
        <div className="postgres-command-title">
          <Database className="h-4 w-4" />
          <span>Quiver Gold</span>
          <span className="postgres-command-focus">
            {selectedDataset ? `${GOLD_SCHEMA}.${selectedTable}` : 'No table'}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="postgres-chip">{tables.length} datasets</span>
          <span className="postgres-chip" data-tone={rowsLoading ? 'busy' : 'read'}>
            {queryStateLabel}
          </span>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-2 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="postgres-left-stack">
          <PostgresDockWindow
            title="Dataset"
            subtitle="gold.quiver_*_daily"
            icon={<Database className="h-4 w-4" />}
            actions={<Badge variant="outline">{tables.length}</Badge>}
            testId="quiver-dataset-panel"
          >
            <div className="postgres-form-grid">
              <div className="postgres-field-row">
                <label htmlFor="quiver-gold-dataset">Dataset</label>
                <select
                  id="quiver-gold-dataset"
                  className="postgres-select"
                  value={selectedTable}
                  disabled={tablesLoading || tables.length === 0}
                  onChange={(event) => handleTableChange(event.target.value)}
                >
                  {tables.length === 0 ? (
                    <option value="">No Quiver gold tables</option>
                  ) : (
                    tables.map((table) => {
                      const dataset = getQuiverGoldDataset(table);
                      return (
                        <option key={table} value={table}>
                          {dataset.label}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>

              <div className="postgres-object-list" aria-label="Quiver gold datasets">
                {tables.length === 0 ? (
                  <div className="postgres-filter-empty">
                    {tablesLoading
                      ? 'Loading Quiver gold tables...'
                      : 'No Quiver gold tables found.'}
                  </div>
                ) : (
                  tables.map((table) => {
                    const dataset = getQuiverGoldDataset(table);
                    return (
                      <button
                        key={table}
                        type="button"
                        className="postgres-object-item"
                        aria-pressed={selectedTable === table}
                        onClick={() => handleTableChange(table)}
                        disabled={tablesLoading}
                      >
                        <span className="truncate">{dataset.label}</span>
                        <Badge variant={selectedTable === table ? 'default' : 'outline'}>
                          {selectedTable === table ? 'Open' : 'View'}
                        </Badge>
                      </button>
                    );
                  })
                )}
              </div>

              {selectedDataset ? (
                <div className="postgres-ticket-note">{selectedDataset.description}</div>
              ) : null}

              {tableError ? (
                <div className="postgres-status-strip" data-tone="error" role="alert">
                  <strong>Error:</strong> {tableError}
                </div>
              ) : null}
            </div>
          </PostgresDockWindow>

          <PostgresDockWindow
            title="Search"
            subtitle="Server-side predicates"
            icon={<Search className="h-4 w-4" />}
            actions={<Badge variant="outline">{queryFilterCount} active</Badge>}
            testId="quiver-filter-panel"
          >
            <div className="postgres-form-grid">
              <div className="postgres-field-row">
                <label htmlFor="quiver-symbol-search">Symbol search</label>
                <Input
                  id="quiver-symbol-search"
                  className="postgres-input"
                  value={draftFilters.symbol}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      symbol: event.target.value.toUpperCase()
                    }))
                  }
                  placeholder="AAPL"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="postgres-field-row">
                  <label htmlFor="quiver-start-date">Start as-of date</label>
                  <Input
                    id="quiver-start-date"
                    className="postgres-input"
                    type="date"
                    value={draftFilters.startDate}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        startDate: event.target.value
                      }))
                    }
                  />
                </div>
                <div className="postgres-field-row">
                  <label htmlFor="quiver-end-date">End as-of date</label>
                  <Input
                    id="quiver-end-date"
                    className="postgres-input"
                    type="date"
                    value={draftFilters.endDate}
                    onChange={(event) =>
                      setDraftFilters((current) => ({
                        ...current,
                        endDate: event.target.value
                      }))
                    }
                  />
                </div>
              </div>

              <div className="postgres-field-row">
                <label htmlFor="quiver-row-limit">Row limit</label>
                <Input
                  id="quiver-row-limit"
                  className="postgres-input"
                  type="number"
                  min={1}
                  max={MAX_LIMIT}
                  value={limit}
                  onChange={(event) => {
                    const nextLimit = Number(event.target.value);
                    setLimit(
                      Number.isFinite(nextLimit)
                        ? Math.min(MAX_LIMIT, Math.max(1, Math.trunc(nextLimit)))
                        : DEFAULT_LIMIT
                    );
                  }}
                />
              </div>

              <div className="grid gap-2" aria-label="Numeric metric filters">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-muted-foreground">
                  <Filter className="h-3.5 w-3.5" />
                  Metric Filters
                </div>
                {metadataLoading ? (
                  <div className="postgres-filter-empty">Loading metric columns...</div>
                ) : numericColumns.length === 0 ? (
                  <div className="postgres-filter-empty">No numeric metric columns available.</div>
                ) : (
                  numericColumns.map(renderNumericFilter)
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={applyFilters}
                  disabled={!selectedTable || !tableMetadata || rowsLoading || metadataLoading}
                >
                  <Search className="h-4 w-4" />
                  Run Search
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={resetFilters}
                  disabled={rowsLoading || metadataLoading}
                >
                  <RefreshCw className="h-4 w-4" />
                  Reset
                </Button>
              </div>
            </div>
          </PostgresDockWindow>
        </aside>

        <main className="grid min-h-0 gap-2 xl:grid-rows-[minmax(28rem,1fr)_minmax(18rem,auto)]">
          <PostgresDockWindow
            title="Result Matrix"
            subtitle={selectedDataset ? selectedDataset.label : 'No dataset'}
            icon={<Activity className="h-4 w-4" />}
            className="postgres-result-pane"
            bodyClassName="flex flex-col gap-2"
            testId="quiver-result-matrix"
            actions={
              <>
                <Badge variant="secondary" className="font-mono">
                  {rows.length} rows
                </Badge>
                <Badge variant="outline" className="font-mono">
                  {tableMetadata?.columns.length ?? 0} cols
                </Badge>
                <Badge variant="outline" className="font-mono">
                  Read Only
                </Badge>
              </>
            }
            footer={
              <div className="postgres-status-bar" data-testid="quiver-status-bar">
                <span>{statusMessage ?? 'Awaiting dataset query.'}</span>
                <span>{rowsLoading ? 'Querying...' : 'Ready'}</span>
              </div>
            }
          >
            <div className="postgres-result-toolbar">
              <span className="postgres-chip">
                <Database className="h-3.5 w-3.5" />
                {selectedTable ? `${GOLD_SCHEMA}.${selectedTable}` : 'No table'}
              </span>
              <span className="postgres-chip">Limit {limit}</span>
              <span className="postgres-chip" data-tone="read">
                Mutation Disabled
              </span>
            </div>

            {activeError ? (
              <div className="postgres-status-strip" data-tone="error" role="alert">
                <strong>Error:</strong> {activeError}
              </div>
            ) : null}

            <div className="postgres-result-surface">
              {rowsLoading || metadataLoading ? (
                <div className="flex min-h-[24rem] flex-1 items-center justify-center text-sm text-muted-foreground">
                  Querying Quiver gold rows...
                </div>
              ) : (
                <DataTable
                  data={rows}
                  columns={tableColumns}
                  className="postgres-result-table"
                  emptyMessage={
                    selectedTable
                      ? 'No rows match the current Quiver gold filters.'
                      : 'No Quiver gold dataset selected.'
                  }
                  onRowClick={setSelectedRow}
                  getRowAriaLabel={(row) => `Open ${normalizeFieldValue(row.symbol) || 'row'}`}
                  enableColumnSorting
                />
              )}
            </div>
          </PostgresDockWindow>

          <PostgresDockWindow
            title="Feature Snapshot"
            subtitle={selectedSymbol ?? selectedDataset?.label ?? 'No row selected'}
            icon={<Database className="h-4 w-4" />}
            testId="quiver-row-dossier"
          >
            {renderSelectedRowDossier()}
          </PostgresDockWindow>
        </main>
      </div>
    </div>
  );
};
