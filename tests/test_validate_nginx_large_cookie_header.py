from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from unittest.mock import patch


def repo_root() -> Path:
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "package.json").exists() and (
            candidate / "azure-pipelines"
        ).is_dir():
            return candidate
    raise AssertionError("Could not resolve repository root from test path")


def load_probe_module():
    module_path = repo_root() / "scripts" / "validate_nginx_large_cookie_header.py"
    spec = importlib.util.spec_from_file_location(
        "validate_nginx_large_cookie_header", module_path
    )
    if spec is None or spec.loader is None:
        raise AssertionError(f"Could not load module spec for {module_path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


class MockResponse:
    status = 200
    reason = "OK"

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        return None


def test_probe_sends_large_edge_session_cookie() -> None:
    probe = load_probe_module()
    captured = {}

    def fake_urlopen(request, timeout):
        captured["headers"] = dict(request.header_items())
        captured["url"] = request.full_url
        captured["timeout"] = timeout
        return MockResponse()

    with patch.object(probe.urllib.request, "urlopen", side_effect=fake_urlopen):
        result = probe.probe_large_cookie(
            "https://asset-allocation.example.com",
            "/ui-config.js",
            128,
            5.0,
        )

    assert result.status == 200
    assert result.url == "https://asset-allocation.example.com/ui-config.js"
    assert captured["headers"]["Cookie"] == "__Host-aa_edge_session=" + ("x" * 128)
    assert captured["timeout"] == 5.0


def test_probe_fails_on_request_header_rejection() -> None:
    probe = load_probe_module()

    def fake_urlopen(request, timeout):
        raise probe.urllib.error.HTTPError(
            request.full_url,
            431,
            "Request Header Fields Too Large",
            None,
            None,
        )

    with patch.object(probe.urllib.request, "urlopen", side_effect=fake_urlopen):
        result = probe.probe_large_cookie(
            "https://asset-allocation.example.com",
            "/ui-config.js",
            128,
            5.0,
        )

    assert result.status == 431
    with patch.object(probe.urllib.request, "urlopen", side_effect=fake_urlopen):
        assert (
            probe.main(
                [
                    "--ui-origin",
                    "https://asset-allocation.example.com",
                    "--cookie-size",
                    "128",
                ]
            )
            == 1
        )
