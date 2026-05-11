import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const AUTH_ENV_KEYS = [
  'VITE_OIDC_AUTHORITY',
  'VITE_OIDC_CLIENT_ID',
  'VITE_OIDC_SCOPES',
  'VITE_OIDC_AUDIENCE',
  'VITE_OIDC_REDIRECT_URI',
  'VITE_OIDC_POST_LOGOUT_REDIRECT_URI'
] as const;

describe('config auth resolution', () => {
  beforeEach(() => {
    delete window.__API_UI_CONFIG__;
    vi.resetModules();
    for (const key of AUTH_ENV_KEYS) {
      vi.stubEnv(key, '');
    }
  });

  afterEach(() => {
    delete window.__API_UI_CONFIG__;
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('defaults to OIDC cookie auth and fails closed when OIDC bootstrap is missing', async () => {
    window.__API_UI_CONFIG__ = {
      apiBaseUrl: '/api'
    };

    const { config } = await import('./config');

    expect(config.authProvider).toBe('oidc');
    expect(config.authSessionMode).toBe('cookie');
    expect(config.oidcConfigured).toBe(false);
    expect(window.__API_UI_CONFIG__).toMatchObject({
      apiBaseUrl: '/api',
      authProvider: 'oidc',
      authSessionMode: 'cookie',
      oidcScopes: [],
      oidcAudience: []
    });
  });

  it('drops stale legacy auth bootstrap fields from the browser runtime config', async () => {
    (window as Window & { __API_UI_CONFIG__?: Record<string, unknown> }).__API_UI_CONFIG__ = {
      apiBaseUrl: '/api',
      uiAuthEnabled: false,
      authRequired: false,
      authProvider: 'password',
      authSessionMode: 'bearer',
      oidcEnabled: false
    };

    const { config } = await import('./config');

    expect(config.authProvider).toBe('oidc');
    expect(config.authSessionMode).toBe('cookie');
    expect(config.oidcConfigured).toBe(false);
    expect(window.__API_UI_CONFIG__).not.toHaveProperty('uiAuthEnabled');
    expect(window.__API_UI_CONFIG__).not.toHaveProperty('authRequired');
    expect(window.__API_UI_CONFIG__).not.toHaveProperty('oidcEnabled');
    expect(window.__API_UI_CONFIG__).not.toHaveProperty('password');
  });

  it('keeps contract-backed OIDC runtime settings when supplied by ui-config.js', async () => {
    window.__API_UI_CONFIG__ = {
      apiBaseUrl: '/api',
      authProvider: 'oidc',
      authSessionMode: 'cookie',
      oidcAuthority: 'https://login.microsoftonline.com/example',
      oidcClientId: 'spa-client-id',
      oidcScopes: ['api://asset-allocation-api/user_impersonation'],
      oidcAudience: ['asset-allocation-api']
    };

    const { config } = await import('./config');

    expect(config.authProvider).toBe('oidc');
    expect(config.authSessionMode).toBe('cookie');
    expect(config.oidcConfigured).toBe(true);
    expect(config.oidcRedirectUri).toBe(
      new URL('/auth/callback', window.location.origin).toString()
    );
    expect(window.__API_UI_CONFIG__).toMatchObject({
      authProvider: 'oidc',
      authSessionMode: 'cookie',
      oidcAuthority: 'https://login.microsoftonline.com/example',
      oidcClientId: 'spa-client-id',
      oidcScopes: ['api://asset-allocation-api/user_impersonation'],
      oidcAudience: ['asset-allocation-api']
    });
  });

  it('lets Vite OIDC env drive local development when runtime config only supplies API routing', async () => {
    vi.stubEnv('VITE_OIDC_AUTHORITY', 'https://login.microsoftonline.com/example');
    vi.stubEnv('VITE_OIDC_CLIENT_ID', 'spa-client-id');
    vi.stubEnv('VITE_OIDC_SCOPES', 'api://asset-allocation-api/user_impersonation openid profile');
    window.__API_UI_CONFIG__ = {
      apiBaseUrl: '/api'
    };

    const { config } = await import('./config');

    expect(config.authProvider).toBe('oidc');
    expect(config.authSessionMode).toBe('cookie');
    expect(config.oidcConfigured).toBe(true);
    expect(config.oidcScopes).toEqual([
      'api://asset-allocation-api/user_impersonation',
      'openid',
      'profile'
    ]);
  });

  it('normalizes string OIDC scope and audience values', async () => {
    window.__API_UI_CONFIG__ = {
      apiBaseUrl: '/api',
      authProvider: 'oidc',
      authSessionMode: 'cookie',
      oidcAuthority: 'https://login.microsoftonline.com/example',
      oidcClientId: 'spa-client-id',
      oidcScopes: 'openid,profile api://asset-allocation-api/user_impersonation',
      oidcAudience: 'asset-allocation-api,asset-allocation-control-plane'
    };

    const { config } = await import('./config');

    expect(config.oidcConfigured).toBe(true);
    expect(config.oidcScopes).toEqual([
      'openid',
      'profile',
      'api://asset-allocation-api/user_impersonation'
    ]);
    expect(config.oidcAudience).toEqual([
      'asset-allocation-api',
      'asset-allocation-control-plane'
    ]);
  });
});
