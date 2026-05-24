import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

import { ErrorBoundary } from '@/app/components/common/ErrorBoundary';
import { Alert, AlertDescription, AlertTitle } from '@/app/components/ui/alert';
import { Skeleton } from '@/app/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { PageLoader } from '@/app/components/common/PageLoader';
import { useSystemStatusViewModel } from '@/hooks/useSystemStatusViewModel';
import {
  JobDetailSheet,
  normalizeJobDetailTabKey,
  type JobDetailSheetTarget,
  type JobDetailTabKey
} from '@/features/system-status/components/JobDetailSheet';
import { JobStatusDebugOverlay } from '@/features/system-status/components/JobStatusDebugOverlay';
import { SystemStatusSummaryPanel } from '@/features/system-status/components/SystemStatusSummaryPanel';
import {
  SystemVerdictRail,
  type SystemVerdictRailAction
} from '@/features/system-status/components/SystemVerdictRail';
import type { JobsBoardStatusFilter } from '@/features/system-status/components/JobsBoardControls';
import type { OperationalJobTarget } from '@/features/system-status/lib/operationalJobs';
import { normalizeAzureJobName } from '@/features/system-status/lib/SystemStatusHelpers';

// Lazy load components to reduce initial bundle size of the page
const DomainLayerComparisonPanel = lazy(() =>
  import('@/features/system-status/domain-layer-comparison/DomainLayerComparisonPanel').then(
    (m) => ({
      default: m.DomainLayerComparisonPanel
    })
  )
);
const ContainerAppsPanel = lazy(() =>
  import('@/features/system-status/components/ContainerAppsPanel').then((m) => ({
    default: m.ContainerAppsPanel
  }))
);
const JobLogStreamPanel = lazy(() =>
  import('@/features/system-status/components/JobLogStreamPanel').then((m) => ({
    default: m.JobLogStreamPanel
  }))
);
const JobsBoard = lazy(() =>
  import('@/features/system-status/components/JobsBoard').then((m) => ({
    default: m.JobsBoard
  }))
);
const DeploymentProvenancePanel = lazy(() =>
  import('@/features/system-status/components/DeploymentProvenancePanel').then((m) => ({
    default: m.DeploymentProvenancePanel
  }))
);
const PullRequestSyncPanel = lazy(() =>
  import('@/features/system-status/components/PullRequestSyncPanel').then((m) => ({
    default: m.PullRequestSyncPanel
  }))
);

type SystemStatusTabPanelProps = {
  active: boolean;
  children: ReactNode;
  fallbackClassName: string;
  value: string;
};

function SystemStatusTabPanel({
  active,
  children,
  fallbackClassName,
  value
}: SystemStatusTabPanelProps) {
  return (
    <TabsContent
      value={value}
      forceMount
      hidden={!active}
      className="mt-0 data-[state=inactive]:hidden"
    >
      <ErrorBoundary>
        <Suspense
          fallback={<Skeleton className={`${fallbackClassName} w-full rounded-xl bg-muted/20`} />}
        >
          {children}
        </Suspense>
      </ErrorBoundary>
    </TabsContent>
  );
}

