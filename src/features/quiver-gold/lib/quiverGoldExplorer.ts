import type {
  PostgresColumnMetadata,
  PostgresTableMetadata,
  QueryFilter
} from '@/services/PostgresService';
import { isNumericType } from '@/features/postgres-explorer/lib/postgresExplorer';

export interface QuiverGoldDatasetDefinition {
  table: string;
  label: string;
  description: string;
}

export interface QuiverGoldFilterState {
  symbol: string;
  startDate: string;
  endDate: string;
  numericFilters: Record<string, { min: string; max: string }>;
}

export const QUIVER_GOLD_DATASETS: QuiverGoldDatasetDefinition[] = [
  {
    table: 'quiver_political_trading_daily',
    label: 'Political Trading',
    description: 'Daily symbol features from disclosed political trading activity.'
  },
  {
    table: 'quiver_government_contracts_daily',
    label: 'Government Contracts',
    description: 'Award count, dollar amount, and large-award flags by symbol.'
  },
  {
    table: 'quiver_insider_trading_daily',
    label: 'Insider Trading',
    description: 'Buy, sell, and notional proxy activity by symbol.'
  },
  {
    table: 'quiver_institutional_holding_changes_daily',
    label: 'Institutional Holding Changes',
    description: 'Institutional breadth and net holding change features.'
  },
  {
    table: 'quiver_wall_street_bets_daily',
    label: 'Wall Street Bets',
    description: 'Mention and active-day features from WSB-style social attention.'
  },
  {
    table: 'quiver_patents_daily',
    label: 'Patents',
    description: 'Patent count and active-day features by symbol.'
  },
  {
    table: 'quiver_congress_holdings_daily',
    label: 'Congress Holdings',
    description: 'Congress holdings features when the upstream provider exposes a usable schema.'
  }
];

const DATASET_BY_TABLE = new Map(QUIVER_GOLD_DATASETS.map((dataset) => [dataset.table, dataset]));
const TABLE_ORDER = new Map(QUIVER_GOLD_DATASETS.map((dataset, index) => [dataset.table, index]));
const PREFERRED_TABLE = 'quiver_political_trading_daily';

export function isQuiverGoldTable(table: string): boolean {
  const normalized = table.trim().toLowerCase();
  return normalized.startsWith('quiver_') && normalized.endsWith('_daily');
}

export function getQuiverGoldDataset(table: string): QuiverGoldDatasetDefinition {
  const normalized = table.trim().toLowerCase();
  const knownDataset = DATASET_BY_TABLE.get(normalized);
  if (knownDataset) {
    return knownDataset;
  }

  return {
    table,
    label: table
      .replace(/^quiver_/i, '')
      .replace(/_daily$/i, '')
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' '),
    description: 'Quiver gold daily feature table discovered from Postgres metadata.'
  };
}

export function getQuiverGoldTables(tables: string[]): string[] {
  return tables.filter(isQuiverGoldTable).sort((left, right) => {
    const leftOrder = TABLE_ORDER.get(left.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
    const rightOrder = TABLE_ORDER.get(right.toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
    return leftOrder - rightOrder || left.localeCompare(right);
  });
}

export function chooseDefaultQuiverGoldTable(tables: string[]): string {
  return tables.find((table) => table.toLowerCase() === PREFERRED_TABLE) ?? tables[0] ?? '';
}

export function getNumericColumns(
  metadata: PostgresTableMetadata | null
): PostgresColumnMetadata[] {
  return (metadata?.columns ?? []).filter(
    (column) =>
      column.name !== 'symbol' && column.name !== 'as_of_date' && isNumericType(column.data_type)
  );
}

export function buildQuiverGoldQueryFilters(
  filters: QuiverGoldFilterState,
  metadata: PostgresTableMetadata | null
): QueryFilter[] {
  const availableColumns = new Set((metadata?.columns ?? []).map((column) => column.name));
  const queryFilters: QueryFilter[] = [];
  const symbol = filters.symbol.trim().toUpperCase();

  if (symbol && availableColumns.has('symbol')) {
    queryFilters.push({
      column_name: 'symbol',
      operator: 'contains',
      value: symbol
    });
  }

  if (filters.startDate && availableColumns.has('as_of_date')) {
    queryFilters.push({
      column_name: 'as_of_date',
      operator: 'gte',
      value: filters.startDate
    });
  }

  if (filters.endDate && availableColumns.has('as_of_date')) {
    queryFilters.push({
      column_name: 'as_of_date',
      operator: 'lte',
      value: filters.endDate
    });
  }

  for (const column of getNumericColumns(metadata)) {
    const range = filters.numericFilters[column.name];
    if (!range) {
      continue;
    }

    const min = range.min.trim();
    const max = range.max.trim();

    if (min) {
      const value = Number(min);
      if (!Number.isFinite(value)) {
        throw new Error(`Minimum for ${column.name} must be numeric.`);
      }
      queryFilters.push({
        column_name: column.name,
        operator: 'gte',
        value
      });
    }

    if (max) {
      const value = Number(max);
      if (!Number.isFinite(value)) {
        throw new Error(`Maximum for ${column.name} must be numeric.`);
      }
      queryFilters.push({
        column_name: column.name,
        operator: 'lte',
        value
      });
    }
  }

  return queryFilters;
}
