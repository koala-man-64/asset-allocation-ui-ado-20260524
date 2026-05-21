from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path


def repo_root() -> Path:
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "package.json").exists() and (
            candidate / "azure-pipelines"
        ).is_dir():
            return candidate
    raise AssertionError("Could not resolve repository root from test path")


def contracts_version() -> str:
    package_json = json.loads(
        (repo_root() / "package.json").read_text(encoding="utf-8")
    )
    return package_json["dependencies"]["@asset-allocation/contracts"]


def runtime_common_version() -> str:
    release_text = workflow_text("release.yml")
    match = re.search(
        r"- name: RUNTIME_COMMON_VERSION\s+value: \"([0-9]+\.[0-9]+\.[0-9]+)\"",
        release_text,
        re.MULTILINE,
    )
    assert match is not None
    return match.group(1)


def workflow_text(name: str) -> str:
    return (repo_root() / "azure-pipelines" / name).read_text(encoding="utf-8")


def azure_pipeline_text(name: str) -> str:
    return (repo_root() / "azure-pipelines" / name).read_text(encoding="utf-8")


def test_package_json_uses_versioned_contracts_dependency() -> None:
    text = (repo_root() / "package.json").read_text(encoding="utf-8")
    assert f'"@asset-allocation/contracts": "{contracts_version()}"' in text
    assert "file:../asset-allocation-contracts/ts" not in text


def test_lockfile_uses_published_contracts_package() -> None:
    version = contracts_version()
    text = (repo_root() / "pnpm-lock.yaml").read_text(encoding="utf-8")
    assert f"specifier: {version}" in text
    assert f"version: {version}" in text
    assert f"@asset-allocation/contracts@{version}" in text
    assert "file:../asset-allocation-contracts/ts" not in text
    assert "directory: ../asset-allocation-contracts/ts" not in text


def test_broker_account_types_flow_through_published_contracts() -> None:
    text = (repo_root() / "src" / "types" / "brokerAccounts.ts").read_text(
        encoding="utf-8"
    )
    assert "from '@asset-allocation/contracts'" in text
    assert "BrokerAccountConfiguration" in text
    assert "BrokerTradingPolicyUpdateRequest" in text


def test_ui_dockerfile_does_not_copy_contracts_repo() -> None:
    text = (repo_root() / "Dockerfile").read_text(encoding="utf-8")
    assert "COPY asset-allocation-contracts/" not in text
    assert "COPY asset-allocation-ui/" not in text
    assert "COPY package.json pnpm-lock.yaml ./" in text
    assert "COPY nginx.conf /etc/nginx/templates/default.conf.template" in text
    assert (
        "COPY docker/write-ui-runtime-config.sh /docker-entrypoint.d/30-write-ui-runtime-config.sh"
        in text
    )
    assert "required=true" in text
    assert "pnpm install --frozen-lockfile" in text


def test_docker_build_context_excludes_authenticated_npmrc() -> None:
    ignored = {
        line.strip()
        for line in (repo_root() / ".dockerignore")
        .read_text(encoding="utf-8")
        .splitlines()
        if line.strip() and not line.strip().startswith("#")
    }
    assert ".npmrc" in ignored
    assert ".env" in ignored
    assert ".env.*" in ignored
    assert "!.env.template" in ignored


def test_ci_workflow_uses_registry_auth_without_contracts_checkout() -> None:
    text = workflow_text("ci.yml")
    template = workflow_text("templates/ui-node-auth.yml")
    assert "Checkout contracts repository" not in text
    assert "template: templates/ui-pnpm-validation.yml" in text
    assert "npmAuthenticate@0" in template


def test_node_auth_template_installs_configured_node_before_validation() -> None:
    template = workflow_text("templates/ui-node-auth.yml")
    assert "task: NodeTool@0" in template
    assert "versionSpec: ${{ parameters.nodeVersion }}" in template
    assert template.index("task: NodeTool@0") < template.index("node --version")


