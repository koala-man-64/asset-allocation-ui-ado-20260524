import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useState
} from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  FilterX,
  RefreshCcw,
  Search,
  SlidersHorizontal
} from 'lucide-react';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/app/components/ui/collapsible';
import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import { cn } from '@/app/components/ui/utils';
import {
  ADVANCED_STOCK_SCREENER_FILTERS,
  buildStockScreenerFilterParams,
  countActiveStockScreenerFilters,
  type CoverageMode,
  DEFAULT_STOCK_SCREENER_FILTER_STATE,
  getActiveStockScreenerFilterChips,
  QUICK_STOCK_SCREENER_FILTERS,
  type ScreenerFilterDefinition,
  type StockScreenerFilterState
} from '@/features/stocks/lib/stockScreenerFilters';
import { buildStockDetailPath } from '@/features/stocks/stockRoutes';
import type {
  ExtendedStockScreenerSortKey,
  StockScreenerResponse,
  StockScreenerRow,
  StockScreenerSortDirection
} from '@/services/apiService';
import { DataService } from '@/services/DataService';
import { rankingApi } from '@/services/rankingApi';
import { rankingKeys, strategyKeys } from '@/services/queryKeyFactories';
import { strategyApi } from '@/services/strategyApi';
import type { RankingSchemaSummary, StrategySummary } from '@/types/strategy';
import { formatSystemStatusText } from '@/utils/formatSystemStatusText';

const PAGE_SIZE = 250;
const DEFAULT_SORT: ExtendedStockScreenerSortKey = 'return_5d';
const DEFAULT_DIRECTION: StockScreenerSortDirection = 'desc';
const RANKING_COMPONENT_COLUMN_WIDTH = 112;
const EMPTY_RANKING_SCHEMAS: RankingSchemaSummary[] = [];
const EMPTY_STRATEGIES: StrategySummary[] = [];

interface RankingComponentScore {
  name: string;
  score?: number | null;
}

const SCREENER_COLUMNS = [
  { id: 'symbol', defaultWidth: 118, minWidth: 88 },
  { id: 'name', defaultWidth: 230, minWidth: 160 },
  { id: 'sector', defaultWidth: 150, minWidth: 110 },
  { id: 'close', defaultWidth: 96, minWidth: 78 },
  { id: 'return1d', defaultWidth: 88, minWidth: 72 },
  { id: 'return5d', defaultWidth: 88, minWidth: 72 },
  { id: 'trend', defaultWidth: 96, minWidth: 80 },
  { id: 'sma50', defaultWidth: 82, minWidth: 68 },
  { id: 'vol20', defaultWidth: 88, minWidth: 72 },
  { id: 'dd1y', defaultWidth: 88, minWidth: 72 },
  { id: 'atr14', defaultWidth: 88, minWidth: 72 },
  { id: 'volume', defaultWidth: 106, minWidth: 86 },
  { id: 'volumePct', defaultWidth: 94, minWidth: 76 },
  { id: 'compression', defaultWidth: 104, minWidth: 86 },
  { id: 'rankingRank', defaultWidth: 82, minWidth: 68 },
  { id: 'rankingOverall', defaultWidth: 98, minWidth: 78 },
  { id: 'coverage', defaultWidth: 116, minWidth: 92 },
  { id: 'actions', defaultWidth: 58, minWidth: 48 }
] as const;

type ScreenerColumnId = (typeof SCREENER_COLUMNS)[number]['id'];

const SCREENER_COLUMN_MAX_WIDTH = 520;
const SCREENER_COLUMN_RESIZE_STEP = 12;

const DEFAULT_SCREENER_COLUMN_WIDTHS = SCREENER_COLUMNS.reduce(
  (widths, column) => {
    widths[column.id] = column.defaultWidth;
    return widths;
  },
  {} as Record<ScreenerColumnId, number>
);

const SCREENER_COLUMN_MIN_WIDTHS = SCREENER_COLUMNS.reduce(
  (widths, column) => {
    widths[column.id] = column.minWidth;
    return widths;
  },
  {} as Record<ScreenerColumnId, number>
);

interface StockScreenerRankingMetadata {
  schemaName?: string | null;
  schemaVersion?: number | null;
  componentNames?: string[] | null;
}

type RankedStockScreenerRow = StockScreenerRow & {
  rankingRank?: number | null;
  rankingOverallScore?: number | null;
  rankingComponents?: RankingComponentScore[] | null;
};

type RankedStockScreenerResponse = StockScreenerResponse & {
  ranking?: StockScreenerRankingMetadata | null;
  rows: RankedStockScreenerRow[];
};

function clampScreenerColumnWidth(columnId: ScreenerColumnId, width: number): number {
  return Math.min(
    SCREENER_COLUMN_MAX_WIDTH,
    Math.max(SCREENER_COLUMN_MIN_WIDTHS[columnId], Math.round(width))
  );
}

function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return `$${value.toFixed(2)}`;
}

function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return `${(value * 100).toFixed(digits)}%`;
}

function formatMillions(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  if (Math.abs(value) >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2)}B`;
  }
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function formatNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return value.toFixed(digits);
}

function formatCoveragePct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '--';
  }
  return `${Math.round(value * 100)}%`;
}

function coverageRatio(
  count: number | null | undefined,
  total: number | null | undefined
): number | null {
  if (
    count === null ||
    count === undefined ||
    total === null ||
    total === undefined ||
    !Number.isFinite(count) ||
    !Number.isFinite(total) ||
    total <= 0
  ) {
    return null;
  }
  return count / total;
}

function asBoolean(value: boolean | number | null | undefined): boolean {
  return value === true || value === 1;
}

function returnHeatClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'bg-muted/20 text-muted-foreground';
  }
  if (value >= 0.03) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  }
  if (value > 0) {
    return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (value <= -0.03) {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
  }
  if (value < 0) {
    return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  return 'bg-muted/20 text-muted-foreground';
}

function drawdownHeatClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'bg-muted/20 text-muted-foreground';
  }
  if (value <= -0.25) {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
  }
  if (value <= -0.12) {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
}

function compressionHeatClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'bg-muted/20 text-muted-foreground';
  }
  if (value <= 0.35) {
    return 'bg-sky-500/15 text-sky-700 dark:text-sky-300';
  }
  if (value <= 0.65) {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  return 'bg-muted/25 text-muted-foreground';
}

function liquidityHeatClass(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'bg-muted/20 text-muted-foreground';
  }
  if (value >= 0.8) {
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  }
  if (value >= 0.5) {
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  }
  return 'bg-muted/25 text-muted-foreground';
}

function metricLabel(sort: ExtendedStockScreenerSortKey): string {
  return sort.replaceAll('_', ' ');
}

function buildFinvizQuoteUrl(ticker: string): string {
  const symbol = ticker.trim().toUpperCase();
  return `https://finviz.com/quote?t=${encodeURIComponent(symbol)}&p=d`;
}

