param(
    [Parameter(Mandatory = $true)]
    [string]$Organization,

    [Parameter(Mandatory = $true)]
    [string]$Project,

    [string]$ProjectsPath = (Join-Path $HOME "Projects"),

    [string]$MigrationPath = "",

    [string]$ValidationPath = "",

    [string[]]$Repos = @(
        "asset-allocation-contracts",
        "asset-allocation-control-plane",
        "asset-allocation-jobs",
        "asset-allocation-runtime-common",
        "asset-allocation-ui"
    ),

    [string]$LegacyRemoteName = "gitea",

    [bool]$IncludeRemoteTrackingBranches = $true,

    [switch]$SkipAdoSetup,
    [switch]$SkipProjectCreate,
    [switch]$SkipRepoCreate,
    [switch]$SkipMigration,
    [switch]$SkipRemoteUpdate,
    [switch]$SkipValidationClone,
    [switch]$PushTestBranch,
    [switch]$AllowDirty
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

if ([string]::IsNullOrWhiteSpace($MigrationPath)) {
    $MigrationPath = Join-Path $ProjectsPath "_ado-migration"
}
if ([string]::IsNullOrWhiteSpace($ValidationPath)) {
    $ValidationPath = Join-Path $ProjectsPath "_ado-validation"
}

function Normalize-AdoOrganizationUrl {
    param([string]$Value)

    $trimmed = $Value.Trim().TrimEnd("/")
    if ($trimmed -match "^https?://") {
        return $trimmed
    }
    return "https://dev.azure.com/$trimmed"
}

function ConvertTo-UrlSegment {
    param([string]$Value)
    return [System.Uri]::EscapeDataString($Value)
}

function Get-AdoRepoUrl {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName,
        [string]$RepoName
    )

    return "$OrganizationUrl/$(ConvertTo-UrlSegment -Value $ProjectName)/_git/$(ConvertTo-UrlSegment -Value $RepoName)"
}

function Assert-PathUnder {
    param(
        [string]$BasePath,
        [string]$TargetPath
    )

    $baseFull = [System.IO.Path]::GetFullPath($BasePath).TrimEnd("\", "/")
    $targetFull = [System.IO.Path]::GetFullPath($TargetPath).TrimEnd("\", "/")
    if (-not $targetFull.StartsWith("$baseFull\", [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to operate on path outside expected base. Base: $baseFull Target: $targetFull"
    }
}

function Invoke-Checked {
    param(
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory = (Get-Location).Path
    )

    Push-Location $WorkingDirectory
    try {
        & $FilePath @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "$FilePath $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
        }
    }
    finally {
        Pop-Location
    }
}

function Get-CheckedOutput {
    param(
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory = (Get-Location).Path
    )

    Push-Location $WorkingDirectory
    try {
        $output = @(& $FilePath @Arguments)
        if ($LASTEXITCODE -ne 0) {
            throw "$FilePath $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
        }
        return $output
    }
    finally {
        Pop-Location
    }
}

function Test-AzCommand {
    return [bool](Get-Command az -ErrorAction SilentlyContinue)
}

function Ensure-AzureDevOpsExtension {
    if (-not (Test-AzCommand)) {
        throw "Azure CLI (az) is required. Install it, then run az login before migration."
    }

    & az extension show --name azure-devops --only-show-errors 1>$null 2>$null
    if ($LASTEXITCODE -eq 0) {
        return
    }

    Write-Host "Installing Azure DevOps CLI extension..." -ForegroundColor Cyan
    Invoke-Checked -FilePath "az" -Arguments @("extension", "add", "--name", "azure-devops", "--yes", "--only-show-errors")
}

function Test-AdoProject {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName
    )

    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & az devops project show --organization $OrganizationUrl --project $ProjectName --query "id" -o tsv --only-show-errors *> $null
        return ($LASTEXITCODE -eq 0)
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }
}

function Ensure-AdoProject {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName
    )

    if (Test-AdoProject -OrganizationUrl $OrganizationUrl -ProjectName $ProjectName) {
        Write-Host "Azure DevOps project exists: $ProjectName" -ForegroundColor DarkGreen
        return
    }

    Write-Host "Creating Azure DevOps project: $ProjectName" -ForegroundColor Cyan
    Invoke-Checked -FilePath "az" -Arguments @(
        "devops", "project", "create",
        "--organization", $OrganizationUrl,
        "--name", $ProjectName,
        "--visibility", "private",
        "--process", "Basic",
        "--source-control", "git",
        "--only-show-errors"
    )
}

