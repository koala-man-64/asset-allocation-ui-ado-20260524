# Azure DevOps Migration Runbook

This runbook migrates the asset-allocation Git repos from local/Gitea-backed checkouts into Azure DevOps Repos.

## Scope

Migrate these five repositories:

- `asset-allocation-contracts`
- `asset-allocation-control-plane`
- `asset-allocation-jobs`
- `asset-allocation-runtime-common`
- `asset-allocation-ui`

Do not migrate `asset-allocation-control-plane-durable-etrade-oauth` as a separate Azure DevOps repo. It is an alternate local checkout of `asset-allocation-control-plane`.

This is local-only and does not require contracts repo routing.

## Decisions

- Use one Azure DevOps organization and one Azure DevOps project.
- Create one Azure Repos repository per local repo.
- Keep Git as the source-control engine.
- Preserve the previous Gitea remote as `gitea`.
- Set Azure DevOps as `origin`.
- Use a sanitized mirror push: local branches, tags, and remote-only `origin/*` branches are pushed as Azure DevOps branches. Internal refs such as `refs/remotes/origin/*` are not mirrored as Azure refs.
- Create branch policies, pipelines, service connections, variable groups, and Key Vault integration after the Git cutover is validated.

## Prerequisites

- Azure DevOps organization already exists.
- Azure CLI is installed.
- You are authenticated with `az login`.
- Your Azure DevOps user can create projects and repositories.
- The five local repos under `C:\Users\rdpro\Projects` are clean or intentionally migrated with `-AllowDirty`.

The script installs the Azure DevOps CLI extension if missing. It creates the Azure DevOps project and repos when they do not already exist. It does not create the Azure DevOps organization.

## Dry Run Shape

PowerShell does not dry-run external `git` and `az` commands in this script. To validate inputs without creating Azure DevOps resources or pushing refs, run the source repo readiness check only:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\migrate-to-azure-devops.ps1 `
  -Organization "<ado-org-name-or-url>" `
  -Project "<ado-project-name>" `
  -SkipAdoSetup `
  -SkipMigration `
  -SkipRemoteUpdate `
  -SkipValidationClone
```

## Full Migration

```powershell
powershell -ExecutionPolicy Bypass -File scripts\migrate-to-azure-devops.ps1 `
  -Organization "<ado-org-name-or-url>" `
  -Project "<ado-project-name>"
```

The organization can be either:

```text
rudy-devops
```

or:

```text
https://dev.azure.com/rudy-devops
```

## Optional Push Permission Test

This creates and deletes a temporary branch in each validation clone:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\migrate-to-azure-devops.ps1 `
  -Organization "<ado-org-name-or-url>" `
  -Project "<ado-project-name>" `
  -SkipAdoSetup `
  -SkipRepoCreate `
  -SkipMigration `
  -SkipRemoteUpdate `
  -PushTestBranch
```

## Post-Migration Checklist

- In Azure DevOps, set `main` as the default branch for each repo.
- Protect `main` with PR-required branch policies.
- Disable direct pushes to `main`.
- Add build validation after the first Azure Pipelines YAML lands.
- Recreate variable groups and Key Vault-backed secrets.
- Recreate Azure Resource Manager and registry service connections.
- Inventory `.github/workflows` repo by repo and migrate only the workflows still needed.
- Update documentation and scripts that refer to GitHub, Gitea, or `ssh://git@localhost:2222`.
- Keep Gitea read-only until Azure DevOps clone, branch, tag, build, and push validation pass.

## Recovery

The script writes temporary bare mirrors to:

```text
C:\Users\rdpro\Projects\_ado-migration
```

It writes validation clones to:

```text
C:\Users\rdpro\Projects\_ado-validation
```

If cutover fails after remotes are updated, each repo still has the previous source remote as:

```text
gitea
```

Restore Gitea as `origin` in a repo with:

```powershell
git remote remove origin
git remote rename gitea origin
git fetch origin --prune
```
