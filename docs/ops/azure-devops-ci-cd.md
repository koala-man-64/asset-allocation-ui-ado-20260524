# Azure DevOps CI/CD

UI CI/CD now targets Azure Pipelines and the project-scoped Azure Artifacts feed.

## Pipelines

- `azure-pipelines/ci.yml`: Python tests, npm-authenticated pnpm install, format, lint, typecheck, Vitest, build, and manual Playwright smoke.
- `azure-pipelines/contracts-compat.yml`: pipeline-resource/manual contracts compatibility check.
- `azure-pipelines/security.yml`: scheduled and PR lockfile vulnerability scan.
- `azure-pipelines/release.yml`: ungated ACR image release and retained `ui-release` manifest publishing.
- `azure-pipelines/deploy-prod.yml`: approval-gated UI production deploy, with a non-triggering latest successful control-plane deploy pipeline resource gate.
- `azure-pipelines/rollback-prod.yml`: manual rollback through `prod-rollback`.
- `azure-pipelines/templates/deploy-ui-runtime.yml`: reusable digest-only deploy implementation.

## Package Auth

The UI uses `.npmrc` plus `npmAuthenticate@0`. Do not store or require `NPMRC`, `npm.pkg.github.com`, or GitHub package tokens after cutover.

## Package Prerequisites

UI depends on `@asset-allocation/contracts`, but it does not directly consume `asset-allocation-runtime-common`. CI, contracts compatibility, security, and release now expose a visible `ContractsPrerequisite` stage before dependent work starts.

Do not add a `RuntimeCommonPrerequisite` stage to UI unless UI gains a direct runtime-common package dependency. Control-plane remains a non-triggering deploy gate only for production sequencing; it is not a UI package prerequisite.

## Deploy Contract

Deploy and rollback accept only immutable image digests. The deploy template verifies the live Container App image, `/`, `/ui-config.js`, OIDC runtime config, static asset routing, and publishes deployment evidence.

UI release is driven only by `asset-allocation-ui-ci`. UI production deploy is driven only by `asset-allocation-ui-release`; `asset-allocation-control-plane-deploy-prod` remains a non-triggering gate.