function Test-AdoRepo {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName,
        [string]$RepoName
    )

    $previousErrorActionPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & az repos show --organization $OrganizationUrl --project $ProjectName --repository $RepoName --query "id" -o tsv --only-show-errors *> $null
        return ($LASTEXITCODE -eq 0)
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }
}

function Ensure-AdoRepo {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName,
        [string]$RepoName
    )

    if (Test-AdoRepo -OrganizationUrl $OrganizationUrl -ProjectName $ProjectName -RepoName $RepoName) {
        Write-Host "Azure Repos repository exists: $RepoName" -ForegroundColor DarkGreen
        return
    }

    Write-Host "Creating Azure Repos repository: $RepoName" -ForegroundColor Cyan
    Invoke-Checked -FilePath "az" -Arguments @(
        "repos", "create",
        "--organization", $OrganizationUrl,
        "--project", $ProjectName,
        "--name", $RepoName,
        "--only-show-errors"
    )
}

function Get-GitRemoteUrl {
    param(
        [string]$RepoPath,
        [string]$RemoteName
    )

    $url = @(& git -C $RepoPath remote get-url $RemoteName 2>$null)
    if ($LASTEXITCODE -ne 0 -or $url.Count -eq 0) {
        return ""
    }
    return $url[0]
}

function Assert-SourceRepoReady {
    param([string]$RepoName)

    $sourcePath = Join-Path $ProjectsPath $RepoName
    if (-not (Test-Path (Join-Path $sourcePath ".git"))) {
        throw "$RepoName is not a Git repo at $sourcePath"
    }

    $trackedStatus = @(Get-CheckedOutput -FilePath "git" -Arguments @("status", "--porcelain", "--untracked-files=no") -WorkingDirectory $sourcePath)
    if ($trackedStatus.Count -gt 0 -and -not $AllowDirty) {
        throw "$RepoName has tracked or staged uncommitted work. Commit, stash, or rerun with -AllowDirty after confirming the risk."
    }

    $untracked = @(Get-CheckedOutput -FilePath "git" -Arguments @("ls-files", "--others", "--exclude-standard") -WorkingDirectory $sourcePath)
    if ($untracked.Count -gt 0) {
        Write-Warning "$RepoName has $($untracked.Count) untracked file(s). Untracked files are not included in Git migration."
    }

    Invoke-Checked -FilePath "git" -Arguments @("fetch", "--all", "--prune") -WorkingDirectory $sourcePath

    $branch = @(Get-CheckedOutput -FilePath "git" -Arguments @("branch", "--show-current") -WorkingDirectory $sourcePath)
    $localBranches = @(Get-CheckedOutput -FilePath "git" -Arguments @("branch", "--format=%(refname:short)") -WorkingDirectory $sourcePath)
    $tags = @(Get-CheckedOutput -FilePath "git" -Arguments @("tag", "-l") -WorkingDirectory $sourcePath)
    Write-Host ("Ready: {0} branch={1} local_branches={2} tags={3}" -f $RepoName, $branch[0], $localBranches.Count, $tags.Count) -ForegroundColor Green
}

function Remove-DirectorySafe {
    param(
        [string]$BasePath,
        [string]$TargetPath
    )

    if (-not (Test-Path $TargetPath)) {
        return
    }
    Assert-PathUnder -BasePath $BasePath -TargetPath $TargetPath
    Remove-Item -LiteralPath $TargetPath -Recurse -Force
}

function Get-RefMap {
    param(
        [string]$RepoPath,
        [string]$Prefix,
        [int]$Strip
    )

    $map = @{}
    $refs = @(Get-CheckedOutput -FilePath "git" -Arguments @("for-each-ref", "--format=%(refname:strip=$Strip) %(objectname)", $Prefix) -WorkingDirectory $RepoPath)
    foreach ($ref in $refs) {
        if ([string]::IsNullOrWhiteSpace($ref)) {
            continue
        }
        $firstSpace = $ref.IndexOf(" ")
        if ($firstSpace -lt 1) {
            continue
        }
        $name = $ref.Substring(0, $firstSpace)
        $sha = $ref.Substring($firstSpace + 1)
        $map[$name] = $sha
    }
    return $map
}

