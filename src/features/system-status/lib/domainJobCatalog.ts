import type { ManagedContainerJob } from '@/features/system-status/types';
import {
  normalizeDomainKey,
  normalizeLayerKey
} from '@/features/system-status/components/SystemPurgeControls';
import { normalizeAzureJobName } from '@/features/system-status/lib/SystemStatusHelpers';
import type { JobStatusEntry } from '@/hooks/useJobStatuses';
import type { DataDomain, DataLayer, JobRun } from '@/types/strategy';

type CatalogLayerKey = 'bronze' | 'silver' | 'gold';

type DomainJobCatalogEntry = {
  layerKey: CatalogLayerKey;
  domainName: 'currency-intraday' | 'economic-catalyst' | 'quiver-data';
  description: string;
  type: DataDomain['type'];
  path: string;
  jobName: string;
  jobUrl: string;
  frequency: string;
  cron: string;
};

const ASSET_ALLOCATION_CONTAINER_APP_JOB_RESOURCE_BASE =
  '/subscriptions/eabd0bb1-8f36-4f27-ad86-8b33e02aaeb9/resourceGroups/AssetAllocationRG/providers/Microsoft.App/jobs';
const CURRENCY_INTRADAY_REFRESH_JOB_NAME = 'intraday-currency-refresh-job';
const CURRENCY_INTRADAY_REFRESH_FREQUENCY = 'Queue-driven intraday refresh';

function containerAppJobResourceId(jobName: string): string {
  return `${ASSET_ALLOCATION_CONTAINER_APP_JOB_RESOURCE_BASE}/${jobName}`;
}

export const SYSTEM_STATUS_DOMAIN_JOB_CATALOG: readonly DomainJobCatalogEntry[] = [
  {
    layerKey: 'bronze',
    domainName: 'currency-intraday',
    description: 'Raw currency intraday bar payloads',
    type: 'blob',
    path: 'currency-intraday/runs',
    jobName: CURRENCY_INTRADAY_REFRESH_JOB_NAME,
    jobUrl: containerAppJobResourceId(CURRENCY_INTRADAY_REFRESH_JOB_NAME),
    frequency: CURRENCY_INTRADAY_REFRESH_FREQUENCY,
    cron: ''
  },
  {
    layerKey: 'bronze',
    domainName: 'economic-catalyst',
    description: 'Raw economic catalyst source payloads',
    type: 'blob',
    path: 'economic-catalyst/runs',
    jobName: 'bronze-economic-catalyst-job',
    jobUrl: containerAppJobResourceId('bronze-economic-catalyst-job'),
    frequency: 'Weekdays, every 30 minutes',
    cron: '*/30 * * * 1-5'
  },
  {
    layerKey: 'bronze',
    domainName: 'quiver-data',
    description: 'Raw Quiver source payloads',
    type: 'blob',
    path: 'quiver-data/runs',
    jobName: 'bronze-quiver-job',
    jobUrl: containerAppJobResourceId('bronze-quiver-job'),
    frequency: 'Weekdays, hourly',
    cron: '0 * * * 1-5'
  },
  {
    layerKey: 'silver',
    domainName: 'currency-intraday',
    description: 'Standardized currency intraday bar tables',
    type: 'blob',
    path: 'currency-intraday',
    jobName: CURRENCY_INTRADAY_REFRESH_JOB_NAME,
    jobUrl: containerAppJobResourceId(CURRENCY_INTRADAY_REFRESH_JOB_NAME),
    frequency: CURRENCY_INTRADAY_REFRESH_FREQUENCY,
    cron: ''
  },
  {
    layerKey: 'silver',
    domainName: 'economic-catalyst',
    description: 'Standardized economic catalyst event and headline tables',
    type: 'blob',
    path: 'economic-catalyst',
    jobName: 'silver-economic-catalyst-job',
    jobUrl: containerAppJobResourceId('silver-economic-catalyst-job'),
    frequency: 'Manual trigger',
    cron: ''
  },
  {
    layerKey: 'silver',
    domainName: 'quiver-data',
    description: 'Standardized Quiver event datasets',
    type: 'blob',
    path: 'quiver-data',
    jobName: 'silver-quiver-data-job',
    jobUrl: containerAppJobResourceId('silver-quiver-data-job'),
    frequency: 'Manual trigger',
    cron: ''
  },
  {
    layerKey: 'gold',
    domainName: 'currency-intraday',
    description: 'Market-ready currency intraday feature tables',
    type: 'blob',
    path: 'currency-intraday/features',
    jobName: CURRENCY_INTRADAY_REFRESH_JOB_NAME,
    jobUrl: containerAppJobResourceId(CURRENCY_INTRADAY_REFRESH_JOB_NAME),
    frequency: CURRENCY_INTRADAY_REFRESH_FREQUENCY,
    cron: ''
  },
  {
    layerKey: 'gold',
    domainName: 'economic-catalyst',
    description: 'Market-ready economic catalyst features',
    type: 'blob',
    path: 'economic-catalyst',
    jobName: 'gold-economic-catalyst-job',
    jobUrl: containerAppJobResourceId('gold-economic-catalyst-job'),
    frequency: 'Manual trigger',
    cron: ''
  },
  {
    layerKey: 'gold',
    domainName: 'quiver-data',
    description: 'Market-ready Quiver signal features',
    type: 'blob',
    path: 'quiver',
    jobName: 'gold-quiver-data-job',
    jobUrl: containerAppJobResourceId('gold-quiver-data-job'),
    frequency: 'Manual trigger',
    cron: ''
  }
] as const;

