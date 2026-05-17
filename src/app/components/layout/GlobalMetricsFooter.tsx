import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TradeMetricValue } from '@asset-allocation/contracts';

import { Checkbox } from '@/app/components/ui/checkbox';
import { ApiError } from '@/services/apiService';
import { tradeMetricsApi, tradeMetricsKeys } from '@/services/tradeMetricsApi';

const GLOBAL_METRICS_POLL_MS = 30_000;
const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const timestampFormatter = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short'
});
const FILTER_ENVIRONMENTS = ['paper', 'live'] as const;
type FilterEnvironment = (typeof FILTER_ENVIRONMENTS)[number];
type TradeMetricSegment = TradeMetricValue['segments'][number];
const FILTER_LABELS: Record<FilterEnvironment, string> = {
  paper: 'Paper',
  live: 'Live'
};
const FILTER_UNAVAILABLE_WARNING = 'Selected environment filter is not available for this metric.';

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFilterEnvironment(value: string): value is FilterEnvironment {
  return FILTER_ENVIRONMENTS.includes(value as FilterEnvironment);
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

function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return 'Not available';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return timestampFormatter.format(parsed);
}

function formatAccountCount(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) {
    return 'account count unavailable';
  }

  const formatted = numberFormatter.format(value);
  return `${formatted} ${value === 1 ? 'account' : 'accounts'}`;
}

