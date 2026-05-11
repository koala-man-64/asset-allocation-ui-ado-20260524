import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/apiService';
import { AuthProvider } from '@/contexts/AuthContext';
import { AuthPage } from '@/app/components/auth/AuthPage';
import { DataService } from '@/services/DataService';

const mockConfig = vi.hoisted(() => ({
  apiBaseUrl: '/api',
  authProvider: 'oidc' as const,
  authSessionMode: 'cookie' as const,
  oidcConfigured: true,
  oidcAuthority: 'https://login.microsoftonline.com/example',
  oidcClientId: 'spa-client-id',
  oidcScopes: ['api://asset-allocation-api/user_impersonation'] as string[],
  oidcRedirectUri: 'http://localhost:3000/auth/callback',
  oidcPostLogoutRedirectUri: 'http://localhost:3000/auth/logout-complete',
  oidcAudience: [] as string[]
}));

vi.mock('@/config', () => ({
  config: mockConfig
}));

vi.mock('@/services/oidcClient', () => ({
  consumeOidcRedirectAccessToken: vi.fn(),
  disposeOidcClient: vi.fn(),
  startOidcLogin: vi.fn(),
  startOidcLogout: vi.fn()
}));

vi.mock('@/services/DataService', () => ({
  DataService: {
    createOidcAuthSession: vi.fn(),
    createPasswordAuthSession: vi.fn(),
    deleteAuthSession: vi.fn(),
    getAuthSessionStatusWithMeta: vi.fn()
  }
}));

describe('AuthPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.oidcConfigured = true;
    vi.mocked(DataService.getAuthSessionStatusWithMeta).mockImplementation(
      () =>
        new Promise((_, reject) => {
          window.setTimeout(() => {
            reject(new ApiError(401, 'API Error: 401 Unauthorized'));
          }, 0);
        })
    );
  });

  it('shows the OIDC sign-in action after the initial session probe returns 401', async () => {
    render(
      <MemoryRouter initialEntries={['/login?returnTo=%2Fsystem-status']}>
        <AuthProvider>
          <AuthPage mode="login" />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: 'Continue to sign in' })).toBeInTheDocument();
    expect(DataService.getAuthSessionStatusWithMeta).toHaveBeenCalled();
  });
});
