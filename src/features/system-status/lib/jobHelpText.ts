import type {
  OperationalJobCategory,
  OperationalJobControlKind
} from '@/features/system-status/lib/operationalJobs';

const OPERATIONAL_JOB_HELP_BY_NAME: Record<string, string> = {
  'gold-regime-job':
    'Builds and publishes the market regime readout used by strategy gating, risk checks, and scenario review. Run it after market, macro, credit, and catalyst inputs are current.',
  'intraday-monitor-job':
    'Monitors intraday feed freshness and trading-session health so operators can spot stale live data before relying on it.',
  'intraday-on-demand-refresh-job':
    'Runs an operator-requested intraday refresh when the desk needs current market data outside the scheduled cadence.',
  'intraday-currency-refresh-job':
    'Processes queued currency intraday refresh requests and updates the currency-intraday medallion outputs used by system-status coverage and data explorer views.',
  'intraday-market-refresh-job':
    'Keeps near-live market data refreshed during the trading session for intraday monitoring and downstream operator views.',
  'asset-allocation-broker-connection-maintainer':
    'Maintains broker connectivity state and OAuth session health for configured broker integrations.',
  'platinum-rankings-job':
    'Materializes final ranking outputs into the serving layer used by strategy review and portfolio construction.',
  'results-reconcile-job':
    'Reconciles produced strategy or job results against expected outputs so stale or missing records are visible.',
  'failed-job-recovery-job':
    'Monitors failed Container Apps Job executions and reruns eligible jobs once per failed execution so transient runtime failures do not strand operational workflows.',
  'symbol-cleanup-job':
    'Reviews symbol identity and cleanup queues so invalid, duplicate, or retired symbols do not leak into trading data.'
};

const OPERATIONAL_JOB_HELP_BY_CATEGORY: Record<OperationalJobCategory, string> = {
  backtest:
    'Executes strategy backtest workloads and replay jobs used to validate strategy behavior against historical data.',
  ranking:
    'Refreshes ranking and scoring outputs that feed strategy selection, universe review, and portfolio construction.',
  regime:
    'Refreshes regime classification and scenario inputs used by strategy gates and risk context.',
  'intraday-monitoring':
    'Keeps intraday monitoring data current so the desk can identify stale market data during live sessions.',
  'broker-connectivity':
    'Maintains broker connection health and session readiness for account and execution workflows.',
  'results-reconciliation':
    'Checks generated outputs against expected records so missing, stale, or inconsistent results are visible.',
  'symbol-cleanup':
    'Processes symbol hygiene work that protects reference data and downstream market datasets.',
  'other-operational':
    'Tracks an operational control job that is not part of the medallion ingestion coverage matrix.'
};

const COVERAGE_LAYER_HELP_BY_KEY: Record<string, string> = {
  bronze:
    'Bronze coverage proves raw provider payloads are landing before standardization or feature generation begins.',
  silver:
    'Silver coverage proves normalized, validated tables are available for downstream feature work.',
  gold: 'Gold coverage proves strategy-ready features and signals are available for research and operator review.',
  platinum:
    'Platinum coverage proves serving-layer data is ready for operator views and runtime consumers.'
};

function normalizeKey(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function normalizeLabel(value?: string | null): string {
  return String(value || '').trim();
}

function formatJobType(value?: string | null): string {
  return normalizeLabel(value).replaceAll('-', ' ');
}

function normalizeLayerKey(value?: string | null): string {
  return normalizeKey(value).replace(/[^a-z0-9]+/g, '-');
}

export function getOperationalJobHelpText({
  name,
  category,
  jobType,
  controlKind
}: {
  name: string;
  category: OperationalJobCategory;
  jobType?: string | null;
  controlKind?: OperationalJobControlKind;
}): string {
  const jobName = normalizeLabel(name) || 'this operational job';
  const base =
    OPERATIONAL_JOB_HELP_BY_NAME[normalizeKey(name)] || OPERATIONAL_JOB_HELP_BY_CATEGORY[category];
  const telemetryType = formatJobType(jobType);
  const controlText =
    controlKind === 'container-app'
      ? 'This is a long-running Container App; use Azure for lifecycle inspection rather than one-shot job controls.'
      : 'Use the row controls to open Azure, run it when idle, or stop active runs when operationally necessary.';

  return [
    `${jobName}: ${base}`,
    telemetryType ? `Telemetry class: ${telemetryType}.` : null,
    controlText
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');
}

export function getCoverageJobHelpText({
  jobName,
  layerLabel,
  domainLabel,
  description,
  dataType,
  path,
  schedule
}: {
  jobName?: string | null;
  layerLabel: string;
  domainLabel: string;
  description?: string | null;
  dataType?: string | null;
  path?: string | null;
  schedule?: string | null;
}): string {
  const job = normalizeLabel(jobName) || 'No runnable job is configured';
  const layer = normalizeLabel(layerLabel) || 'This layer';
  const domain = normalizeLabel(domainLabel) || 'this domain';
  const layerHelp =
    COVERAGE_LAYER_HELP_BY_KEY[normalizeLayerKey(layerLabel)] ||
    'Coverage proves the layer/domain output is present, fresh, and tied to a runnable data job.';
  const domainDescription = normalizeLabel(description);
  const metadata = [
    normalizeLabel(dataType) ? `type ${normalizeLabel(dataType)}` : null,
    normalizeLabel(path) ? `path ${normalizeLabel(path)}` : null,
    normalizeLabel(schedule) ? `cadence ${normalizeLabel(schedule)}` : null
  ].filter((part): part is string => Boolean(part));

  return [
    `${job}: ${layer} ${domain} coverage job.`,
    layerHelp,
    domainDescription ? `Domain purpose: ${domainDescription}.` : null,
    metadata.length > 0 ? `Metadata: ${metadata.join('; ')}.` : null,
    'Use the coverage controls to refresh metadata, run the backing job, inspect Azure execution history, or manage stuck job state.'
  ]
    .filter((part): part is string => Boolean(part))
    .join(' ');
}
