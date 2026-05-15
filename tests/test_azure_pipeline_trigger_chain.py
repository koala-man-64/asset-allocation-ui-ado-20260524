from __future__ import annotations

from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[1]
MAIN_PIPELINE_TRIGGER = (
    "      trigger:\n        branches:\n          include:\n            - main"
)


def read(path: str) -> str:
    return (REPO_ROOT / path).read_text(encoding="utf-8")


def pipeline_resource_block(text: str, alias: str) -> str:
    marker = f"    - pipeline: {alias}\n"
    start = text.index(marker)
    next_resource = text.find("\n    - pipeline:", start + len(marker))
    next_section = text.find("\npool:", start + len(marker))
    candidates = [idx for idx in (next_resource, next_section) if idx != -1]
    end = min(candidates) if candidates else len(text)
    return text[start:end]


def test_release_is_triggered_by_ui_ci_only() -> None:
    release = read("azure-pipelines/release.yml")

    assert "\ntrigger: none\npr: none\n" in release
    assert release.count(MAIN_PIPELINE_TRIGGER) == 1
    assert "source: asset-allocation-ui-ci" in pipeline_resource_block(release, "uiCi")
    assert MAIN_PIPELINE_TRIGGER in pipeline_resource_block(release, "uiCi")


def test_release_build_does_not_require_environment_approval() -> None:
    release = read("azure-pipelines/release.yml")

    assert "- job: PublishUiImage" in release
    assert "- deployment: PublishUiImage" not in release
    assert "environment: prod-acr-release" not in release


def test_deploy_is_triggered_by_ui_release_only() -> None:
    deploy = read("azure-pipelines/deploy-prod.yml")

    assert "\ntrigger: none\npr: none\n" in deploy
    assert deploy.count(MAIN_PIPELINE_TRIGGER) == 1
    assert "source: asset-allocation-ui-release" in pipeline_resource_block(
        deploy, "uiRelease"
    )
    assert MAIN_PIPELINE_TRIGGER in pipeline_resource_block(deploy, "uiRelease")


def test_control_plane_deploy_resource_is_not_a_trigger() -> None:
    deploy = read("azure-pipelines/deploy-prod.yml")
    control_plane = pipeline_resource_block(deploy, "controlPlaneDeploy")

    assert "source: asset-allocation-control-plane-deploy-prod" in control_plane
    assert "      trigger: none" in control_plane


def test_production_deploy_remains_environment_approval_gated() -> None:
    deploy_template = read("azure-pipelines/templates/deploy-ui-runtime.yml")

    assert "- deployment: DeployUiRuntime" in deploy_template
    assert "environment: prod-ui" in deploy_template


def test_contracts_prerequisite_stage_precedes_dependent_workflows() -> None:
    workflows = {
        "azure-pipelines/ci.yml": "Validate",
        "azure-pipelines/contracts-compat.yml": "Compatibility",
        "azure-pipelines/security.yml": "Security",
        "azure-pipelines/release.yml": "Release",
    }

    for path, dependent_stage in workflows.items():
        text = read(path)
        assert "- stage: ContractsPrerequisite" in text
        assert f"- stage: {dependent_stage}" in text
        assert "dependsOn: ContractsPrerequisite" in text
        assert "@asset-allocation/contracts" in text
        assert "template: templates/ui-node-auth.yml" in text
        assert text.index("- stage: ContractsPrerequisite") < text.index(
            f"- stage: {dependent_stage}"
        )


def test_ui_does_not_add_runtime_common_prerequisite_stage() -> None:
    for path in (
        "azure-pipelines/ci.yml",
        "azure-pipelines/contracts-compat.yml",
        "azure-pipelines/security.yml",
        "azure-pipelines/release.yml",
        "azure-pipelines/deploy-prod.yml",
    ):
        assert "- stage: RuntimeCommonPrerequisite" not in read(path)
