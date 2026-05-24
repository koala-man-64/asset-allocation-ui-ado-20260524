/* global RequestInit */

import type {
  StockScreenerRequest as ContractStockScreenerRequest,
  StockScreenerResponse,
  StockScreenerSortKey
} from '@asset-allocation/contracts';

import { FinanceData, MarketData } from '@/types/data';
import { DomainMetadata, SystemHealth } from '@/types/strategy';
import { config as uiConfig } from '@/config';
import { fetchWithOptionalTimeout } from '@/services/fetchWithTimeout';
import {
  clipTextForLogs,
  logUiDiagnostic,
  summarizeHeadersForLogs,
  summarizeUrlForLogs
} from '@/services/uiDiagnostics';

const API_WARMUP_PATH = '/healthz';
const API_WARMUP_RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);
const API_REQUEST_RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 502, 503, 504]);
const API_WARMUP_MAX_ATTEMPTS = 3;
const API_WARMUP_BASE_DELAY_MS = 500;
const API_WARMUP_MAX_DELAY_MS = 4000;
const API_WARMUP_TIMEOUT_MS = 5000;
const API_REQUEST_MAX_ATTEMPTS = 3;
const API_REQUEST_RETRY_BASE_DELAY_MS = 500;
const API_REQUEST_RETRY_MAX_DELAY_MS = 4000;
const SYSTEM_HEALTH_TIMEOUT_MS = 20_000;
const DOMAIN_METADATA_TIMEOUT_MS = 20_000;
const DOMAIN_METADATA_SNAPSHOT_TIMEOUT_MS = 20_000;
const SYSTEM_STATUS_VIEW_TIMEOUT_MS = 20_000;
const AUTH_SESSION_STATUS_ENDPOINT = '/auth/session';

type RequestParamPrimitive = string | number | boolean;
type RequestParamValue =
  | RequestParamPrimitive
  | readonly RequestParamPrimitive[]
  | null
  | undefined;

const apiWarmupAttempted = new Set<string>();
const apiWarmupInFlight = new Map<string, Promise<void>>();

/**
 * Ensures array fields are never null/undefined from API responses.
 * Azure SDK may return null instead of empty array; this normalizes to [].
 */
function normalizeArrayField<T>(arr: T[] | null | undefined, defaultValue: T[] = []): T[] {
  return Array.isArray(arr) ? arr : defaultValue;
}

function logApiRequest(
  event: string,
  detail: Record<string, unknown> = {},
  level: 'info' | 'warn' | 'error' = 'info'
): void {
  logUiDiagnostic('API', event, detail, level);
}

function summarizeResponseForLogs(response: Response): Record<string, unknown> {
  return {
    status: response.status,
    statusText: response.statusText,
    responseUrl: response.url || null,
    redirected: response.redirected,
    type: response.type,
    server: response.headers.get('Server') ?? null,
    wwwAuthenticate: response.headers.get('Www-Authenticate') ?? null,
    accessControlAllowOrigin: response.headers.get('Access-Control-Allow-Origin') ?? null,
    accessControlAllowCredentials: response.headers.get('Access-Control-Allow-Credentials') ?? null,
    vary: response.headers.get('Vary') ?? null
  };
}

function shouldWarmUpBeforeRequest(endpoint: string): boolean {
  return endpoint !== AUTH_SESSION_STATUS_ENDPOINT && endpoint !== '/realtime/ticket';
}

function isWarmupRetryableStatusCode(statusCode: number): boolean {
  return API_WARMUP_RETRYABLE_STATUS_CODES.has(statusCode);
}

function isRetryableFetchError(error: unknown, externalSignal?: AbortSignal | null): boolean {
  if (externalSignal?.aborted) {
    return false;
  }

  if (error instanceof Error && error.message.startsWith('API timeout after ')) {
    return true;
  }

  if (error instanceof DOMException && error.name === 'AbortError') {
    return true;
  }

  if (error instanceof TypeError) {
    return true;
  }

  const message = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    message.includes('network') ||
    message.includes('failed to fetch') ||
    message.includes('connection refused') ||
    message.includes('load failed')
  );
}

function resolveWarmupUrl(apiBaseUrl: string): string {
  const trimmed = apiBaseUrl.replace(/\/+$/, '');
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return `${new URL(trimmed).origin}${API_WARMUP_PATH}`;
    } catch {
      return API_WARMUP_PATH;
    }
  }
  return API_WARMUP_PATH;
}

