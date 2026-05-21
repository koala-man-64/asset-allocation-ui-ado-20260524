import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, Mock, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UniverseConfigPage } from '@/features/universes/UniverseConfigPage';
import { universeApi } from '@/services/universeApi';

vi.mock('@/services/universeApi', () => ({
  universeApi: {
    listUniverseConfigs: vi.fn(),
    getUniverseConfigDetail: vi.fn(),
    saveUniverseConfig: vi.fn(),
    deleteUniverseConfig: vi.fn(),
    generateUniverseConfigDraft: vi.fn(),
    getUniverseCatalog: vi.fn(),
    previewUniverse: vi.fn()
  }
}));

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false
      }
    }
  });

describe('UniverseConfigPage', () => {
  let queryClient: QueryClient;

  const mockUniverse = {
    source: 'postgres_gold' as const,
    root: {
      kind: 'group' as const,
      operator: 'and' as const,
      clauses: [
        {
          kind: 'condition' as const,
          field: 'market.close',
          operator: 'gt' as const,
          value: 10
        }
      ]
    }
  };

  beforeEach(() => {
    queryClient = createTestQueryClient();
    vi.clearAllMocks();

    (universeApi.listUniverseConfigs as Mock).mockResolvedValue([
      {
        name: 'large-cap-quality',
        description: 'Large cap cohort',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z'
      }
    ]);
    (universeApi.getUniverseConfigDetail as Mock).mockResolvedValue({
      name: 'large-cap-quality',
      description: 'Large cap cohort',
      version: 2,
      config: mockUniverse
    });
    (universeApi.saveUniverseConfig as Mock).mockResolvedValue({
      status: 'success',
      message: 'saved',
      version: 3
    });
    (universeApi.generateUniverseConfigDraft as Mock).mockResolvedValue({
      draft: {
        identity: {
          name: 'generated-liquid-quality',
          version: 1,
          status: 'draft',
          description: 'Generated liquid quality universe',
          intendedUse: 'research',
          thesis: 'Favor liquid symbols with positive medium-term returns.',
          whatToMonitor: []
        },
        config: {
          source: 'postgres_gold',
          root: {
            kind: 'group',
            operator: 'and',
            clauses: [
              {
                kind: 'condition',
                field: 'returns.return_126d',
                operator: 'gt',
                value: 0
              }
            ]
          }
        }
      },
      explanation: 'Generated a positive medium-term return screen.',
      assumptions: ['Used 126-day returns for medium-term momentum.'],
      warnings: ['Review liquidity thresholds before production use.'],
      fieldsUsed: ['returns.return_126d'],
      preview: {
        source: 'postgres_gold',
        symbolCount: 2,
        sampleSymbols: ['AAPL', 'MSFT'],
        fieldsUsed: ['returns.return_126d'],
        warnings: [],
        rows: [
          {
            symbol: 'AAPL',
            name: 'Apple Inc.',
            sector: 'Technology',
            industry: 'Consumer Electronics',
            country: 'US',
            close: 182.31,
            volume: 1300000
          },
          {
            symbol: 'MSFT',
            name: 'Microsoft Corp.',
            sector: 'Technology',
            industry: 'Software',
            country: 'US',
            close: 421.03,
            volume: 990000
          }
        ],
        rowCount: 2,
        previewLimit: 25,
        truncated: false,
        asOf: '2026-05-16'
      }
    });
    (universeApi.getUniverseCatalog as Mock).mockResolvedValue({
      source: 'postgres_gold',
      fields: [
        {
          id: 'market.close',
          label: 'Market Close',
          valueKind: 'number',
          operators: ['eq', 'gt']
        }
      ]
    });
    (universeApi.previewUniverse as Mock).mockResolvedValue({
      source: 'postgres_gold',
      symbolCount: 2,
      sampleSymbols: ['AAPL', 'MSFT'],
      fieldsUsed: ['market.close'],
      warnings: [],
      rows: [
        {
          symbol: 'AAPL',
          name: 'Apple Inc.',
          sector: 'Technology',
          industry: 'Consumer Electronics',
          country: 'US',
          close: 182.31,
          volume: 1300000
        },
        {
          symbol: 'MSFT',
          name: 'Microsoft Corp.',
          sector: 'Technology',
          industry: 'Software',
          country: 'US',
          close: 421.03,
          volume: 990000
        }
      ],
      rowCount: 2,
      previewLimit: 12,
      truncated: false,
      asOf: '2026-05-16'
    });
  });

  it('renders the universe configuration catalog and detail', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^universe library$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^universe editor$/i })).toBeInTheDocument();
    const universeLibrary = screen.getByRole('table', { name: /^universe library$/i });
    expect(
      universeLibrary.closest('[data-configuration-library-viewport="table"]')
    ).toHaveAttribute('data-visible-rows', '4');
    expect(universeLibrary.querySelector('tr[data-state="selected"]')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^current universe large-cap-quality$/i })
    ).toBeDisabled();
    expect(screen.getAllByText('large-cap-quality').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^archive universe$/i })).toBeInTheDocument();
  });

  it('shows help tooltips for universe configuration fields and rule builder controls', async () => {
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();

    const helpLabels = [
      'Universe Name',
      'Description',
      'Definition summary',
      'Plaintext description',
      'Field',
      'Operator',
      'Value',
      'Preview Universe'
    ];

    for (const label of helpLabels) {
      expect(screen.queryAllByRole('button', { name: `${label} help` }).length).toBeGreaterThan(0);
    }

    await user.hover(screen.getByRole('button', { name: 'Field help' }));
    expect(
      await screen.findAllByText(/Postgres gold catalog field used for symbol eligibility/i)
    ).not.toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /^preview universe$/i }));
    expect(await screen.findByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview as of help' })).toBeInTheDocument();
  });

  it('saves the current universe configuration draft', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('Large cap cohort'), {
      target: { value: 'Updated large cap cohort' }
    });
    fireEvent.click(screen.getByRole('button', { name: /^save universe$/i }));

    await waitFor(() => {
      expect(universeApi.saveUniverseConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'large-cap-quality',
          description: 'Updated large cap cohort',
          config: expect.objectContaining({
            source: 'postgres_gold'
          })
        })
      );
    });
  });

  it('generates an unsaved draft from plaintext and keeps persistence explicit', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/plaintext description/i, { selector: 'textarea' }), {
      target: { value: 'Liquid quality stocks with positive six month returns.' }
    });
    fireEvent.click(screen.getByRole('button', { name: /generate draft/i }));

    await waitFor(() => {
      expect(universeApi.generateUniverseConfigDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          plaintext: 'Liquid quality stocks with positive six month returns.',
          nameHint: 'large-cap-quality',
          descriptionHint: 'Large cap cohort',
          previewSampleLimit: 25
        })
      );
    });

    expect(await screen.findByText(/draft applied/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('generated-liquid-quality')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Generated liquid quality universe')).toBeInTheDocument();
    expect(screen.getAllByText('returns.return_126d').length).toBeGreaterThan(0);
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^archive$/i })).not.toBeInTheDocument();
    expect(universeApi.saveUniverseConfig).not.toHaveBeenCalled();
  });

  it('shows generation errors without clearing the prompt', async () => {
    (universeApi.generateUniverseConfigDraft as Mock).mockRejectedValueOnce(
      new Error('AI relay unavailable')
    );

    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/plaintext description/i, { selector: 'textarea' }), {
      target: { value: 'Build a universe from liquid active listings.' }
    });
    fireEvent.click(screen.getByRole('button', { name: /generate draft/i }));

    expect(await screen.findByText(/ai relay unavailable/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/plaintext description/i, { selector: 'textarea' })).toHaveValue(
      'Build a universe from liquid active listings.'
    );
  });

  it('runs previews through the universe api and renders company rows', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <UniverseConfigPage />
      </QueryClientProvider>
    );

    expect(await screen.findByDisplayValue('Large cap cohort')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^preview universe$/i }));

    await waitFor(() => {
      expect(universeApi.previewUniverse).toHaveBeenCalledWith(
        expect.objectContaining({
          universe: expect.objectContaining({
            source: 'postgres_gold'
          }),
          sampleLimit: 12
        })
      );
    });

    expect(await screen.findByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByText('Microsoft Corp.')).toBeInTheDocument();
    expect(screen.getByText(/rows shown 2/i)).toBeInTheDocument();
  });
});
