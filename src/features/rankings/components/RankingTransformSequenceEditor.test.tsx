import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { EditableRankingTransform } from '@/features/rankings/hooks/useRankingDraftEditor';
import { RankingTransformSequenceEditor } from './RankingTransformSequenceEditor';

function Harness() {
  const [transforms, setTransforms] = useState<EditableRankingTransform[]>([
    {
      __clientId: 'transform-1',
      type: 'clip',
      params: {
        lower: 1,
        upper: 10
      }
    }
  ]);

  return (
    <RankingTransformSequenceEditor
      title="Factor Transforms"
      description="Apply factor-level transforms before group aggregation."
      transforms={transforms}
      onChange={setTransforms}
    />
  );
}

describe('RankingTransformSequenceEditor', () => {
  it('retains focus while editing transform parameters with stable client ids', async () => {
    const user = userEvent.setup();

    render(<Harness />);

    const lowerBoundInput = screen.getByRole('textbox', { name: 'Lower Bound' });

    await user.click(lowerBoundInput);
    expect(lowerBoundInput).toHaveFocus();

    await user.clear(lowerBoundInput);
    await user.type(lowerBoundInput, '3');

    expect(lowerBoundInput).toHaveFocus();
    expect(lowerBoundInput).toHaveValue('3');
  });
});
