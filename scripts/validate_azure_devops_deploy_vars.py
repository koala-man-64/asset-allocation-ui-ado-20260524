from __future__ import annotations

import argparse
import json
import re
import sys
from collections.abc import Mapping
from urllib.parse import urlparse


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
    "UI_ALLOWED_INGRESS_CIDRS",
    "UI_OIDC_AUTHORITY",
    "UI_OIDC_CLIENT_ID",
    "UI_OIDC_SCOPES",
    "UI_OAUTH2_PROXY_CLIENT_ID",
    "UI_OAUTH2_PROXY_REDIRECT_URL",
    "UI_OAUTH2_PROXY_OIDC_ISSUER_URL",
    "UI_OAUTH2_PROXY_SCOPE",
    "UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE",
    "UI_OAUTH2_PROXY_CLIENT_SECRET",
    "UI_OAUTH2_PROXY_COOKIE_SECRET",
)

OPTIONAL_BARE_HOSTNAME_VARS = ("UI_PUBLIC_HOSTNAME",)
OAUTH2_CALLBACK_PATH = "/oauth2/callback"
BARE_HOSTNAME_PATTERN = re.compile(
    r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)


class ValidationError(RuntimeError):
    """Raised when required Azure DevOps deploy variables are missing."""


def normalize_text(value: object) -> str:
    return str(value or "").replace("\ufeff", "").strip()


def normalize_optional_text(value: object) -> str:
    normalized = normalize_text(value)
    if normalized.startswith("$(") and normalized.endswith(")"):
        return ""
    return normalized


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
    return [
        name
        for name in PROD_RUNTIME_ALWAYS_REQUIRED
        if not normalize_text(variable_map.get(name, ""))
    ]


def validate_repo_variables(variable_map: Mapping[str, str], mode: str) -> None:
    if mode != "prod-runtime":
        raise ValidationError(f"Unsupported validation mode: {mode}")

    missing = missing_prod_runtime_vars(variable_map)
    if missing:
        raise ValidationError(
            "Missing required Azure DevOps deploy variables for prod-runtime: "
            + ", ".join(sorted(dict.fromkeys(missing)))
        )

    for name in OPTIONAL_BARE_HOSTNAME_VARS:
        value = normalize_optional_text(variable_map.get(name, ""))
        if not value:
            continue
        parsed = urlparse(value)
        if (
            parsed.scheme
            or parsed.netloc
            or any(marker in value for marker in ("/", "?", "#"))
        ):
            raise ValidationError(
                f"{name} must be a bare hostname without scheme, path, query, or fragment."
            )
        if not BARE_HOSTNAME_PATTERN.match(value):
            raise ValidationError(f"{name} must be a valid DNS hostname.")

    redirect_url = normalize_text(variable_map.get("UI_OAUTH2_PROXY_REDIRECT_URL", ""))
    parsed_redirect_url = urlparse(redirect_url)
    if parsed_redirect_url.scheme != "https" or not parsed_redirect_url.netloc:
        raise ValidationError(
            "UI_OAUTH2_PROXY_REDIRECT_URL must be an absolute https URL."
        )
    if parsed_redirect_url.path.rstrip("/") != OAUTH2_CALLBACK_PATH:
        raise ValidationError(
            f"UI_OAUTH2_PROXY_REDIRECT_URL must end with {OAUTH2_CALLBACK_PATH}."
        )

    issuer_url = normalize_text(variable_map.get("UI_OAUTH2_PROXY_OIDC_ISSUER_URL", ""))
    parsed_issuer_url = urlparse(issuer_url)
    if parsed_issuer_url.scheme != "https" or not parsed_issuer_url.netloc:
        raise ValidationError(
            "UI_OAUTH2_PROXY_OIDC_ISSUER_URL must be an absolute https issuer URL."
        )

    scope = normalize_text(variable_map.get("UI_OAUTH2_PROXY_SCOPE", ""))
    if "openid" not in {
        chunk.strip().lower() for chunk in scope.replace(",", " ").split()
    }:
        raise ValidationError("UI_OAUTH2_PROXY_SCOPE must include openid.")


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
    print("UI auth: OIDC-only runtime variables verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
