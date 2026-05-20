import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DataTable } from '@/app/components/common/DataTable';

describe('DataTable', () => {
  it('preserves cell casing and exposes explicit row actions without button-role rows', () => {
    const onRowClick = vi.fn();

    const { container } = render(
      <DataTable
        data={[
          { ticker: 'AaBb', status: 'Ready' },
          { ticker: 'XyZ', status: 'Pending' }
        ]}
        columns={[
          { header: 'Ticker', accessorKey: 'ticker' },
          { header: 'Status', accessorKey: 'status' }
        ]}
        onRowClick={onRowClick}
        getRowAriaLabel={(row) => `Open ${row.ticker as string}`}
      />
    );

    expect(screen.getByText('AaBb')).toBeInTheDocument();

    const openButton = screen.getByRole('button', { name: 'Open AaBb' });

    expect(container.querySelector('tr[role="button"]')).toBeNull();

    fireEvent.click(openButton);

    expect(onRowClick).toHaveBeenNthCalledWith(1, { ticker: 'AaBb', status: 'Ready' });
  });
});
