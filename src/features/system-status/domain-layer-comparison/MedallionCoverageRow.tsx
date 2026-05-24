import type { CSSProperties, ElementType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  CirclePause,
  CirclePlay,
  Database,
  EllipsisVertical,
  ExternalLink,
  FolderOpen,
  Loader2,
  LockOpen,
  Maximize2,
  Play,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Square,
  Trash2
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/app/components/ui/dropdown-menu';
import { TableCell, TableRow } from '@/app/components/ui/table';
import { HelpTooltip } from '@/app/components/common/FieldHelp';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { StatusTypos } from '@/features/system-status/lib/StatusTokens';
import {
  DOMAIN_COLUMN_WIDTH_PX,
  computeDomainRowCoverage,
  formatInt,
  formatMetadataTimestamp,
  hasFiniteNumber,
  type CoverageCellViewModel,
  type LayerColumn,
  type LayerKey
} from './lib/medallionCoverageAdapter';

export type CoverageMetricChipProps = {
  children: ReactNode;
  title?: string;
  className?: string;
  style?: CSSProperties;
  'data-testid'?: string;
};

export function CoverageMetricChip({
  children,
  title,
  className = '',
  style,
  'data-testid': dataTestId
}: CoverageMetricChipProps) {
  return (
    <span
      title={title}
      className={`${StatusTypos.MONO} inline-flex max-w-full items-center rounded-full border border-mcm-walnut/12 bg-mcm-paper/70 px-2 py-1 text-[10px] leading-none text-mcm-walnut/72 ${className}`}
      style={style}
      data-testid={dataTestId}
    >
      <span className="max-w-full truncate">{children}</span>
    </span>
  );
}

export type CoverageStatusBadgeProps = {
  icon: ElementType;
  label: string;
  title?: string | null;
  backgroundColor: string;
  color: string;
  borderColor: string;
};

export function CoverageStatusBadge({
  icon: Icon,
  label,
  title,
  backgroundColor,
  color,
  borderColor
}: CoverageStatusBadgeProps) {
  return (
    <span
      tabIndex={0}
      title={title || undefined}
      className="inline-flex min-h-6 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mcm-teal/50"
      style={{
        backgroundColor,
        color,
        borderColor
      }}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

export type CoverageRowJobControl = {
  jobName: string;
  action: 'suspend' | 'resume' | 'stop';
} | null;

export type MedallionCoverageRowHandlers = {
  triggerJob: (jobName: string) => void;
  stopJob: (jobName: string) => void;
  refreshCell: (layerKey: LayerKey, domainKey: string) => void;
  setJobSuspended: (jobName: string, suspend: boolean) => void;
  requestClearJobLock: (target: {
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
    jobName: string;
  }) => void;
  requestCheckpointReset: (target: {
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  }) => void;
  requestListReset: (target: {
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  }) => void;
  requestPurge: (target: {
    layerKey: LayerKey;
    layerLabel: string;
    domainKey: string;
    domainLabel: string;
  }) => void;
};

export type MedallionCoverageRowProps = {
  row: { key: string; label: string };
  layerColumns: LayerColumn[];
  layerModels: CoverageCellViewModel[];
  configuredLayerCount: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  jobControl: CoverageRowJobControl;
  handlers: MedallionCoverageRowHandlers;
  // Panel-wide busy flags that gate the row's menu items.
  isResettingAllLists: boolean;
  isResettingCheckpoints: boolean;
  isResettingLists: boolean;
  isClearingJobLock: boolean;
  isRefreshingPanelCounts: boolean;
  isPurging: boolean;
  /**
   * Optional callback invoked when the user clicks the row's "open drilldown"
   * affordance. Receives the resolved job name for the row's primary
   * configured cell so the parent can open {@link JobDetailSheet}.
   */
  onOpenDrilldown?: (target: { jobName: string }) => void;
};

/**
 * Renders one domain row with its layer/domain cells. The component is
 * stateless: all data comes in via {@link layerModels} (precomputed view-models
 * from the adapter) and all mutations are dispatched through {@link handlers}.
 *
 * Note: this is part of the Story 784 Step 1 split. Step 2 will strip the cell
 * action dropdowns, add the Coverage % column, and apply mcm-panel chrome —
 * those changes are intentionally NOT made here.
 */
export function MedallionCoverageRow({
  row,
  layerColumns,
  layerModels,
  configuredLayerCount,
  isExpanded,
  onToggleExpand,
  jobControl,
  handlers,
  isResettingAllLists,
  isResettingCheckpoints,
  isResettingLists,
  isClearingJobLock,
  isRefreshingPanelCounts,
  isPurging,
  onOpenDrilldown
}: MedallionCoverageRowProps) {
  const configuredModels = layerModels.filter((model) => model.isConfigured);
  const isDomainRefreshing = configuredModels.some((model) => model.isCellRefreshing);
  const detailRegionIds = new Map(
    configuredModels.map((model) => [
      model.key,
      `domain-layer-details-${row.key}-${model.layerColumn.key}`
    ])
  );
  const detailRegionControls = Array.from(detailRegionIds.values()).join(' ');

  const rowCoverage = computeDomainRowCoverage(layerModels);
  const primaryDrilldownJob =
    configuredModels.map((model) => model.actionJobName).find((name) => Boolean(name)) ?? null;

  return (
    <TableRow
      key={`summary-${row.key}`}
      className="group/coverage cursor-pointer even:[&>td]:bg-transparent hover:[&>td]:bg-transparent"
      onClick={(event) => {
        const target = event.target as HTMLElement | null;
        if (
          target?.closest(
            'button, a, input, select, textarea, [role="button"], [role="menuitem"], [data-no-row-toggle="true"]'
          )
        ) {
          return;
        }
        onToggleExpand();
      }}
    >
      <TableCell
        className="sticky left-0 z-10 bg-transparent px-2 py-0 align-top border-y-0 first:border-l-0 last:border-r-0"
        style={{
          width: DOMAIN_COLUMN_WIDTH_PX,
          minWidth: DOMAIN_COLUMN_WIDTH_PX
        }}
      >
        <div
          className={`flex min-h-[132px] flex-col rounded-[0.95rem] border bg-mcm-paper/88 px-4 py-3 transition-colors duration-150 ${isExpanded ? 'border-mcm-walnut/28 bg-mcm-paper/95' : 'border-mcm-walnut/12'}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="block truncate text-base font-semibold text-mcm-walnut">
                {row.label}
              </span>
              <span
                className={`${StatusTypos.MONO} block truncate text-[11px] text-mcm-walnut/72`}
              >
                {row.key}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {onOpenDrilldown && primaryDrilldownJob ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                      aria-label={`Open ${row.label} drilldown`}
                      data-no-row-toggle="true"
                      data-testid={`coverage-row-${row.key}-open-drilldown`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpenDrilldown({ jobName: primaryDrilldownJob });
                      }}
                    >
                      <Maximize2 className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Open drilldown sheet</TooltipContent>
                </Tooltip>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 rounded-full border border-transparent text-mcm-walnut/70 hover:border-mcm-walnut/20 hover:bg-mcm-paper/55 hover:text-mcm-walnut"
                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${row.label} details`}
                aria-expanded={isExpanded}
                aria-controls={detailRegionControls || undefined}
                data-no-row-toggle="true"
                onClick={() => onToggleExpand()}
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`}
                />
              </Button>
            </div>
          </div>

          <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
            <CoverageMetricChip>{configuredLayerCount} configured</CoverageMetricChip>
            <CoverageMetricChip>
              {layerColumns.length - configuredLayerCount} empty
            </CoverageMetricChip>
            <CoverageMetricChip
              data-testid={`coverage-row-${row.key}-coverage-chip`}
              className="font-semibold uppercase tracking-[0.14em]"
            >
              coverage{' '}
              {rowCoverage.percent === null ? '—' : `${rowCoverage.percent}%`}
            </CoverageMetricChip>
            {isDomainRefreshing ? (
              <CoverageMetricChip
                className="font-semibold uppercase tracking-[0.14em] text-mcm-teal"
                style={{
                  backgroundColor: 'rgba(0, 128, 128, 0.1)',
                  borderColor: 'rgba(0, 128, 128, 0.25)'
                }}
              >
                <span
                  data-testid={`domain-refresh-indicator-${row.key}`}
                  className="inline-flex items-center gap-1"
                >
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  refreshing
                </span>
              </CoverageMetricChip>
            ) : null}
          </div>
        </div>
      </TableCell>

      {layerModels.map((model) => {
        if (!model.isConfigured) {
          return (
            <TableCell
              key={`summary-${row.key}-${model.layerColumn.key}`}
              className={`${StatusTypos.MONO} bg-transparent px-2 py-0 text-center text-[12px] text-mcm-walnut/55 align-top whitespace-normal border-y-0 first:border-l-0 last:border-r-0`}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="flex h-full min-h-[132px] cursor-default flex-col items-center justify-center rounded-[0.95rem] border border-dashed border-mcm-walnut/10 bg-mcm-paper/18 px-3 text-center opacity-70"
                    aria-label={`${model.layerColumn.label} ${row.label} not configured`}
                  >
                    <span className="text-base leading-none">—</span>
                    <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-mcm-walnut/45">
                      not configured
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {model.layerColumn.label} is not configured for {row.label}
                </TooltipContent>
              </Tooltip>
            </TableCell>
          );
        }

        const DataIcon = model.dataConfig.icon;
        const JobIcon = model.jobConfig.icon;
        const detailRegionId = detailRegionIds.get(model.key);
        const jobControlAction =
          model.actionJobName && jobControl?.jobName === model.actionJobName
            ? jobControl.action
            : null;
        return (
          <TableCell
            key={`summary-${row.key}-${model.layerColumn.key}`}
            className="bg-transparent px-2 py-0 align-top whitespace-normal border-y-0 first:border-l-0 last:border-r-0"
          >
            <div
              className="flex h-full min-h-[132px] flex-col rounded-[0.95rem] border px-3 py-3 transition-colors duration-150"
              style={{
                background: `linear-gradient(180deg, ${model.layerVisual.cellBg} 0%, rgba(10, 16, 30, 0.96) 48%, ${model.layerVisual.softBg} 100%)`,
                borderColor: model.layerVisual.border,
                boxShadow: `inset 3px 0 0 ${model.layerVisual.accent}, 0 14px 32px rgba(0, 0, 0, 0.18)`
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-2">
                  <span
                    className={`${StatusTypos.MONO} block tabular-nums text-base font-bold text-mcm-walnut`}
                    title={model.primaryMetadataSummary.title}
                  >
                    {model.primaryMetadataSummary.text}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {model.columnStorageSummary ? (
                      <CoverageMetricChip>{model.columnStorageSummary}</CoverageMetricChip>
                    ) : null}
                    {model.dateRangeDisplay ? (
                      <CoverageMetricChip title={model.dateRangeTooltip || undefined}>
                        {`range ${model.dateRangeDisplay}`}
                      </CoverageMetricChip>
                    ) : null}
                    {model.metadataUpdatedAt ? (
                      <CoverageMetricChip title={model.metadataUpdatedAt}>
                        {`updated ${formatMetadataTimestamp(model.metadataUpdatedAt)}`}
                      </CoverageMetricChip>
                    ) : null}
                    {model.latestRuntimeSummary ? (
                      <CoverageMetricChip title={model.latestRuntimeTitle}>
                        {model.latestRuntimeSummary}
                      </CoverageMetricChip>
                    ) : null}
                    {model.isRunning && model.liveUsageDisplay?.compactText ? (
                      <CoverageMetricChip title="Live job resource usage">
                        {model.liveUsageDisplay.compactText}
                      </CoverageMetricChip>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-start gap-2 self-start">
                  {model.isCellRefreshing ? (
                    <span
                      data-testid={`cell-refresh-icon-summary-${row.key}-${model.layerColumn.key}`}
                      title="Refreshing metadata and job state"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-mcm-teal/35 bg-mcm-teal/10 text-mcm-teal shadow-[0_0_0_1px_rgba(34,138,126,0.08)]"
                    >
                      <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                      <span className="sr-only">
                        {model.layerColumn.label} {row.label} refreshing
                      </span>
                    </span>
                  ) : null}
                  <div className="flex max-w-[9.75rem] flex-wrap justify-end gap-1.5">
                    <CoverageStatusBadge
                      icon={DataIcon}
                      label={model.dataLabel}
                      backgroundColor={model.dataConfig.bg}
                      color={model.dataConfig.text}
                      borderColor={model.dataConfig.border}
                    />
                    <CoverageStatusBadge
                      icon={JobIcon}
                      label={model.jobLabel}
                      title={model.jobStatusCode || undefined}
                      backgroundColor={model.jobConfig.bg}
                      color={model.jobConfig.text}
                      borderColor={model.jobConfig.border}
                    />
                    {model.jobName ? (
                      <HelpTooltip
                        label={`${model.layerColumn.label} ${row.label} coverage job`}
                        side="left"
                        className="text-mcm-walnut/64 hover:text-mcm-walnut"
                      >
                        {model.jobHelpText}
                      </HelpTooltip>
                    ) : null}
                  </div>
                </div>
              </div>
              {model.isPending || model.error ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {model.isPending ? (
                    <CoverageMetricChip>loading metadata...</CoverageMetricChip>
                  ) : null}
                  {model.error ? (
                    <CoverageMetricChip
                      className="text-destructive-text"
                      style={{
                        backgroundColor: 'rgba(180, 35, 24, 0.08)',
                        borderColor: 'rgba(180, 35, 24, 0.18)'
                      }}
                    >
                      metadata warning
                    </CoverageMetricChip>
                  ) : null}
                </div>
              ) : null}
              {isExpanded ? (
                <div
                  id={detailRegionId}
                  data-no-row-toggle="true"
                  className="mt-3 flex flex-1 flex-col gap-3 rounded-[0.85rem] border border-mcm-walnut/12 bg-mcm-paper/55 p-3"
                >
                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-mcm-walnut/58">
                    Data freshness
                  </div>
                  {model.symbolComparison ? (
                    <div
                      className={`${StatusTypos.MONO} flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px]`}
                    >
                      <span className="text-mcm-walnut/70">vs {model.previousLabel}:</span>
                      <span className={model.symbolComparison.className}>
                        {model.symbolComparison.text}
                      </span>
                      <span className="text-mcm-walnut/50">•</span>
                      <span className={model.blacklistSummary.className}>
                        {model.blacklistSummary.text}
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`${StatusTypos.MONO} flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px]`}
                    >
                      <span className={model.blacklistSummary.className}>
                        {model.blacklistSummary.text}
                      </span>
                    </div>
                  )}
                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-mcm-walnut/58">
                    Job state
                  </div>
                  <dl
                    className={`${StatusTypos.MONO} grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[10.5px]`}
                  >
                    <dt className="text-mcm-walnut/70">last start:</dt>
                    <dd
                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                      title={model.run?.startTime || undefined}
                    >
                      {model.lastStartDisplay}
                    </dd>
                    <dt className="text-mcm-walnut/70">Latest runtime:</dt>
                    <dd
                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                      title={model.latestRuntimeTitle}
                    >
                      {model.latestRuntimeDetail}
                    </dd>
                    {model.isRunning ? (
                      <>
                        <dt className="text-mcm-walnut/70">cpu usage:</dt>
                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                          {model.liveUsageDisplay?.cpuDisplay || 'N/A'}
                        </dd>
                        <dt className="text-mcm-walnut/70">memory usage:</dt>
                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                          {model.liveUsageDisplay?.memoryDisplay || 'N/A'}
                        </dd>
                      </>
                    ) : null}
                    {model.retrySymbolsSummary ? (
                      <>
                        <dt className="self-start text-mcm-walnut/70">symbols to retry:</dt>
                        <dd
                          className="min-w-0 break-words text-right text-mcm-walnut/90"
                          title={model.retrySymbolsSummary.title}
                        >
                          {model.retrySymbolsSummary.text}
                        </dd>
                      </>
                    ) : null}
                    {hasFiniteNumber(model.totalRows) ? (
                      <>
                        <dt className="text-mcm-walnut/70">rows:</dt>
                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                          {formatInt(model.totalRows)}
                        </dd>
                      </>
                    ) : null}
                    {hasFiniteNumber(model.fileCount) ? (
                      <>
                        <dt className="text-mcm-walnut/70">files:</dt>
                        <dd className="min-w-0 truncate text-right text-mcm-walnut/90">
                          {formatInt(model.fileCount)}
                        </dd>
                      </>
                    ) : null}
                    <dt className="text-mcm-walnut/70">job updated:</dt>
                    <dd
                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                      title={model.jobUpdatedAt || undefined}
                    >
                      {model.jobUpdatedDisplay}
                    </dd>
                    <dt className="text-mcm-walnut/70">schedule:</dt>
                    <dd
                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                      title={model.scheduleRaw || undefined}
                    >
                      {model.scheduleDisplay}
                    </dd>
                    <dt className="self-start text-mcm-walnut/70">date range:</dt>
                    <dd
                      className="min-w-0 break-words text-right text-mcm-walnut/90"
                      title={model.dateRangeTooltip || undefined}
                    >
                      {model.dateRangeDisplay || 'N/A'}
                    </dd>
                    <dt className="text-mcm-walnut/70">adls modified:</dt>
                    <dd
                      className="min-w-0 truncate text-right text-mcm-walnut/90"
                      title={model.adlsModifiedAt || undefined}
                    >
                      {model.adlsModifiedDisplay}
                    </dd>
                  </dl>
                  {model.showFinanceSubfolders ? (
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl border border-mcm-walnut/12 bg-mcm-paper/38 px-3 py-2">
                      {model.financeSubfolderCounts.map((item) => (
                        <div
                          key={`finance-detail-${row.key}-${model.layerColumn.key}-${item.key}`}
                          className="flex items-center justify-between"
                        >
                          <span className="text-mcm-walnut/80">{item.label}</span>
                          <span
                            className={`${StatusTypos.MONO} tabular-nums text-mcm-walnut/95`}
                          >
                            {formatInt(item.count)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-mcm-walnut/12 pt-3">
                    <div className="basis-full text-[10px] font-black uppercase tracking-[0.18em] text-mcm-walnut/58">
                      Controls
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full px-3 text-[11px]"
                        disabled={
                          !model.actionJobName || model.isJobControlBlocked || model.isRunning
                        }
                        onClick={() => {
                          if (!model.actionJobName) return;
                          handlers.triggerJob(model.actionJobName);
                        }}
                      >
                        {model.isTriggeringThisJob ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="mr-1 h-3.5 w-3.5" />
                        )}
                        Run
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-full px-3 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Stop all running ${model.actionJobName || model.layerColumn.label} runs`}
                        disabled={
                          !model.actionJobName || model.isJobControlBlocked || !model.isRunning
                        }
                        onClick={() => {
                          if (!model.actionJobName) return;
                          handlers.stopJob(model.actionJobName);
                        }}
                      >
                        {jobControlAction === 'stop' ? (
                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Square className="mr-1 h-3.5 w-3.5" />
                        )}
                        Stop all runs
                      </Button>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 rounded-full"
                          aria-label={`More ${model.layerColumn.label} actions for ${row.label}`}
                        >
                          <EllipsisVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel className="flex items-center justify-between gap-2">
                          <span>
                            {model.layerColumn.label} • {row.label}
                          </span>
                          {model.isCellRefreshing ? (
                            <span
                              className={`${StatusTypos.MONO} inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-mcm-walnut/75`}
                            >
                              <RefreshCw className="h-3 w-3 animate-spin" />
                              refreshing
                            </span>
                          ) : null}
                        </DropdownMenuLabel>
                        {onOpenDrilldown && model.actionJobName ? (
                          <DropdownMenuItem
                            data-testid={`coverage-cell-${row.key}-${model.layerColumn.key}-open-drilldown`}
                            onSelect={(event) => {
                              event.preventDefault();
                              if (!model.actionJobName) return;
                              onOpenDrilldown({ jobName: model.actionJobName });
                            }}
                          >
                            <Maximize2 className="h-4 w-4" />
                            Open drilldown
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem
                          disabled={
                            model.isCellBusy ||
                            isResettingAllLists ||
                            isResettingCheckpoints ||
                            isClearingJobLock
                          }
                          onSelect={(event) => {
                            event.preventDefault();
                            handlers.refreshCell(model.layerColumn.key, row.key);
                          }}
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${model.isCellRefreshing ? 'animate-spin' : ''}`}
                          />
                          {model.isCellRefreshing
                            ? 'Refreshing...'
                            : model.isPending
                              ? 'Loading metadata...'
                              : 'Refresh'}
                        </DropdownMenuItem>
                        {model.dataExplorerUrl ? (
                          <DropdownMenuItem asChild>
                            <Link
                              to={model.dataExplorerUrl}
                              aria-label={`Open ${model.layerColumn.label} ${row.label} in Data Explorer`}
                            >
                              <Database className="h-4 w-4" />
                              Open in Data Explorer
                            </Link>
                          </DropdownMenuItem>
                        ) : null}
                        {model.baseFolderUrl ? (
                          <DropdownMenuItem asChild>
                            <a href={model.baseFolderUrl} target="_blank" rel="noreferrer">
                              <FolderOpen className="h-4 w-4" />
                              Open ADLS folder
                            </a>
                          </DropdownMenuItem>
                        ) : null}
                        {model.jobPortalUrl ? (
                          <DropdownMenuItem asChild>
                            <a href={model.jobPortalUrl} target="_blank" rel="noreferrer">
                              <ExternalLink className="h-4 w-4" />
                              Open job in Azure
                            </a>
                          </DropdownMenuItem>
                        ) : null}
                        {model.executionsUrl ? (
                          <DropdownMenuItem asChild>
                            <a href={model.executionsUrl} target="_blank" rel="noreferrer">
                              <ScrollText className="h-4 w-4" />
                              Execution history
                            </a>
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={!model.actionJobName || model.isJobControlBlocked}
                          onSelect={(event) => {
                            event.preventDefault();
                            if (!model.actionJobName) return;
                            handlers.setJobSuspended(model.actionJobName, !model.isSuspended);
                          }}
                        >
                          {model.isSuspended ? (
                            <CirclePlay className="h-4 w-4" />
                          ) : (
                            <CirclePause className="h-4 w-4" />
                          )}
                          {model.isSuspended ? 'Resume job' : 'Suspend job'}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={!model.actionJobName || model.isJobControlBlocked}
                          onSelect={() => {
                            if (!model.actionJobName) return;
                            handlers.requestClearJobLock({
                              layerKey: model.layerColumn.key,
                              layerLabel: model.layerColumn.label,
                              domainKey: row.key,
                              domainLabel: row.label,
                              jobName: model.actionJobName
                            });
                          }}
                        >
                          {model.isClearingThisLock ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <LockOpen className="h-4 w-4" />
                          )}
                          {model.isClearingThisLock
                            ? 'Clearing job lock...'
                            : model.actionJobName
                              ? 'Clear job lock'
                              : 'Job lock unavailable'}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={
                            !model.supportsCheckpointReset ||
                            model.isCellBusy ||
                            isResettingCheckpoints ||
                            isResettingLists ||
                            isClearingJobLock ||
                            isRefreshingPanelCounts ||
                            isResettingAllLists
                          }
                          onSelect={() =>
                            handlers.requestCheckpointReset({
                              layerKey: model.layerColumn.key,
                              layerLabel: model.layerColumn.label,
                              domainKey: row.key,
                              domainLabel: row.label
                            })
                          }
                        >
                          <RotateCcw className="h-4 w-4" />
                          {model.isResettingThisCheckpointCell
                            ? 'Resetting checkpoints...'
                            : model.supportsCheckpointReset
                              ? 'Reset checkpoints'
                              : 'Checkpoint reset unavailable'}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={
                            model.isCellBusy ||
                            isResettingCheckpoints ||
                            isResettingLists ||
                            isClearingJobLock ||
                            isRefreshingPanelCounts ||
                            isResettingAllLists
                          }
                          onSelect={() =>
                            handlers.requestListReset({
                              layerKey: model.layerColumn.key,
                              layerLabel: model.layerColumn.label,
                              domainKey: row.key,
                              domainLabel: row.label
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                          {model.isResettingThisCell ? 'Resetting lists...' : 'Reset lists'}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          disabled={
                            isPurging ||
                            model.isCellBusy ||
                            isResettingCheckpoints ||
                            isResettingLists ||
                            isResettingAllLists ||
                            isClearingJobLock ||
                            isRefreshingPanelCounts
                          }
                          onSelect={() =>
                            handlers.requestPurge({
                              layerKey: model.layerColumn.key,
                              layerLabel: model.layerColumn.label,
                              domainKey: row.key,
                              domainLabel: row.label
                            })
                          }
                        >
                          <Trash2
                            className={`h-4 w-4 ${
                              model.isPurgingThisTarget
                                ? 'animate-spin text-[color:var(--status-danger)]'
                                : ''
                            }`}
                          />
                          {model.isPurgingThisTarget ? 'Purging data...' : 'Purge data'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ) : null}
            </div>
          </TableCell>
        );
      })}
    </TableRow>
  );
}