function buildRequestUrl(
  apiBaseUrl: string,
  endpoint: string,
  params?: Record<string, RequestParamValue>
): string {
  let url = `${apiBaseUrl}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((item) => searchParams.append(key, String(item)));
        return;
      }
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }
  return url;
}

function normalizeCookieSessionApiBaseUrl(apiBaseUrl: string): string {
  const trimmed = String(apiBaseUrl || '')
    .trim()
    .replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }
  if (typeof window === 'undefined' || !/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, window.location.origin);
    const normalizedPath = parsed.pathname.replace(/\/+$/, '') || '/api';
    if (parsed.origin === window.location.origin) {
      return normalizedPath;
    }

    logApiRequest(
      'cookie-session-cross-origin-api-base-coerced',
      {
        configuredApiBaseUrl: summarizeUrlForLogs(trimmed),
        coercedApiBaseUrl: summarizeUrlForLogs(normalizedPath),
        currentOrigin: window.location.origin
      },
      'warn'
    );
    return normalizedPath.startsWith('/api') ? normalizedPath : '/api';
  } catch {
    return '/api';
  }
}

async function wait(delayMs: number): Promise<void> {
  if (delayMs <= 0) {
    return;
  }
  await new Promise<void>((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

async function warmUpApiOnce(apiBaseUrl: string): Promise<void> {
  if (apiWarmupAttempted.has(apiBaseUrl)) {
    return;
  }

  if (!apiWarmupInFlight.has(apiBaseUrl)) {
    const warmupPromise = (async () => {
      let delayMs = API_WARMUP_BASE_DELAY_MS;
      const warmupUrl = resolveWarmupUrl(apiBaseUrl);
      const warmupRequestId = createRequestId();

      logApiRequest('warmup-start', {
        apiBaseUrl,
        warmupUrl: summarizeUrlForLogs(warmupUrl),
        requestId: warmupRequestId
      });

      try {
        for (let attempt = 1; attempt <= API_WARMUP_MAX_ATTEMPTS; attempt += 1) {
          const shouldRetry = attempt < API_WARMUP_MAX_ATTEMPTS;
          try {
            const response = await fetchWithOptionalTimeout(
              warmupUrl,
              {
                method: 'GET',
                headers: new Headers({ 'X-Request-ID': warmupRequestId }),
                cache: 'no-store'
              },
              {
                timeoutMs: API_WARMUP_TIMEOUT_MS,
                label: API_WARMUP_PATH,
                requestId: 'warmup',
                timeoutMessagePrefix: 'API timeout after'
              }
            );
            logApiRequest(
              'warmup-response',
              {
                apiBaseUrl,
                warmupUrl: summarizeUrlForLogs(warmupUrl),
                requestId: warmupRequestId,
                attempt,
                shouldRetry,
                ...summarizeResponseForLogs(response)
              },
              response.status < 400 ? 'info' : 'warn'
            );
            if (response.status < 400) {
              return;
            }
            if (!shouldRetry || !isWarmupRetryableStatusCode(response.status)) {
              return;
            }
          } catch (error) {
            logApiRequest(
              'warmup-error',
              {
                apiBaseUrl,
                warmupUrl: summarizeUrlForLogs(warmupUrl),
                requestId: warmupRequestId,
                attempt,
                shouldRetry,
                error
              },
              'warn'
            );
            if (!shouldRetry || !isRetryableFetchError(error)) {
              return;
            }
          }

          logApiRequest('warmup-retry-scheduled', {
            apiBaseUrl,
            warmupUrl: summarizeUrlForLogs(warmupUrl),
            requestId: warmupRequestId,
            attempt,
            delayMs
          });
          await wait(delayMs);
          delayMs = Math.min(API_WARMUP_MAX_DELAY_MS, Math.max(delayMs * 2, 100));
        }
      } finally {
        logApiRequest('warmup-complete', {
          apiBaseUrl,
          warmupUrl: summarizeUrlForLogs(warmupUrl),
          requestId: warmupRequestId
        });
        apiWarmupAttempted.add(apiBaseUrl);
        apiWarmupInFlight.delete(apiBaseUrl);
      }
    })();
    apiWarmupInFlight.set(apiBaseUrl, warmupPromise);
  }

  await apiWarmupInFlight.get(apiBaseUrl);
}

export interface RequestConfig extends RequestInit {
  params?: Record<string, RequestParamValue>;
  timeoutMs?: number;
  retryOnStatusCodes?: number[] | false;
  retryAttempts?: number;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface RequestMeta {
  requestId: string;
  status: number;
  durationMs: number;
  url: string;
  cacheHint?: string;
  cacheDegraded?: boolean;
}

export interface ResponseWithMeta<T> {
  data: T;
  meta: RequestMeta;
}

export interface AuthSessionStatus {
  authMode: string;
  subject: string;
  displayName?: string | null;
  username?: string | null;
  requiredRoles: string[];
  grantedRoles: string[];
}

function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function performRequest<T>(
  endpoint: string,
  config: RequestConfig = {}
): Promise<ResponseWithMeta<T>> {
  const { params, headers, timeoutMs, retryOnStatusCodes, retryAttempts, ...customConfig } = config;
  const useCookieSession = uiConfig.authSessionMode === 'cookie';
  const apiBaseUrl = useCookieSession
    ? normalizeCookieSessionApiBaseUrl(uiConfig.apiBaseUrl)
    : uiConfig.apiBaseUrl;
  const maxAttempts = Number.isFinite(retryAttempts)
    ? Math.max(1, Math.floor(Number(retryAttempts)))
    : API_REQUEST_MAX_ATTEMPTS;
  const retryableStatusCodes =
    retryOnStatusCodes === false
      ? new Set<number>()
      : Array.isArray(retryOnStatusCodes)
        ? new Set<number>(retryOnStatusCodes)
        : API_REQUEST_RETRYABLE_STATUS_CODES;

  let url = buildRequestUrl(apiBaseUrl, endpoint, params);

  const requestHeaders = new Headers(headers);
  const requestMethod =
    String(customConfig.method ?? 'GET')
      .trim()
      .toUpperCase() || 'GET';
  const hasBody = customConfig.body !== undefined && customConfig.body !== null;
  if (hasBody && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (!requestHeaders.has('X-Request-ID')) {
    requestHeaders.set('X-Request-ID', createRequestId());
  }
  const authHeaders = new Headers(requestHeaders);
  const requestId = authHeaders.get('X-Request-ID') || '';
  logApiRequest('request-prepared', {
    endpoint,
    method: requestMethod,
    requestId,
    apiBaseUrl,
    apiBaseUrlMode: /^https?:\/\//i.test(apiBaseUrl) ? 'absolute' : 'same-origin',
    authSessionMode: uiConfig.authSessionMode,
    url: summarizeUrlForLogs(url),
    retryAttempts: maxAttempts,
    retryOnStatusCodes: Array.from(retryableStatusCodes.values()),
    timeoutMs: timeoutMs ?? null,
    hasBody,
    requestHeaders: summarizeHeadersForLogs(requestHeaders),
    outboundHeaders: summarizeHeadersForLogs(authHeaders)
  });
  if (shouldWarmUpBeforeRequest(endpoint)) {
    await warmUpApiOnce(apiBaseUrl);
  }

  let retryDelayMs = API_REQUEST_RETRY_BASE_DELAY_MS;
  let response: Response | null = null;
  const startedAt = performance.now();
  let completedAttempts = 0;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    completedAttempts = attempt;
    const shouldRetry = attempt < maxAttempts;
    const attemptStartedAt = performance.now();
    logApiRequest('request-attempt', {
      endpoint,
      method: requestMethod,
      requestId,
      attempt,
      shouldRetry,
      url: summarizeUrlForLogs(url),
      headers: summarizeHeadersForLogs(authHeaders)
    });
    try {
      response = await fetchWithOptionalTimeout(
        url,
        {
          ...customConfig,
          headers: authHeaders,
          credentials: useCookieSession ? 'include' : customConfig.credentials
        },
        {
          timeoutMs,
          label: endpoint,
          requestId,
          timeoutMessagePrefix: 'API timeout after'
        }
      );
      logApiRequest(
        'request-response',
        {
          endpoint,
          method: requestMethod,
          requestId,
          attempt,
          attemptDurationMs: Math.max(0, Math.round(performance.now() - attemptStartedAt)),
          ...summarizeResponseForLogs(response)
        },
        response.ok ? 'info' : response.status >= 500 ? 'error' : 'warn'
      );
    } catch (error) {
      const retryable = shouldRetry && isRetryableFetchError(error, customConfig.signal);
      logApiRequest(
        'request-network-error',
        {
          endpoint,
          method: requestMethod,
          requestId,
          attempt,
          attemptDurationMs: Math.max(0, Math.round(performance.now() - attemptStartedAt)),
          retryable,
          retryDelayMs,
          error
        },
        retryable ? 'warn' : 'error'
      );
      if (!retryable) {
        throw error;
      }
      logApiRequest('request-retry-scheduled', {
        endpoint,
        method: requestMethod,
        requestId,
        attempt,
        retryDelayMs
      });
      await wait(retryDelayMs);
      retryDelayMs = Math.min(API_REQUEST_RETRY_MAX_DELAY_MS, Math.max(retryDelayMs * 2, 100));
      continue;
    }

    if (response.ok) {
      break;
    }

    if (!shouldRetry || !retryableStatusCodes.has(response.status)) {
      break;
    }

    logApiRequest('request-retry-scheduled', {
      endpoint,
      method: requestMethod,
      requestId,
      attempt,
      retryDelayMs,
      status: response.status
    });
    await wait(retryDelayMs);
    retryDelayMs = Math.min(API_REQUEST_RETRY_MAX_DELAY_MS, Math.max(retryDelayMs * 2, 100));
  }

  if (!response) {
    throw new Error(`API request failed with no response [requestId=${requestId}] - ${endpoint}`);
  }

  const durationMs = Math.max(0, Math.round(performance.now() - startedAt));

  if (!response.ok) {
    const errorBody = await response.text();
    logApiRequest(
      'request-failed',
      {
        endpoint,
        method: requestMethod,
        requestId,
        attempts: completedAttempts,
        durationMs,
        errorBodyPreview: clipTextForLogs(errorBody, 400),
        ...summarizeResponseForLogs(response)
      },
      response.status >= 500 ? 'error' : 'warn'
    );
    throw new ApiError(
      response.status,
      `API Error: ${response.status} ${response.statusText} [requestId=${requestId}] - ${errorBody}`
    );
  }

  let data: T;
  if (response.status === 204) {
    data = {} as T;
  } else {
    data = (await response.json()) as T;
  }

  logApiRequest('request-succeeded', {
    endpoint,
    method: requestMethod,
    requestId,
    attempts: completedAttempts,
    durationMs,
    cacheHint: response.headers.get('X-System-Health-Cache') || null,
    cacheDegraded: response.headers.get('X-System-Health-Cache-Degraded') === '1',
    ...summarizeResponseForLogs(response)
  });

  return {
    data,
    meta: {
      requestId,
      status: response.status,
      durationMs,
      url: response.url || url,
      cacheHint: response.headers.get('X-System-Health-Cache') || undefined,
      cacheDegraded: response.headers.get('X-System-Health-Cache-Degraded') === '1'
    }
  };
}

export async function request<T>(endpoint: string, config: RequestConfig = {}): Promise<T> {
  const result = await performRequest<T>(endpoint, config);
  return result.data;
}

export async function requestWithMeta<T>(
  endpoint: string,
  config: RequestConfig = {}
): Promise<ResponseWithMeta<T>> {
  return performRequest<T>(endpoint, config);
}

export interface JobConsoleLogEntry {
  timestamp?: string | null;
  stream_s?: string | null;
  executionName?: string | null;
  message: string;
}

export interface JobLogRunResponse {
  executionName?: string | null;
  executionId?: string | null;
  status?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  tail: string[];
  consoleLogs?: JobConsoleLogEntry[];
  error?: string | null;
}

export interface JobLogsResponse {
  jobName: string;
  runsRequested: number;
  runsReturned: number;
  tailLines: number;
  runs: JobLogRunResponse[];
}

export type {
  StockScreenerCoverageSummary,
  StockScreenerFacetBucket,
  StockScreenerFacets,
  StockScreenerResponse,
  StockScreenerRow,
  StockScreenerSummary,
  StockScreenerSortDirection,
  StockScreenerSortKey
} from '@asset-allocation/contracts';

type StockScreenerStringFilter = string | readonly string[] | null;
export type StockScreenerRankingSortKey = 'ranking_rank' | 'ranking_score';
export type ExtendedStockScreenerSortKey = StockScreenerSortKey | StockScreenerRankingSortKey;

export type StockScreenerRequestParams = Partial<
  Omit<ContractStockScreenerRequest, 'as_of' | 'sectors' | 'industries' | 'countries' | 'sort'>
> & {
  asOf?: string | null;
  as_of?: string | null;
  sort?: ExtendedStockScreenerSortKey;
  strategy_name?: string | null;
  ranking_schema_name?: string | null;
  ranking_schema_version?: number | null;
  sectors?: StockScreenerStringFilter;
  industries?: StockScreenerStringFilter;
  countries?: StockScreenerStringFilter;
};

function serializeStockScreenerList(
  value: StockScreenerStringFilter | undefined
): string | undefined {
  if (Array.isArray(value)) {
    const serialized = value
      .map((item) => String(item).trim())
      .filter(Boolean)
      .join(',');
    return serialized || undefined;
  }
  const serialized = String(value ?? '').trim();
  return serialized || undefined;
}

function buildStockScreenerQueryParams(
  params: StockScreenerRequestParams
): Record<string, RequestParamValue> {
  const { asOf, as_of, sectors, industries, countries, q, ...rest } = params;
  const queryParams: Record<string, RequestParamValue> = {
    ...rest,
    q: String(q ?? '').trim() || undefined,
    as_of: String(asOf ?? as_of ?? '').trim() || undefined,
    sectors: serializeStockScreenerList(sectors),
    industries: serializeStockScreenerList(industries),
    countries: serializeStockScreenerList(countries)
  };

  Object.keys(queryParams).forEach((key) => {
    if (queryParams[key] === undefined || queryParams[key] === null || queryParams[key] === '') {
      delete queryParams[key];
    }
  });

  return queryParams;
}

export interface PurgeRequest {
  scope: 'layer-domain' | 'layer' | 'domain';
  layer?: string;
  domain?: string;
  confirm: boolean;
}

export interface DomainListResetRequest {
  layer: string;
  domain: string;
  confirm: boolean;
}

export interface DomainListResetResponse {
  layer: string;
  domain: string;
  container: string;
  resetCount: number;
  targets: Array<{
    listType: 'whitelist' | 'blacklist';
    path: string;
    status: 'reset';
    existed: boolean;
  }>;
  updatedAt: string;
}

export interface DomainCheckpointResetRequest {
  layer: string;
  domain: string;
  confirm: boolean;
}

export interface DomainCheckpointResetResponse {
  layer: string;
  domain: string;
  container: string | null;
  resetCount: number;
  deletedCount: number;
  targets: Array<{
    operation: string;
    path: string;
    status: 'reset';
    existed: boolean;
    deleted: boolean;
  }>;
  updatedAt: string;
  note?: string | null;
}

export interface JobLockClearRequest {
  confirm: boolean;
  force?: boolean;
}

export interface JobLockClearResponse {
  jobName: string;
  container?: string | null;
  path?: string | null;
  existed: boolean;
  cleared: boolean;
  forced?: boolean;
  updatedAt: string;
  note?: string | null;
}

export interface DomainListFilePreview {
  listType: 'whitelist' | 'blacklist';
  path: string;
  exists: boolean;
  symbolCount: number;
  symbols: string[];
  truncated: boolean;
  warning?: string | null;
}

export interface DomainListsResponse {
  layer: string;
  domain: string;
  container: string;
  limit: number;
  files: DomainListFilePreview[];
  loadedAt: string;
}

export interface DomainColumnsResponse {
  layer: 'bronze' | 'silver' | 'gold';
  domain: string;
  columns: string[];
  found: boolean;
  promptRetrieve: boolean;
  source: 'common-file' | 'artifact';
  cachePath: string;
  updatedAt?: string | null;
}

export interface PurgeCandidateRow {
  symbol: string;
  matchedValue: number;
  rowsContributing: number;
  latestAsOf: string | null;
}

export interface PurgeCandidatesRequest {
  layer: 'bronze' | 'silver' | 'gold';
  domain: 'market' | 'finance' | 'earnings' | 'price-target';
  column: string;
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne' | 'top_percent' | 'bottom_percent';
  aggregation?: 'min' | 'max' | 'avg' | 'stddev';
  value?: number;
  percentile?: number;
  as_of?: string;
  recent_rows?: number;
  offset?: number;
  min_rows?: number;
}

export interface PurgeCandidatesCriteria {
  requestedLayer: string;
  resolvedLayer: string;
  domain: string;
  column: string;
  operator: string;
  value: number;
  asOf?: string | null;
  minRows: number;
  recentRows: number;
  aggregation: 'min' | 'max' | 'avg' | 'stddev';
}

export interface PurgeCandidatesSummary {
  totalRowsScanned: number;
  symbolsMatched: number;
  rowsContributing: number;
  estimatedDeletionTargets: number;
}

export interface PurgeCandidatesResponse {
  criteria: PurgeCandidatesCriteria;
  expression: string;
  summary: PurgeCandidatesSummary;
  symbols: PurgeCandidateRow[];
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
  note?: string | null;
}

export interface PurgeSymbolResultItem {
  symbol: string;
  status: 'succeeded' | 'failed' | 'skipped';
  deleted?: number;
  dryRun?: boolean;
  error?: string;
}

export interface PurgeBlacklistSource {
  path: string;
  symbolCount: number;
  warning?: string;
}

export interface PurgeBlacklistSymbolsResponse {
  container: string;
  symbolCount: number;
  symbols: string[];
  sources: PurgeBlacklistSource[];
  loadedAt?: string;
}

export interface PurgeBatchOperationResult {
  scope: 'symbols';
  dryRun: boolean;
  scopeNote?: string | null;
  requestedSymbols: string[];
  requestedSymbolCount: number;
  completed?: number;
  pending?: number;
  inProgress?: number;
  progressPct?: number;
  succeeded: number;
  failed: number;
  skipped: number;
  totalDeleted: number;
  symbolResults: PurgeSymbolResultItem[];
}

export interface PurgeOperationResponse {
  operationId: string;
  status: 'running' | 'succeeded' | 'failed';
  scope: string;
  layer?: string | null;
  domain?: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string;
  completedAt?: string | null;
  result?: PurgeResponse | PurgeBatchOperationResult | PurgeCandidatesResponse;
  error?: string | null;
}

export interface PurgeResponse {
  scope: string;
  layer?: string | null;
  domain?: string | null;
  totalDeleted: number;
  targets: Array<{
    container: string;
    prefix?: string | null;
    layer?: string | null;
    domain?: string | null;
    deleted: number;
  }>;
}

export interface DebugSymbolsResponse {
  symbols: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface RuntimeConfigCatalogItem {
  key: string;
  description: string;
  example: string;
}

export interface RuntimeConfigCatalogResponse {
  items: RuntimeConfigCatalogItem[];
}

export interface RuntimeConfigItem {
  scope: string;
  key: string;
  value: string;
  description?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface RuntimeConfigListResponse {
  scope: string;
  items: RuntimeConfigItem[];
}

export interface ValidationColumnStat {
  name: string;
  type: string;
  total: number;
  notNull: number;
  nullPct: number;
}

export interface ValidationReport {
  layer: string;
  domain: string;
  status: string;
  rowCount: number;
  columns: ValidationColumnStat[];
  timestamp: string;
  error?: string;
  sampleLimit?: number;
}

export interface ProfilingBucket {
  label: string;
  count: number;
  start?: number | null;
  end?: number | null;
}

export interface ProfilingTopValue {
  value: string;
  count: number;
}

export interface DataProfilingResponse {
  layer: string;
  domain: string;
  column: string;
  kind: 'numeric' | 'date' | 'string';
  totalRows: number;
  nonNullCount: number;
  nullCount: number;
  sampleRows: number;
  bins: ProfilingBucket[];
  uniqueCount?: number;
  duplicateCount?: number;
  topValues?: ProfilingTopValue[];
}

export interface StorageFolderUsage {
  path: string;
  fileCount: number | null;
  totalBytes: number | null;
  truncated: boolean;
  error?: string | null;
}

export interface StorageContainerUsage {
  layer: string;
  layerLabel: string;
  container: string;
  totalFiles: number | null;
  totalBytes: number | null;
  truncated: boolean;
  error?: string | null;
  folders: StorageFolderUsage[];
}

export interface StorageUsageResponse {
  generatedAt: string;
  scanLimit: number;
  containers: StorageContainerUsage[];
}

export interface AdlsHierarchyEntry {
  type: 'folder' | 'file';
  name: string;
  path: string;
  size?: number | null;
  lastModified?: string | null;
  contentType?: string | null;
}

export interface AdlsTreeResponse {
  layer: string;
  container: string;
  path: string;
  truncated: boolean;
  scanLimit: number;
  entries: AdlsHierarchyEntry[];
}

export interface AdlsFilePreviewResponse {
  layer: string;
  container: string;
  path: string;
  isPlainText: boolean;
  encoding?: string | null;
  truncated: boolean;
  maxBytes: number;
  contentType?: string | null;
  contentPreview?: string | null;
  previewMode?: 'blob' | 'delta-log' | 'delta-table' | 'parquet-table';
  processedDeltaFiles?: number | null;
  maxDeltaFiles?: number | null;
  deltaLogPath?: string | null;
  tableColumns?: string[] | null;
  tableRows?: Record<string, unknown>[] | null;
  tableRowCount?: number | null;
  tablePreviewLimit?: number | null;
  tableTruncated?: boolean | null;
  resolvedTablePath?: string | null;
  tableVersion?: number | null;
}

export interface ContainerAppHealthCheck {
  status: 'healthy' | 'warning' | 'error' | 'unknown';
  url?: string | null;
  httpStatus?: number | null;
  checkedAt?: string | null;
  error?: string | null;
}

export interface ContainerAppStatusItem {
  name: string;
  resourceType?: string;
  status: 'healthy' | 'warning' | 'error' | 'unknown';
  details?: string;
  provisioningState?: string | null;
  runningState?: string | null;
  latestReadyRevisionName?: string | null;
  ingressFqdn?: string | null;
  azureId?: string | null;
  checkedAt?: string | null;
  error?: string | null;
  health?: ContainerAppHealthCheck | null;
}

export interface ContainerAppsStatusResponse {
  probed: boolean;
  apps: ContainerAppStatusItem[];
}

export interface ContainerAppControlResponse {
  appName: string;
  action: 'start' | 'stop';
  provisioningState?: string | null;
  runningState?: string | null;
}

export interface ContainerAppLogsResponse {
  appName: string;
  lookbackMinutes: number;
  tailLines: number;
  logs: string[];
}

export interface DomainMetadataSnapshotResponse {
  version: number;
  updatedAt?: string | null;
  entries: Record<string, DomainMetadata>;
  warnings?: string[];
}

export type ConsistencyStatus =
  | 'consistent'
  | 'stale'
  | 'mismatch'
  | 'running'
  | 'unknown'
  | 'unavailable'
  | 'error';

export type DeploymentProvenanceStatus = 'available' | 'partial' | 'unavailable' | 'error';

export interface DeploymentProvenanceLink {
  label: string;
  href: string;
}

export interface PipelineRunSummary {
  pipelineId?: number | null;
  pipelineName: string;
  runId?: number | null;
  runNumber?: string | null;
  status: 'notStarted' | 'inProgress' | 'completed' | 'cancelling' | 'postponed' | 'unknown';
  result: 'succeeded' | 'partiallySucceeded' | 'failed' | 'canceled' | 'skipped' | 'unknown';
  sourceSha?: string | null;
  sourceBranch?: string | null;
  queuedAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  links: DeploymentProvenanceLink[];
  warnings: string[];
}

export interface DeploymentVersionMatrix {
  contracts?: string | null;
  runtimeCommon?: string | null;
  controlPlane?: string | null;
  jobs?: string | null;
  ui?: string | null;
}

export interface DeploymentPackageVersion {
  repo: string;
  packageName: string;
  version?: string | null;
  versionMatrix?: DeploymentVersionMatrix | null;
  releaseRun?: PipelineRunSummary | null;
  checkedAt: string;
  links: DeploymentProvenanceLink[];
  warnings: string[];
}

export interface ResourceDeploymentVersion {
  resourceName: string;
  resourceType: string;
  environment: string;
  repo: string;
  packageVersion?: string | null;
  versionMatrix?: DeploymentVersionMatrix | null;
  artifactDigest?: string | null;
  sourceSha?: string | null;
  releaseRun?: PipelineRunSummary | null;
  deployRun?: PipelineRunSummary | null;
  latestSuccessfulRun?: PipelineRunSummary | null;
  status: DeploymentProvenanceStatus;
  result: ConsistencyStatus;
  checkedAt: string;
  links: DeploymentProvenanceLink[];
  warnings: string[];
}

export interface DeploymentProvenanceSummary {
  totalResources: number;
  consistent: number;
  stale: number;
  mismatch: number;
  running: number;
  unknown: number;
  unavailable: number;
  error: number;
}

export interface DeploymentProvenanceView {
  checkedAt: string;
  status: DeploymentProvenanceStatus;
  result: ConsistencyStatus;
  summary: DeploymentProvenanceSummary;
  latestPackages: DeploymentPackageVersion[];
  resources: ResourceDeploymentVersion[];
  links: DeploymentProvenanceLink[];
  warnings: string[];
  errors: string[];
}

export type PullRequestSyncViewStatus = 'available' | 'partial' | 'unavailable';
export type PullRequestSyncStatus =
  | 'synced'
  | 'target-stale'
  | 'source-stale'
  | 'conflict'
  | 'unknown'
  | 'unavailable'
  | 'error';
export type PullRequestLifecycleStatus = 'active' | 'abandoned' | 'completed' | 'unknown';
export type PullRequestMergeStatus =
  | 'notSet'
  | 'queued'
  | 'conflicts'
  | 'succeeded'
  | 'rejectedByPolicy'
  | 'failure'
  | 'unknown';

export interface PullRequestSyncLink {
  label: string;
  href: string;
}

export interface PullRequestWorkItemRef {
  id: number;
  title?: string | null;
  workItemType?: string | null;
  state?: string | null;
  links: PullRequestSyncLink[];
}

export interface PullRequestCommitSummary {
  commitId: string;
  comment?: string | null;
  authorName?: string | null;
  authorEmail?: string | null;
  authoredAt?: string | null;
  links: PullRequestSyncLink[];
  warnings: string[];
}

export type PullRequestSyncActionKind = 'approve' | 'retry-stage' | 'approve-check' | 'open';
export type PullRequestApprovalVote =
  | 'approved'
  | 'approved-with-suggestions'
  | 'rejected'
  | 'waiting'
  | 'not-voted'
  | 'unknown';
export type PullRequestStageLifecycleStatus =
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'skipped'
  | 'running'
  | 'pending'
  | 'unknown';
export type PullRequestPipelineApprovalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'skipped'
  | 'unknown';

export interface PullRequestSyncAction {
  kind: PullRequestSyncActionKind;
  label: string;
  href?: string | null;
  disabledReason?: string | null;
  links: PullRequestSyncLink[];
}

export interface PullRequestApprovalStatus {
  requiresUserApproval: boolean;
  reviewerDisplayName?: string | null;
  reviewerUniqueName?: string | null;
  vote?: PullRequestApprovalVote | null;
  reason?: string | null;
  action?: PullRequestSyncAction | null;
  links: PullRequestSyncLink[];
}

export interface PullRequestPipelineApproval {
  approvalId: string;
  status: PullRequestPipelineApprovalStatus;
  approverDisplayName?: string | null;
  approverUniqueName?: string | null;
  instructions?: string | null;
  reason?: string | null;
  action?: PullRequestSyncAction | null;
  links: PullRequestSyncLink[];
}

export interface PullRequestPipelineStage {
  name: string;
  status: PullRequestStageLifecycleStatus;
  result?: PullRequestStageLifecycleStatus | null;
  runId?: number | null;
  runName?: string | null;
  pipelineName?: string | null;
  approval?: PullRequestPipelineApproval | null;
  action?: PullRequestSyncAction | null;
  links: PullRequestSyncLink[];
  warnings: string[];
}

export interface PullRequestSyncRow {
  repo: string;
  repositoryId?: string | null;
  pullRequestId: number;
  title: string;
  status: PullRequestLifecycleStatus;
  isDraft: boolean;
  createdByDisplayName?: string | null;
  sourceRefName: string;
  targetRefName: string;
  sourceHeadSha?: string | null;
  targetHeadSha?: string | null;
  lastMergeSourceCommit?: string | null;
  lastMergeTargetCommit?: string | null;
  lastMergeCommit?: string | null;
  mergeStatus: PullRequestMergeStatus;
  result: PullRequestSyncStatus;
  createdAt?: string | null;
  updatedAt?: string | null;
  workItems: PullRequestWorkItemRef[];
  commits: PullRequestCommitSummary[];
  approval?: PullRequestApprovalStatus | null;
  stages?: PullRequestPipelineStage[];
  links: PullRequestSyncLink[];
  warnings: string[];
  errors: string[];
}

export interface PullRequestSyncSummary {
  totalPullRequests: number;
  drafts: number;
  ready: number;
  synced: number;
  targetStale: number;
  sourceStale: number;
  conflicts: number;
  unknown: number;
  unavailable: number;
  error: number;
  approvalRequired?: number;
  failedStages?: number;
  pendingApprovals?: number;
}

export interface PullRequestSyncView {
  checkedAt: string;
  status: PullRequestSyncViewStatus;
  result: PullRequestSyncStatus;
  summary: PullRequestSyncSummary;
  pullRequests: PullRequestSyncRow[];
  links: PullRequestSyncLink[];
  warnings: string[];
  errors: string[];
}

export interface PullRequestApproveRequest {
  reviewerUniqueName?: string | null;
}

export interface PullRequestRetryRequest {
  runId: number;
}

export interface PullRequestPipelineApprovalRequest {
  runId: number;
  approvalId: string;
  comment?: string | null;
}

export interface PullRequestActionResponse {
  repositoryId: string;
  pullRequestId: number;
  action: PullRequestSyncActionKind;
  status: 'accepted' | 'completed';
  message: string;
  reviewerUniqueName?: string | null;
  runId?: number | null;
  runName?: string | null;
  approvalId?: string | null;
  approvalStatus?: PullRequestPipelineApprovalStatus | null;
  links: PullRequestSyncLink[];
  warnings: string[];
}

export type PipelineSyncViewStatus = 'available' | 'partial' | 'unavailable' | 'error';
export type PipelineSyncResult =
  | 'healthy'
  | 'attention'
  | 'blocked'
  | 'running'
  | 'unknown'
  | 'unavailable'
  | 'error';
export type PipelineDefinitionType =
  | 'ci'
  | 'security'
  | 'release'
  | 'deploy'
  | 'rollback'
  | 'compatibility'
  | 'governance'
  | 'other';
export type PipelineRunLifecycleStatus =
  | 'notStarted'
  | 'inProgress'
  | 'completed'
  | 'cancelling'
  | 'postponed'
  | 'unknown';
export type PipelineRunResult =
  | 'succeeded'
  | 'partiallySucceeded'
  | 'failed'
  | 'canceled'
  | 'skipped'
  | 'unknown';
export type PipelineStageLifecycleStatus =
  | 'succeeded'
  | 'failed'
  | 'canceled'
  | 'skipped'
  | 'running'
  | 'pending'
  | 'unknown';
export type PipelineApprovalStatus = 'pending' | 'approved' | 'rejected' | 'skipped' | 'unknown';
export type PipelineSyncActionKind =
  | 'queue'
  | 'cancel'
  | 'retry-run'
  | 'retry-stage'
  | 'approve-check'
  | 'open';

export interface PipelineSyncLink {
  label: string;
  href: string;
}

export interface PipelineSyncAction {
  kind: PipelineSyncActionKind;
  label: string;
  href?: string | null;
  disabledReason?: string | null;
  pipelineId?: number | null;
  runId?: number | null;
  stageName?: string | null;
  approvalId?: string | null;
  links: PipelineSyncLink[];
}

export interface PipelineApproval {
  approvalId: string;
  status: PipelineApprovalStatus;
  approverDisplayName?: string | null;
  approverUniqueName?: string | null;
  instructions?: string | null;
  reason?: string | null;
  action?: PipelineSyncAction | null;
  links: PipelineSyncLink[];
}

export interface PipelineStageSummary {
  name: string;
  status: PipelineStageLifecycleStatus;
  result?: PipelineStageLifecycleStatus | null;
  runId?: number | null;
  runName?: string | null;
  pipelineName?: string | null;
  approval?: PipelineApproval | null;
  action?: PipelineSyncAction | null;
  links: PipelineSyncLink[];
  warnings: string[];
}

export interface PipelineSyncRunSummary {
  pipelineId?: number | null;
  pipelineName: string;
  runId?: number | null;
  runNumber?: string | null;
  status: PipelineRunLifecycleStatus;
  result: PipelineRunResult;
  reason?: string | null;
  sourceSha?: string | null;
  sourceBranch?: string | null;
  queuedAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  links: PipelineSyncLink[];
  warnings: string[];
}

export interface PipelineSyncRow {
  repo: string;
  pipelineId?: number | null;
  pipelineName: string;
  pipelineType: PipelineDefinitionType;
  definitionPath?: string | null;
  defaultBranch?: string | null;
  latestRun?: PipelineSyncRunSummary | null;
  activeRuns: PipelineSyncRunSummary[];
  failedStages: PipelineStageSummary[];
  pendingApprovals: PipelineApproval[];
  actions: PipelineSyncAction[];
  links: PipelineSyncLink[];
  warnings: string[];
  errors: string[];
}

export interface PipelineSyncSummary {
  totalPipelines: number;
  healthy: number;
  running: number;
  failed: number;
  pendingApprovals: number;
  blocked: number;
  unknown: number;
  unavailable: number;
  error: number;
}

export interface PipelineSyncView {
  checkedAt: string;
  status: PipelineSyncViewStatus;
  result: PipelineSyncResult;
  summary: PipelineSyncSummary;
  pipelines: PipelineSyncRow[];
  links: PipelineSyncLink[];
  warnings: string[];
  errors: string[];
}

export interface PipelineQueueActionRequest {
  pipelineId: number;
  sourceBranch?: string | null;
}

export interface PipelineRunActionRequest {
  pipelineId: number;
  runId: number;
}

export interface PipelineStageRetryActionRequest {
  pipelineId: number;
  runId: number;
  stageName?: string | null;
}

export interface PipelineApprovalActionRequest {
  pipelineId: number;
  runId: number;
  approvalId: string;
  comment?: string | null;
}

export interface PipelineActionResponse {
  pipelineId: number;
  pipelineName?: string | null;
  action: PipelineSyncActionKind;
  status: 'accepted' | 'completed';
  message: string;
  runId?: number | null;
  runName?: string | null;
  stageName?: string | null;
  approvalId?: string | null;
  approvalStatus?: PipelineApprovalStatus | null;
  details: Record<string, unknown>;
  links: PipelineSyncLink[];
  warnings: string[];
}

export interface SystemStatusViewResponse {
  version: number;
  generatedAt: string;
  systemHealth: SystemHealth;
  deploymentProvenance: DeploymentProvenanceView;
  pullRequestSync: PullRequestSyncView;
  pipelineSync: PipelineSyncView;
  metadataSnapshot: DomainMetadataSnapshotResponse;
  sources: {
    systemHealth: 'cache' | 'live-refresh';
    deploymentProvenance: 'cache' | 'live-refresh';
    pullRequestSync: 'cache' | 'live-refresh';
    pipelineSync: 'cache' | 'live-refresh';
    metadataSnapshot: 'persisted-snapshot';
  };
}

function emptyDeploymentProvenanceView(checkedAt: string): DeploymentProvenanceView {
  return {
    checkedAt,
    status: 'unavailable',
    result: 'unavailable',
    summary: {
      totalResources: 0,
      consistent: 0,
      stale: 0,
      mismatch: 0,
      running: 0,
      unknown: 0,
      unavailable: 0,
      error: 0
    },
    latestPackages: [],
    resources: [],
    links: [],
    warnings: [],
    errors: ['Deployment provenance is not present in the status-view payload.']
  };
}

function emptyPullRequestSyncView(checkedAt: string): PullRequestSyncView {
  return {
    checkedAt,
    status: 'unavailable',
    result: 'unavailable',
    summary: {
      totalPullRequests: 0,
      drafts: 0,
      ready: 0,
      synced: 0,
      targetStale: 0,
      sourceStale: 0,
      conflicts: 0,
      unknown: 0,
      unavailable: 0,
      error: 0
    },
    pullRequests: [],
    links: [],
    warnings: [],
    errors: ['Pull request sync is not present in the status-view payload.']
  };
}

function emptyPipelineSyncView(checkedAt: string): PipelineSyncView {
  return {
    checkedAt,
    status: 'unavailable',
    result: 'unavailable',
    summary: {
      totalPipelines: 0,
      healthy: 0,
      running: 0,
      failed: 0,
      pendingApprovals: 0,
      blocked: 0,
      unknown: 0,
      unavailable: 0,
      error: 0
    },
    pipelines: [],
    links: [],
    warnings: [],
    errors: ['Pipeline sync is not present in the status-view payload.']
  };
}

function normalizePullRequestSyncAction(
  action?: PullRequestSyncAction | null
): PullRequestSyncAction | null {
  if (!action) return null;
  return {
    ...action,
    links: normalizeArrayField(action.links, [])
  };
}

function normalizePullRequestApproval(
  approval?: PullRequestApprovalStatus | null
): PullRequestApprovalStatus | null {
  if (!approval) return null;
  return {
    ...approval,
    action: normalizePullRequestSyncAction(approval.action),
    links: normalizeArrayField(approval.links, [])
  };
}

function normalizePullRequestPipelineApproval(
  approval?: PullRequestPipelineApproval | null
): PullRequestPipelineApproval | null {
  if (!approval) return null;
  return {
    ...approval,
    action: normalizePullRequestSyncAction(approval.action),
    links: normalizeArrayField(approval.links, [])
  };
}

function normalizePullRequestStage(stage: PullRequestPipelineStage): PullRequestPipelineStage {
  return {
    ...stage,
    approval: normalizePullRequestPipelineApproval(stage.approval),
    action: normalizePullRequestSyncAction(stage.action),
    links: normalizeArrayField(stage.links, []),
    warnings: normalizeArrayField(stage.warnings, [])
  };
}

function normalizePipelineSyncAction(
  action?: PipelineSyncAction | null
): PipelineSyncAction | null {
  if (!action) return null;
  return {
    ...action,
    links: normalizeArrayField(action.links, [])
  };
}

function normalizePipelineApproval(approval?: PipelineApproval | null): PipelineApproval | null {
  if (!approval) return null;
  return {
    ...approval,
    action: normalizePipelineSyncAction(approval.action),
    links: normalizeArrayField(approval.links, [])
  };
}

function normalizePipelineStage(stage: PipelineStageSummary): PipelineStageSummary {
  return {
    ...stage,
    approval: normalizePipelineApproval(stage.approval),
    action: normalizePipelineSyncAction(stage.action),
    links: normalizeArrayField(stage.links, []),
    warnings: normalizeArrayField(stage.warnings, [])
  };
}

function normalizePipelineRun(run: PipelineSyncRunSummary): PipelineSyncRunSummary {
  return {
    ...run,
    links: normalizeArrayField(run.links, []),
    warnings: normalizeArrayField(run.warnings, [])
  };
}

function normalizeDeploymentRun(run?: PipelineRunSummary | null): PipelineRunSummary | null {
  if (!run) return null;
  return {
    ...run,
    links: normalizeArrayField(run.links, []),
    warnings: normalizeArrayField(run.warnings, [])
  };
}

function normalizeDeploymentPackageVersion(
  item: DeploymentPackageVersion
): DeploymentPackageVersion {
  return {
    ...item,
    releaseRun: normalizeDeploymentRun(item.releaseRun),
    links: normalizeArrayField(item.links, []),
    warnings: normalizeArrayField(item.warnings, [])
  };
}

function normalizeResourceDeploymentVersion(
  row: ResourceDeploymentVersion
): ResourceDeploymentVersion {
  return {
    ...row,
    releaseRun: normalizeDeploymentRun(row.releaseRun),
    deployRun: normalizeDeploymentRun(row.deployRun),
    latestSuccessfulRun: normalizeDeploymentRun(row.latestSuccessfulRun),
    links: normalizeArrayField(row.links, []),
    warnings: normalizeArrayField(row.warnings, [])
  };
}

function normalizePullRequestActionResponse(
  response: PullRequestActionResponse
): PullRequestActionResponse {
  return {
    ...response,
    links: normalizeArrayField(response.links, []),
    warnings: normalizeArrayField(response.warnings, [])
  };
}

function normalizePipelineActionResponse(response: PipelineActionResponse): PipelineActionResponse {
  return {
    ...response,
    details: response.details ?? {},
    links: normalizeArrayField(response.links, []),
    warnings: normalizeArrayField(response.warnings, [])
  };
}

export const apiService = {
  // --- Data Endpoints ---

  getMarketData(
    ticker: string,
    layer: 'silver' | 'gold' = 'silver',
    signal?: AbortSignal
  ): Promise<MarketData[]> {
    return request<MarketData[]>(`/data/${layer}/market`, { params: { ticker }, signal });
  },

  getFinanceData(
    ticker: string,
    subDomain: string,
    layer: 'silver' | 'gold' = 'silver',
    signal?: AbortSignal
  ): Promise<FinanceData[]> {
    return request<FinanceData[]>(`/data/${layer}/finance/${encodeURIComponent(subDomain)}`, {
      params: { ticker },
      signal
    });
  },

  getSystemHealth(params: { refresh?: boolean } = {}, signal?: AbortSignal): Promise<SystemHealth> {
    return request<SystemHealth>('/system/health', {
      params,
      signal,
      timeoutMs: SYSTEM_HEALTH_TIMEOUT_MS
    });
  },

  getSystemHealthWithMeta(
    params: { refresh?: boolean } = {},
    signal?: AbortSignal
  ): Promise<ResponseWithMeta<SystemHealth>> {
    return requestWithMeta<SystemHealth>('/system/health', {
      params,
      signal,
      timeoutMs: SYSTEM_HEALTH_TIMEOUT_MS
    });
  },

  getAuthSessionStatusWithMeta(): Promise<ResponseWithMeta<AuthSessionStatus>> {
    return requestWithMeta<AuthSessionStatus>('/auth/session');
  },

  createPasswordAuthSession(password: string): Promise<ResponseWithMeta<AuthSessionStatus>> {
    void password;
    return Promise.reject(
      new Error(
        'Browser password session bootstrap is retired; use the oauth2-proxy edge cookie session.'
      )
    );
  },

  createOidcAuthSession(accessToken: string): Promise<ResponseWithMeta<AuthSessionStatus>> {
    void accessToken;
    return Promise.reject(
      new Error(
        'Browser OIDC bearer bootstrap is retired; use the oauth2-proxy edge cookie session.'
      )
    );
  },

  deleteAuthSession(): Promise<Record<string, never>> {
    return Promise.reject(
      new Error('Browser API session deletion is retired; use the oauth2-proxy sign-out endpoint.')
    );
  },

  getDomainMetadata(
    layer: 'bronze' | 'silver' | 'gold' | 'platinum',
    domain: string,
    params: { refresh?: boolean } = {},
    signal?: AbortSignal
  ): Promise<DomainMetadata> {
    return request<DomainMetadata>('/system/domain-metadata', {
      params: { layer, domain, ...params },
      signal,
      timeoutMs: DOMAIN_METADATA_TIMEOUT_MS
    });
  },

  getDomainMetadataSnapshot(
    params: { layers?: string; domains?: string; refresh?: boolean } = {},
    signal?: AbortSignal
  ): Promise<DomainMetadataSnapshotResponse> {
    return request<DomainMetadataSnapshotResponse>('/system/domain-metadata/snapshot', {
      params,
      signal,
      timeoutMs: DOMAIN_METADATA_SNAPSHOT_TIMEOUT_MS
    });
  },

  getSystemStatusView(
    params: {
      refresh?: boolean;
    } = {},
    signal?: AbortSignal
  ): Promise<SystemStatusViewResponse> {
    return request<SystemStatusViewResponse>('/system/status-view', {
      params,
      signal,
      timeoutMs: SYSTEM_STATUS_VIEW_TIMEOUT_MS,
      retryAttempts: 1
    }).then((response) => {
      const deploymentProvenance =
        response.deploymentProvenance ?? emptyDeploymentProvenanceView(response.generatedAt);
      const pullRequestSync =
        response.pullRequestSync ?? emptyPullRequestSyncView(response.generatedAt);
      const pipelineSync = response.pipelineSync ?? emptyPipelineSyncView(response.generatedAt);
      return {
        ...response,
        systemHealth: {
          ...response.systemHealth,
          dataLayers: normalizeArrayField(response.systemHealth.dataLayers, []),
          recentJobs: normalizeArrayField(response.systemHealth.recentJobs, []),
          alerts: normalizeArrayField(response.systemHealth.alerts, []),
          resources: normalizeArrayField(response.systemHealth.resources, [])
        },
        deploymentProvenance: {
          ...deploymentProvenance,
          latestPackages: normalizeArrayField(deploymentProvenance.latestPackages, []).map(
            normalizeDeploymentPackageVersion
          ),
          resources: normalizeArrayField(deploymentProvenance.resources, []).map(
            normalizeResourceDeploymentVersion
          ),
          links: normalizeArrayField(deploymentProvenance.links, []),
          warnings: normalizeArrayField(deploymentProvenance.warnings, []),
          errors: normalizeArrayField(deploymentProvenance.errors, [])
        },
        pullRequestSync: {
          ...pullRequestSync,
          pullRequests: normalizeArrayField(pullRequestSync.pullRequests, []).map((row) => ({
            ...row,
            workItems: normalizeArrayField(row.workItems, []).map((workItem) => ({
              ...workItem,
              links: normalizeArrayField(workItem.links, [])
            })),
            commits: normalizeArrayField(row.commits, []).map((commit) => ({
              ...commit,
              links: normalizeArrayField(commit.links, []),
              warnings: normalizeArrayField(commit.warnings, [])
            })),
            approval: normalizePullRequestApproval(row.approval),
            stages: normalizeArrayField(row.stages, []).map(normalizePullRequestStage),
            links: normalizeArrayField(row.links, []),
            warnings: normalizeArrayField(row.warnings, []),
            errors: normalizeArrayField(row.errors, [])
          })),
          links: normalizeArrayField(pullRequestSync.links, []),
          warnings: normalizeArrayField(pullRequestSync.warnings, []),
          errors: normalizeArrayField(pullRequestSync.errors, [])
        },
        pipelineSync: {
          ...pipelineSync,
          pipelines: normalizeArrayField(pipelineSync.pipelines, []).map((row) => ({
            ...row,
            latestRun: row.latestRun ? normalizePipelineRun(row.latestRun) : null,
            activeRuns: normalizeArrayField(row.activeRuns, []).map(normalizePipelineRun),
            failedStages: normalizeArrayField(row.failedStages, []).map(normalizePipelineStage),
            pendingApprovals: normalizeArrayField(row.pendingApprovals, [])
              .map(normalizePipelineApproval)
              .filter((approval): approval is PipelineApproval => Boolean(approval)),
            actions: normalizeArrayField(row.actions, [])
              .map(normalizePipelineSyncAction)
              .filter((action): action is PipelineSyncAction => Boolean(action)),
            links: normalizeArrayField(row.links, []),
            warnings: normalizeArrayField(row.warnings, []),
            errors: normalizeArrayField(row.errors, [])
          })),
          links: normalizeArrayField(pipelineSync.links, []),
          warnings: normalizeArrayField(pipelineSync.warnings, []),
          errors: normalizeArrayField(pipelineSync.errors, [])
        },
        metadataSnapshot: {
          ...response.metadataSnapshot,
          warnings: normalizeArrayField(response.metadataSnapshot.warnings, [])
        },
        sources: {
          ...response.sources,
          deploymentProvenance: response.sources?.deploymentProvenance ?? 'live-refresh',
          pullRequestSync: response.sources?.pullRequestSync ?? 'live-refresh',
          pipelineSync: response.sources?.pipelineSync ?? 'live-refresh'
        }
      };
    });
  },

  approvePullRequest(
    repositoryId: string,
    pullRequestId: number,
    payload: PullRequestApproveRequest = {},
    signal?: AbortSignal
  ): Promise<PullRequestActionResponse> {
    return request<PullRequestActionResponse>(
      `/system/pull-request-sync/${encodeURIComponent(repositoryId)}/${encodeURIComponent(String(pullRequestId))}/approve`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePullRequestActionResponse);
  },

  retryPullRequestValidation(
    repositoryId: string,
    pullRequestId: number,
    payload: PullRequestRetryRequest,
    signal?: AbortSignal
  ): Promise<PullRequestActionResponse> {
    return request<PullRequestActionResponse>(
      `/system/pull-request-sync/${encodeURIComponent(repositoryId)}/${encodeURIComponent(String(pullRequestId))}/retry`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePullRequestActionResponse);
  },

  approvePullRequestPipelineCheck(
    repositoryId: string,
    pullRequestId: number,
    payload: PullRequestPipelineApprovalRequest,
    signal?: AbortSignal
  ): Promise<PullRequestActionResponse> {
    return request<PullRequestActionResponse>(
      `/system/pull-request-sync/${encodeURIComponent(repositoryId)}/${encodeURIComponent(String(pullRequestId))}/approve-check`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePullRequestActionResponse);
  },

  queuePipeline(
    payload: PipelineQueueActionRequest,
    signal?: AbortSignal
  ): Promise<PipelineActionResponse> {
    return request<PipelineActionResponse>(
      `/system/pipeline-sync/${encodeURIComponent(String(payload.pipelineId))}/queue`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePipelineActionResponse);
  },

  cancelPipelineRun(
    payload: PipelineRunActionRequest,
    signal?: AbortSignal
  ): Promise<PipelineActionResponse> {
    return request<PipelineActionResponse>(
      `/system/pipeline-sync/${encodeURIComponent(String(payload.pipelineId))}/runs/${encodeURIComponent(String(payload.runId))}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePipelineActionResponse);
  },

  retryPipelineRun(
    payload: PipelineRunActionRequest,
    signal?: AbortSignal
  ): Promise<PipelineActionResponse> {
    return request<PipelineActionResponse>(
      `/system/pipeline-sync/${encodeURIComponent(String(payload.pipelineId))}/runs/${encodeURIComponent(String(payload.runId))}/retry`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePipelineActionResponse);
  },

  retryPipelineStage(
    payload: PipelineStageRetryActionRequest,
    signal?: AbortSignal
  ): Promise<PipelineActionResponse> {
    return request<PipelineActionResponse>(
      `/system/pipeline-sync/${encodeURIComponent(String(payload.pipelineId))}/runs/${encodeURIComponent(String(payload.runId))}/retry-stage`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePipelineActionResponse);
  },

  approvePipelineCheck(
    payload: PipelineApprovalActionRequest,
    signal?: AbortSignal
  ): Promise<PipelineActionResponse> {
    return request<PipelineActionResponse>(
      `/system/pipeline-sync/${encodeURIComponent(String(payload.pipelineId))}/runs/${encodeURIComponent(String(payload.runId))}/approve-check`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal
      }
    ).then(normalizePipelineActionResponse);
  },

  getPersistedDomainMetadataSnapshotCache(): Promise<DomainMetadataSnapshotResponse> {
    return request<DomainMetadataSnapshotResponse>('/system/domain-metadata/snapshot/cache');
  },

  savePersistedDomainMetadataSnapshotCache(
    payload: DomainMetadataSnapshotResponse
  ): Promise<DomainMetadataSnapshotResponse> {
    return request<DomainMetadataSnapshotResponse>('/system/domain-metadata/snapshot/cache', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  getDomainColumns(
    layer: 'bronze' | 'silver' | 'gold',
    domain: string
  ): Promise<DomainColumnsResponse> {
    return request<DomainColumnsResponse>('/system/domain-columns', {
      params: { layer, domain },
      timeoutMs: 10000
    });
  },

  refreshDomainColumns(payload: {
    layer: 'bronze' | 'silver' | 'gold';
    domain: string;
    sample_limit?: number;
  }): Promise<DomainColumnsResponse> {
    return request<DomainColumnsResponse>('/system/domain-columns/refresh', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 30000
    });
  },

  getLineage(): Promise<unknown> {
    return request<unknown>('/system/lineage');
  },

  getJobLogs(
    jobName: string,
    params: { runs?: number } = {},
    signal?: AbortSignal
  ): Promise<JobLogsResponse> {
    return request<JobLogsResponse>(`/system/jobs/${encodeURIComponent(jobName)}/logs`, {
      params,
      signal
    }).then((response) => ({
      ...response,
      runs: Array.isArray(response.runs)
        ? response.runs.map((run) => ({
            ...run,
            consoleLogs: Array.isArray(run.consoleLogs) ? run.consoleLogs : [],
            tail: Array.isArray(run.tail) ? run.tail : []
          }))
        : []
    }));
  },

  clearJobLock(
    jobName: string,
    payload: JobLockClearRequest,
    signal?: AbortSignal
  ): Promise<JobLockClearResponse> {
    return request<JobLockClearResponse>(`/system/jobs/${encodeURIComponent(jobName)}/lock/clear`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal
    });
  },

  getContainerApps(
    params: { probe?: boolean } = {},
    signal?: AbortSignal
  ): Promise<ContainerAppsStatusResponse> {
    return request<ContainerAppsStatusResponse>('/system/container-apps', {
      params: { probe: params.probe ?? true },
      signal
    }).then((response) => ({
      ...response,
      apps: normalizeArrayField(response.apps, [])
    }));
  },

  startContainerApp(appName: string, signal?: AbortSignal): Promise<ContainerAppControlResponse> {
    return request<ContainerAppControlResponse>(
      `/system/container-apps/${encodeURIComponent(appName)}/start`,
      {
        method: 'POST',
        signal
      }
    );
  },

  stopContainerApp(appName: string, signal?: AbortSignal): Promise<ContainerAppControlResponse> {
    return request<ContainerAppControlResponse>(
      `/system/container-apps/${encodeURIComponent(appName)}/stop`,
      {
        method: 'POST',
        signal
      }
    );
  },

  getContainerAppLogs(
    appName: string,
    params: { minutes?: number; tail?: number } = {},
    signal?: AbortSignal
  ): Promise<ContainerAppLogsResponse> {
    return request<ContainerAppLogsResponse>(
      `/system/container-apps/${encodeURIComponent(appName)}/logs`,
      {
        params: {
          minutes: params.minutes ?? 60,
          tail: params.tail ?? 50
        },
        signal
      }
    );
  },

  getStockScreener(
    params: StockScreenerRequestParams = {},
    signal?: AbortSignal
  ): Promise<StockScreenerResponse> {
    return request<StockScreenerResponse>('/data/screener', {
      params: buildStockScreenerQueryParams(params),
      signal
    });
  },

  getGenericData(
    layer: 'bronze' | 'silver' | 'gold',
    domain: string,
    ticker?: string,
    limit?: number,
    optionsOrSignal?: { sortByDate?: 'asc' | 'desc' } | AbortSignal,
    signal?: AbortSignal
  ): Promise<Record<string, unknown>[]> {
    const options = optionsOrSignal instanceof AbortSignal ? undefined : optionsOrSignal;
    const resolvedSignal = optionsOrSignal instanceof AbortSignal ? optionsOrSignal : signal;
    const normalizedDomain = String(domain || '').trim();
    if (layer === 'gold' && normalizedDomain.startsWith('regime/')) {
      const dataset = normalizedDomain.slice('regime/'.length);
      return request<Record<string, unknown>[]>(
        `/data/gold/regime/${encodeURIComponent(dataset)}`,
        {
          params: {
            limit,
            date_sort: options?.sortByDate
          },
          signal: resolvedSignal
        }
      );
    }
    const endpoint = `/data/${layer}/${normalizedDomain}`;
    return request<Record<string, unknown>[]>(endpoint, {
      params: {
        ticker,
        limit,
        date_sort: options?.sortByDate
      },
      signal: resolvedSignal
    });
  },

  getDataQualityValidation(
    layer: string,
    domain: string,
    tickerOrSignal?: string | AbortSignal,
    signal?: AbortSignal
  ): Promise<ValidationReport> {
    const ticker = typeof tickerOrSignal === 'string' ? tickerOrSignal : undefined;
    const resolvedSignal = tickerOrSignal instanceof AbortSignal ? tickerOrSignal : signal;
    return request<ValidationReport>(`/data/quality/${layer}/${domain}/validation`, {
      params: { ticker },
      signal: resolvedSignal
    });
  },

  getStorageUsage(signal?: AbortSignal): Promise<StorageUsageResponse> {
    return request<StorageUsageResponse>('/data/storage-usage', {
      signal
    });
  },

  getAdlsTree(
    params: {
      layer: 'bronze' | 'silver' | 'gold' | 'platinum';
      path?: string;
      maxEntries?: number;
    },
    signal?: AbortSignal
  ): Promise<AdlsTreeResponse> {
    return request<AdlsTreeResponse>('/data/adls/tree', {
      params: {
        layer: params.layer,
        path: params.path,
        max_entries: params.maxEntries
      },
      signal
    });
  },

  getAdlsFilePreview(
    params: {
      layer: 'bronze' | 'silver' | 'gold' | 'platinum';
      path: string;
      maxBytes?: number;
      maxDeltaFiles?: number;
    },
    signal?: AbortSignal
  ): Promise<AdlsFilePreviewResponse> {
    return request<AdlsFilePreviewResponse>('/data/adls/file-preview', {
      params: {
        layer: params.layer,
        path: params.path,
        max_bytes: params.maxBytes,
        max_delta_files: params.maxDeltaFiles
      },
      signal
    });
  },

  getDataProfile(
    layer: 'bronze' | 'silver' | 'gold',
    domain: string,
    column: string,
    params: {
      ticker?: string;
      bins?: number;
      sampleRows?: number;
      topValues?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<DataProfilingResponse> {
    const normalizedDomain = String(domain || '').trim();
    if (layer === 'gold' && normalizedDomain.startsWith('regime/')) {
      const dataset = normalizedDomain.slice('regime/'.length);
      return request<DataProfilingResponse>(
        `/data/gold/regime/${encodeURIComponent(dataset)}/profile`,
        {
          params: {
            column,
            bins: params.bins,
            sampleRows: params.sampleRows,
            topValues: params.topValues
          },
          signal
        }
      );
    }
    return request<DataProfilingResponse>(`/data/${layer}/profile`, {
      params: {
        domain: normalizedDomain,
        column,
        ticker: params.ticker,
        bins: params.bins,
        sampleRows: params.sampleRows,
        topValues: params.topValues
      },
      signal
    });
  },

  purgeData(payload: PurgeRequest): Promise<PurgeOperationResponse> {
    return request<PurgeOperationResponse>('/system/purge', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  resetDomainLists(payload: DomainListResetRequest): Promise<DomainListResetResponse> {
    return request<DomainListResetResponse>('/system/domain-lists/reset', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  resetDomainCheckpoints(
    payload: DomainCheckpointResetRequest
  ): Promise<DomainCheckpointResetResponse> {
    return request<DomainCheckpointResetResponse>('/system/domain-checkpoints/reset', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getDomainLists(
    layer: string,
    domain: string,
    params: { limit?: number } = {}
  ): Promise<DomainListsResponse> {
    return request<DomainListsResponse>('/system/domain-lists', {
      params: { layer, domain, ...params }
    });
  },

  getPurgeCandidates(payload: PurgeCandidatesRequest): Promise<PurgeCandidatesResponse> {
    return request<PurgeCandidatesResponse>('/system/purge-candidates', {
      params: { ...payload },
      timeoutMs: 30000,
      retryOnStatusCodes: [408, 425, 429, 500, 502, 503]
    });
  },

  createPurgeCandidatesOperation(payload: PurgeCandidatesRequest): Promise<PurgeOperationResponse> {
    return request<PurgeOperationResponse>('/system/purge-candidates', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 30000,
      retryOnStatusCodes: [408, 425, 429, 500, 502, 503]
    });
  },

  getPurgeOperation(operationId: string): Promise<PurgeOperationResponse> {
    return request<PurgeOperationResponse>(`/system/purge/${encodeURIComponent(operationId)}`);
  },

  getPurgeBlacklistSymbols(): Promise<PurgeBlacklistSymbolsResponse> {
    return request<PurgeBlacklistSymbolsResponse>('/system/purge-symbols/blacklist');
  },

  purgeSymbolsBatch(payload: {
    symbols: string[];
    confirm: boolean;
    scope_note?: string;
    dry_run?: boolean;
    audit_rule?: {
      layer: 'bronze' | 'silver' | 'gold';
      domain: 'market' | 'finance' | 'earnings' | 'price-target';
      column_name: string;
      operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne' | 'top_percent' | 'bottom_percent';
      threshold: number;
      aggregation?: 'min' | 'max' | 'avg' | 'stddev';
      recent_rows?: number;
      expression?: string;
      selected_symbol_count?: number;
      matched_symbol_count?: number;
    };
  }): Promise<PurgeOperationResponse> {
    return request<PurgeOperationResponse>('/system/purge-symbols', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  getDebugSymbols(): Promise<DebugSymbolsResponse> {
    return request<DebugSymbolsResponse>('/system/debug-symbols');
  },

  setDebugSymbols(payload: { symbols: string }): Promise<DebugSymbolsResponse> {
    return request<DebugSymbolsResponse>('/system/debug-symbols', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  deleteDebugSymbols(): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>('/system/debug-symbols', {
      method: 'DELETE'
    });
  },

  getRuntimeConfigCatalog(): Promise<RuntimeConfigCatalogResponse> {
    return request<RuntimeConfigCatalogResponse>('/system/runtime-config/catalog');
  },

  getRuntimeConfig(scope: string = 'global'): Promise<RuntimeConfigListResponse> {
    return request<RuntimeConfigListResponse>('/system/runtime-config', {
      params: { scope }
    });
  },

  setRuntimeConfig(payload: {
    key: string;
    scope?: string;
    value: string;
    description?: string;
  }): Promise<RuntimeConfigItem> {
    return request<RuntimeConfigItem>('/system/runtime-config', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  deleteRuntimeConfig(
    key: string,
    scope: string = 'global'
  ): Promise<{ scope: string; key: string; deleted: boolean }> {
    return request<{ scope: string; key: string; deleted: boolean }>(
      `/system/runtime-config/${encodeURIComponent(key)}`,
      {
        method: 'DELETE',
        params: { scope }
      }
    );
  },

  getSymbolSyncState(): Promise<SymbolSyncState> {
    return request<SymbolSyncState>('/system/symbol-sync-state');
  }
};

export interface SymbolSyncState {
  id: number;
  last_refreshed_at: string;
  last_refreshed_sources: {
    nasdaq?: { rows: number; timestamp: string };
    alpha_vantage?: { rows: number; timestamp: string };
    massive?: { rows: number; timestamp: string };
  };
  last_refresh_error?: string;
}
