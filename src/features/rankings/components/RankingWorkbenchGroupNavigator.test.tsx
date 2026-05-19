import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EditableRankingGroup } from '@/features/rankings/hooks/useRankingDraftEditor';
import { RankingWorkbenchGroupNavigator } from './RankingWorkbenchGroupNavigator';

const groups: EditableRankingGroup[] = [
  {
    __clientId: 'group-1',
    name: 'quality',
    weight: 1,
    transforms: [],
    factors: [
      {
        __clientId: 'factor-1',
        name: 'gross-margin',
        table: 'market_data',
        column: 'gross_margin',
        weight: 1,
        direction: 'desc',
        missingValuePolicy: 'exclude',
        transforms: []
      }
    ]
  },
  {
    __clientId: 'group-2',
    name: 'momentum',
    weight: 2,
    transforms: [],
    factors: [
      {
        __clientId: 'factor-2',
        name: 'return-20d',
        table: 'market_data',
        column: 'return_20d',
        weight: 1,
        direction: 'desc',
        missingValuePolicy: 'exclude',
        transforms: []
      }
    ]
  }
];

describe('RankingWorkbenchGroupNavigator', () => {
  it('routes selection and group actions through the active group id', async () => {
    const user = userEvent.setup();
    const onSelectGroup = vi.fn();
    const onAddGroup = vi.fn();
    const onDuplicateGroup = vi.fn();
    const onMoveGroup = vi.fn();
    const onRemoveGroup = vi.fn();

    render(
      <RankingWorkbenchGroupNavigator
        groups={groups}
        activeGroupId="group-1"
        onSelectGroup={onSelectGroup}
        onAddGroup={onAddGroup}
        onDuplicateGroup={onDuplicateGroup}
        onMoveGroup={onMoveGroup}
        onRemoveGroup={onRemoveGroup}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Add Group' }));
    await user.click(screen.getAllByRole('button', { name: /momentum/i })[0]);
    await user.click(screen.getByRole('button', { name: /Move group momentum up/i }));
    await user.click(screen.getAllByRole('button', { name: 'Duplicate' })[1]);
    await user.click(screen.getAllByRole('button', { name: 'Remove' })[1]);

    expect(onAddGroup).toHaveBeenCalledTimes(1);
    expect(onSelectGroup).toHaveBeenCalledWith('group-2');
    expect(onMoveGroup).toHaveBeenCalledWith('group-2', 'up');
    expect(onDuplicateGroup).toHaveBeenCalledWith('group-2');
    expect(onRemoveGroup).toHaveBeenCalledWith('group-2');
  });
});
