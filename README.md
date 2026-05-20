# Asset Allocation UI

Standalone operator UI.

It consumes shared TypeScript contracts from the published `@asset-allocation/contracts` package.

Azure DevOps uses the repo `.npmrc` plus `npmAuthenticate@0` for CI, release, and Docker build registry auth. Do not add `NPMRC`, `npm.pkg.github.com`, or GitHub package tokens after cutover. For local installs, use an `.npmrc` that points at the Azure Artifacts feed:

```text
@asset-allocation:registry=https://pkgs.dev.azure.com/rdprokes/AdaptiveAssetAllocation/_packaging/asset-allocation-packages/npm/registry/
always-auth=true
```

`security.yml` does not install dependencies. It scans the committed `pnpm-lock.yaml` directly with OSV-Scanner and does not require registry auth.

Local verification:

```powershell
$env:NPM_CONFIG_USERCONFIG = "C:\path\to\ui.npmrc"
corepack pnpm install --frozen-lockfile
python -m pip install --upgrade pip pytest ruff
python -m pytest tests -q
corepack pnpm build
corepack pnpm vitest run src\app\__tests__\App.auth.test.tsx src\contexts\__tests__\AuthContext.test.tsx
```

Manual Playwright page checks:

```powershell
corepack pnpm test:e2e
```

The runner lists registered app pages, prompts for one page, asks whether to use the local preview server or the default Azure deployment, and launches Playwright headed. Set `PLAYWRIGHT_AZURE_BASE_URL` or pass `--azure-url` only when you need to override the built-in Azure UI URL.

Repeatable runs can pass selections directly:

```powershell
corepack pnpm test:e2e -- --page=system-status --target=local
corepack pnpm test:e2e -- --page=/trade-desk --target=azure --azure-url=https://your-ui-host
```

Lockfile refresh after a contracts version bump:

```powershell
$env:NPM_CONFIG_USERCONFIG = "C:\path\to\ui.npmrc"
corepack pnpm install --lockfile-only --no-frozen-lockfile
```

If `pnpm` returns `404` for `@asset-allocation/contracts`, treat that as missing or invalid registry auth, not an application bug.

## Operations

Canonical Azure DevOps pipelines live under `azure-pipelines/`.

- `ci.yml` is the required validation path for PRs and `main`.
- `browser-functional.yml` runs the broader non-visual Playwright suite after `main` merges and publishes retained browser artifacts.
- `image-governance.yml` validates pinned base-image freshness on `main` and on a weekly schedule without blocking PRs.
- `security.yml` runs lockfile-based dependency audits with OSV-Scanner.
- `release.yml` is packaging-only: it builds the UI image, writes `release-manifest.json`, and produces the release artifact for prod deploys.
- `deploy-prod.yml` deploys released immutable image digests through the `prod-ui` environment.
- `rollback-prod.yml` deploys a specific prior UI image digest through the `prod-rollback` environment.
- `templates/deploy-ui-runtime.yml` is the reusable prod apply-and-verify template used by deploy and rollback entry points.
- `contracts-compat.yml` validates the UI against a candidate or released contracts ref.
- `scripts/setup-env.ps1` builds repo-local `.env.web` and `.env.local` using Azure and git discovery where possible.
- `scripts/sync-all-to-azure-devops.ps1` syncs non-secret `.env.web` values into Azure DevOps variable groups and leaves secrets in Key Vault-backed groups.
- `DEPLOYMENT_SETUP.md` is the canonical deploy, operate, and rollback runbook.

## UI Shell

The control-plane pages share one professional operator workstation vocabulary:

- `src/app/components/common/PageHero.tsx` now renders the compact command-strip grammar for route scope, status, actions, and dense KPI rows.
- `src/app/components/common/WorkspacePrimitives.tsx` owns the shared workstation primitives: command strips, dock windows, status chips, exception queues, workstation grids, and dense metric cells.
- `src/app/components/common/StatCard.tsx` is the shared dense metric tile for operator pages.
- `src/app/components/common/StatePanel.tsx` standardizes loading-adjacent empty, info, warning, and error messaging without nested card chrome.
- `src/app/components/layout/LeftNavigation.tsx` is the single navigation shell and now sits on the sidebar primitives instead of a parallel custom layout stack.
- `src/app/App.tsx` must not show fake global trading metrics; top and bottom chrome values must be data-backed or explicitly unavailable.

Design rules for new route work:

- Use command strip -> workstation grid -> dock pane -> data matrix/action ticket/validation rail.
- Keep pane radii low: 3px controls, 5px panes, 7px only for outer shell surfaces.
- Do not add cards inside cards or decorative offset shadows.
- Keep red/yellow/green/cyan semantic: risk/destructive, warning/stale, success/live/actionable, focus/selection.
- Treat shared payload/schema changes as contracts-repo-first work; this shell vocabulary is local-only UI composition.

Targeted verification for shell changes:

```powershell
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test --run
corepack pnpm build
corepack pnpm test:e2e:smoke
corepack pnpm test:e2e:functional
corepack pnpm test:e2e:visual
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
python .codex/skills/code-drift-sentinel/scripts/codedrift_sentinel.py --mode audit --repo . --config .codedrift.yml
```

`test:e2e:smoke` is the narrow blocking PR browser gate. Use `test:e2e:functional` for the broader non-visual suite that runs post-merge, and keep visual snapshot updates intentional and grouped by route family instead of committing one large unreviewable churn.

`format:check` is diff-scoped against `main` by default so legacy formatting debt outside the current change set does not block admin-shell work. Override the comparison ref with `FORMAT_BASE_REF` when needed.
