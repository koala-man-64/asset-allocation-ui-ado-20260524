import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { prefetchNavigationData } from './prefetchNavigationData';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false
      }
    }
  });
}

describe('prefetchNavigationData', () => {
  it('does not prefetch route data because UI auth is always required', () => {
    const queryClient = createQueryClient();
    const prefetchSpy = vi.spyOn(queryClient, 'prefetchQuery');

    prefetchNavigationData(queryClient, '/system-status');
    prefetchNavigationData(queryClient, '/data-quality');

    expect(prefetchSpy).not.toHaveBeenCalled();
  });
});