export function SystemStatusPage() {
  const {
    systemStatusView,
    systemHealth,
    isLoading,
    isFetching,
    error,
    statusMeta,
    refresh: refreshSystemStatusView,
    realtimeStatus,
    jobStates,
    displayDataLayers,
    domainManagedContainerJobs,
    operationalJobs,
    jobConsoleStreamJobs,
    jobResourcesByKey,
    summary,
    handleMetadataSnapshotChange
  } = useSystemStatusViewModel({ autoRefresh: true });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState('workflows');
  const [searchParams, setSearchParams] = useSearchParams();
  const urlJobName = searchParams.get('job');
  const urlTab = normalizeJobDetailTabKey(searchParams.get('tab'));
  const [selectedJobTarget, setSelectedJobTarget] = useState<JobDetailSheetTarget | null>(
    urlJobName ? { kind: 'operational', jobName: urlJobName } : null
  );
  const [sheetActiveTab, setSheetActiveTab] = useState<JobDetailTabKey>(urlTab);
  const [jobsBoardStatusFilter, setJobsBoardStatusFilter] = useState<JobsBoardStatusFilter>('all');

  // Sync the sheet's open target + active tab to ?job and ?tab so users can
  // share or bookmark a deep link into a specific drilldown tab. When the
  // sheet closes we drop both params; when the tab is "overview" we drop
  // ?tab to keep URLs short.
  useEffect(() => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (selectedJobTarget) {
          next.set('job', selectedJobTarget.jobName);
          if (sheetActiveTab === 'overview') {
            next.delete('tab');
          } else {
            next.set('tab', sheetActiveTab);
          }
        } else {
          next.delete('job');
          next.delete('tab');
        }
        return next;
      },
      { replace: true }
    );
  }, [selectedJobTarget, sheetActiveTab, setSearchParams]);

  // If the URL changes externally (back/forward, paste, or another tab on
  // the page mutates it) and disagrees with our internal state, fold it back
  // in so the sheet reflects the URL.
  useEffect(() => {
    if (urlJobName && (!selectedJobTarget || selectedJobTarget.jobName !== urlJobName)) {
      setSelectedJobTarget({ kind: 'operational', jobName: urlJobName });
    } else if (!urlJobName && selectedJobTarget) {
      setSelectedJobTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlJobName]);

  useEffect(() => {
    if (urlTab !== sheetActiveTab) {
      setSheetActiveTab(urlTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  const handleVerdictAction = (action: SystemVerdictRailAction) => {
    switch (action.kind) {
      case 'view-failing-jobs':
        setActiveSection('workflows');
        setJobsBoardStatusFilter('failed');
        break;
      case 'view-stuck-jobs':
        // Stuck jobs are still actively running — seeding the filter to
        // "running" surfaces them on the operational board.
        setActiveSection('workflows');
        setJobsBoardStatusFilter('running');
        break;
      case 'view-coverage':
        setActiveSection('coverage');
        break;
    }
  };

  const selectedJob = useMemo<OperationalJobTarget | null>(() => {
    if (!selectedJobTarget) return null;
    return operationalJobs.find((job) => job.name === selectedJobTarget.jobName) ?? null;
  }, [operationalJobs, selectedJobTarget]);

  const selectedJobSignals = useMemo(() => {
    if (!selectedJobTarget) return null;
    // Look up by normalized name first, fall back to a case-insensitive scan
    // so jobs whose Azure resource id casing differs from the display name
    // still surface their CPU / memory signals.
    const normalized = normalizeAzureJobName(selectedJobTarget.jobName);
    const fromMap = normalized ? jobResourcesByKey.get(normalized) : null;
    if (fromMap?.signals) return fromMap.signals;
    const haystack = selectedJobTarget.jobName.trim().toLowerCase();
    for (const resource of jobResourcesByKey.values()) {
      if (resource.name.trim().toLowerCase() === haystack) {
        return resource.signals ?? null;
      }
    }
    return null;
  }, [jobResourcesByKey, selectedJobTarget]);

  const errorMessage = error instanceof Error ? error.message : 'No telemetry available';

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshSystemStatusView();
    } catch (err) {
      console.error('[SystemStatusPage] refresh failed', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading) {
    return <PageLoader text="Initializing System Link..." />;
  }

  if (!systemHealth) {
    return (
      <div className="p-6 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive font-mono">
        <h3 className="text-lg font-bold mb-2 uppercase">System Link Failure</h3>
        <p>{errorMessage}</p>
      </div>
    );
  }

  const { overall, recentJobs } = systemHealth;

  return (
    <div className="page-shell">
      <div className="page-header-row">
        <div className="page-header">
          <p className="page-kicker">System Status</p>
          <h1 className="page-title">Operations Command Deck</h1>
        </div>
      </div>

      <div className="space-y-6">
        {statusMeta?.status === 'fallback' ? (
          <Alert className="border-mcm-mustard/60 bg-mcm-mustard/10">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Status view degraded</AlertTitle>
            <AlertDescription className="break-words">
              The unified status view did not refresh cleanly, so this page is using the
              health/metadata fallback endpoints.
              {statusMeta.message ? ` Last error: ${statusMeta.message}` : null}
            </AlertDescription>
          </Alert>
        ) : null}

        {statusMeta?.status === 'error' ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Last refresh failed</AlertTitle>
            <AlertDescription className="break-words">
              Showing the last cached status view because the latest refresh failed.
              {statusMeta.message ? ` Last error: ${statusMeta.message}` : null}
            </AlertDescription>
          </Alert>
        ) : null}

        {realtimeStatus?.status === 'reconnecting' || realtimeStatus?.status === 'unavailable' ? (
          <Alert className="border-mcm-mustard/60 bg-mcm-mustard/10">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Realtime updates degraded</AlertTitle>
            <AlertDescription className="break-words">
              {realtimeStatus.message ||
                'Realtime updates are unavailable; polling and manual refresh remain active.'}
            </AlertDescription>
          </Alert>
        ) : null}

        <SystemVerdictRail summary={summary} onAction={handleVerdictAction} />

        <SystemStatusSummaryPanel summary={summary} />

        <Tabs value={activeSection} onValueChange={setActiveSection} className="gap-4">
          <div className="overflow-x-auto pb-1">
            <TabsList aria-label="System status sections" className="h-10 min-w-max">
              <TabsTrigger value="workflows">Operational</TabsTrigger>
              <TabsTrigger value="coverage">Coverage</TabsTrigger>
              <TabsTrigger value="deployments">Deployments</TabsTrigger>
              <TabsTrigger value="pull-requests">Pull Requests</TabsTrigger>
              <TabsTrigger value="runtime">Runtime</TabsTrigger>
              <TabsTrigger value="logs">Logs</TabsTrigger>
            </TabsList>
          </div>

          <SystemStatusTabPanel
            value="workflows"
            fallbackClassName="h-[360px]"
            active={activeSection === 'workflows'}
          >
            <JobsBoard
              jobs={operationalJobs}
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              isFetching={isFetching}
              onSelectJob={(job) =>
                setSelectedJobTarget({ kind: 'operational', jobName: job.name })
              }
              statusFilter={jobsBoardStatusFilter}
              onStatusFilterChange={setJobsBoardStatusFilter}
            />
          </SystemStatusTabPanel>

          <SystemStatusTabPanel
            value="coverage"
            fallbackClassName="h-[280px]"
            active={activeSection === 'coverage'}
          >
            <DomainLayerComparisonPanel
              overall={overall}
              dataLayers={displayDataLayers}
              recentJobs={recentJobs}
              jobStates={jobStates}
              managedContainerJobs={domainManagedContainerJobs}
              metadataSnapshot={systemStatusView?.metadataSnapshot}
              metadataUpdatedAt={systemStatusView?.metadataSnapshot.updatedAt || null}
              metadataSource={systemStatusView?.sources.metadataSnapshot}
              onMetadataSnapshotChange={handleMetadataSnapshotChange}
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              isFetching={isFetching}
              autoRefreshStaleMetadata
              onSelectJob={(target) =>
                setSelectedJobTarget({ kind: 'operational', jobName: target.jobName })
              }
            />
          </SystemStatusTabPanel>

          <SystemStatusTabPanel
            value="deployments"
            fallbackClassName="h-[260px]"
            active={activeSection === 'deployments'}
          >
            <DeploymentProvenancePanel
              deploymentProvenance={systemStatusView?.deploymentProvenance}
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              isFetching={isFetching}
            />
          </SystemStatusTabPanel>

          <SystemStatusTabPanel
            value="pull-requests"
            fallbackClassName="h-[260px]"
            active={activeSection === 'pull-requests'}
          >
            <PullRequestSyncPanel
              pullRequestSync={systemStatusView?.pullRequestSync}
              onRefresh={handleRefresh}
              isRefreshing={isRefreshing}
              isFetching={isFetching}
            />
          </SystemStatusTabPanel>

          <SystemStatusTabPanel
            value="runtime"
            fallbackClassName="h-[220px]"
            active={activeSection === 'runtime'}
          >
            <ContainerAppsPanel />
          </SystemStatusTabPanel>

          <SystemStatusTabPanel
            value="logs"
            fallbackClassName="h-[260px]"
            active={activeSection === 'logs'}
          >
            <JobLogStreamPanel jobs={jobConsoleStreamJobs} />
          </SystemStatusTabPanel>
        </Tabs>
      </div>
      <JobDetailSheet
        target={selectedJobTarget}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedJobTarget(null);
            setSheetActiveTab('overview');
          }
        }}
        selectedJob={selectedJob}
        recentJobs={recentJobs}
        signals={selectedJobSignals}
        activeTab={sheetActiveTab}
        onActiveTabChange={setSheetActiveTab}
      />
      <JobStatusDebugOverlay />
    </div>
  );
}