function formatAccountCountValue(value: number | null | undefined): string {
  return isFiniteNumber(value) ? numberFormatter.format(value) : 'account count unavailable';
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

function environmentLabel(environment: string): string {
  return isFilterEnvironment(environment) ? FILTER_LABELS[environment] : environment;
}

function metricStatusLabel(status: TradeMetricValue['status']): string {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

function summarizeSegments(
  metric: TradeMetricValue,
  selectedEnvironments?: FilterEnvironment[]
): string | null {
  const summaries = metric.segments
    .filter(
      (segment) =>
        !selectedEnvironments?.length ||
        (isFilterEnvironment(segment.environment) &&
          selectedEnvironments.includes(segment.environment))
    )
    .map((segment) => {
      const value = isFiniteNumber(segment.value)
        ? metric.valueType === 'currency'
          ? formatCurrency(segment.value, segment.currency ?? metric.currency)
          : numberFormatter.format(segment.value)
        : metricStatusLabel(segment.status);
      return `${environmentLabel(segment.environment)} (${formatAccountCount(segment.accountCount)}): ${value}`;
    });
  return summaries.length ? summaries.join('; ') : null;
}

function metricTitle(
  metric: TradeMetricValue,
  generatedAt: string | null | undefined,
  selectedEnvironments?: FilterEnvironment[]
): string {
  const parts = [`${metric.label}: ${formatTradeMetricValue(metric)}`];
  parts.push(`Generated: ${formatTimestamp(generatedAt)}`);
  parts.push(`As of: ${formatTimestamp(metric.asOf)}`);
  if (selectedEnvironments?.length) {
    parts.push(
      `Scope: ${selectedEnvironments.map((environment) => FILTER_LABELS[environment]).join(', ')}`
    );
  }
  const segments = summarizeSegments(metric, selectedEnvironments);
  if (segments) {
    parts.push(`Segments: ${segments}`);
  } else if (!metric.segments.length) {
    parts.push('Segments: No segmented account breakdown returned.');
  }
  if (metric.status !== 'available') {
    parts.push(`Status: ${metricStatusLabel(metric.status)}`);
  }
  if (metric.warnings.length) {
    parts.push(`Warnings: ${metric.warnings.join(' ')}`);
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

function sumSegmentValues(segments: TradeMetricSegment[]): number | null {
  let total = 0;
  let hasValue = false;

  for (const segment of segments) {
    if (!isFiniteNumber(segment.value)) {
      continue;
    }
    total += segment.value;
    hasValue = true;
  }

  return hasValue ? total : null;
}

function narrowMetricToEnvironments(
  metric: TradeMetricValue,
  selectedEnvironments: FilterEnvironment[]
): TradeMetricValue {
  if (!selectedEnvironments.length) {
    return {
      ...metric,
      value: null,
      status: 'unavailable',
      warnings: [...metric.warnings, 'No account environments are selected.']
    };
  }

  const matchingSegments = metric.segments.filter(
    (segment) =>
      isFilterEnvironment(segment.environment) &&
      selectedEnvironments.includes(segment.environment)
  );

  if (!matchingSegments.length) {
    if (metric.status !== 'available') {
      return metric;
    }

    return {
      ...metric,
      value: null,
      status: 'unavailable',
      warnings: [...metric.warnings, FILTER_UNAVAILABLE_WARNING]
    };
  }

  const value = sumSegmentValues(matchingSegments);
  if (!isFiniteNumber(value)) {
    return {
      ...metric,
      value: null,
      status: matchingSegments.some((segment) => segment.status !== 'unavailable')
        ? 'partial'
        : 'unavailable',
      segments: matchingSegments
    };
  }

  const currencies = Array.from(
    new Set(
      matchingSegments
        .map((segment) => segment.currency ?? metric.currency ?? null)
        .filter((currency): currency is string => Boolean(currency))
    )
  );

  if (metric.valueType === 'currency' && currencies.length > 1) {
    return {
      ...metric,
      value: null,
      currency: null,
      status: 'partial',
      segments: matchingSegments,
      warnings: [...metric.warnings, 'Selected environment filter spans multiple currencies.']
    };
  }

  return {
    ...metric,
    value,
    currency: metric.valueType === 'currency' ? (currencies[0] ?? metric.currency ?? null) : metric.currency,
    status: matchingSegments.every((segment) => segment.status === 'available') ? 'available' : 'partial',
    segments: matchingSegments
  };
}

function environmentFilterTitle(selectedEnvironments: FilterEnvironment[]): string {
  if (!selectedEnvironments.length) {
    return 'No account environments selected.';
  }
  return `Included account environments: ${selectedEnvironments
    .map((environment) => FILTER_LABELS[environment])
    .join(', ')}.`;
}

function accountCoverageTitle({
  generatedAt,
  accountCount,
  includedAccountCount,
  availableFilterEnvironments,
  activeSelectedEnvironments,
  warnings
}: {
  generatedAt: string | null | undefined;
  accountCount: number | null | undefined;
  includedAccountCount: number | null | undefined;
  availableFilterEnvironments: FilterEnvironment[];
  activeSelectedEnvironments: FilterEnvironment[];
  warnings: string[];
}): string {
  const parts = [
    `Global metrics generated ${formatTimestamp(generatedAt)}.`,
    `Feed coverage: ${formatAccountCountValue(includedAccountCount)} of ${formatAccountCount(accountCount)}.`
  ];

  if (availableFilterEnvironments.length) {
    parts.push(
      `Feed environments: ${availableFilterEnvironments
        .map((environment) => FILTER_LABELS[environment])
        .join(', ')}.`
    );
  }

  parts.push(environmentFilterTitle(activeSelectedEnvironments));

  if (warnings.length) {
    parts.push(`Warnings: ${warnings.join(' ')}`);
  }

  return parts.join(' ');
}

function StatusChip({
  children,
  title,
  tone = 'warning'
}: {
  children: ReactNode;
  title?: string;
  tone?: 'focus' | 'warning';
}) {
  return (
    <span
      className="status-chip"
      data-tone={tone}
      title={title ?? (typeof children === 'string' ? children : undefined)}
    >
      {children}
    </span>
  );
}

export function GlobalMetricsFooter({ enabled }: { enabled: boolean }) {
  const [selectedEnvironments, setSelectedEnvironments] = useState<Record<FilterEnvironment, boolean>>({
    paper: true,
    live: true
  });
  const query = useQuery({
    queryKey: tradeMetricsKeys.global(),
    queryFn: ({ signal }) => tradeMetricsApi.getGlobal(signal),
    enabled,
    refetchInterval: enabled ? GLOBAL_METRICS_POLL_MS : false,
    staleTime: 0
  });
  const availableFilterEnvironments = FILTER_ENVIRONMENTS.filter((environment) =>
    query.data?.coverage.environments.includes(environment) ?? false
  );

  useEffect(() => {
    if (!query.data) {
      return;
    }

    const nextAvailableFilterEnvironments = FILTER_ENVIRONMENTS.filter((environment) =>
      query.data.coverage.environments.includes(environment)
    );

    setSelectedEnvironments((current) => {
      const next = {
        paper: nextAvailableFilterEnvironments.includes('paper') ? current.paper : false,
        live: nextAvailableFilterEnvironments.includes('live') ? current.live : false
      };

      if (!next.paper && !next.live) {
        if (nextAvailableFilterEnvironments.includes('paper')) {
          next.paper = true;
        } else if (nextAvailableFilterEnvironments.includes('live')) {
          next.live = true;
        }
      }

      return next.paper === current.paper && next.live === current.live ? current : next;
    });
  }, [query.data]);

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
  const activeSelectedEnvironments = FILTER_ENVIRONMENTS.filter(
    (environment) =>
      selectedEnvironments[environment] && availableFilterEnvironments.includes(environment)
  );
  const isNarrowedEnvironmentSelection =
    activeSelectedEnvironments.length > 0 &&
    activeSelectedEnvironments.length < availableFilterEnvironments.length;
  const visibleMetrics = !activeSelectedEnvironments.length
    ? []
    : isNarrowedEnvironmentSelection
      ? metrics.map((metric) => narrowMetricToEnvironments(metric, activeSelectedEnvironments))
      : metrics;

  function toggleEnvironment(environment: FilterEnvironment, checked: boolean | 'indeterminate') {
    setSelectedEnvironments((current) => ({
      ...current,
      [environment]: checked === true
    }));
  }

  return (
    <>
      <StatusChip
        title={accountCoverageTitle({
          generatedAt: query.data.generatedAt,
          accountCount: coverage.accountCount,
          includedAccountCount: coverage.includedAccountCount,
          availableFilterEnvironments,
          activeSelectedEnvironments,
          warnings
        })}
        tone="focus"
      >
        <span className="mr-1 text-[9px] text-muted-foreground">Accounts</span>
        {FILTER_ENVIRONMENTS.map((environment) => {
          const checkboxId = `global-metrics-filter-${environment}`;
          const available = availableFilterEnvironments.includes(environment);
          return (
            <label
              key={environment}
              className="inline-flex items-center gap-1.5"
              htmlFor={checkboxId}
              title={
                available
                  ? `${FILTER_LABELS[environment]} accounts included in the global metrics feed.`
                  : `No ${environment} accounts are present in the global metrics feed.`
              }
            >
              <Checkbox
                aria-label={FILTER_LABELS[environment]}
                id={checkboxId}
                checked={selectedEnvironments[environment] && available}
                className="size-3 border-current data-[state=checked]:bg-current data-[state=checked]:text-[#050812]"
                disabled={!available}
                onCheckedChange={(checked) => toggleEnvironment(environment, checked)}
              />
              <span>{FILTER_LABELS[environment]}</span>
            </label>
          );
        })}
      </StatusChip>
      {!activeSelectedEnvironments.length ? (
        <StatusChip title="Select at least one account environment to populate the feed.">
          No account environments selected
        </StatusChip>
      ) : null}
      {visibleMetrics.map((metric) => (
        <StatusChip
          key={metric.metricId}
          tone={tradeMetricTone(metric)}
          title={metricTitle(metric, query.data.generatedAt, activeSelectedEnvironments)}
        >
          {`${metric.label} ${formatTradeMetricValue(metric)}`}
        </StatusChip>
      ))}
      {coverage.mixedEnvironment && !isNarrowedEnvironmentSelection && activeSelectedEnvironments.length ? (
        <StatusChip
          title={warnings.join(' ') || 'Metrics include multiple execution environments.'}
        >
          Mixed environment
        </StatusChip>
      ) : null}
      {coverage.mixedCurrency && activeSelectedEnvironments.length ? (
        <StatusChip
          title={warnings.join(' ') || 'Currency metrics include multiple base currencies.'}
        >
          Mixed currency
        </StatusChip>
      ) : null}
    </>
  );
}
