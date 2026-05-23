import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';

import { PageLoader } from '@/app/components/common/PageLoader';
import { StatePanel } from '@/app/components/common/StatePanel';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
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
  ConfigurationPanelCard,
  getConfigurationLibraryTableContainerProps
} from './ConfigurationWorkbench';

export interface ConfigurationLibraryTableColumn<TItem> {
  id: string;
  header: ReactNode;
  headerClassName?: string;
  cellClassName?: string;
  colClassName?: string;
  width?: string;
  render: (item: TItem, context: { selected: boolean }) => ReactNode;
}

interface ConfigurationLibraryTableProps<TItem> {
  title: ReactNode;
  description: ReactNode;
  items: TItem[];
  columns: ConfigurationLibraryTableColumn<TItem>[];
  getItemName: (item: TItem) => string;
  selectedName: string | null;
  isLoading: boolean;
  errorMessage?: string | null;
  emptyTitle: string;
  emptyMessage: string;
  onCreate: () => void;
  onSelect: (name: string) => void;
  createLabel?: string;
  createDisabled?: boolean;
  countLabel?: string;
  kicker?: ReactNode;
  className?: string;
  tableClassName?: string;
  tableAriaLabel?: string;
  controls?: ReactNode;
  summary?: ReactNode;
  footer?: ReactNode;
  actionHeader?: ReactNode;
  actionColumnClassName?: string;
  actionColumnWidth?: string;
  showActionColumn?: boolean;
  loadingLabel?: string;
  errorTitle?: string;
  loadLabel?: string;
  currentLabel?: string;
  getLoadAriaLabel?: (item: TItem) => string;
  getCurrentAriaLabel?: (item: TItem) => string;
}

export function ConfigurationLibraryTable<TItem>({
  title,
  description,
  items,
  columns,
  getItemName,
  selectedName,
  isLoading,
  errorMessage,
  emptyTitle,
  emptyMessage,
  onCreate,
  onSelect,
  createLabel = 'New',
  createDisabled = false,
  countLabel,
  kicker = 'Library',
  className,
  tableClassName,
  tableAriaLabel,
  controls,
  summary,
  footer,
  actionHeader = 'Action',
  actionColumnClassName,
  actionColumnWidth = '5.75rem',
  showActionColumn = true,
  loadingLabel,
  errorTitle,
  loadLabel = 'Load',
  currentLabel = 'Current',
  getLoadAriaLabel,
  getCurrentAriaLabel
}: ConfigurationLibraryTableProps<TItem>) {
  const stateViewportProps = getConfigurationLibraryTableContainerProps();

  return (
    <ConfigurationPanelCard
      className={className}
      title={title}
      kicker={kicker}
      description={description}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Badge variant="secondary">{countLabel || `${items.length} total`}</Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCreate}
            disabled={createDisabled}
          >
            <Plus className="h-4 w-4" />
            {createLabel}
          </Button>
        </div>
      }
      contentClassName="space-y-3"
    >
      {controls}
      {summary}

      {isLoading ? (
        <div
          {...stateViewportProps}
          className={cn(stateViewportProps.className, 'flex min-h-[8rem] items-center')}
        >
          <PageLoader
            text={loadingLabel || `Loading ${String(title).toLowerCase()}...`}
            variant="panel"
            className="min-h-[8rem]"
          />
        </div>
      ) : errorMessage ? (
        <div {...stateViewportProps} className={cn(stateViewportProps.className, 'min-h-[8rem]')}>
          <StatePanel
            tone="error"
            title={errorTitle || `${String(title)} Unavailable`}
            message={errorMessage}
          />
        </div>
      ) : items.length === 0 ? (
        <div {...stateViewportProps} className={cn(stateViewportProps.className, 'min-h-[8rem]')}>
          <StatePanel tone="empty" title={emptyTitle} message={emptyMessage} />
        </div>
      ) : (
        <Table
          aria-label={tableAriaLabel || String(title)}
          className={cn('compact-table min-w-[62rem] table-fixed', tableClassName)}
          containerProps={getConfigurationLibraryTableContainerProps()}
        >
          <colgroup>
            {columns.map((column) => (
              <col
                key={column.id}
                className={column.colClassName}
                style={column.width ? { width: column.width } : undefined}
              />
            ))}
            {showActionColumn ? (
              <col className={actionColumnClassName} style={{ width: actionColumnWidth }} />
            ) : null}
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column.id} className={column.headerClassName}>
                  {column.header}
                </TableHead>
              ))}
              {showActionColumn ? (
                <TableHead className="text-right">{actionHeader}</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const name = getItemName(item);
              const selected = selectedName === name;
              const selectable = !selected;

              return (
                <TableRow
                  key={name}
                  data-state={selected ? 'selected' : undefined}
                  className={cn(selectable && 'cursor-pointer')}
                  tabIndex={selectable ? 0 : undefined}
                  onClick={() => {
                    if (selectable) {
                      onSelect(name);
                    }
                  }}
                  onKeyDown={(event) => {
                    if (!selectable || (event.key !== 'Enter' && event.key !== ' ')) {
                      return;
                    }
                    event.preventDefault();
                    onSelect(name);
                  }}
                >
                  {columns.map((column) => (
                    <TableCell key={column.id} className={column.cellClassName}>
                      {column.render(item, { selected })}
                    </TableCell>
                  ))}
                  {showActionColumn ? (
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant={selected ? 'secondary' : 'outline'}
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        disabled={selected}
                        aria-label={
                          selected
                            ? getCurrentAriaLabel?.(item) || `${currentLabel} ${name}`
                            : getLoadAriaLabel?.(item) || `${loadLabel} ${name}`
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          if (!selected) {
                            onSelect(name);
                          }
                        }}
                      >
                        {selected ? currentLabel : loadLabel}
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {footer}
    </ConfigurationPanelCard>
  );
}
