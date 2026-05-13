from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest


def repo_root() -> Path:
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "package.json").exists() and (
            candidate / "azure-pipelines"
        ).is_dir():
            return candidate
    raise AssertionError("Could not resolve repository root from test path")


def load_validator_module():
    module_path = repo_root() / "scripts" / "validate_azure_devops_deploy_vars.py"
    spec = importlib.util.spec_from_file_location(
        "validate_azure_devops_deploy_vars", module_path
    )
    if spec is None or spec.loader is None:
        raise AssertionError(f"Could not load module spec for {module_path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def base_vars() -> dict[str, str]:
    return {
        "AZURE_CLIENT_ID": "client-id",
        "AZURE_TENANT_ID": "tenant-id",
        "AZURE_SUBSCRIPTION_ID": "subscription-id",
        "RESOURCE_GROUP": "resource-group",
        "ACR_NAME": "assetallocationacr",
        "CONTAINER_APPS_ENVIRONMENT_NAME": "asset-allocation-env",
        "SERVICE_ACCOUNT_NAME": "asset-allocation-sa",
        "UI_APP_NAME": "asset-allocation-ui",
        "API_UPSTREAM": "asset-allocation-api.example.com",
        "API_UPSTREAM_SCHEME": "https",
        "UI_ALLOWED_INGRESS_CIDRS": "203.0.113.10/32,198.51.100.0/24",
        "UI_OAUTH2_PROXY_CLIENT_ID": "confidential-client-id",
        "UI_OAUTH2_PROXY_REDIRECT_URL": "https://asset-allocation-ui.example.com/oauth2/callback",
        "UI_OAUTH2_PROXY_OIDC_ISSUER_URL": "https://login.microsoftonline.com/example/v2.0",
        "UI_OAUTH2_PROXY_SCOPE": "openid profile email api://asset-allocation-api/user_impersonation",
        "UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE": "api://asset-allocation-api",
        "UI_OAUTH2_PROXY_CLIENT_SECRET": "client-secret",
        "UI_OAUTH2_PROXY_COOKIE_SECRET": "0123456789abcdef0123456789abcdef",
    }


def test_validator_requires_oidc_repo_vars() -> None:
    validator = load_validator_module()

    with pytest.raises(validator.ValidationError) as excinfo:
        validator.validate_repo_variables(
            {
                **base_vars(),
            },
            "prod-runtime",
        )

    message = str(excinfo.value)
    assert "UI_OIDC_AUTHORITY" in message
    assert "UI_OIDC_CLIENT_ID" in message
    assert "UI_OIDC_SCOPES" in message


def test_validator_requires_ingress_allowlist_repo_var() -> None:
    validator = load_validator_module()

    with pytest.raises(validator.ValidationError) as excinfo:
        validator.validate_repo_variables(
            {
                **base_vars(),
                "UI_ALLOWED_INGRESS_CIDRS": "",
                "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example",
                "UI_OIDC_CLIENT_ID": "example-client-id",
                "UI_OIDC_SCOPES": "openid profile",
            },
            "prod-runtime",
        )

    assert "UI_ALLOWED_INGRESS_CIDRS" in str(excinfo.value)


def test_parse_variable_map_json_normalizes_keys_and_values() -> None:
    validator = load_validator_module()

    parsed = validator.parse_variable_map_json(
        '{" UI_OIDC_AUTHORITY ":" https://login.microsoftonline.com/example ","UI_ALLOWED_INGRESS_CIDRS":" 203.0.113.10/32 "}'
    )

    assert parsed == {
        "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example",
        "UI_ALLOWED_INGRESS_CIDRS": "203.0.113.10/32",
    }


def test_validator_rejects_url_form_ui_public_hostname() -> None:
    validator = load_validator_module()

    with pytest.raises(validator.ValidationError) as excinfo:
        validator.validate_repo_variables(
            {
                **base_vars(),
                "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example",
                "UI_OIDC_CLIENT_ID": "example-client-id",
                "UI_OIDC_SCOPES": "openid profile",
                "UI_PUBLIC_HOSTNAME": "https://app.example.com/auth/callback",
            },
            "prod-runtime",
        )

    assert "UI_PUBLIC_HOSTNAME must be a bare hostname" in str(excinfo.value)


def test_validator_allows_blank_or_bare_ui_public_hostname() -> None:
    validator = load_validator_module()

    valid = {
        **base_vars(),
        "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example",
        "UI_OIDC_CLIENT_ID": "example-client-id",
        "UI_OIDC_SCOPES": "openid profile",
    }
    validator.validate_repo_variables(
        {**valid, "UI_PUBLIC_HOSTNAME": "$(UI_PUBLIC_HOSTNAME)"},
        "prod-runtime",
    )
    validator.validate_repo_variables(
        {**valid, "UI_PUBLIC_HOSTNAME": "app.example.com"},
        "prod-runtime",
    )


def test_validator_rejects_invalid_ui_public_hostname() -> None:
    validator = load_validator_module()

    with pytest.raises(validator.ValidationError) as excinfo:
        validator.validate_repo_variables(
            {
                **base_vars(),
                "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example",
                "UI_OIDC_CLIENT_ID": "example-client-id",
                "UI_OIDC_SCOPES": "openid profile",
                "UI_PUBLIC_HOSTNAME": "not a host",
            },
            "prod-runtime",
        )

    assert "UI_PUBLIC_HOSTNAME must be a valid DNS hostname" in str(excinfo.value)