interface MetricTileProps {
  label: string;
  value: string;
  detail: string;
}

function MetricTile({ label, value, detail }: MetricTileProps) {
  return (
    <div className="rounded-md border border-border/50 bg-muted/15 px-3 py-2">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 truncate font-mono text-lg font-black">{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{detail}</div>
    </div>
  );
}

interface FactorLineProps {
  label: string;
  value: string;
  className?: string;
}

function FactorLine({ label, value, className }: FactorLineProps) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/40 py-2 last:border-b-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn('rounded px-2 py-1 text-right font-mono text-xs font-semibold', className)}
      >
        {value}
      </span>
    </div>
  );
}

export function StockExplorerPage() {
  const navigate = useNavigate();

  const [rawQuery, setRawQuery] = useState('');
  const [query, setQuery] = useState('');
  const [asOf, setAsOf] = useState('');
  const [sort, setSort] = useState<ExtendedStockScreenerSortKey>(DEFAULT_SORT);
  const [direction, setDirection] = useState<StockScreenerSortDirection>(DEFAULT_DIRECTION);
  const [selectedRankingSchemaName, setSelectedRankingSchemaName] = useState('');
  const [selectedStrategyName, setSelectedStrategyName] = useState('');
  const [filters, setFilters] = useState<StockScreenerFilterState>(
    DEFAULT_STOCK_SCREENER_FILTER_STATE
  );
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [columnWidths, setColumnWidths] = useState(DEFAULT_SCREENER_COLUMN_WIDTHS);

  useEffect(() => {
    const handle = window.setTimeout(() => setQuery(rawQuery.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [rawQuery]);

  const updateColumnWidth = (columnId: ScreenerColumnId, width: number) => {
    setColumnWidths((current) => ({
      ...current,
      [columnId]: clampScreenerColumnWidth(columnId, width)
    }));
  };

  const resizeColumnBy = (columnId: ScreenerColumnId, delta: number) => {
    setColumnWidths((current) => ({
      ...current,
      [columnId]: clampScreenerColumnWidth(columnId, current[columnId] + delta)
    }));
  };

  const resetColumnWidth = (columnId: ScreenerColumnId) => {
    updateColumnWidth(columnId, DEFAULT_SCREENER_COLUMN_WIDTHS[columnId]);
  };

  const startColumnResize = (columnId: ScreenerColumnId, event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const ownerDocument = event.currentTarget.ownerDocument;
    const ownerWindow = ownerDocument.defaultView ?? window;
    const previousCursor = ownerDocument.body.style.cursor;
    const previousUserSelect = ownerDocument.body.style.userSelect;
    const startX = event.clientX;
    const startWidth = columnWidths[columnId];

    ownerDocument.body.style.cursor = 'col-resize';
    ownerDocument.body.style.userSelect = 'none';

    const handlePointerMove = (pointerEvent: PointerEvent) => {
      pointerEvent.preventDefault();
      updateColumnWidth(columnId, startWidth + pointerEvent.clientX - startX);
    };

    const cleanup = () => {
      ownerWindow.removeEventListener('pointermove', handlePointerMove);
      ownerWindow.removeEventListener('pointerup', handlePointerUp);
      ownerWindow.removeEventListener('pointercancel', handlePointerUp);
      ownerDocument.body.style.cursor = previousCursor;
      ownerDocument.body.style.userSelect = previousUserSelect;
    };

    const handlePointerUp = () => cleanup();

    ownerWindow.addEventListener('pointermove', handlePointerMove);
    ownerWindow.addEventListener('pointerup', handlePointerUp, { once: true });
    ownerWindow.addEventListener('pointercancel', handlePointerUp, { once: true });
  };

  const handleColumnResizeKeyDown = (
    columnId: ScreenerColumnId,
    event: ReactKeyboardEvent<HTMLElement>
  ) => {
    const step = event.shiftKey ? SCREENER_COLUMN_RESIZE_STEP * 3 : SCREENER_COLUMN_RESIZE_STEP;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      resizeColumnBy(columnId, -step);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      resizeColumnBy(columnId, step);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      updateColumnWidth(columnId, SCREENER_COLUMN_MIN_WIDTHS[columnId]);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      resetColumnWidth(columnId);
    }
  };

  const columnResizeProps = {
    columnWidths,
    onResizeStart: startColumnResize,
    onResizeKeyDown: handleColumnResizeKeyDown,
    onResetColumnWidth: resetColumnWidth
  };

  const rankingSchemasQuery = useQuery({
    queryKey: rankingKeys.all(),
    queryFn: ({ signal }) => rankingApi.listRankingSchemas(signal),
    staleTime: 60_000,
    retry: false
  });

  const rankingSchemas = rankingSchemasQuery.data ?? EMPTY_RANKING_SCHEMAS;
  const shouldLoadStrategies = rankingSchemas.length > 0;
  const strategiesQuery = useQuery({
    queryKey: strategyKeys.all(),
    queryFn: ({ signal }) => strategyApi.listStrategies(signal),
    staleTime: 60_000,
    retry: false,
    enabled: shouldLoadStrategies
  });

  const strategies = strategiesQuery.data ?? EMPTY_STRATEGIES;
  const selectedRankingSchema = useMemo(
    () => rankingSchemas.find((schema) => schema.name === selectedRankingSchemaName) ?? null,
    [rankingSchemas, selectedRankingSchemaName]
  );
  const selectedStrategy = useMemo(
    () => strategies.find((strategy) => strategy.name === selectedStrategyName) ?? null,
    [selectedStrategyName, strategies]
  );
  const rankingAvailable = rankingSchemas.length > 0 && strategies.length > 0;

  useEffect(() => {
    if (!shouldLoadStrategies) {
      if (selectedStrategyName) {
        setSelectedStrategyName('');
      }
      return;
    }
    if (strategiesQuery.isLoading) {
      return;
    }
    if (strategies.length === 0) {
      if (selectedStrategyName) {
        setSelectedStrategyName('');
      }
      return;
    }
    if (!selectedStrategy) {
      setSelectedStrategyName(strategies[0]?.name ?? '');
    }
  }, [
    selectedStrategy,
    selectedStrategyName,
    shouldLoadStrategies,
    strategies,
    strategiesQuery.isLoading
  ]);

  useEffect(() => {
    if (rankingSchemasQuery.isLoading || (shouldLoadStrategies && strategiesQuery.isLoading)) {
      return;
    }
    if (!rankingAvailable) {
      if (selectedRankingSchemaName) {
        setSelectedRankingSchemaName('');
      }
      if (sort === 'ranking_rank' || sort === 'ranking_score') {
        setSort(DEFAULT_SORT);
        setDirection(DEFAULT_DIRECTION);
      }
      return;
    }

    if (!selectedRankingSchema) {
      setSelectedRankingSchemaName(rankingSchemas[0]?.name ?? '');
      setSort('ranking_score');
      setDirection('desc');
    }
  }, [
    rankingAvailable,
    rankingSchemas,
    rankingSchemasQuery.isLoading,
    selectedRankingSchema,
    selectedRankingSchemaName,
    shouldLoadStrategies,
    strategiesQuery.isLoading,
    sort
  ]);

  const updateFilterValue = <K extends keyof StockScreenerFilterState>(
    key: K,
    value: StockScreenerFilterState[K]
  ) => {
    setFilters((current) => ({
      ...current,
      [key]: value
    }));
  };

  const filterParams = useMemo(() => buildStockScreenerFilterParams(filters), [filters]);

  const rankingRequestParams = useMemo(
    () =>
      selectedRankingSchema && selectedStrategyName
        ? {
            strategy_name: selectedStrategyName,
            ranking_schema_name: selectedRankingSchema.name,
            ranking_schema_version: selectedRankingSchema.version
          }
        : {},
    [selectedRankingSchema, selectedStrategyName]
  );

  const queryKey = useMemo(
    () =>
      [
        'stockScreener',
        query || '-',
        sort,
        direction,
        asOf || '-',
        selectedStrategyName || '-',
        selectedRankingSchema?.name ?? '-',
        selectedRankingSchema?.version ?? '-',
        filterParams
      ] as const,
    [asOf, direction, filterParams, query, selectedRankingSchema, selectedStrategyName, sort]
  );

  const screenerQuery = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      DataService.getStockScreener(
        {
          q: query || undefined,
          limit: PAGE_SIZE,
          offset: typeof pageParam === 'number' ? pageParam : 0,
          asOf: asOf || undefined,
          sort,
          direction,
          ...rankingRequestParams,
          ...filterParams
        },
        signal
      ),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const page = lastPage as RankedStockScreenerResponse;
      const nextOffset = page.offset + (page.rows?.length ?? 0);
      if (nextOffset >= page.total) {
        return undefined;
      }
      return nextOffset;
    },
    enabled:
      !rankingSchemasQuery.isLoading &&
      (!shouldLoadStrategies || !strategiesQuery.isLoading) &&
      (!rankingAvailable || Boolean(selectedRankingSchema && selectedStrategyName)),
    staleTime: 15_000,
    retry: false
  });

  const rows = useMemo(() => {
    const pages = screenerQuery.data?.pages ?? [];
    return pages.flatMap((page) => (page as RankedStockScreenerResponse).rows ?? []);
  }, [screenerQuery.data]);

  useEffect(() => {
    if (rows.length === 0) {
      setSelectedSymbol('');
      return;
    }
    if (!rows.some((row) => String(row.symbol).toUpperCase() === selectedSymbol)) {
      setSelectedSymbol(String(rows[0]?.symbol ?? '').toUpperCase());
    }
  }, [rows, selectedSymbol]);

  const firstPage = screenerQuery.data?.pages?.[0] as RankedStockScreenerResponse | undefined;
  const total = firstPage?.total ?? 0;
  const summary = firstPage?.summary ?? null;
  const facets = firstPage?.facets ?? null;
  const resolvedAsOf = firstPage?.asOf ?? null;
  const showing = rows.length;
  const universeCount = summary?.universeCount ?? total;
  const filteredCount = summary?.totalResultCount ?? total;
  const coverage = summary?.coverage;
  const goldPct = coverageRatio(coverage?.withGold, coverage?.total);
  const silverPct = coverageRatio(coverage?.withSilver, coverage?.total);
  const topSector = facets?.sectors?.[0];
  const sortChip = `${metricLabel(sort)} ${direction === 'asc' ? 'up' : 'down'}`;
  const selectedRow =
    rows.find((row) => String(row.symbol).toUpperCase() === selectedSymbol) ?? rows[0];
  const selectedTicker = String(selectedRow?.symbol ?? '').toUpperCase();
  const rankingComponentNames = useMemo(() => {
    const metadataNames = firstPage?.ranking?.componentNames?.filter(Boolean) ?? [];
    if (metadataNames.length > 0) {
      return metadataNames;
    }
    const seen = new Set<string>();
    rows.forEach((row) => {
      row.rankingComponents?.forEach((component) => {
        const name = String(component.name || '').trim();
        if (name) {
          seen.add(name);
        }
      });
    });
    return Array.from(seen);
  }, [firstPage?.ranking?.componentNames, rows]);
  const hasRankingColumns = Boolean(
    selectedRankingSchema ||
    firstPage?.ranking ||
    rows.some((row) => row.rankingRank != null || row.rankingOverallScore != null)
  );
  const activeScreenerColumns = useMemo(
    () =>
      SCREENER_COLUMNS.filter(
        (column) =>
          hasRankingColumns || (column.id !== 'rankingRank' && column.id !== 'rankingOverall')
      ),
    [hasRankingColumns]
  );
  const tableWidth = useMemo(
    () =>
      activeScreenerColumns.reduce((width, column) => width + columnWidths[column.id], 0) +
      (hasRankingColumns ? rankingComponentNames.length * RANKING_COMPONENT_COLUMN_WIDTH : 0),
    [activeScreenerColumns, columnWidths, hasRankingColumns, rankingComponentNames.length]
  );
  const tableColSpan =
    activeScreenerColumns.length + (hasRankingColumns ? rankingComponentNames.length : 0);
  const registryFilterCount = countActiveStockScreenerFilters(filters);
  const activeFilterCount =
    registryFilterCount + (query ? 1 : 0) + (asOf ? 1 : 0) + (selectedRankingSchema ? 1 : 0);
  const selectedFinvizUrl = selectedTicker ? buildFinvizQuoteUrl(selectedTicker) : '';
  const activeFilterChips = useMemo(
    () => [
      ...(query
        ? [{ id: 'query', label: 'Search', value: query, placement: 'quick' as const }]
        : []),
      ...(asOf ? [{ id: 'as-of', label: 'As-of', value: asOf, placement: 'quick' as const }] : []),
      ...(selectedRankingSchema
        ? [
            {
              id: 'ranking-schema',
              label: 'Ranking',
              value: `${selectedRankingSchema.name} v${selectedRankingSchema.version}`,
              placement: 'quick' as const
            }
          ]
        : []),
      ...getActiveStockScreenerFilterChips(filters)
    ],
    [asOf, filters, query, selectedRankingSchema]
  );
  const selectedRankingComponents = useMemo(
    () =>
      (selectedRow?.rankingComponents ?? []).filter(
        (component) =>
          String(component.name || '').trim() &&
          component.score !== null &&
          component.score !== undefined
      ),
    [selectedRow]
  );

  const onToggleSort = (nextSort: ExtendedStockScreenerSortKey) => {
    if (sort === nextSort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(nextSort);
    setDirection('desc');
  };

  const applyRankingSchema = (schemaName: string) => {
    setSelectedRankingSchemaName(schemaName);
    if (selectedStrategyName) {
      setSort('ranking_score');
      setDirection('desc');
    }
  };

  const applyRankingStrategy = (strategyName: string) => {
    setSelectedStrategyName(strategyName);
    if (selectedRankingSchema) {
      setSort('ranking_score');
      setDirection('desc');
    }
  };

  const resetFilters = () => {
    setRawQuery('');
    setQuery('');
    setAsOf('');
    setFilters(DEFAULT_STOCK_SCREENER_FILTER_STATE);
    setAdvancedFiltersOpen(false);
    if (rankingAvailable) {
      setSelectedRankingSchemaName(rankingSchemas[0]?.name ?? '');
      setSelectedStrategyName(strategies[0]?.name ?? '');
      setSort('ranking_score');
      setDirection('desc');
    } else {
      setSelectedRankingSchemaName('');
      setSelectedStrategyName(strategies[0]?.name ?? '');
      setSort(DEFAULT_SORT);
      setDirection(DEFAULT_DIRECTION);
    }
  };

  const openDetail = (ticker: string) => {
    if (!ticker) {
      return;
    }
    navigate(buildStockDetailPath(ticker));
  };

  return (
    <div className="page-shell space-y-4">
      <section className="mcm-panel overflow-hidden">
        <div className="grid gap-4 border-b border-border/40 px-4 py-3 xl:grid-cols-[minmax(0,1fr)_30rem]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1 font-mono text-[11px] uppercase">
                <Database className="h-3.5 w-3.5 text-mcm-teal" />
                Postgres backed
              </Badge>
              <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                Desk workspace
              </Badge>
              <Badge variant="outline" className="font-mono text-[11px] uppercase">
                {screenerQuery.isFetching
                  ? 'Loading'
                  : screenerQuery.isError
                    ? 'Unavailable'
                    : 'Ready'}
              </Badge>
              <Badge variant="outline" className="font-mono text-[11px] uppercase">
                {activeFilterCount} active
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-mono text-lg font-black uppercase tracking-[0.18em] text-foreground">
                Stock Explorer
              </h1>
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                {resolvedAsOf ? `As-of ${resolvedAsOf}` : 'As-of latest'} | Sort {sortChip}
              </div>
            </div>
            <p className="max-w-3xl text-sm text-muted-foreground">
              Cross-sectional market feature scan with server-side gold filters and direct
              drill-through into symbol detail.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            <MetricTile
              label="Universe"
              value={universeCount.toLocaleString()}
              detail={`${filteredCount.toLocaleString()} filtered`}
            />
            <MetricTile
              label="Loaded"
              value={`${showing.toLocaleString()} / ${total.toLocaleString()}`}
              detail="Rows in table"
            />
            <MetricTile label="Gold" value={formatCoveragePct(goldPct)} detail="Factor coverage" />
            <MetricTile
              label="Silver"
              value={formatCoveragePct(silverPct)}
              detail={topSector ? `${topSector.value}: ${topSector.count}` : 'Market coverage'}
            />
          </div>
        </div>

        <div className="border-b border-border/40 px-4 py-3">
          <div className="grid gap-2 xl:grid-cols-[minmax(0,1.2fr)_14rem_14rem_11rem_auto_auto]">
            <div className="relative min-w-0">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={rawQuery}
                onChange={(event) => setRawQuery(event.target.value)}
                placeholder="Search symbol or name..."
                className="h-9 pl-9 font-mono text-xs"
                aria-label="Search symbol or name"
              />
            </div>
            {rankingAvailable ? (
              <Select value={selectedRankingSchemaName} onValueChange={applyRankingSchema}>
                <SelectTrigger
                  aria-label="Ranking schema selector"
                  className="h-9 font-mono text-xs"
                >
                  <SelectValue placeholder="Ranking schema" />
                </SelectTrigger>
                <SelectContent>
                  {rankingSchemas.map((schema) => (
                    <SelectItem key={`${schema.name}:${schema.version}`} value={schema.name}>
                      {schema.name} v{schema.version}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/15 px-3 font-mono text-xs text-muted-foreground">
                {rankingSchemasQuery.isLoading || strategiesQuery.isLoading
                  ? 'Loading ranking schemas'
                  : rankingSchemasQuery.isError || strategiesQuery.isError
                    ? 'Ranking schemas unavailable'
                    : rankingSchemas.length === 0
                      ? 'No ranking schemas'
                      : 'No ranking strategies'}
              </div>
            )}
            {rankingAvailable ? (
              <Select value={selectedStrategyName} onValueChange={applyRankingStrategy}>
                <SelectTrigger
                  aria-label="Ranking strategy selector"
                  className="h-9 font-mono text-xs"
                >
                  <SelectValue placeholder="Strategy context" />
                </SelectTrigger>
                <SelectContent>
                  {strategies.map((strategy) => (
                    <SelectItem key={strategy.name} value={strategy.name}>
                      {strategy.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="flex h-9 items-center rounded-md border border-border bg-muted/15 px-3 font-mono text-xs text-muted-foreground">
                {strategiesQuery.isLoading
                  ? 'Loading strategies'
                  : strategiesQuery.isError
                    ? 'Strategies unavailable'
                    : 'No strategies'}
              </div>
            )}
            <Input
              type="date"
              value={asOf}
              onChange={(event) => setAsOf(event.target.value)}
              className="h-9 w-full font-mono text-xs"
              aria-label="As-of date"
            />
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-2"
              onClick={() => void screenerQuery.refetch()}
            >
              <RefreshCcw className={cn('h-4 w-4', screenerQuery.isFetching && 'animate-spin')} />
              Refresh
            </Button>
            <Button type="button" variant="outline" className="h-9 gap-2" onClick={resetFilters}>
              <FilterX className="h-4 w-4" />
              Reset
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px] uppercase">
              {filteredCount.toLocaleString()} results
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px] uppercase">
              {showing.toLocaleString()} loaded
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px] uppercase">
              Gold {formatCoveragePct(goldPct)}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px] uppercase">
              Silver {formatCoveragePct(silverPct)}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px] uppercase">
              {metricLabel(sort)}
            </Badge>
            <Badge variant="secondary" className="font-mono text-[11px] uppercase">
              {direction}
            </Badge>
            {selectedRankingSchema && sort !== 'ranking_score' ? (
              <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                Custom rank sort
              </Badge>
            ) : null}
          </div>
        </div>

        <Collapsible open={advancedFiltersOpen} onOpenChange={setAdvancedFiltersOpen}>
          <div className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-mcm-teal" />
                <div>
                  <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    Desk Filters
                  </div>
                  <div className="text-sm font-semibold">{activeFilterCount} active filters</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {activeFilterChips.some((chip) => chip.placement === 'advanced') ? (
                  <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                    {activeFilterChips.filter((chip) => chip.placement === 'advanced').length}{' '}
                    advanced
                  </Badge>
                ) : null}
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="h-8 gap-2">
                    Advanced
                    {advancedFiltersOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                </CollapsibleTrigger>
              </div>
            </div>

            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5">
              {QUICK_STOCK_SCREENER_FILTERS.map((filter) => (
                <DeskFilterControl
                  key={filter.id}
                  definition={filter}
                  values={filters}
                  onValueChange={updateFilterValue}
                />
              ))}
            </div>

            {activeFilterChips.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {activeFilterChips.map((chip) => (
                  <Badge
                    key={chip.id}
                    variant={chip.placement === 'advanced' ? 'secondary' : 'outline'}
                    className="gap-1 font-mono text-[11px]"
                  >
                    <span className="uppercase text-muted-foreground">{chip.label}</span>
                    <span>{chip.value}</span>
                  </Badge>
                ))}
              </div>
            ) : null}

            <CollapsibleContent className="pt-3">
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {ADVANCED_STOCK_SCREENER_FILTERS.map((filter) => (
                  <DeskFilterControl
                    key={filter.id}
                    definition={filter}
                    values={filters}
                    onValueChange={updateFilterValue}
                  />
                ))}
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="mcm-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 px-4 py-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-mcm-teal" />
              <div>
                <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                  Research Blotter
                </div>
                <div className="text-sm font-semibold">{activeFilterCount} active filters</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px] uppercase">
                {metricLabel(sort)}
              </Badge>
              <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                {direction}
              </Badge>
            </div>
          </div>

          <ScrollArea className="max-h-[calc(100vh-22rem)] xl:h-[calc(100vh-22rem)]">
            {screenerQuery.isError ? (
              <div className="p-5">
                <StatePanel
                  tone="error"
                  title="Screener Unavailable"
                  message={
                    <>
                      <span className="font-mono text-xs">
                        {formatSystemStatusText(screenerQuery.error) || 'Failed to load screener.'}
                      </span>
                      <span className="mt-2 block text-sm text-muted-foreground">
                        Requires Postgres symbols and a current screener market snapshot.
                      </span>
                    </>
                  }
                />
              </div>
            ) : (
              <Table
                data-testid="stock-screener-table"
                className="table-fixed"
                style={{ minWidth: `${tableWidth}px` }}
              >
                <colgroup>
                  {activeScreenerColumns.map((column) => (
                    <col
                      key={column.id}
                      data-column-id={column.id}
                      style={{ width: `${columnWidths[column.id]}px` }}
                    />
                  ))}
                  {hasRankingColumns
                    ? rankingComponentNames.map((name) => (
                        <col
                          key={`ranking-component:${name}`}
                          data-ranking-component={name}
                          style={{ width: `${RANKING_COMPONENT_COLUMN_WIDTH}px` }}
                        />
                      ))
                    : null}
                </colgroup>
                <TableHeader>
                  <TableRow className="hover:bg-muted/20">
                    <ScreenerHeaderCell
                      columnId="symbol"
                      resizeLabel="Symbol"
                      className="left-0 z-30"
                      {...columnResizeProps}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleSort('symbol')}
                        className="inline-flex items-center gap-1 hover:text-foreground"
                      >
                        Symbol <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </ScreenerHeaderCell>
                    <ScreenerHeaderCell columnId="name" resizeLabel="Name" {...columnResizeProps}>
                      Name
                    </ScreenerHeaderCell>
                    <ScreenerHeaderCell
                      columnId="sector"
                      resizeLabel="Sector"
                      {...columnResizeProps}
                    >
                      Sector
                    </ScreenerHeaderCell>
                    <SortableHead
                      columnId="close"
                      label="Close"
                      sortKey="close"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="return1d"
                      label="1D%"
                      sortKey="return_1d"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="return5d"
                      label="5D%"
                      sortKey="return_5d"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="trend"
                      label="Trend"
                      sortKey="trend_50_200"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="sma50"
                      label="SMA50"
                      sortKey="above_sma_50"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="vol20"
                      label="Vol20"
                      sortKey="vol_20d"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="dd1y"
                      label="DD1Y"
                      sortKey="drawdown_1y"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="atr14"
                      label="ATR14"
                      sortKey="atr_14d"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="volume"
                      label="Volume"
                      sortKey="volume"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="volumePct"
                      label="Vol Pct"
                      sortKey="volume_pct_rank_252d"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    <SortableHead
                      columnId="compression"
                      label="Compress"
                      sortKey="compression_score"
                      onToggleSort={onToggleSort}
                      {...columnResizeProps}
                    />
                    {hasRankingColumns ? (
                      <>
                        <SortableHead
                          columnId="rankingRank"
                          label="Rank"
                          sortKey="ranking_rank"
                          onToggleSort={onToggleSort}
                          {...columnResizeProps}
                        />
                        <SortableHead
                          columnId="rankingOverall"
                          label="Overall"
                          sortKey="ranking_score"
                          onToggleSort={onToggleSort}
                          {...columnResizeProps}
                        />
                        {rankingComponentNames.map((name) => (
                          <TableHead
                            key={name}
                            style={{
                              width: `${RANKING_COMPONENT_COLUMN_WIDTH}px`,
                              minWidth: `${RANKING_COMPONENT_COLUMN_WIDTH}px`
                            }}
                            className="sticky top-0 z-20 bg-mcm-paper text-right font-mono text-[10px] uppercase tracking-[0.18em]"
                          >
                            {name}
                          </TableHead>
                        ))}
                      </>
                    ) : null}
                    <ScreenerHeaderCell
                      columnId="coverage"
                      resizeLabel="Coverage"
                      align="center"
                      {...columnResizeProps}
                    >
                      Coverage
                    </ScreenerHeaderCell>
                    <ScreenerHeaderCell
                      columnId="actions"
                      resizeLabel="Open action"
                      align="center"
                      {...columnResizeProps}
                    />
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {rows.map((row) => {
                    const symbol = String(row.symbol || '')
                      .trim()
                      .toUpperCase();
                    const hasSilver = asBoolean(row.hasSilver);
                    const hasGold = asBoolean(row.hasGold);
                    const isSelected = symbol === selectedTicker;

                    return (
                      <TableRow
                        key={`${symbol}:${row.name || ''}`}
                        aria-selected={isSelected}
                        className={cn(
                          'cursor-pointer text-xs hover:bg-muted/35',
                          isSelected && 'bg-mcm-teal/10'
                        )}
                        onClick={() => setSelectedSymbol(symbol)}
                      >
                        <TableCell className="sticky left-0 z-20 overflow-hidden bg-mcm-paper font-mono font-black text-ellipsis">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openDetail(symbol);
                            }}
                            className="text-primary hover:underline decoration-dotted underline-offset-4"
                          >
                            {symbol || '--'}
                          </button>
                        </TableCell>
                        <TableCell className="overflow-hidden">
                          <div className="truncate font-semibold text-foreground">
                            {row.name || '--'}
                          </div>
                          <div className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                            {row.industry || '--'}
                          </div>
                        </TableCell>
                        <TableCell className="truncate text-muted-foreground">
                          {row.sector || '--'}
                        </TableCell>
                        <TableCell className="overflow-hidden text-ellipsis text-right font-mono font-semibold">
                          {formatPrice(row.close)}
                        </TableCell>
                        <HeatCell className={returnHeatClass(row.return1d)}>
                          {formatPercent(row.return1d)}
                        </HeatCell>
                        <HeatCell className={returnHeatClass(row.return5d)}>
                          {formatPercent(row.return5d)}
                        </HeatCell>
                        <TableCell className="overflow-hidden text-ellipsis text-right font-mono text-muted-foreground">
                          {formatPercent(row.trend50_200)}
                        </TableCell>
                        <TableCell className="overflow-hidden text-center">
                          {asBoolean(row.aboveSma50) ? (
                            <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600" />
                          ) : (
                            <span className="font-mono text-muted-foreground">--</span>
                          )}
                        </TableCell>
                        <TableCell className="overflow-hidden text-ellipsis text-right font-mono text-muted-foreground">
                          {formatPercent(row.vol20d, 1)}
                        </TableCell>
                        <HeatCell className={drawdownHeatClass(row.drawdown1y)}>
                          {formatPercent(row.drawdown1y, 1)}
                        </HeatCell>
                        <TableCell className="overflow-hidden text-ellipsis text-right font-mono text-muted-foreground">
                          {formatNumber(row.atr14d, 2)}
                        </TableCell>
                        <TableCell className="overflow-hidden text-ellipsis text-right font-mono text-muted-foreground">
                          {formatMillions(row.volume)}
                        </TableCell>
                        <HeatCell className={liquidityHeatClass(row.volumePctRank252d)}>
                          {formatPercent(row.volumePctRank252d, 0)}
                        </HeatCell>
                        <HeatCell className={compressionHeatClass(row.compressionScore)}>
                          {formatNumber(row.compressionScore, 2)}
                        </HeatCell>
                        {hasRankingColumns ? (
                          <>
                            <TableCell className="overflow-hidden text-ellipsis text-right font-mono font-semibold">
                              {row.rankingRank == null ? '--' : row.rankingRank.toLocaleString()}
                            </TableCell>
                            <TableCell className="overflow-hidden text-ellipsis text-right font-mono font-semibold">
                              {formatNumber(row.rankingOverallScore, 4)}
                            </TableCell>
                            {rankingComponentNames.map((name) => {
                              const componentScore = row.rankingComponents?.find(
                                (component) => component.name === name
                              )?.score;
                              return (
                                <TableCell
                                  key={`${symbol}:${name}`}
                                  className="overflow-hidden text-ellipsis text-right font-mono text-muted-foreground"
                                >
                                  {formatNumber(componentScore, 4)}
                                </TableCell>
                              );
                            })}
                          </>
                        ) : null}
                        <TableCell className="overflow-hidden text-center">
                          <div className="flex justify-center gap-1">
                            <CoverageBadge label="S" active={hasSilver} title="Silver coverage" />
                            <CoverageBadge label="G" active={hasGold} title="Gold coverage" />
                          </div>
                        </TableCell>
                        <TableCell className="overflow-hidden text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={(event) => {
                              event.stopPropagation();
                              openDetail(symbol);
                            }}
                            aria-label={`Open ${symbol}`}
                          >
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}

                  {screenerQuery.isFetching && rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={tableColSpan} className="p-0">
                        <PageLoader text="Loading snapshot..." className="h-[52vh] border-0" />
                      </TableCell>
                    </TableRow>
                  ) : null}

                  {!screenerQuery.isFetching && rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={tableColSpan} className="py-16 text-center">
                        <div className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
                          No rows found
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            )}
          </ScrollArea>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/40 px-4 py-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
              {resolvedAsOf ? `As-of ${resolvedAsOf}` : 'As-of latest'} | {showing.toLocaleString()}{' '}
              shown | {total.toLocaleString()} total
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!screenerQuery.hasNextPage || screenerQuery.isFetchingNextPage}
              onClick={() => void screenerQuery.fetchNextPage()}
            >
              {screenerQuery.isFetchingNextPage
                ? 'Loading...'
                : screenerQuery.hasNextPage
                  ? 'Load More'
                  : 'End'}
            </Button>
          </div>
        </section>

        <aside className="mcm-panel overflow-hidden">
          <div className="border-b border-border/40 px-4 py-3">
            <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
              Selected Symbol
            </div>
            {selectedRow ? (
              <div className="mt-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xl font-black">{selectedTicker}</div>
                  <div className="truncate text-sm font-semibold">{selectedRow.name || '--'}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {selectedRow.sector || '--'} / {selectedRow.industry || '--'}
                  </div>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-8 w-8 shrink-0"
                  onClick={() => openDetail(selectedTicker)}
                  aria-label={`Open detail for ${selectedTicker}`}
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="mt-2 text-sm text-muted-foreground">No symbol selected.</div>
            )}
          </div>

          {selectedRow ? (
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-2 gap-2">
                <CoverageStat label="Silver" active={asBoolean(selectedRow.hasSilver)} />
                <CoverageStat label="Gold" active={asBoolean(selectedRow.hasGold)} />
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-md border border-border/50 p-3">
                <DossierMetric label="Close" value={formatPrice(selectedRow.close)} />
                <DossierMetric label="Volume" value={formatMillions(selectedRow.volume)} />
                <DossierMetric
                  label="1D"
                  value={formatPercent(selectedRow.return1d)}
                  valueClassName={returnHeatClass(selectedRow.return1d)}
                />
                <DossierMetric
                  label="5D"
                  value={formatPercent(selectedRow.return5d)}
                  valueClassName={returnHeatClass(selectedRow.return5d)}
                />
                <DossierMetric
                  label="Trend"
                  value={formatPercent(selectedRow.trend50_200)}
                  valueClassName="bg-muted/15 text-foreground"
                />
                <DossierMetric
                  label="SMA50"
                  value={asBoolean(selectedRow.aboveSma50) ? 'Above' : 'Below'}
                  valueClassName={
                    asBoolean(selectedRow.aboveSma50)
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'bg-muted/15 text-muted-foreground'
                  }
                />
                <DossierMetric label="Vol20" value={formatPercent(selectedRow.vol20d, 1)} />
                <DossierMetric
                  label="DD1Y"
                  value={formatPercent(selectedRow.drawdown1y, 1)}
                  valueClassName={drawdownHeatClass(selectedRow.drawdown1y)}
                />
                <DossierMetric label="ATR14" value={formatNumber(selectedRow.atr14d, 2)} />
                <DossierMetric
                  label="Vol Pct"
                  value={formatPercent(selectedRow.volumePctRank252d, 0)}
                  valueClassName={liquidityHeatClass(selectedRow.volumePctRank252d)}
                />
                <DossierMetric
                  label="Comp"
                  value={formatNumber(selectedRow.compressionScore, 2)}
                  valueClassName={compressionHeatClass(selectedRow.compressionScore)}
                />
                <DossierMetric
                  label="Country"
                  value={selectedRow.country || '--'}
                  valueClassName="bg-muted/15 text-foreground"
                />
              </div>

              <div className="rounded-md border border-border/50 bg-muted/10 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono uppercase tracking-[0.16em] text-muted-foreground">
                    Snapshot
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {resolvedAsOf || 'latest'}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Optionable</span>
                  <span className="font-mono font-semibold">
                    {selectedRow.isOptionable === null || selectedRow.isOptionable === undefined
                      ? '--'
                      : selectedRow.isOptionable
                        ? 'Yes'
                        : 'No'}
                  </span>
                </div>
              </div>

              {selectedRankingSchema && selectedRankingComponents.length > 0 ? (
                <div className="rounded-md border border-border/50 bg-muted/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                      Ranking Snapshot
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono text-[11px] uppercase">
                        Rank {selectedRow.rankingRank ?? '--'}
                      </Badge>
                      <Badge variant="secondary" className="font-mono text-[11px] uppercase">
                        {formatNumber(selectedRow.rankingOverallScore, 4)}
                      </Badge>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {selectedRankingComponents.map((component) => (
                      <FactorLine
                        key={component.name}
                        label={component.name}
                        value={formatNumber(component.score, 4)}
                        className="bg-muted/15 text-foreground"
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              <Button asChild variant="outline" className="w-full gap-2">
                <a
                  href={selectedFinvizUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${selectedTicker} in Finviz`}
                >
                  Finviz
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>
          ) : (
            <div className="p-4">
              <StatePanel
                tone="empty"
                title="No Selection"
                message="Select a row from the screener table to inspect its factor snapshot."
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

interface ScreenerColumnResizeProps {
  columnWidths: Record<ScreenerColumnId, number>;
  onResizeStart: (columnId: ScreenerColumnId, event: ReactPointerEvent<HTMLElement>) => void;
  onResizeKeyDown: (columnId: ScreenerColumnId, event: ReactKeyboardEvent<HTMLElement>) => void;
  onResetColumnWidth: (columnId: ScreenerColumnId) => void;
}

interface ScreenerHeaderCellProps extends ScreenerColumnResizeProps {
  columnId: ScreenerColumnId;
  resizeLabel: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  children?: ReactNode;
}

function ScreenerHeaderCell({
  columnId,
  resizeLabel,
  align = 'left',
  className,
  children,
  columnWidths,
  onResizeStart,
  onResizeKeyDown,
  onResetColumnWidth
}: ScreenerHeaderCellProps) {
  const width = columnWidths[columnId];
  const minWidth = SCREENER_COLUMN_MIN_WIDTHS[columnId];

  return (
    <TableHead
      style={{ width: `${width}px`, minWidth: `${minWidth}px` }}
      className={cn(
        'sticky top-0 z-20 bg-mcm-paper pr-4 font-mono text-[10px] uppercase tracking-[0.18em] select-none',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
    >
      <div
        className={cn(
          'flex min-w-0 items-center gap-1 overflow-hidden',
          align === 'right' && 'justify-end',
          align === 'center' && 'justify-center'
        )}
      >
        {children}
      </div>
      <span
        role="separator"
        tabIndex={0}
        aria-label={`Resize ${resizeLabel} column`}
        aria-orientation="vertical"
        aria-valuemin={minWidth}
        aria-valuemax={SCREENER_COLUMN_MAX_WIDTH}
        aria-valuenow={width}
        aria-keyshortcuts="ArrowLeft ArrowRight Home Enter Space"
        title={`Drag to resize ${resizeLabel}. Arrow keys resize; Enter resets.`}
        data-column-resizer={columnId}
        className="absolute inset-y-0 right-[-1px] z-40 w-2 cursor-col-resize touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mcm-teal/60 focus-visible:ring-offset-0 after:absolute after:inset-y-1 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-border/80 hover:after:bg-mcm-teal focus-visible:after:bg-mcm-teal"
        onPointerDown={(event) => onResizeStart(columnId, event)}
        onKeyDown={(event) => onResizeKeyDown(columnId, event)}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onResetColumnWidth(columnId);
        }}
      />
    </TableHead>
  );
}

interface SortableHeadProps extends ScreenerColumnResizeProps {
  columnId: ScreenerColumnId;
  label: string;
  sortKey: ExtendedStockScreenerSortKey;
  onToggleSort: (sortKey: ExtendedStockScreenerSortKey) => void;
}

function SortableHead({
  columnId,
  label,
  sortKey,
  onToggleSort,
  ...resizeProps
}: SortableHeadProps) {
  return (
    <ScreenerHeaderCell columnId={columnId} resizeLabel={label} align="right" {...resizeProps}>
      <button
        type="button"
        onClick={() => onToggleSort(sortKey)}
        className="inline-flex items-center justify-end gap-1 hover:text-foreground"
      >
        {label} <ArrowUpDown className="h-3.5 w-3.5" />
      </button>
    </ScreenerHeaderCell>
  );
}

interface HeatCellProps {
  children: string;
  className?: string;
}

function HeatCell({ children, className }: HeatCellProps) {
  return (
    <TableCell className="overflow-hidden text-right">
      <span
        className={cn(
          'inline-flex min-w-16 justify-end rounded px-2 py-1 font-mono text-xs font-semibold',
          className
        )}
      >
        {children}
      </span>
    </TableCell>
  );
}

interface DeskFilterControlProps {
  definition: ScreenerFilterDefinition;
  values: StockScreenerFilterState;
  onValueChange: (
    key: keyof StockScreenerFilterState,
    value: StockScreenerFilterState[keyof StockScreenerFilterState]
  ) => void;
}

function DeskFilterControl({ definition, values, onValueChange }: DeskFilterControlProps) {
  if (definition.control === 'text') {
    return (
      <div className="space-y-1 rounded-md border border-border/50 bg-muted/10 p-2">
        <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {definition.label}
        </div>
        <Input
          value={values[definition.key]}
          onChange={(event) => onValueChange(definition.key, event.target.value)}
          placeholder={definition.placeholder}
          className="h-8 border-0 bg-background/80 px-2 font-mono text-xs"
          aria-label={`${definition.label} filter`}
        />
      </div>
    );
  }

  if (definition.control === 'coverage-select') {
    return (
      <div className="space-y-1 rounded-md border border-border/50 bg-muted/10 p-2">
        <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {definition.label}
        </div>
        <Select
          value={values.coverageMode}
          onValueChange={(value) => onValueChange('coverageMode', value as CoverageMode)}
        >
          <SelectTrigger
            aria-label="Coverage filter"
            className="h-8 border-0 bg-background/80 font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All coverage</SelectItem>
            <SelectItem value="complete">Complete</SelectItem>
            <SelectItem value="missing-silver">Missing Silver</SelectItem>
            <SelectItem value="missing-gold">Missing Gold</SelectItem>
          </SelectContent>
        </Select>
      </div>
    );
  }

  if (definition.control === 'boolean-select') {
    return (
      <div className="space-y-1 rounded-md border border-border/50 bg-muted/10 p-2">
        <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {definition.label}
        </div>
        <Select
          value={values.aboveSma50Mode}
          onValueChange={(value) => onValueChange('aboveSma50Mode', value)}
        >
          <SelectTrigger
            aria-label="Above SMA50 filter"
            className="h-8 border-0 bg-background/80 font-mono text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All rows</SelectItem>
            <SelectItem value="true">Above 50D</SelectItem>
            <SelectItem value="false">Below 50D</SelectItem>
          </SelectContent>
        </Select>
      </div>
    );
  }

  if (definition.control === 'toggle') {
    return (
      <label className="flex items-center justify-between gap-3 rounded-md border border-border/50 bg-muted/10 p-2">
        <div>
          <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
            {definition.label}
          </div>
          <div className="text-xs text-muted-foreground">Limit to optionable names</div>
        </div>
        <input
          type="checkbox"
          checked={values.is_optionable}
          onChange={(event) => onValueChange('is_optionable', event.target.checked)}
          className="h-4 w-4"
          aria-label="Optionable filter"
        />
      </label>
    );
  }

  return (
    <div className="space-y-1 rounded-md border border-border/50 bg-muted/10 p-2">
      <div className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
        {definition.label}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          type="number"
          step={definition.step ?? '0.01'}
          value={values[definition.minKey]}
          onChange={(event) => onValueChange(definition.minKey, event.target.value)}
          placeholder="Min"
          className="h-8 border-0 bg-background/80 px-2 font-mono text-xs"
          aria-label={`${definition.label} minimum`}
        />
        <Input
          type="number"
          step={definition.step ?? '0.01'}
          value={values[definition.maxKey]}
          onChange={(event) => onValueChange(definition.maxKey, event.target.value)}
          placeholder="Max"
          className="h-8 border-0 bg-background/80 px-2 font-mono text-xs"
          aria-label={`${definition.label} maximum`}
        />
      </div>
    </div>
  );
}

interface CoverageBadgeProps {
  label: string;
  active: boolean;
  title: string;
}

function CoverageBadge({ label, active, title }: CoverageBadgeProps) {
  return (
    <span
      title={active ? `${title} present` : `${title} missing`}
      className={cn(
        'inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-[10px] font-black',
        active
          ? 'border-mcm-teal/50 bg-mcm-teal/10 text-mcm-teal'
          : 'border-border bg-muted/20 text-muted-foreground'
      )}
    >
      {label}
    </span>
  );
}

interface CoverageStatProps {
  label: string;
  active: boolean;
}

function CoverageStat({ label, active }: CoverageStatProps) {
  return (
    <div className="rounded-md border border-border/50 bg-muted/15 p-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          'mt-1 font-mono text-sm font-black',
          active ? 'text-mcm-teal' : 'text-muted-foreground'
        )}
      >
        {active ? 'Present' : 'Missing'}
      </div>
    </div>
  );
}

interface DossierMetricProps {
  label: string;
  value: string;
  valueClassName?: string;
}

function DossierMetric({ label, value, valueClassName }: DossierMetricProps) {
  return (
    <div className="space-y-1 rounded-md border border-border/40 bg-background/70 p-2">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          'inline-flex min-w-0 max-w-full rounded px-2 py-1 font-mono text-xs font-semibold text-foreground',
          valueClassName
        )}
      >
        {value}
      </div>
    </div>
  );
}
