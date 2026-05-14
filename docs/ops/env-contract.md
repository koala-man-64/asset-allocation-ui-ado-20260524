# UI Env Contract

This repo treats `.env.web` as the sync surface for Azure DevOps variables. Runtime secrets stay in Key Vault-backed variable groups.

Flow:

1. Review `docs/ops/env-contract.csv`.
2. Run `powershell -ExecutionPolicy Bypass -File scripts/setup-env.ps1`.
3. Inspect the preview or generated `.env.web`.
4. Run `powershell -ExecutionPolicy Bypass -File scripts/sync-all-to-azure-devops.ps1`.

Rules:

- `scripts/setup-env.ps1` only walks keys documented in `env-contract.csv`.
- `scripts/setup-env.ps1` auto-populates from the current `.env.web` first, then explicit `-Set` overrides, then Azure discovery via `az`, before falling back to template defaults or prompts.
- Azure-backed identifiers are auto-discovered when `az` is installed and logged in.
- `API_UPSTREAM` is a first-class repo variable and falls back to the control-plane Container App FQDN when it can be discovered. Store the host only, without `https://`; the scheme is carried separately in `API_UPSTREAM_SCHEME`. In production, point it at the control-plane internal host or internal ACA FQDN rather than the public API hostname. `deploy-prod.yml`, `rollback-prod.yml`, and `deploy-ui-runtime.yml` read both values from repo vars only; there is no workflow input override.
- `API_UPSTREAM_SCHEME` is a first-class repo variable that controls how the UI proxy connects to `API_UPSTREAM`. Use the scheme required by the internal control-plane route and avoid the public API origin on the normal UI path.
- Browser authentication is always required in deployed UI environments.
- OIDC is the only supported browser auth path; `UI_AUTH_ENABLED` and `UI_AUTH_PROVIDER` are not deployment variables.
- `UI_OIDC_AUTHORITY`, `UI_OIDC_CLIENT_ID`, and `UI_OIDC_SCOPES` are required repo variables in deployed environments because `/ui-config.js` is now the only pre-main bootstrap surface. They are non-secret browser config.
- `UI_OAUTH2_PROXY_CLIENT_ID`, `UI_OAUTH2_PROXY_OIDC_ISSUER_URL`, `UI_OAUTH2_PROXY_SCOPE`, `UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE`, and `UI_OAUTH2_PROXY_REDIRECT_URL` are required sidecar variables for the confidential oauth2-proxy Entra client. Do not reuse the browser SPA client id when a separate confidential proxy app registration is provisioned.
- `UI_OAUTH2_PROXY_REDIRECT_URL` must be the public UI HTTPS origin plus `/oauth2/callback`.
- `UI_OAUTH2_PROXY_CLIENT_SECRET` and `UI_OAUTH2_PROXY_COOKIE_SECRET` are required deployment secrets. They are injected into the oauth2-proxy sidecar through Container Apps secret refs and must never appear in `/ui-config.js`, build artifacts, or deployment evidence.
- oauth2-proxy uses a local Redis sidecar for server-side session storage in production. Redis is not a repo variable in this deployment shape: the sidecar is loopback-only, bound to `127.0.0.1:6379`, and consumed through `OAUTH2_PROXY_REDIS_CONNECTION_URL=redis://127.0.0.1:6379/0` in `deploy/app_ui.yaml`.
- The local Redis sidecar is tied to `maxReplicas=1`. If the UI Container App scales beyond one replica, move oauth2-proxy sessions to a managed Redis-compatible endpoint with private networking, TLS, authentication, and Key Vault-backed connection material before raising replica count.
- `authSessionMode=cookie` means UI-edge oauth2-proxy cookie mode. Browser JavaScript uses same-origin `/api/*` calls with credentials and must not store, exchange, or forward Entra access tokens.
- The authoritative source for those UI OIDC values is the sibling `asset-allocation-control-plane` provisioning flow. After any Entra reprovision or UI app-registration change, refresh `.env.web` here and re-run `scripts/sync-all-to-azure-devops.ps1` so the UI repo variables stay aligned.
- `UI_OIDC_AUDIENCE` is optional and is passed through to the runtime bootstrap when present.
- `UI_PUBLIC_HOSTNAME` is optional until custom-domain cutover. When set, `deploy-ui-runtime.yml` binds that bare hostname directly to the UI Container App, requests an ACA-managed certificate through `az containerapp hostname bind --validation-method CNAME`, and verifies the deployed UI through both the generated ACA FQDN and the stable public hostname. Do not include `https://`, a path, query, or fragment.
- Before setting `UI_PUBLIC_HOSTNAME`, DNS must prove ownership: create a CNAME from the UI host to the generated UI Container Apps FQDN and a TXT record named `asuid.<host-label>` with the UI app's custom-domain verification id.
- `NPMRC` is deprecated; Azure DevOps uses `.npmrc` plus `npmAuthenticate@0` for CI build/test, release, Docker builds, and lockfile refreshes because `@asset-allocation/contracts` is installed from the published registry package. `security.yml` scans `pnpm-lock.yaml` directly with OSV-Scanner and does not require registry auth.
- `.env.web` is line-based and should not carry long-lived package tokens. Feed auth is handled by `npmAuthenticate@0`.
- `release.yml`, `deploy-prod.yml`, and `rollback-prod.yml` now share the same repo-variable preflight via `scripts/validate_azure_devops_deploy_vars.py`. Missing deploy vars are treated as repo-config drift and fail before build, artifact resolution, Azure login, or rollout work starts.
- Shared Azure provisioning lives in the sibling `asset-allocation-control-plane` repo, not here.
