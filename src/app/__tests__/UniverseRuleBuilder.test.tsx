import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';

import { UniverseRuleBuilder } from '@/features/universes/components/UniverseRuleBuilder';
import { buildEmptyUniverse } from '@/features/universes/lib/universeUtils';
import { universeApi } from '@/services/universeApi';
import { renderWithProviders } from '@/test/utils';
import type { UniverseDefinition } from '@/types/strategy';

vi.mock('@/services/universeApi', () => ({
  universeApi: {
    getUniverseCatalog: vi.fn(),
    previewUniverse: vi.fn()
  }
}));

function BuilderHarness() {
  const [value, setValue] = useState<UniverseDefinition>(buildEmptyUniverse());

  return (
    <>
      <UniverseRuleBuilder value={value} onChange={setValue} />
      <pre data-testid="universe-json">{JSON.stringify(value)}</pre>
    </>
  );
}

describe('UniverseRuleBuilder', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(universeApi.getUniverseCatalog).mockResolvedValue({
      source: 'postgres_gold',
      fields: [
        {
          id: 'market.close',
          label: 'Market Close',
          valueKind: 'number',
          operators: ['eq', 'gt']
        },
        {
          id: 'quality.piotroski_f_score',
          label: 'Piotroski F-Score',
          valueKind: 'number',
          operators: ['gte', 'lte']
        }
      ]
    });

    vi.mocked(universeApi.previewUniverse).mockResolvedValue({
      source: 'postgres_gold',
      symbolCount: 2,
      sampleSymbols: ['AAPL', 'MSFT'],
      fieldsUsed: ['quality.piotroski_f_score'],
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

  it('supports nested groups, resets dependent selections on field change, and previews the current universe', async () => {
    renderWithProviders(<BuilderHarness />);

    await waitFor(() => {
      expect(screen.getByLabelText(/field/i, { selector: 'select' })).toHaveValue('market.close');
    });

    fireEvent.click(screen.getByRole('button', { name: /add group to universe group root/i }));

    await waitFor(() => {
      expect(screen.getByText(/nested group/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getAllByLabelText(/field/i, { selector: 'select' })[0], {
      target: { value: 'quality.piotroski_f_score' }
    });

    await waitFor(() => {
      expect(screen.getAllByLabelText(/operator/i, { selector: 'select' })[0]).toHaveValue('gte');
    });

    fireEvent.change(screen.getAllByLabelText(/value/i, { selector: 'input' })[0], {
      target: { value: '7' }
    });

    fireEvent.click(screen.getByRole('button', { name: /^preview universe$/i }));

    await waitFor(() => {
      expect(universeApi.previewUniverse).toHaveBeenCalledWith({
        universe: expect.objectContaining({
          source: 'postgres_gold',
          root: expect.objectContaining({
            clauses: expect.arrayContaining([
              expect.objectContaining({
                kind: 'condition',
                field: 'quality.piotroski_f_score',
                operator: 'gte',
                value: 7
              })
            ])
          })
        }),
        sampleLimit: 12
      });
    });

    expect(await screen.findByText(/matches 2/i)).toBeInTheDocument();
    expect(screen.getByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByText('Microsoft Corp.')).toBeInTheDocument();
    expect(screen.getByTestId('universe-json').textContent).toContain(
      '"field":"quality.piotroski_f_score"'
    );
  });

  it('keeps the last preview visible and marks it stale after the draft changes', async () => {
    renderWithProviders(<BuilderHarness />);

    await waitFor(() => {
      expect(screen.getByLabelText(/field/i, { selector: 'select' })).toHaveValue('market.close');
    });

    fireEvent.click(screen.getByRole('button', { name: /^preview universe$/i }));

    expect(await screen.findByText('Apple Inc.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/value/i, { selector: 'input' }), {
      target: { value: '25' }
    });

    expect(screen.getByText('STALE PREVIEW')).toBeInTheDocument();
    expect(screen.getByText('Apple Inc.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh preview/i })).toBeInTheDocument();
  });
});
