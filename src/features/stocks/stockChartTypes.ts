export type GoldDomain = 'market' | 'finance' | 'earnings' | 'price-target';

export type PanePlacement = 'same' | 'above' | 'below';

export type AxisPreference = 'primary' | 'secondary';

export interface ChartWindowRange {
  startIndex: number;
  endIndex: number;
}

export interface GoldSeriesPoint {
  date: string;
  value: number;
}

export interface ResolvedSeriesPoint {
  date: string;
  value: number | null;
}

export interface GoldSeriesConfig {
  id: string;
  domain: GoldDomain;
  column: string;
  label: string;
  color: string;
  pane: PanePlacement;
  axis: AxisPreference;
}

export interface ChartOverlaySeries extends GoldSeriesConfig {
  points: ResolvedSeriesPoint[];
}

export interface ChartHighlightRange {
  id: string;
  startDate: string;
  endDate: string;
  label: string;
  title?: string;
  color?: string;
}

export interface GoldDomainDiscovery {
  dateKey: string | null;
  numericColumns: string[];
}

export interface CachedGoldDomainData extends GoldDomainDiscovery {
  sampleRows: Record<string, unknown>[];
  fullRows: Record<string, unknown>[];
  discoveryStatus: 'idle' | 'loading' | 'ready' | 'error';
  fullStatus: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
}
