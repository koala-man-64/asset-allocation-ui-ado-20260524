// Runtime UI bootstrap owned by the UI container. This file is non-secret;
// authSessionMode=cookie means the UI-edge oauth2-proxy cookie session.
// Local Vite development serves this fallback file when the container entrypoint
// has not rewritten /ui-config.js yet.
/* global window */

window.__API_UI_CONFIG__ = {
  apiBaseUrl: '/api',
  authProvider: 'oidc',
  authSessionMode: 'cookie',
  oidcScopes: [],
  oidcAudience: []
};
