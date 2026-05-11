from __future__ import annotations

import json
from pathlib import Path
import subprocess
import sys


def repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def _scanner(*paths: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            sys.executable,
            str(repo_root() / "scripts" / "azure-devops" / "assert_clean_artifacts.py"),
            *(str(path) for path in paths),
        ],
        check=False,
        capture_output=True,
        text=True,
    )


def test_clean_artifact_scanner_rejects_secret_patterns(tmp_path: Path) -> None:
    secret_like = tmp_path / "rendered.yaml"
    secret_like.write_text(
        "\n".join(
            [
                "connection: "
                + "DefaultEndpointsProtocol=https;AccountName=test;Account"
                + "Key=fake;",
                "dsn: " + "postgresql://user:" + "pass@localhost:5432/asset_allocation",
                "key: " + "-----BEGIN " + "PRIVATE KEY-----",
            ]
        ),
        encoding="utf-8",
    )

    completed = _scanner(tmp_path)

    assert completed.returncode == 1
    assert "Refusing to publish secret-bearing artifacts" in completed.stderr


def test_clean_artifact_scanner_allows_sanitized_deploy_provenance(
    tmp_path: Path,
) -> None:
    evidence_dir = tmp_path / "deploy-support"
    evidence_dir.mkdir()
    (evidence_dir / "deploy-provenance.json").write_text(
        json.dumps(
            {
                "image_digest": "registry.azurecr.io/asset-allocation-ui@sha256:"
                + "a" * 64,
                "build_id": "352",
                "source_sha": "b" * 40,
                "previous_image": "registry.azurecr.io/asset-allocation-ui@sha256:"
                + "c" * 64,
                "actual_image": "registry.azurecr.io/asset-allocation-ui@sha256:"
                + "a" * 64,
                "latest_revision": "asset-allocation-ui--0000042",
                "latest_ready_revision": "asset-allocation-ui--0000042",
                "revision_health_state": "Healthy",
                "smoke_mode": "public_ingress_endpoint_curl",
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    completed = _scanner(evidence_dir)

    assert completed.returncode == 0
    assert completed.stderr == ""
