import { useQuery } from '@tanstack/react-query';
import type { TradeMetricValue } from '@asset-allocation/contracts';

import { ApiError } from '@/services/apiService';
import { tradeMetricsApi, tradeMetricsKeys } from '@/services/tradeMetricsApi';

const GLOBAL_METRICS_POLL_MS = 30_000;
const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatCurrency(value: number, currency: string | null | undefined): string {
  if (!currency) {
    return numberFormatter.format(value);
  }
  return new Intl.NumberFormat('en-US', {
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
    style: 'currency'
  }).format(value);
}

export function formatTradeMetricValue(metric: TradeMetricValue): string {
  if (!isFiniteNumber(metric.value)) {
    return metric.status === 'partial' ? 'Partial' : 'Unavailable';
  }
  if (metric.valueType === 'currency') {
    return formatCurrency(metric.value, metric.currency);
  }
  return numberFormatter.format(metric.value);
}

export function tradeMetricTone(metric: TradeMetricValue): 'focus' | 'warning' {
  return metric.status === 'available' ? 'focus' : 'warning';
}

function summarizeSegments(metric: TradeMetricValue): string | null {
  const summaries = metric.segments
    .filter((segment) => isFiniteNumber(segment.value))
    .map((segment) => {
      const value =
        metric.valueType === 'currency'
          ? formatCurrency(segment.value as number, segment.currency ?? metric.currency)
          : numberFormatter.format(segment.value as number);
      return `${segment.environment}: ${value}`;
    });
  return summaries.length ? summaries.join('; ') : null;
}

function metricTitle(metric: TradeMetricValue): string {
  const parts = [`${metric.label}: ${formatTradeMetricValue(metric)}`];
  const segments = summarizeSegments(metric);
  if (segments) {
    parts.push(`Segments: ${segments}`);
  }
  if (metric.warnings.length) {
    parts.push(metric.warnings.join(' '));
  }
  return parts.join(' | ');
}

function summarizeFeedError(error: unknown): { label: string; title: string } {
  const message = error instanceof Error ? error.message : 'Endpoint request failed.';

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return {
        label: 'Global metrics auth required',
        title: message
      };
    }
    if (error.status === 403) {
      return {
        label: 'Global metrics access denied',
        title: message
      };
    }
    if (error.status === 404) {
      return {
        label: 'Global metrics endpoint missing',
        title: message
      };
    }
    if (error.status >= 500) {
      return {
        label: 'Global metrics service degraded',
        title: message
      };
    }
  }

  if (error instanceof TypeError) {
    return {
      label: 'Global metrics network unavailable',
      title: message
    };
  }

  return {
    label: 'Global metrics feed unavailable',
    title: message
  };
}

function StatusChip({
  children,
  title,
  tone = 'warning'
}: {
  children: string;
  title?: string;
  tone?: 'focus' | 'warning';
}) {
  return (
    <span className="status-chip" data-tone={tone} title={title ?? children}>
      {children}
    </span>
  );
}

export function GlobalMetricsFooter({ enabled }: { enabled: boolean }) {
  const query = useQuery({
    queryKey: tradeMetricsKeys.global(),
    queryFn: ({ signal }) => tradeMetricsApi.getGlobal(signal),
    enabled,
    refetchInterval: enabled ? GLOBAL_METRICS_POLL_MS : false,
    staleTime: 0
  });

  if (!enabled) {
    return (
      <StatusChip title="Global trade metrics wait for protected session acceptance.">
        Global metrics pending session
      </StatusChip>
    );
  }

  if (query.isError) {
    const errorSummary = summarizeFeedError(query.error);
    return <StatusChip title={errorSummary.title}>{errorSummary.label}</StatusChip>;
  }

  if (!query.data) {
    return <StatusChip tone="focus">Global metrics loading</StatusChip>;
  }

  const { coverage, metrics, warnings } = query.data;
  return (
    <>
      {metrics.map((metric) => (
        <StatusChip
          key={metric.metricId}
          tone={tradeMetricTone(metric)}
          title={metricTitle(metric)}
        >
          {`${metric.label} ${formatTradeMetricValue(metric)}`}
        </StatusChip>
      ))}
      {coverage.mixedEnvironment ? (
        <StatusChip
          title={warnings.join(' ') || 'Metrics include multiple execution environments.'}
        >
          Mixed environment
        </StatusChip>
      ) : null}
      {coverage.mixedCurrency ? (
        <StatusChip
          title={warnings.join(' ') || 'Currency metrics include multiple base currencies.'}
        >
          Mixed currency
        </StatusChip>
      ) : null}
    </>
  );
}
