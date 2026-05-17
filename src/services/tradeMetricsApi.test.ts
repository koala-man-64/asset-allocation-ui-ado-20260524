import { afterEach, describe, expect, it, vi } from 'vitest';

import { tradeMetricsApi } from '@/services/tradeMetricsApi';
import { request } from '@/services/apiService';

vi.mock('@/services/apiService', () => ({
  request: vi.fn()
}));

const mockedRequest = vi.mocked(request);

describe('tradeMetricsApi', () => {
  afterEach(() => {
    mockedRequest.mockReset();
  });

  it('uses the global trade metrics endpoint', async () => {
    const signal = new AbortController().signal;
    mockedRequest.mockResolvedValue({});

    await tradeMetricsApi.getGlobal(signal);

    expect(mockedRequest).toHaveBeenCalledWith('/trade-metrics/global', { signal });
  });
});
