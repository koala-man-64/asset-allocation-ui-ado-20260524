from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Mapping


TRUTHY_VALUES = {"1", "true", "yes", "y", "on", "t"}
AUTH_PROVIDERS = {"disabled", "oidc"}
PROD_RUNTIME_ALWAYS_REQUIRED = (
    "AZURE_TENANT_ID",
    "AZURE_SUBSCRIPTION_ID",
    "RESOURCE_GROUP",
    "ACR_NAME",
    "CONTAINER_APPS_ENVIRONMENT_NAME",
    "SERVICE_ACCOUNT_NAME",
    "UI_APP_NAME",
    "API_UPSTREAM",
    "API_UPSTREAM_SCHEME",
    "UI_AUTH_ENABLED",
    "UI_AUTH_PROVIDER",
    "UI_ALLOWED_INGRESS_CIDRS",
)
PROD_RUNTIME_OIDC_REQUIRED = (
    "UI_OIDC_AUTHORITY",
    "UI_OIDC_CLIENT_ID",
    "UI_OIDC_SCOPES",
)


class ValidationError(RuntimeError):
    """Raised when required Azure DevOps deploy variables are missing."""


def normalize_text(value: object) -> str:
    return str(value or "").replace("\ufeff", "").strip()


def parse_bool(value: object) -> bool:
    return normalize_text(value).lower() in TRUTHY_VALUES


def parse_variable_map_json(raw_json: str) -> dict[str, str]:
    try:
        payload = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise ValidationError("--vars-json did not contain valid JSON.") from exc

    if not isinstance(payload, Mapping):
        raise ValidationError("--vars-json must decode to a JSON object.")

    return {
        normalize_text(name): normalize_text(value)
        for name, value in payload.items()
        if normalize_text(name)
    }


def missing_prod_runtime_vars(variable_map: Mapping[str, str]) -> list[str]:
    missing = [
        name
        for name in PROD_RUNTIME_ALWAYS_REQUIRED
        if not normalize_text(variable_map.get(name, ""))
    ]

    auth_provider = normalize_text(variable_map.get("UI_AUTH_PROVIDER")).lower()
    if auth_provider and auth_provider not in AUTH_PROVIDERS:
        raise ValidationError("UI_AUTH_PROVIDER must be one of disabled or oidc.")

    if parse_bool(variable_map.get("UI_AUTH_ENABLED")):
        if auth_provider != "oidc":
            raise ValidationError(
                "UI_AUTH_PROVIDER must be oidc when UI_AUTH_ENABLED=true."
            )
        missing.extend(
            name
            for name in PROD_RUNTIME_OIDC_REQUIRED
            if not normalize_text(variable_map.get(name, ""))
        )
    elif auth_provider != "disabled":
        raise ValidationError(
            "UI_AUTH_PROVIDER must be disabled when UI_AUTH_ENABLED is false."
        )
    return missing


def validate_repo_variables(variable_map: Mapping[str, str], mode: str) -> None:
    if mode != "prod-runtime":
        raise ValidationError(f"Unsupported validation mode: {mode}")

    missing = missing_prod_runtime_vars(variable_map)
    if missing:
        raise ValidationError(
            "Missing required Azure DevOps deploy variables for prod-runtime: "
            + ", ".join(sorted(dict.fromkeys(missing)))
        )


def build_argument_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Validate required Azure DevOps variables for UI deployment pipelines."
    )
    parser.add_argument(
        "--mode",
        required=True,
        choices=("prod-runtime",),
        help="Validation rule set to enforce.",
    )
    parser.add_argument(
        "--vars-json",
        required=True,
        help="JSON object containing Azure DevOps variables.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_argument_parser()
    args = parser.parse_args(argv)

    try:
        variable_map = parse_variable_map_json(args.vars_json)
        validate_repo_variables(variable_map, args.mode)
    except ValidationError as exc:
        print(str(exc), file=sys.stderr)
        return 1

    print(f"Validated Azure DevOps deploy variables for {args.mode}")
    print(f"UI_AUTH_ENABLED={variable_map.get('UI_AUTH_ENABLED', '')}")
    print(f"UI_AUTH_PROVIDER={variable_map.get('UI_AUTH_PROVIDER', '')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