const CATALOG_BY_LAYER = SYSTEM_STATUS_DOMAIN_JOB_CATALOG.reduce((index, entry) => {
  const current = index.get(entry.layerKey) || [];
  current.push(entry);
  index.set(entry.layerKey, current);
  return index;
}, new Map<string, DomainJobCatalogEntry[]>());

const CATALOG_JOB_KEYS = new Set(
  SYSTEM_STATUS_DOMAIN_JOB_CATALOG.map((entry) => normalizeAzureJobName(entry.jobName))
);

function nonEmpty(value?: string | null): string {
  return String(value || '').trim();
}

function firstNonEmpty<T extends string | null | undefined>(current: T, fallback: string): string {
  const currentText = nonEmpty(current);
  return currentText || fallback;
}

function buildCatalogJobUrlIndex(
  managedContainerJobs: ManagedContainerJob[] = []
): Map<string, string> {
  const jobUrlByKey = new Map<string, string>();

  const catalogJobKey = (value?: string | null) => {
    const key = normalizeAzureJobName(value);
    return key && CATALOG_JOB_KEYS.has(key) ? key : '';
  };

  for (const job of managedContainerJobs) {
    const key = catalogJobKey(job?.name);
    const fallbackKey = key || catalogJobKey(job?.azureId);
    const jobUrl = nonEmpty(job?.azureId);
    if (fallbackKey && jobUrl && !jobUrlByKey.has(fallbackKey)) {
      jobUrlByKey.set(fallbackKey, jobUrl);
    }
  }

  return jobUrlByKey;
}

function mergeCatalogDomain(
  catalog: DomainJobCatalogEntry,
  existing: DataDomain | null,
  jobUrl?: string | null
): DataDomain {
  const resolvedJobUrl = firstNonEmpty(jobUrl, catalog.jobUrl);

  if (existing) {
    const next: DataDomain = {
      ...existing,
      path: firstNonEmpty(existing.path, catalog.path),
      jobName: firstNonEmpty(existing.jobName, catalog.jobName),
      frequency: firstNonEmpty(existing.frequency, catalog.frequency),
      cron: firstNonEmpty(existing.cron, catalog.cron)
    };
    const nextJobUrl = firstNonEmpty(existing.jobUrl, resolvedJobUrl);
    if (nextJobUrl) {
      next.jobUrl = nextJobUrl;
    }
    if (!nonEmpty(existing.description)) {
      next.description = catalog.description;
    }
    return next;
  }

  return {
    name: catalog.domainName,
    description: catalog.description,
    type: catalog.type,
    path: catalog.path,
    lastUpdated: null,
    status: 'stale',
    jobName: catalog.jobName,
    jobUrl: resolvedJobUrl || null,
    frequency: catalog.frequency,
    cron: catalog.cron
  };
}

export function augmentDomainLayersWithCatalogJobs({
  dataLayers = [],
  managedContainerJobs = []
}: {
  dataLayers?: DataLayer[];
  recentJobs?: JobRun[];
  managedContainerJobs?: ManagedContainerJob[];
  jobStatusesByKey?: Map<string, JobStatusEntry>;
}): DataLayer[] {
  const jobUrlByKey = buildCatalogJobUrlIndex(managedContainerJobs);

  return dataLayers.map((layer) => {
    const layerKey = normalizeLayerKey(String(layer?.name || ''));
    const catalogEntries = CATALOG_BY_LAYER.get(layerKey);
    if (!catalogEntries?.length) {
      return layer;
    }

    let changed = false;
    const domains = [...(layer.domains || [])];
    const domainIndexByKey = new Map<string, number>();
    domains.forEach((domain, index) => {
      const domainKey = normalizeDomainKey(String(domain?.name || ''));
      if (domainKey && !domainIndexByKey.has(domainKey)) {
        domainIndexByKey.set(domainKey, index);
      }
    });

    for (const catalog of catalogEntries) {
      const domainKey = normalizeDomainKey(catalog.domainName);
      const jobKey = normalizeAzureJobName(catalog.jobName);
      const existingIndex = domainIndexByKey.get(domainKey);

      if (existingIndex !== undefined) {
        domains[existingIndex] = mergeCatalogDomain(
          catalog,
          domains[existingIndex],
          jobUrlByKey.get(jobKey)
        );
        changed = true;
        continue;
      }

      domains.push(mergeCatalogDomain(catalog, null, jobUrlByKey.get(jobKey)));
      domainIndexByKey.set(domainKey, domains.length - 1);
      changed = true;
    }

    return changed ? { ...layer, domains } : layer;
  });
}
