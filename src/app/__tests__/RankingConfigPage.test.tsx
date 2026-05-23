import { render, screen, waitFor, within } from '@testing-library/react';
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

async function selectOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: string
) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

async function waitForWorkbench() {
  expect(await screen.findByRole('heading', { name: 'Ranking Workbench' })).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByRole('textbox', { name: 'Schema Name' })).toHaveValue('quality-momentum');
  });
}

async function openUtilities(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: 'Utilities' })[0]);
}

describe('RankingConfigPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1024
    });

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

  it('renders the ranking workbench information architecture', async () => {
    renderPage();

    await waitForWorkbench();

    expect(screen.queryByText('Active Workspace')).not.toBeInTheDocument();
    expect(screen.getByText('Saved ranking schemas')).toBeInTheDocument();
    const rankingLibrary = screen.getByRole('table', { name: /^ranking schema library$/i });
    expect(within(rankingLibrary).getByRole('columnheader', { name: 'Schema' })).toBeInTheDocument();
    expect(
      within(rankingLibrary).queryByRole('columnheader', { name: 'Status / Use' })
    ).not.toBeInTheDocument();
    expect(
      within(rankingLibrary).getByRole('columnheader', { name: 'Live Regime' })
    ).toBeInTheDocument();
    expect(
      within(rankingLibrary).queryByRole('columnheader', { name: 'Action' })
    ).not.toBeInTheDocument();
    expect(rankingLibrary.closest('[data-configuration-library-viewport="table"]')).toHaveAttribute(
      'data-visible-rows',
      '4'
    );
    expect(rankingLibrary.querySelector('tr[data-state="selected"]')).toBeInTheDocument();
    expect(screen.getByText('Workbench Navigation')).toBeInTheDocument();
    expect(screen.queryByText('Build Sections')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Build' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Review' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Promote' })).toBeInTheDocument();
    expect(screen.getByText(/Preview \+ Actions:/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Utilities' }).length).toBeGreaterThan(0);
  });

  it('shows live blocked-regime status in the schema library', async () => {
    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z',
        legacyRegimeGate: {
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

    const schemaRow = await screen.findByRole('row', { name: /quality-momentum/i });

    expect(within(schemaRow).getByText('Inactive now')).toBeInTheDocument();
    expect(within(schemaRow).getByText('Liquidity Stress')).toBeInTheDocument();
  });

  it('shows status unavailable when the current regime snapshot is unavailable', async () => {
    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z',
        legacyRegimeGate: {
          blockedRegimes: ['liquidity_stress']
        }
      }
    ]);

    renderPage({
      regimeSnapshotState: 'unavailable'
    });

    const schemaRow = await screen.findByRole('row', { name: /quality-momentum/i });

    expect(within(schemaRow).getByText('Status unavailable')).toBeInTheDocument();
  });

  it('keeps schemas with no blocked regimes active when the current regime snapshot is unavailable', async () => {
    (rankingApi.listRankingSchemas as Mock).mockResolvedValue([
      {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        updated_at: '2026-03-08T00:00:00Z',
        legacyRegimeGate: {
          blockedRegimes: []
        }
      }
    ]);

    renderPage({
      regimeSnapshotState: 'unavailable'
    });

    const schemaRow = await screen.findByRole('row', { name: /quality-momentum/i });

    expect(within(schemaRow).getByText('Active now')).toBeInTheDocument();
    expect(within(schemaRow).getByText('No blocked regimes')).toBeInTheDocument();
    expect(within(schemaRow).queryByText('Status unavailable')).not.toBeInTheDocument();
  });

  it('previews the current draft from the workbench console', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();

    await selectOption(user, /Preview Strategy/i, 'mom-spy-res');
    await user.click(screen.getAllByRole('button', { name: 'Group Workspace' })[0]);
    await user.clear(screen.getByRole('spinbutton', { name: /^Group Weight$/i }));
    await user.type(screen.getByRole('spinbutton', { name: /^Group Weight$/i }), '2');
    await user.click(screen.getByRole('button', { name: /Preview Current Draft/i }));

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
    expect(screen.getByText('mom-spy-res on 2026-03-08')).toBeInTheDocument();
  });

  it('shows legacy ranking regime gates as read-only and omits them from saves', async () => {
    const user = userEvent.setup();

    (rankingApi.getRankingSchemaDetail as Mock).mockResolvedValueOnce({
      rankingSchema: {
        name: 'quality-momentum',
        description: 'Composite ranking',
        version: 2,
        legacyRegimeGate: {
          blockedRegimes: ['high_volatility']
        }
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
    });

    renderPage();
    await waitForWorkbench();

    expect(screen.getByText('Legacy Regime Gate')).toBeInTheDocument();
    expect(screen.getByText('High Volatility')).toBeInTheDocument();
    expect(screen.getByText('Read-only')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^save ranking schema$/i }));

    await waitFor(() => {
      expect(rankingApi.saveRankingSchema).toHaveBeenCalledWith(
        expect.objectContaining({
          legacyRegimeGate: {
            blockedRegimes: ['high_volatility']
          },
          config: expect.not.objectContaining({
            regimeGate: expect.anything()
          })
        })
      );
    });
  });

  it('generates an unsaved draft and applies it to the builder without saving', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();
    await openUtilities(user);
    await user.click(screen.getByRole('tab', { name: /Generate/i }));

    await user.type(
      screen.getByRole('textbox', { name: /^Ranking intent$/i }),
      'Rank large caps by quality and 20 day momentum.'
    );
    await user.type(screen.getByLabelText('Name hint'), 'generated-quality-momentum');
    await user.clear(screen.getByLabelText('Preview as of date'));
    await user.type(screen.getByLabelText('Preview as of date'), '2026-03-08');
    await user.clear(screen.getByLabelText('Preview sample limit'));
    await user.type(screen.getByLabelText('Preview sample limit'), '15');
    await user.click(screen.getByRole('button', { name: /Generate Draft/i }));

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

    expect(screen.getByText('Mapped momentum to return_20d.')).toBeInTheDocument();
    expect(screen.getByText('Quality signal was not mapped.')).toBeInTheDocument();
    expect(screen.getAllByText('20 day return').length).toBeGreaterThan(0);
    expect(screen.getByText('quality')).toBeInTheDocument();
    expect(screen.getAllByText('AAPL').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: /^schema name$/i })).toHaveValue(
        'generated-quality-momentum'
      );
    });
    expect(screen.getByDisplayValue('Generated quality momentum')).toBeInTheDocument();
    expect((await screen.findAllByText('Unsaved draft')).length).toBeGreaterThan(0);
    expect(rankingApi.saveRankingSchema).not.toHaveBeenCalled();
    expect(rankingApi.materializeRankings).not.toHaveBeenCalled();
  });

  it('confirms before replacing unsaved edits with a generated draft', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();

    await user.clear(screen.getByRole('textbox', { name: /^Description$/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^Description$/i }),
      'Changed but not saved'
    );
    await openUtilities(user);
    await user.click(screen.getByRole('tab', { name: /Generate/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^Ranking intent$/i }),
      'Replace this draft with a generated ranking.'
    );
    await user.click(screen.getByRole('button', { name: /Generate Draft/i }));

    expect(
      await screen.findByRole('heading', { name: /discard ranking changes/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Keep Editing/i }));
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(rankingApi.generateDraft).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /^Description$/i })).toHaveValue(
      'Changed but not saved'
    );
  });

  it('confirms before switching schemas with unsaved changes', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();

    await user.clear(screen.getByRole('textbox', { name: 'Description' }));
    await user.type(screen.getByRole('textbox', { name: 'Description' }), 'Changed but not saved');
    await user.click(await screen.findByRole('row', { name: /value-momentum/i }));

    expect(
      await screen.findByRole('heading', { name: /Discard Ranking Changes/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Keep Editing/i }));

    expect(rankingApi.getRankingSchemaDetail).not.toHaveBeenCalledWith('value-momentum');
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
      'Changed but not saved'
    );
  });

  it('loads a historical revision and branches it into a new draft', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();

    await openUtilities(user);
    await user.clear(screen.getByRole('spinbutton', { name: /Revision to inspect/i }));
    await user.type(screen.getByRole('spinbutton', { name: /Revision to inspect/i }), '1');
    await user.click(screen.getByRole('button', { name: /Load Revision/i }));

    await waitFor(() => {
      expect(rankingApi.getRankingSchemaRevision).toHaveBeenCalledWith('quality-momentum', 1);
    });

    expect(await screen.findByText(/Historical revision loaded read-only/i)).toBeInTheDocument();
    expect(screen.getByText('Revision view')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Branch Revision Into Draft/i }));
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      expect(screen.queryByText(/Historical revision loaded read-only/i)).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('Unsaved draft').length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
      'Composite ranking v1'
    );
  });

  it('blocks promotion when the selected strategy is attached to a different schema', async () => {
    const user = userEvent.setup();

    renderPage();
    await waitForWorkbench();

    await selectOption(user, /Preview Strategy/i, 'mom-spy-res');

    expect(
      (await screen.findAllByText(/The selected strategy is attached to defensive-value/i)).length
    ).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Materialize Attached Schema/i })).toBeDisabled();
  });

  it('materializes when the selected strategy is attached to the active saved schema', async () => {
    const user = userEvent.setup();

    (strategyApi.getStrategyDetail as Mock).mockResolvedValueOnce({
      name: 'mom-spy-res',
      type: 'configured',
      description: 'desc',
      updated_at: '2026-03-08',
      config: {
        rankingSchemaName: 'quality-momentum',
        rankingSchemaVersion: 2,
        componentRefs: {
          ranking: {
            name: 'quality-momentum',
            version: 2
          }
        }
      }
    });

    renderPage();
    await waitForWorkbench();

    await selectOption(user, /Preview Strategy/i, 'mom-spy-res');
    await user.clear(screen.getByLabelText('Materialize start date'));
    await user.type(screen.getByLabelText('Materialize start date'), '2026-03-01');
    await user.clear(screen.getByLabelText('Materialize end date'));
    await user.type(screen.getByLabelText('Materialize end date'), '2026-03-08');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Materialize Attached Schema/i })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: /Materialize Attached Schema/i }));

    await waitFor(() => {
      expect(rankingApi.materializeRankings).toHaveBeenCalledWith({
        strategyName: 'mom-spy-res',
        startDate: '2026-03-01',
        endDate: '2026-03-08'
      });
    });

    const materializeRegion = await screen.findByRole('region', { name: /Materialize result/i });
    expect(materializeRegion).toHaveTextContent('quality-momentum v2');
    expect(materializeRegion).toHaveTextContent('Run run-123 wrote 10 rows across 2 dates');
  });
});
