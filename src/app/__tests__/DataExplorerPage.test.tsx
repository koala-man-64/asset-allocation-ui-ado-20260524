import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils';

import { DataExplorerPage } from '@/features/data-explorer/DataExplorerPage';
import { DataService } from '@/services/DataService';

vi.mock('@/services/DataService', () => ({
  DataService: {
    getAdlsTree: vi.fn(),
    getAdlsFilePreview: vi.fn()
  }
}));

describe('DataExplorerPage', () => {
  beforeAll(() => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => undefined;
    }
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = () => undefined;
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = () => undefined;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, 'Data Explorer', '/data-explorer');
    vi.mocked(DataService.getAdlsTree).mockResolvedValue({
      layer: 'gold',
      container: 'gold',
      path: 'market/buckets/',
      truncated: false,
      scanLimit: 5000,
      entries: [
        {
          type: 'file',
          name: 'part-00000.snappy.parquet',
          path: 'market/buckets/A/part-00000.snappy.parquet',
          size: 1024,
          lastModified: null,
          contentType: 'application/octet-stream'
        }
      ]
    });
    vi.mocked(DataService.getAdlsFilePreview).mockResolvedValue({
      layer: 'gold',
      container: 'gold',
      path: 'market/buckets/A/part-00000.snappy.parquet',
      isPlainText: false,
      encoding: null,
      truncated: false,
      maxBytes: 262144,
      contentType: 'application/x-delta-table-preview',
      contentPreview: null,
      previewMode: 'delta-table',
      processedDeltaFiles: null,
      maxDeltaFiles: 0,
      deltaLogPath: 'market/buckets/A/_delta_log/',
      tableColumns: ['symbol', 'close'],
      tableRows: [{ symbol: 'AAPL', close: 101.25 }],
      tableRowCount: 1,
      tablePreviewLimit: 100,
      tableTruncated: false,
      resolvedTablePath: 'market/buckets/A',
      tableVersion: null
    });
  });

  it('renders delta-backed previews as a table', async () => {
    renderWithProviders(<DataExplorerPage />);

    const fileButton = await screen.findByRole('treeitem', {
      name: /part-00000\.snappy\.parquet/i
    });
    fireEvent.click(fileButton);

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /symbol/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /close/i })).toBeInTheDocument();
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('101.25')).toBeInTheDocument();
    expect(screen.getByText(/delta snapshot/i)).toBeInTheDocument();
  });

  it('loads the selected domain root from query state', async () => {
    window.history.pushState({}, 'Data Explorer', '/data-explorer?layer=gold&domain=earnings');
    renderWithProviders(<DataExplorerPage />);

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'gold',
        path: 'earnings/buckets/',
        maxEntries: 5000
      });
    });
  });

  it('uses the finance domain root for gold instead of jumping straight to buckets', async () => {
    window.history.pushState({}, 'Data Explorer', '/data-explorer?layer=gold&domain=finance');
    renderWithProviders(<DataExplorerPage />);

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'gold',
        path: 'finance/',
        maxEntries: 5000
      });
    });
  });

  it('loads economic catalyst from query params and keeps the scope deep-linkable', async () => {
    window.history.pushState(
      {},
      'Data Explorer',
      '/data-explorer?layer=bronze&domain=economic-catalyst&deltaFiles=3'
    );

    renderWithProviders(<DataExplorerPage />);

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'bronze',
        path: 'economic-catalyst/runs/',
        maxEntries: 5000
      });
    });
    expect(screen.getByText('bronze / economic-catalyst')).toBeInTheDocument();
    expect(window.location.search).toContain('layer=bronze');
    expect(window.location.search).toContain('domain=economic-catalyst');
    expect(window.location.search).toContain('deltaFiles=03');
  });

  it('normalizes query aliases and invalid layer-domain pairs', async () => {
    window.history.pushState({}, 'Data Explorer', '/data-explorer?layer=gold&domain=quiver');

    const { unmount } = renderWithProviders(<DataExplorerPage />);

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'gold',
        path: 'quiver/',
        maxEntries: 5000
      });
    });
    expect(window.location.search).toContain('domain=quiver-data');

    unmount();
    vi.clearAllMocks();
    window.history.pushState({}, 'Data Explorer', '/data-explorer?layer=platinum&domain=quiver-data');
    renderWithProviders(<DataExplorerPage />);

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'platinum',
        path: 'market/buckets/',
        maxEntries: 5000
      });
    });
    expect(screen.getByText('platinum / market')).toBeInTheDocument();
  });

  it.each([
    ['bronze', 'quiver-data/runs/'],
    ['silver', 'quiver-data/'],
    ['gold', 'quiver/']
  ] as const)(
    'routes %s quiver-data scopes to the layer-specific ADLS root',
    async (layer, path) => {
      window.history.pushState({}, 'Data Explorer', `/data-explorer?layer=${layer}&domain=quiver-data`);

      renderWithProviders(<DataExplorerPage />);

      await waitFor(() => {
        expect(DataService.getAdlsTree).toHaveBeenCalledWith({
          layer,
          path,
          maxEntries: 5000
        });
      });
    }
  );

  it.each([
    ['bronze', 'currency-intraday/runs/'],
    ['silver', 'currency-intraday/'],
    ['gold', 'currency-intraday/features/']
  ] as const)(
    'routes %s currency-intraday scopes to the layer-specific ADLS root',
    async (layer, path) => {
      window.history.pushState({}, 'Data Explorer', `/data-explorer?layer=${layer}&domain=currency-intraday`);

      renderWithProviders(<DataExplorerPage />);

      await waitFor(() => {
        expect(DataService.getAdlsTree).toHaveBeenCalledWith({
          layer,
          path,
          maxEntries: 5000
        });
      });
    }
  );

  it('refreshes loaded metadata folders and the selected preview on demand', async () => {
    const user = userEvent.setup();

    vi.mocked(DataService.getAdlsTree).mockImplementation(async ({ path }) => {
      if (path === 'market/buckets/') {
        return {
          layer: 'gold',
          container: 'gold',
          path: 'market/buckets/',
          truncated: false,
          scanLimit: 5000,
          entries: [
            {
              type: 'folder',
              name: '_metadata',
              path: 'market/buckets/_metadata/',
              size: null,
              lastModified: null
            }
          ]
        };
      }

      if (path === 'market/buckets/_metadata/') {
        return {
          layer: 'gold',
          container: 'gold',
          path: 'market/buckets/_metadata/',
          truncated: false,
          scanLimit: 5000,
          entries: [
            {
              type: 'file',
              name: 'domain.json',
              path: 'market/buckets/_metadata/domain.json',
              size: 256,
              lastModified: null,
              contentType: 'application/json'
            }
          ]
        };
      }

      return {
        layer: 'gold',
        container: 'gold',
        path: path ?? '',
        truncated: false,
        scanLimit: 5000,
        entries: []
      };
    });

    vi.mocked(DataService.getAdlsFilePreview).mockResolvedValue({
      layer: 'gold',
      container: 'gold',
      path: 'market/buckets/_metadata/domain.json',
      isPlainText: true,
      encoding: 'utf-8',
      truncated: false,
      maxBytes: 262144,
      contentType: 'application/json',
      contentPreview: '{"updatedAt":"2026-03-13T12:00:00Z"}',
      previewMode: 'blob',
      processedDeltaFiles: null,
      maxDeltaFiles: 0,
      deltaLogPath: null,
      tableColumns: [],
      tableRows: [],
      tableRowCount: 0,
      tablePreviewLimit: 0,
      tableTruncated: false,
      resolvedTablePath: null,
      tableVersion: null
    });

    renderWithProviders(<DataExplorerPage />);

    await user.click(await screen.findByRole('treeitem', { name: /_metadata/i }));
    await user.click(await screen.findByRole('treeitem', { name: /domain\.json/i }));

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledWith({
        layer: 'gold',
        path: 'market/buckets/_metadata/',
        maxEntries: 5000
      });
    });

    await waitFor(() => {
      expect(DataService.getAdlsFilePreview).toHaveBeenCalledWith({
        layer: 'gold',
        path: 'market/buckets/_metadata/domain.json',
        maxBytes: 262144,
        maxDeltaFiles: 0
      });
    });

    await user.click(screen.getByRole('button', { name: /refresh metadata/i }));

    await waitFor(() => {
      expect(DataService.getAdlsTree).toHaveBeenCalledTimes(4);
    });
    expect(vi.mocked(DataService.getAdlsTree).mock.calls[2]?.[0]).toEqual({
      layer: 'gold',
      path: 'market/buckets/',
      maxEntries: 5000
    });
    expect(vi.mocked(DataService.getAdlsTree).mock.calls[3]?.[0]).toEqual({
      layer: 'gold',
      path: 'market/buckets/_metadata/',
      maxEntries: 5000
    });

    await waitFor(() => {
      expect(DataService.getAdlsFilePreview).toHaveBeenCalledTimes(2);
    });
    expect(vi.mocked(DataService.getAdlsFilePreview).mock.calls[1]?.[0]).toEqual({
      layer: 'gold',
      path: 'market/buckets/_metadata/domain.json',
      maxBytes: 262144,
      maxDeltaFiles: 0
    });
  });
});
