import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';

import { Input } from '@/app/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/app/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/app/components/ui/toggle-group';
import { cn } from '@/app/components/ui/utils';
import {
  OPERATIONAL_JOB_CATEGORIES,
  OPERATIONAL_JOB_CATEGORY_LABELS,
  type OperationalJobCategory
} from '@/features/system-status/lib/operationalJobs';

export type JobsBoardStatusFilter = 'all' | 'running' | 'failed' | 'idle';
export type JobsBoardCategoryFilter = 'all' | OperationalJobCategory;

export interface JobsBoardFilterState {
  search: string;
  category: JobsBoardCategoryFilter;
  status: JobsBoardStatusFilter;
}

export interface JobsBoardControlsProps {
  search: string;
  category: JobsBoardCategoryFilter;
  status: JobsBoardStatusFilter;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: JobsBoardCategoryFilter) => void;
  onStatusChange: (value: JobsBoardStatusFilter) => void;
  className?: string;
}

const STATUS_OPTIONS: { value: JobsBoardStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
  { value: 'idle', label: 'Idle' }
];

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Consolidated filter bar for the Jobs Board.
 *
 * The component is controlled — the parent owns the filter state shape
 * `{ search, category, status }`. The search input is debounced (~250ms)
 * locally so callers see a single change per quiescent typing burst without
 * dragging in an extra utility library.
 */
export function JobsBoardControls({
  search,
  category,
  status,
  onSearchChange,
  onCategoryChange,
  onStatusChange,
  className
}: JobsBoardControlsProps) {
  const [internalSearch, setInternalSearch] = useState(search);

  // Keep the local input value in sync when the parent resets/overrides it.
  useEffect(() => {
    setInternalSearch(search);
  }, [search]);

  useEffect(() => {
    if (internalSearch === search) {
      return;
    }
    const timer = setTimeout(() => {
      onSearchChange(internalSearch);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [internalSearch, search, onSearchChange]);

  return (
    <div
      data-testid="jobs-board-controls"
      className={cn(
        'mt-4 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3',
        className
      )}
    >
      <div className="relative w-full md:max-w-xs">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Job search"
          data-testid="jobs-board-search"
          placeholder="Search jobs"
          value={internalSearch}
          onChange={(event) => setInternalSearch(event.target.value)}
          className="pl-7"
        />
      </div>

      <Select
        value={category}
        onValueChange={(next) => onCategoryChange(next as JobsBoardCategoryFilter)}
      >
        <SelectTrigger
          aria-label="Job category"
          data-testid="jobs-board-category"
          className="w-full md:w-[12rem]"
        >
          <SelectValue placeholder="Category" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {OPERATIONAL_JOB_CATEGORIES.map((value) => (
            <SelectItem key={value} value={value}>
              {OPERATIONAL_JOB_CATEGORY_LABELS[value]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <ToggleGroup
        type="single"
        aria-label="Job status"
        data-testid="jobs-board-status"
        value={status}
        onValueChange={(next) => {
          if (!next) return;
          onStatusChange(next as JobsBoardStatusFilter);
        }}
        variant="outline"
        className="w-full md:w-auto"
      >
        {STATUS_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={`Filter by ${option.label}`}
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
