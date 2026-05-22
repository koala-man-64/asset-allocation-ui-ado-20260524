import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { QuiverGoldExplorerPage } from '@/features/quiver-gold/QuiverGoldExplorerPage';
import { PostgresService } from '@/services/PostgresService';
import { renderWithProviders } from '@/test/utils';

vi.mock('@/services/PostgresService', () => ({
  PostgresService: {
    listTables: vi.fn(),
    getTableMetadata: vi.fn(),
    queryTable: vi.fn()
  }
}));

const politicalMetadata = {
  schema_name: 'gold',
  table_name: 'quiver_political_trading_daily',
  primary_key: ['as_of_date', 'symbol'],
  can_edit: false,
  edit_reason: 'Read only',
  columns: [
    {
      name: 'as_of_date',
      data_type: 'DATE',
      nullable: false,
      primary_key: true,
      editable: false,
      edit_reason: 'Read only'
    },
    {
      name: 'symbol',
      data_type: 'TEXT',
      nullable: false,
      primary_key: true,
      editable: false,
      edit_reason: 'Read only'
    },
    {
      name: 'purchase_count_30d',
      data_type: 'INTEGER',
      nullable: true,
      primary_key: false,
      editable: false,
      edit_reason: 'Read only'
    },
    {
      name: 'net_amount_proxy_90d',
      data_type: 'NUMERIC',
      nullable: true,
      primary_key: false,
      editable: false,
      edit_reason: 'Read only'
    }
  ]
};

const patentsMetadata = {
  ...politicalMetadata,
  table_name: 'quiver_patents_daily',
  columns: [
    politicalMetadata.columns[0],
    politicalMetadata.columns[1],
    {
      name: 'patent_count_30d',
      data_type: 'INTEGER',
      nullable: true,
      primary_key: false,
      editable: false,
      edit_reason: 'Read only'
    }
  ]
};

describe('QuiverGoldExplorerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(PostgresService.listTables).mockResolvedValue([
      'market_data',
      'quiver_patents_daily',
      'quiver_political_trading_daily',
      'quiver_intraday_raw',
      'quiver_congress_holdings_daily'
    ]);
    vi.mocked(PostgresService.getTableMetadata).mockImplementation(async (_schema, table) => {
      if (table === 'quiver_patents_daily') {
        return patentsMetadata;
      }
      return politicalMetadata;
    });
    vi.mocked(PostgresService.queryTable).mockResolvedValue([
      {
        as_of_date: '2026-05-20',
        symbol: 'AAPL',
        purchase_count_30d: 2,
        net_amount_proxy_90d: 125000
      },
      {
        as_of_date: '2026-05-20',
        symbol: 'MSFT',
        purchase_count_30d: 1,
        net_amount_proxy_90d: 85000
      }
    ]);
  });

  it('discovers only Quiver gold daily tables and runs the default dataset query', async () => {
    renderWithProviders(<QuiverGoldExplorerPage />);

    await waitFor(() => {
      expect(PostgresService.listTables).toHaveBeenCalledWith('gold');
    });
    await waitFor(() => {
      expect(PostgresService.getTableMetadata).toHaveBeenCalledWith(
        'gold',
        'quiver_political_trading_daily'
      );
    });
    await waitFor(() => {
      expect(PostgresService.queryTable).toHaveBeenCalledWith({
        schema_name: 'gold',
        table_name: 'quiver_political_trading_daily',
        limit: 250,
        offset: 0,
        filters: []
      });
    });

    const datasetPanel = within(screen.getByTestId('quiver-dataset-panel'));
    expect(datasetPanel.getByRole('combobox', { name: /dataset/i })).toHaveValue(
      'quiver_political_trading_daily'
    );
    expect(datasetPanel.getAllByText('Political Trading').length).toBeGreaterThan(0);
    expect(datasetPanel.getAllByText('Patents').length).toBeGreaterThan(0);
    expect(datasetPanel.queryByText('market_data')).not.toBeInTheDocument();
    expect((await screen.findAllByText('AAPL')).length).toBeGreaterThan(0);
  });

  it('builds symbol, date, and numeric filters for server-side search', async () => {
    renderWithProviders(<QuiverGoldExplorerPage />);

    await waitFor(() => {
      expect(PostgresService.queryTable).toHaveBeenCalled();
    });
    vi.mocked(PostgresService.queryTable).mockClear();

    fireEvent.change(screen.getByLabelText(/symbol search/i), {
      target: { value: 'aa' }
    });
    fireEvent.change(screen.getByLabelText(/start as-of date/i), {
      target: { value: '2026-05-01' }
    });
    fireEvent.change(screen.getByLabelText(/end as-of date/i), {
      target: { value: '2026-05-20' }
    });
    fireEvent.change(screen.getByLabelText(/purchase_count_30d minimum/i), {
      target: { value: '1' }
    });
    fireEvent.change(screen.getByLabelText(/net_amount_proxy_90d maximum/i), {
      target: { value: '200000' }
    });
    fireEvent.click(screen.getByRole('button', { name: /run search/i }));

    await waitFor(() => {
      expect(PostgresService.queryTable).toHaveBeenCalledWith({
        schema_name: 'gold',
        table_name: 'quiver_political_trading_daily',
        limit: 250,
        offset: 0,
        filters: [
          { column_name: 'symbol', operator: 'contains', value: 'AA' },
          { column_name: 'as_of_date', operator: 'gte', value: '2026-05-01' },
          { column_name: 'as_of_date', operator: 'lte', value: '2026-05-20' },
          { column_name: 'purchase_count_30d', operator: 'gte', value: 1 },
          { column_name: 'net_amount_proxy_90d', operator: 'lte', value: 200000 }
        ]
      });
    });
  });

  it('opens a read-only row dossier with a stock detail link', async () => {
    renderWithProviders(<QuiverGoldExplorerPage />);

    await screen.findAllByText('AAPL');
    fireEvent.click(screen.getByRole('button', { name: /open msft/i }));

    const dossier = within(screen.getByTestId('quiver-row-dossier'));
    expect(dossier.getAllByText('MSFT').length).toBeGreaterThan(0);
    expect(dossier.getByText('85,000')).toBeInTheDocument();
    expect(dossier.getByRole('link', { name: /stock detail/i })).toHaveAttribute(
      'href',
      '/stock-detail/MSFT'
    );
    expect(screen.queryByRole('button', { name: /purge/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /edit/i })).not.toBeInTheDocument();
  });

  it('shows a no-table state without querying when no Quiver gold tables exist', async () => {
    vi.mocked(PostgresService.listTables).mockResolvedValue(['market_data']);

    renderWithProviders(<QuiverGoldExplorerPage />);

    expect(await screen.findByText(/no quiver gold tables found/i)).toBeInTheDocument();
    expect(PostgresService.getTableMetadata).not.toHaveBeenCalled();
    expect(PostgresService.queryTable).not.toHaveBeenCalled();
  });
});