function Push-SanitizedMirror {
    param(
        [string]$RepoName,
        [string]$AdoUrl
    )

    $sourcePath = Join-Path $ProjectsPath $RepoName
    $mirrorPath = Join-Path $MigrationPath "$RepoName.git"

    New-Item -ItemType Directory -Force -Path $MigrationPath | Out-Null
    Remove-DirectorySafe -BasePath $MigrationPath -TargetPath $mirrorPath

    Write-Host "Creating local mirror for $RepoName" -ForegroundColor Cyan
    Invoke-Checked -FilePath "git" -Arguments @("clone", "--mirror", $sourcePath, $mirrorPath)
    Invoke-Checked -FilePath "git" -Arguments @("remote", "set-url", "origin", $AdoUrl) -WorkingDirectory $mirrorPath
    Invoke-Checked -FilePath "git" -Arguments @("config", "--unset", "remote.origin.mirror") -WorkingDirectory $mirrorPath

    Write-Host "Pushing local branches for $RepoName" -ForegroundColor Cyan
    Invoke-Checked -FilePath "git" -Arguments @("push", "origin", "+refs/heads/*:refs/heads/*") -WorkingDirectory $mirrorPath

    $tags = @(Get-CheckedOutput -FilePath "git" -Arguments @("tag", "-l") -WorkingDirectory $mirrorPath)
    if ($tags.Count -gt 0) {
        Write-Host "Pushing tags for $RepoName" -ForegroundColor Cyan
        Invoke-Checked -FilePath "git" -Arguments @("push", "origin", "+refs/tags/*:refs/tags/*") -WorkingDirectory $mirrorPath
    }

    if ($IncludeRemoteTrackingBranches) {
        $localHeads = Get-RefMap -RepoPath $mirrorPath -Prefix "refs/heads" -Strip 2
        $remoteHeads = Get-RefMap -RepoPath $mirrorPath -Prefix "refs/remotes/origin" -Strip 3
        foreach ($branchName in ($remoteHeads.Keys | Sort-Object)) {
            if ($branchName -eq "HEAD") {
                continue
            }
            if ($localHeads.ContainsKey($branchName)) {
                if ($localHeads[$branchName] -ne $remoteHeads[$branchName]) {
                    Write-Warning "Skipping remote-tracking branch origin/$branchName for $RepoName because local branch $branchName points to a different commit. Local branch wins."
                }
                continue
            }
            Write-Host "Pushing remote-only branch origin/$branchName for $RepoName" -ForegroundColor Cyan
            Invoke-Checked -FilePath "git" -Arguments @("push", "origin", "+refs/remotes/origin/$branchName`:refs/heads/$branchName") -WorkingDirectory $mirrorPath
        }
    }
}

function Set-AdoDefaultBranch {
    param(
        [string]$OrganizationUrl,
        [string]$ProjectName,
        [string]$RepoName
    )

    Write-Host "Setting Azure Repos default branch for $RepoName to main" -ForegroundColor Cyan
    Invoke-Checked -FilePath "az" -Arguments @(
        "repos", "update",
        "--organization", $OrganizationUrl,
        "--project", $ProjectName,
        "--repository", $RepoName,
        "--default-branch", "refs/heads/main",
        "--only-show-errors"
    )
}

function Update-LocalRemote {
    param(
        [string]$RepoName,
        [string]$AdoUrl
    )

    $repoPath = Join-Path $ProjectsPath $RepoName
    $remotes = @(Get-CheckedOutput -FilePath "git" -Arguments @("remote") -WorkingDirectory $repoPath)
    $originUrl = Get-GitRemoteUrl -RepoPath $repoPath -RemoteName "origin"

    if ($remotes -contains "origin" -and $originUrl -ne $AdoUrl) {
        if ($remotes -contains $LegacyRemoteName) {
            Write-Host "Preserving previous origin as $LegacyRemoteName for $RepoName" -ForegroundColor Cyan
            Invoke-Checked -FilePath "git" -Arguments @("remote", "set-url", $LegacyRemoteName, $originUrl) -WorkingDirectory $repoPath
            Invoke-Checked -FilePath "git" -Arguments @("remote", "remove", "origin") -WorkingDirectory $repoPath
        }
        else {
            Write-Host "Renaming origin to $LegacyRemoteName for $RepoName" -ForegroundColor Cyan
            Invoke-Checked -FilePath "git" -Arguments @("remote", "rename", "origin", $LegacyRemoteName) -WorkingDirectory $repoPath
        }
    }

    $remotes = @(Get-CheckedOutput -FilePath "git" -Arguments @("remote") -WorkingDirectory $repoPath)
    if ($remotes -contains "origin") {
        Invoke-Checked -FilePath "git" -Arguments @("remote", "set-url", "origin", $AdoUrl) -WorkingDirectory $repoPath
    }
    else {
        Invoke-Checked -FilePath "git" -Arguments @("remote", "add", "origin", $AdoUrl) -WorkingDirectory $repoPath
    }

    Invoke-Checked -FilePath "git" -Arguments @("fetch", "origin", "--prune") -WorkingDirectory $repoPath
    Write-Host "Updated origin for $RepoName -> $AdoUrl" -ForegroundColor Green
}