def test_security_workflow_scans_lockfile_without_registry_auth() -> None:
    text = workflow_text("security.yml")
    security_stage = text.split("- stage: Security", 1)[1]

    assert "Checkout contracts repository" not in text
    assert "file:/workspace/asset-allocation-contracts/ts" not in text
    assert "file:../asset-allocation-contracts/ts" not in text
    assert "pnpm-lock.yaml" in text
    assert "OSV_SCANNER_VERSION" in text
    assert "npmAuthenticate@0" in workflow_text("templates/ui-node-auth.yml")
    assert "pnpm install --frozen-lockfile" not in security_stage


def test_release_workflow_uses_registry_auth_without_contracts_checkout() -> None:
    release_text = workflow_text("release.yml")
    assert "Checkout contracts repository" not in release_text
    assert "template: templates/ui-node-auth.yml" in release_text
    assert "template: templates/ui-pnpm-validation.yml" not in release_text
    assert '--secret "id=npmrc,src=.npmrc"' in release_text
    assert "--file Dockerfile" in release_text
    assert "secrets.NPMRC" not in release_text


def test_azure_release_build_uses_repo_root_docker_context() -> None:
    release_text = azure_pipeline_text("release.yml")
    assert "--file Dockerfile" in release_text
    assert '--secret "id=npmrc,src=.npmrc"' in release_text
    assert re.search(r'--secret "id=npmrc,src=\.npmrc" \\\n\s+\.', release_text)


def test_release_manifest_tracks_runtime_common_version() -> None:
    release_text = workflow_text("release.yml")
    version = runtime_common_version()

    assert "name: RUNTIME_COMMON_VERSION" in release_text
    assert re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
    assert f'value: "{version}"' in release_text
    assert '"runtime_common": os.environ["RUNTIME_COMMON_VERSION"]' in release_text
    assert '"runtime_common": None' not in release_text


def test_contracts_compat_workflow_is_the_only_checkout_exception() -> None:
    text = workflow_text("contracts-compat.yml")
    assert "git://AdaptiveAssetAllocation/asset-allocation-contracts" in text
    assert "pnpm install --frozen-lockfile" in text
    assert "file:$(Pipeline.Workspace)/asset-allocation-contracts/ts" in text
    assert "node --input-type=module -e" in text
    assert "compat_dir=/tmp/asset-allocation-ui-compat" in text
    assert "pnpm install --no-frozen-lockfile" in text
    assert "pnpm add --no-save /workspace/asset-allocation-contracts/ts" not in text
    assert "CONTRACTS_VERSION_INPUT" not in text
    assert "pnpm install --lockfile-only --no-frozen-lockfile" in text
    assert "template: templates/ui-node-auth.yml" in text
    assert "npmrcPath: $(Pipeline.Workspace)/asset-allocation-ui/.npmrc" in text
    assert "git push origin" not in text


def test_contracts_compat_pipelines_pin_release_without_heredoc() -> None:
    workflow = workflow_text("contracts-compat.yml")
    pipeline = azure_pipeline_text("contracts-compat.yml")
    assert "python - <<'PY'" not in workflow
    assert "python - <<'PY'" not in pipeline
    assert "scripts/pin_contracts_version.py" in workflow
    assert "scripts/pin_contracts_version.py" in pipeline
    assert "contractsVersion" not in pipeline
    assert "asset-allocation-contracts@main" in pipeline
    assert "npm view @asset-allocation/contracts version" in pipeline
    assert "CONTRACTS_VERSION_INPUT" not in pipeline


def test_pin_contracts_version_script_updates_dependency(tmp_path: Path) -> None:
    package_json = tmp_path / "package.json"
    package_json.write_text(
        json.dumps(
            {
                "dependencies": {
                    "@asset-allocation/contracts": "1.0.0",
                    "react": "19.2.4",
                }
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    subprocess.run(
        [
            sys.executable,
            str(repo_root() / "scripts" / "pin_contracts_version.py"),
            "--package-json",
            str(package_json),
            "--version",
            "3.21.1",
        ],
        check=True,
    )

    updated = json.loads(package_json.read_text(encoding="utf-8"))
    assert updated["dependencies"]["@asset-allocation/contracts"] == "3.21.1"
    assert updated["dependencies"]["react"] == "19.2.4"
