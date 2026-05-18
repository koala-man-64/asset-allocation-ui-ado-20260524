import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, Mock, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { RankingConfigPage } from '@/features/rankings/RankingConfigPage';
import { rankingApi } from '@/services/rankingApi';
import { strategyApi } from '@/services/strategyApi';
import { universeApi } from '@/services/universeApi';

vi.mock('@/services/rankingApi', () => ({
  rankingApi: {
    listRankingSchemas: vi.fn(),
    getRankingSchemaDetail: vi.fn(),
    getRankingSchemaRevision: vi.fn(),
    getRankingCatalog: vi.fn(),
    generateDraft: vi.fn(),
    saveRankingSchema: vi.fn(),
    deleteRankingSchema: vi.fn(),
    previewRanking: vi.fn(),
    materializeRankings: vi.fn()
  }
}));

vi.mock('@/services/strategyApi', () => ({
  strategyApi: {
    listStrategies: vi.fn(),
    getStrategyDetail: vi.fn()
  }
}));

vi.mock('@/services/universeApi', () => ({
  universeApi: {
    listUniverseConfigs: vi.fn()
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

function renderPage(props: ComponentProps<typeof RankingConfigPage> = {}) {
  const queryClient = createTestQueryClient();

  render(
    <QueryClientProvider client={queryClient}>
      <RankingConfigPage {...props} />
    </QueryClientProvider>
  );
}

describe('RankingConfigPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z'
      },
      {
        name: 'value-momentum',
        description: 'Value tilted ranking',
        version: 1,
        updated_at: '2026-03-10T00:00:00Z'
      }
    ]);

    (rankingApi.getRankingSchemaDetail as Mock).mockImplementation(async (name: string) => {
      if (name === 'value-momentum') {
        return {
          rankingSchema: {
            name: 'value-momentum',
            description: 'Value tilted ranking',
            version: 1
          },
          activeRevision: {
            name: 'value-momentum',
            description: 'Value tilted ranking',
            version: 1,
            config: {
              universeConfigName: 'large-cap-quality',
              groups: [
                {
                  name: 'value',
                  weight: 1,
                  transforms: [],
                  factors: [
                    {
                      name: 'f2',
                      table: 'market_data',
                      column: 'value_score',
                      weight: 1.5,
                      direction: 'desc',
                      missingValuePolicy: 'exclude',
                      transforms: []
                    }
                  ]
                }
              ],
              overallTransforms: []
            }
          },
          revisions: []
        };
      }

      return {
        rankingSchema: {
          name: 'quality-momentum',
          description: 'Composite ranking',
          version: 2
        },
        activeRevision: {
          name: 'quality-momentum',
          description: 'Composite ranking',
          version: 2,
          config: {
            universeConfigName: 'large-cap-quality',
            groups: [
              {
                name: 'quality',
                weight: 1,
                transforms: [],
                factors: [
                  {
                    name: 'f1',
                    table: 'market_data',
                    column: 'return_20d',
                    weight: 1,
                    direction: 'desc',
                    missingValuePolicy: 'exclude',
                    transforms: []
                  }
                ]
              }
            ],
            overallTransforms: []
          }
        },
        revisions: []
      };
    });

    (rankingApi.getRankingSchemaRevision as Mock).mockImplementation(
      async (name: string, version: number) => ({
        name,
        description: version === 1 ? 'Composite ranking v1' : 'Composite ranking',
        version,
        config: {
          universeConfigName: 'large-cap-quality',
          groups: [
            {
              name: 'quality',
              weight: 1,
              transforms: [],
              factors: [
                {
                  name: version === 1 ? 'legacy-return' : 'f1',
                  table: 'market_data',
                  column: 'return_20d',
                  weight: 1,
                  direction: 'desc',
                  missingValuePolicy: 'exclude',
                  transforms: []
                }
              ]
            }
          ],
          overallTransforms: []
        }
      })
    );

    (rankingApi.getRankingCatalog as Mock).mockResolvedValue({
      source: 'postgres_gold',
      tables: [
        {
          name: 'market_data',
          asOfColumn: 'date',
          columns: [
            { name: 'return_20d', dataType: 'double precision', valueKind: 'number' },
            { name: 'value_score', dataType: 'double precision', valueKind: 'number' }
          ]
        }
      ]
    });

    (rankingApi.previewRanking as Mock).mockResolvedValue({
      strategyName: 'mom-spy-res',
      asOfDate: '2026-03-08',
      rowCount: 2,
      rows: [
        { symbol: 'AAPL', rank: 1, score: 0.9 },
        { symbol: 'MSFT', rank: 2, score: 0.8 }
      ],
      warnings: []
    });

    (rankingApi.generateDraft as Mock).mockResolvedValue({
      draft: {
        identity: {
          name: 'generated-quality-momentum',
          description: 'Generated quality momentum',
          version: 1,
          status: 'draft',
          intendedUse: 'research',
          thesis: 'Quality plus momentum composite',
          whatToMonitor: []
        },
        config: {
          universeConfigName: 'large-cap-quality',
          groups: [
            {
              name: 'momentum',
              weight: 1,
              transforms: [],
              factors: [
                {
                  name: 'twenty-day-return',
                  table: 'market_data',
                  column: 'return_20d',
                  weight: 1,
                  direction: 'desc',
                  missingValuePolicy: 'exclude',
                  transforms: []
                }
              ]
            }
          ],
          overallTransforms: []
        }
      },
      explanation: 'Mapped momentum to return_20d.',
      assumptions: ['Used the current ranking universe.'],
      warnings: ['Quality signal was not mapped.'],
      fieldsUsed: [
        {
          table: 'market_data',
          column: 'return_20d',
          label: '20 day return',
          valueKind: 'number'
        }
      ],
      unmappedSignals: ['quality'],
      preview: {
        strategyName: 'mom-spy-res',
        asOfDate: '2026-03-08',
        rowCount: 2,
        rows: [
          { symbol: 'AAPL', rank: 1, score: 0.91 },
          { symbol: 'MSFT', rank: 2, score: 0.87 }
        ],
        warnings: []
      }
    });

    (rankingApi.saveRankingSchema as Mock).mockResolvedValue({
      status: 'success',
      message: 'saved',
      version: 3
    });

    (rankingApi.materializeRankings as Mock).mockResolvedValue({
      runId: 'run-123',
      strategyName: 'mom-spy-res',
      rankingSchemaName: 'quality-momentum',
      rankingSchemaVersion: 2,
      outputTableName: 'rankings_quality_momentum',
      startDate: '2026-03-01',
      endDate: '2026-03-08',
      rowCount: 10,
      dateCount: 2
    });

    (strategyApi.listStrategies as Mock).mockResolvedValue([
      { name: 'mom-spy-res', type: 'configured', description: 'desc', updated_at: '2026-03-08' }
    ]);

    (strategyApi.getStrategyDetail as Mock).mockResolvedValue({
      name: 'mom-spy-res',
      type: 'configured',
      description: 'desc',
      updated_at: '2026-03-08',
      config: {
        rankingSchemaName: 'defensive-value'
      }
    });

    (universeApi.listUniverseConfigs as Mock).mockResolvedValue([
      {
        name: 'large-cap-quality',
        description: 'desc',
        version: 1,
        updated_at: '2026-03-08T00:00:00Z'
      }
    ]);
  });

  it('renders the guided workbench layout', async () => {
    renderPage();

    expect(await screen.findByText('Schema foundation')).toBeInTheDocument();
    expect(screen.getByText('Saved ranking schemas')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /saved ranking schema/i })).toBeInTheDocument();
    expect(screen.getByText('Scoring stack')).toBeInTheDocument();
    expect(screen.getByText('Preview + Actions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show JSON Preview/i })).toBeInTheDocument();
  });

  it('shows live blocked-regime status in the schema library', async () => {
    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z',
        regimeGate: {
          blockedRegimes: ['liquidity_stress']
        }
      }
    ]);

    renderPage({
      regimeSnapshotState: 'available',
      currentRegimeSnapshot: {
        active_regimes: ['liquidity_stress']
      } as never
    });

    expect(await screen.findByText('Inactive now')).toBeInTheDocument();
    expect(screen.getAllByText('Liquidity Stress').length).toBeGreaterThan(0);
  });

  it('shows status unavailable when the current regime snapshot is unavailable', async () => {
    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z',
        regimeGate: {
          blockedRegimes: ['liquidity_stress']
        }
      }
    ]);

    renderPage({
      regimeSnapshotState: 'unavailable'
    });

    expect(await screen.findByText('Status unavailable')).toBeInTheDocument();
  });

  it('shows help tooltips across ranking schema fields, factor controls, and preview actions', async () => {
    const user = userEvent.setup();

    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    const helpLabels = [
      'Schema Name',
      'Ranking Universe Config',
      'Description',
      'Groups',
      'Factors',
      'Universe',
      'Current State',
      'Revision to inspect',
      'Group Name',
      'Group Weight',
      'Add Transform',
      'Factor Name',
      'Weight',
      'Gold Table',
      'Column',
      'Direction',
      'Missing Policy',
      'Ranking intent',
      'Name hint',
      'Preview strategy',
      'Preview as of date',
      'Preview sample limit',
      'Status',
      'Structure',
      'Strategy Attachment',
      'Preview Strategy',
      'As Of Date',
      'Materialize start date',
      'Materialize end date'
    ];

    for (const label of helpLabels) {
      expect(screen.getAllByRole('button', { name: `${label} help` }).length).toBeGreaterThan(0);
    }

    await user.hover(screen.getByRole('button', { name: 'Schema Name help' }));
    expect(
      await screen.findAllByText(/Stable identifier for this reusable ranking schema/i)
    ).not.toHaveLength(0);
  });

  it('previews the current draft schema', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('spinbutton', { name: /^group weight$/i }), {
      target: { value: '2' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Preview Current Draft/i }));

    await waitFor(() => {
      expect(rankingApi.previewRanking).toHaveBeenCalledWith(
        expect.objectContaining({
          strategyName: 'mom-spy-res',
          schema: expect.objectContaining({
            groups: [expect.objectContaining({ weight: 2 })]
          })
        })
      );
    });

    expect(await screen.findByText('AAPL')).toBeInTheDocument();
  });

  it('includes blocked regimes when saving the ranking schema draft', async () => {
    const user = userEvent.setup();

    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    await user.click(screen.getByText('High Volatility'));
    await user.click(screen.getByRole('button', { name: /^save ranking schema$/i }));

    await waitFor(() => {
      expect(rankingApi.saveRankingSchema).toHaveBeenCalledWith(
        expect.objectContaining({
          config: expect.objectContaining({
            regimeGate: {
              blockedRegimes: ['high_volatility']
            }
          })
        })
      );
    });
  });

  it('generates an unsaved draft and applies it to the builder without saving', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^ranking intent$/i }), {
      target: { value: 'Rank large caps by quality and 20 day momentum.' }
    });
    fireEvent.change(screen.getByLabelText('Name hint'), {
      target: { value: 'generated-quality-momentum' }
    });
    fireEvent.change(screen.getByLabelText('Preview as of date'), {
      target: { value: '2026-03-08' }
    });
    fireEvent.change(screen.getByLabelText('Preview sample limit'), {
      target: { value: '15' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Draft/i }));

    await waitFor(() => {
      expect(rankingApi.generateDraft).toHaveBeenCalledWith(
        expect.objectContaining({
          plaintext: 'Rank large caps by quality and 20 day momentum.',
          nameHint: 'generated-quality-momentum',
          universeConfigNameHint: 'large-cap-quality',
          intendedUse: 'research',
          previewStrategyName: 'mom-spy-res',
          previewAsOfDate: '2026-03-08',
          previewSampleLimit: 15
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /^schema name$/i })).toHaveValue(
        'generated-quality-momentum'
      );
    });
    expect(screen.getByDisplayValue('Generated quality momentum')).toBeInTheDocument();
    expect(screen.getByText('Mapped momentum to return_20d.')).toBeInTheDocument();
    expect(screen.getByText('Quality signal was not mapped.')).toBeInTheDocument();
    expect(screen.getAllByText('20 day return').length).toBeGreaterThan(0);
    expect(screen.getByText('quality')).toBeInTheDocument();
    expect((await screen.findAllByText('Unsaved draft')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('AAPL').length).toBeGreaterThan(0);
    expect(rankingApi.saveRankingSchema).not.toHaveBeenCalled();
    expect(rankingApi.materializeRankings).not.toHaveBeenCalled();
  });

  it('confirms before replacing unsaved edits with a generated draft', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^description$/i }), {
      target: { value: 'Changed but not saved' }
    });
    fireEvent.change(screen.getByRole('textbox', { name: /^ranking intent$/i }), {
      target: { value: 'Replace this draft with a generated ranking.' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Draft/i }));

    expect(
      await screen.findByRole('heading', { name: /discard ranking changes/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }));

    expect(rankingApi.generateDraft).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Changed but not saved')).toBeInTheDocument();
  });

  it('leaves the current builder state in place when draft generation fails', async () => {
    (rankingApi.generateDraft as Mock).mockRejectedValueOnce(new Error('relay unavailable'));

    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^ranking intent$/i }), {
      target: { value: 'Generate a ranking draft.' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Generate Draft/i }));

    await waitFor(() => {
      expect(rankingApi.generateDraft).toHaveBeenCalled();
    });

    expect(screen.getByDisplayValue('quality-momentum')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Composite ranking')).toBeInTheDocument();
    expect(screen.queryByText('Draft applied')).not.toBeInTheDocument();
  });

  it('confirms before switching away from unsaved changes', async () => {
    const user = userEvent.setup();

    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: /^description$/i }), {
      target: { value: 'Changed but not saved' }
    });

    await user.click(screen.getByRole('combobox', { name: /saved ranking schema/i }));
    await user.click(await screen.findByRole('option', { name: 'value-momentum v1' }));

    expect(
      await screen.findByRole('heading', { name: /discard ranking changes/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }));

    expect(rankingApi.getRankingSchemaDetail).not.toHaveBeenCalledWith('value-momentum');
    expect(screen.getByDisplayValue('Changed but not saved')).toBeInTheDocument();
  });

  it('updates group order and counts when duplicate, move, and remove are used', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    const groupOverviewCard = screen.getByText('Scoring stack').closest('[data-slot="card"]');
    const previewRailCard = screen.getByText('Preview + Actions').closest('[data-slot="card"]');
    expect(groupOverviewCard).not.toBeNull();
    expect(previewRailCard).not.toBeNull();

    fireEvent.click(
      within(groupOverviewCard as HTMLElement).getByRole('button', { name: /^Duplicate$/i })
    );

    expect(
      within(previewRailCard as HTMLElement).getByText('2 groups / 2 factors')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Move group quality down/i }));

    await waitFor(() => {
      const copyHeading = within(groupOverviewCard as HTMLElement).getByText('quality-copy');
      const originalHeading = within(groupOverviewCard as HTMLElement).getByText('quality');
      expect(
        copyHeading.compareDocumentPosition(originalHeading) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    const duplicateCard = within(groupOverviewCard as HTMLElement)
      .getByText('quality-copy')
      .closest('[data-ranking-group-row]');
    expect(duplicateCard).not.toBeNull();
    fireEvent.click(
      within(duplicateCard as HTMLElement).getByRole('button', { name: /^Remove$/i })
    );

    await waitFor(() => {
      expect(
        within(previewRailCard as HTMLElement).getByText('1 groups / 1 factors')
      ).toBeInTheDocument();
    });
  });

  it('loads a saved revision read-only and branches it into an editable draft', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Revision to inspect'), {
      target: { value: '1' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Revision/i }));

    await waitFor(() => {
      expect(rankingApi.getRankingSchemaRevision).toHaveBeenCalledWith('quality-momentum', 1);
    });

    expect(await screen.findByDisplayValue('Composite ranking v1')).toBeInTheDocument();
    expect(screen.getByText('Revision view')).toBeInTheDocument();
    expect(screen.getByText(/historical revision loaded read-only/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Branch Revision Into Draft/i }));

    expect((await screen.findAllByText('Unsaved draft')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/historical revision loaded read-only/i)).not.toBeInTheDocument();
  });

  it('blocks save and preview until ranking validation issues are cleared', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /New Draft/i }));
    const basicsCard = screen.getByText('Schema foundation').closest('[data-slot="card"]');
    expect(basicsCard).not.toBeNull();
    await waitFor(() => {
      expect(within(basicsCard as HTMLElement).getAllByText('Unset').length).toBeGreaterThan(0);
    });

    fireEvent.change(screen.getByRole('spinbutton', { name: /^group weight$/i }), {
      target: { value: '0' }
    });

    const activeGroupCard = screen.getByText('Factor Roster').closest('[data-slot="card"]');
    expect(activeGroupCard).not.toBeNull();
    const activeFactorTile = within(activeGroupCard as HTMLElement)
      .getAllByText('Composite-factor-1')[0]
      .closest('[data-ranking-factor-row]');
    expect(activeFactorTile).not.toBeNull();
    fireEvent.click(
      within(activeFactorTile as HTMLElement).getByRole('button', { name: /^Remove$/i })
    );

    const groupOverviewCard = screen.getByText('Scoring stack').closest('[data-slot="card"]');
    expect(groupOverviewCard).not.toBeNull();
    fireEvent.click(
      within(groupOverviewCard as HTMLElement).getByRole('button', { name: /^Duplicate$/i })
    );
    fireEvent.change(screen.getByLabelText('Group Name'), {
      target: { value: 'Composite' }
    });

    await waitFor(() => {
      expect(
        screen.getByText('Attach a ranking universe config before saving or previewing.')
      ).toBeInTheDocument();
      expect(screen.getByText(/Every group must include at least one factor/i)).toBeInTheDocument();
      expect(screen.getByText(/Group weights must be positive/i)).toBeInTheDocument();
      expect(
        screen.getByText('Group names must be unique. Duplicate groups: Composite.')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Save Ranking Schema/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Preview Current Draft/i })).toBeDisabled();
    });
  });

  it('validates duplicate factor names inside a group', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    const activeGroupCard = screen.getByText('Factor Roster').closest('[data-slot="card"]');
    expect(activeGroupCard).not.toBeNull();
    fireEvent.click(
      within(activeGroupCard as HTMLElement).getByRole('button', { name: /^Duplicate$/i })
    );

    fireEvent.change(screen.getByLabelText('Factor Name'), {
      target: { value: 'f1' }
    });

    expect(
      screen.getByText(/Factor names must be unique within quality\. Duplicates: f1/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save Ranking Schema/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Preview Current Draft/i })).toBeDisabled();
  });

  it('materializes with a bounded date window and shows run metadata', async () => {
    (strategyApi.getStrategyDetail as Mock).mockResolvedValueOnce({
      name: 'mom-spy-res',
      type: 'configured',
      description: 'desc',
      updated_at: '2026-03-08',
      config: {
        rankingSchemaName: 'quality-momentum'
      }
    });

    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Materialize start date'), {
      target: { value: '2026-03-01' }
    });
    fireEvent.change(screen.getByLabelText('Materialize end date'), {
      target: { value: '2026-03-08' }
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Materialize Attached Schema/i })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Materialize Attached Schema/i }));

    await waitFor(() => {
      expect(rankingApi.materializeRankings).toHaveBeenCalledWith({
        strategyName: 'mom-spy-res',
        startDate: '2026-03-01',
        endDate: '2026-03-08'
      });
    });

    const materializeResult = await screen.findByRole('region', { name: /materialize result/i });

    expect(within(materializeResult).getByText('quality-momentum v2')).toBeInTheDocument();
    expect(
      within(materializeResult).getByText(/Run run-123 wrote 10 rows across 2 dates/i)
    ).toBeInTheDocument();
    expect(within(materializeResult).getByText('2026-03-01 to 2026-03-08')).toBeInTheDocument();
  });

  it('blocks materialize when the selected strategy is attached to a different schema', async () => {
    renderPage();

    expect(await screen.findByDisplayValue('Composite ranking')).toBeInTheDocument();

    expect(
      await screen.findByText(
        'The selected strategy is attached to defensive-value, not quality-momentum.'
      )
    ).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Materialize Attached Schema/i })).toBeDisabled();
  });
});