function Clone-ForValidation {
    param(
        [string]$RepoName,
        [string]$AdoUrl
    )

    New-Item -ItemType Directory -Force -Path $ValidationPath | Out-Null
    $clonePath = Join-Path $ValidationPath $RepoName
    Remove-DirectorySafe -BasePath $ValidationPath -TargetPath $clonePath

    Write-Host "Cloning validation checkout for $RepoName" -ForegroundColor Cyan
    Invoke-Checked -FilePath "git" -Arguments @("clone", $AdoUrl, $clonePath)
    Invoke-Checked -FilePath "git" -Arguments @("log", "--oneline", "-5") -WorkingDirectory $clonePath
    Invoke-Checked -FilePath "git" -Arguments @("branch", "-a") -WorkingDirectory $clonePath
    Invoke-Checked -FilePath "git" -Arguments @("status", "--short") -WorkingDirectory $clonePath

    if ($PushTestBranch) {
        $timestamp = Get-Date -Format "yyyyMMddHHmmss"
        $branchName = "test/azure-devops-migration-$timestamp"
        $testFile = Join-Path $clonePath "migration-test.txt"
        Invoke-Checked -FilePath "git" -Arguments @("checkout", "-b", $branchName) -WorkingDirectory $clonePath
        "migration test $timestamp" | Set-Content -Path $testFile -Encoding ASCII
        Invoke-Checked -FilePath "git" -Arguments @("add", "migration-test.txt") -WorkingDirectory $clonePath
        Invoke-Checked -FilePath "git" -Arguments @("commit", "-m", "Test Azure DevOps migration") -WorkingDirectory $clonePath
        Invoke-Checked -FilePath "git" -Arguments @("push", "-u", "origin", $branchName) -WorkingDirectory $clonePath
        Invoke-Checked -FilePath "git" -Arguments @("push", "origin", "--delete", $branchName) -WorkingDirectory $clonePath
        Write-Host "Validated push permissions for $RepoName with temporary branch $branchName" -ForegroundColor Green
    }
}

$organizationUrl = Normalize-AdoOrganizationUrl -Value $Organization

Write-Host "Azure DevOps organization: $organizationUrl" -ForegroundColor Cyan
Write-Host "Azure DevOps project: $Project" -ForegroundColor Cyan
Write-Host "Projects path: $ProjectsPath" -ForegroundColor Cyan
Write-Host "Repos: $($Repos -join ', ')" -ForegroundColor Cyan

if (-not $SkipAdoSetup) {
    Ensure-AzureDevOpsExtension
    Invoke-Checked -FilePath "az" -Arguments @("devops", "configure", "--defaults", "organization=$organizationUrl", "project=$Project")

    if (-not $SkipProjectCreate) {
        Ensure-AdoProject -OrganizationUrl $organizationUrl -ProjectName $Project
    }
    if (-not $SkipRepoCreate) {
        foreach ($repo in $Repos) {
            Ensure-AdoRepo -OrganizationUrl $organizationUrl -ProjectName $Project -RepoName $repo
        }
    }
}

foreach ($repo in $Repos) {
    Assert-SourceRepoReady -RepoName $repo
}

foreach ($repo in $Repos) {
    $adoUrl = Get-AdoRepoUrl -OrganizationUrl $organizationUrl -ProjectName $Project -RepoName $repo
    if (-not $SkipMigration) {
        Push-SanitizedMirror -RepoName $repo -AdoUrl $adoUrl
        Set-AdoDefaultBranch -OrganizationUrl $organizationUrl -ProjectName $Project -RepoName $repo
    }
    if (-not $SkipRemoteUpdate) {
        Update-LocalRemote -RepoName $repo -AdoUrl $adoUrl
    }
    if (-not $SkipValidationClone) {
        Clone-ForValidation -RepoName $repo -AdoUrl $adoUrl
    }
}

Write-Host "Azure DevOps migration completed." -ForegroundColor Green
