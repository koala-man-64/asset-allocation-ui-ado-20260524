from __future__ import annotations

import csv
import os
import re
import shutil
import subprocess
from pathlib import Path


WORKFLOW_VAR_PATTERN = re.compile(r"\bvars\.([A-Z][A-Z0-9_]+)\b")
WORKFLOW_SECRET_PATTERN = re.compile(r"\bsecrets\.([A-Z][A-Z0-9_]+)\b")


def repo_root() -> Path:
    for candidate in Path(__file__).resolve().parents:
        if (candidate / "package.json").exists() and (
            candidate / "azure-pipelines"
        ).is_dir():
            return candidate
    raise AssertionError("Could not resolve repository root from test path")


def contract_rows() -> list[dict[str, str]]:
    path = repo_root() / "docs" / "ops" / "env-contract.csv"
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def contract_map() -> dict[str, dict[str, str]]:
    return {row["name"]: row for row in contract_rows()}


def template_contract_rows() -> list[dict[str, str]]:
    return [row for row in contract_rows() if row["template"] == "true"]


def env_keys(path: Path) -> set[str]:
    keys: set[str] = set()
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        keys.add(line.split("=", 1)[0].strip())
    return keys


def workflow_refs(pattern: re.Pattern[str]) -> set[str]:
    refs: set[str] = set()
    for path in (repo_root() / "azure-pipelines").rglob("*.yml"):
        refs.update(pattern.findall(path.read_text(encoding="utf-8")))
    return refs


def workflow_text(name: str) -> str:
    path = repo_root() / "azure-pipelines" / name
    if not path.exists():
        path = repo_root() / "azure-pipelines" / "templates" / name
    return path.read_text(encoding="utf-8")


def nginx_location_block(text: str, marker: str) -> str:
    start = text.index(marker)
    next_location = text.find("\n  location ", start + len(marker))
    if next_location == -1:
        next_location = text.find("\n}", start)
    return text[start:next_location]


def powershell_exe() -> str:
    for candidate in ("pwsh", "powershell"):
        try:
            subprocess.run(
                [
                    candidate,
                    "-NoProfile",
                    "-Command",
                    "$PSVersionTable.PSVersion.ToString()",
                ],
                check=True,
                capture_output=True,
                text=True,
            )
            return candidate
        except Exception:
            continue
    raise AssertionError("PowerShell executable not found for setup-env dry-run test")


SYNTHETIC_ENV_VALUES = {
    "AZURE_CLIENT_ID": "test-client-id",
    "AZURE_TENANT_ID": "test-tenant-id",
    "AZURE_SUBSCRIPTION_ID": "test-subscription-id",
    "RESOURCE_GROUP": "test-resource-group",
    "ACR_NAME": "testacr",
    "ACR_PULL_IDENTITY_NAME": "test-acr-pull-identity",
    "CONTAINER_APPS_ENVIRONMENT_NAME": "test-container-apps-env",
    "SERVICE_ACCOUNT_NAME": "test-service-account",
    "UI_APP_NAME": "test-ui-app",
    "UI_PUBLIC_HOSTNAME": "asset-allocation.example.com",
    "CONTRACTS_REPOSITORY": "example/asset-allocation-contracts",
    "CONTRACTS_REF": "main",
    "API_UPSTREAM": "example.internal.test",
    "API_UPSTREAM_SCHEME": "https",
    "UI_ALLOWED_INGRESS_CIDRS": "203.0.113.10/32,198.51.100.0/24",
    "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example-tenant",
    "UI_OIDC_CLIENT_ID": "example-client-id",
    "UI_OIDC_SCOPES": "openid profile api://asset-allocation-api/user_impersonation",
    "UI_OIDC_AUDIENCE": "api://asset-allocation-api",
    "UI_OAUTH2_PROXY_CLIENT_ID": "example-confidential-client-id",
    "UI_OAUTH2_PROXY_REDIRECT_URL": "https://asset-allocation.example.com/oauth2/callback",
    "UI_OAUTH2_PROXY_OIDC_ISSUER_URL": "https://login.microsoftonline.com/example-tenant/v2.0",
    "UI_OAUTH2_PROXY_SCOPE": "openid profile email api://asset-allocation-api/user_impersonation",
    "UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE": "api://asset-allocation-api",
    "UI_OAUTH2_PROXY_CLIENT_SECRET": "example-client-secret",
    "UI_OAUTH2_PROXY_COOKIE_SECRET": "0123456789abcdef0123456789abcdef",
}


def write_synthetic_env_file(path: Path) -> None:
    contract_names = [row["name"] for row in template_contract_rows()]
    missing = [name for name in contract_names if name not in SYNTHETIC_ENV_VALUES]
    extra = sorted(set(SYNTHETIC_ENV_VALUES) - set(contract_names))
    empty = [name for name in contract_names if not SYNTHETIC_ENV_VALUES.get(name)]

    assert not missing, f"Missing synthetic env values for contract keys: {missing}"
    assert not extra, f"Synthetic env values contain undocumented keys: {extra}"
    assert not empty, (
        f"Synthetic env values must be non-empty for contract keys: {empty}"
    )

    lines = [f"{name}={SYNTHETIC_ENV_VALUES[name]}" for name in contract_names]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def test_template_matches_contract_surface() -> None:
    assert env_keys(repo_root() / ".env.template") == {
        row["name"] for row in template_contract_rows()
    }


def test_workflow_refs_are_documented() -> None:
    contract = contract_map()
    for name in workflow_refs(WORKFLOW_VAR_PATTERN):
        assert name in contract
        assert contract[name]["ado_storage"] in {"variable", "feed"}
    for name in workflow_refs(WORKFLOW_SECRET_PATTERN):
        assert name in contract
        assert contract[name]["ado_storage"] in {"secret", "keyvault", "feed"}


def test_ui_repo_has_bootstrap_scripts_and_no_shared_provisioner() -> None:
    scripts_dir = repo_root() / "scripts"
    assert (scripts_dir / "setup-env.ps1").exists()
    assert (scripts_dir / "sync-all-to-azure-devops.ps1").exists()
    assert (scripts_dir / "validate_deployed_ui_assets.py").exists()
    assert (scripts_dir / "validate_deployed_ui_oidc.py").exists()
    assert (scripts_dir / "validate_nginx_large_cookie_header.py").exists()
    assert (scripts_dir / "validate_azure_devops_deploy_vars.py").exists()
    assert not (scripts_dir / "provision_azure.ps1").exists()


def test_sync_all_to_azure_devops_uses_az_variable_group_cli() -> None:
    text = (repo_root() / "scripts" / "sync-all-to-azure-devops.ps1").read_text(
        encoding="utf-8"
    )
    assert "az pipelines variable-group variable update" in text
    assert "az pipelines variable-group variable create" in text
    assert "Skipping Key Vault-backed secret" in text


def test_ui_deploy_workflow_is_release_driven_and_uses_repo_var() -> None:
    text = workflow_text("deploy-prod.yml")
    assert "trigger: none" in text
    assert "pr: none" in text
    assert "pipeline: uiRelease" in text
    assert "source: asset-allocation-ui-release" in text
    assert "pipeline: controlPlaneDeploy" in text
    assert "source: asset-allocation-control-plane-deploy-prod" in text
    assert "download: uiRelease" in text
    assert "release-manifest.json" in text
    assert (
        "releaseSourceSha: $[ stageDependencies.Resolve.ResolveImage.outputs['manifest.releaseSourceSha'] ]"
        in text
    )
    assert "releaseSourceSha: $(releaseSourceSha)" in text
    assert "templates/deploy-ui-runtime.yml" in text
    assert "az acr repository show-manifests" not in text


def test_ui_runtime_deploy_workflow_uses_repo_var_only() -> None:
    text = workflow_text("deploy-ui-runtime.yml")
    assert "parameters:" in text
    assert "imageDigest" in text
    assert "releaseSourceSha" in text
    assert '"UI_PUBLIC_HOSTNAME": "$(UI_PUBLIC_HOSTNAME)"' in text
    assert '"API_UPSTREAM": "$(API_UPSTREAM)"' in text
    assert '"API_UPSTREAM_SCHEME": "$(API_UPSTREAM_SCHEME)"' in text
    assert '"UI_ALLOWED_INGRESS_CIDRS": "$(UI_ALLOWED_INGRESS_CIDRS)"' in text
    assert '"UI_OIDC_AUTHORITY": "$(UI_OIDC_AUTHORITY)"' in text
    assert '"UI_OIDC_CLIENT_ID": "$(UI_OIDC_CLIENT_ID)"' in text
    assert '"UI_OIDC_SCOPES": "$(UI_OIDC_SCOPES)"' in text
    assert '"UI_OAUTH2_PROXY_CLIENT_ID": "$(UI_OAUTH2_PROXY_CLIENT_ID)"' in text
    assert '"UI_OAUTH2_PROXY_REDIRECT_URL": "$(UI_OAUTH2_PROXY_REDIRECT_URL)"' in text
    assert (
        '"UI_OAUTH2_PROXY_OIDC_ISSUER_URL": "$(UI_OAUTH2_PROXY_OIDC_ISSUER_URL)"'
        in text
    )
    assert '"UI_OAUTH2_PROXY_SCOPE": "$(UI_OAUTH2_PROXY_SCOPE)"' in text
    assert (
        '"UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE": "$(UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE)"'
        in text
    )
    assert '"UI_OAUTH2_PROXY_CLIENT_SECRET": "$(UI_OAUTH2_PROXY_CLIENT_SECRET)"' in text
    assert '"UI_OAUTH2_PROXY_COOKIE_SECRET": "$(UI_OAUTH2_PROXY_COOKIE_SECRET)"' in text
    assert "contracts_version" not in text


def test_ui_runtime_deploy_stamps_container_app_release_provenance_tags() -> None:
    text = workflow_text("deploy-ui-runtime.yml")

    assert ': "${release_source_sha:?releaseSourceSha parameter is required.}"' in text
    assert (
        'release_pipeline_name="${RESOURCES_PIPELINE_UIRELEASE_DEFINITIONNAME:-asset-allocation-ui-release}"'
        in text
    )
    assert '"aa_repo=asset-allocation-ui"' in text
    assert '"aa_source_sha=${release_source_sha}"' in text
    assert '"aa_image_digest=${image_digest}"' in text
    assert "az tag update \\" in text
    assert "--operation Merge \\" in text
    assert 'oauth2_proxy_image="$(az containerapp show' in text
    assert 'redis_sidecar_image="$(az containerapp show' in text
    assert (
        "--query \"properties.template.containers[?name=='oauth2-proxy'].image | [0]\""
        in text
    )
    assert (
        "--query \"properties.template.containers[?name=='oauth2-redis'].image | [0]\""
        in text
    )
    assert (
        "\\\"properties.template.containers[?name=='oauth2-proxy'].image | [0]\\\""
        not in text
    )
    assert (
        "\\\"properties.template.containers[?name=='oauth2-redis'].image | [0]\\\""
        not in text
    )
    assert "revision_wait_attempts=36" in text
    assert "revision_wait_delay_seconds=10" in text
    assert (
        'for revision_wait_attempt in $(seq 1 "${revision_wait_attempts}"); do' in text
    )
    assert (
        '[ "${latest_ready_revision}" = "${latest_revision}" ] && '
        '[ "${revision_health_state}" = "Healthy" ]' in text
    )
    assert (
        "Timed out waiting for latest UI revision to become ready and Healthy" in text
    )
    assert "Waiting for latest UI revision to become ready and Healthy" in text
    assert '"release_source_sha": os.environ["RELEASE_SOURCE_SHA"]' in text
    assert '"release_run_id": os.environ["DEPLOY_RELEASE_RUN_ID"]' in text
    assert '"deploy_run_id": os.environ["DEPLOY_DEPLOY_RUN_ID"]' in text
    assert '"trigger_kind": os.environ["DEPLOY_TRIGGER_KIND"]' in text
    assert (
        '"trigger_source_pipeline": os.environ["DEPLOY_TRIGGER_SOURCE_PIPELINE"]'
        in text
    )
    assert '"trigger_source_run_id": os.environ["DEPLOY_TRIGGER_SOURCE_RUN_ID"]' in text
    assert (
        '"trigger_source_run_number": os.environ["DEPLOY_TRIGGER_SOURCE_RUN_NUMBER"]'
        in text
    )
    assert '"agent_name": os.environ["DEPLOY_AGENT_NAME"]' in text
    assert '"oauth2_proxy_image": os.environ["DEPLOY_OAUTH2_PROXY_IMAGE"]' in text
    assert '"redis_sidecar_image": os.environ["DEPLOY_REDIS_SIDECAR_IMAGE"]' in text


def test_ui_runtime_deploy_binds_optional_custom_domain() -> None:
    text = workflow_text("deploy-ui-runtime.yml")
    assert 'ui_public_hostname="${UI_PUBLIC_HOSTNAME:-}"' in text
    assert "UI_PUBLIC_HOSTNAME must be a bare hostname" in text
    assert "UI_PUBLIC_HOSTNAME must be a valid DNS hostname" in text
    assert "az containerapp hostname add \\" in text
    assert "az containerapp hostname bind \\" in text
    assert "--validation-method CNAME" in text
    assert "Failed to bind UI_PUBLIC_HOSTNAME=" in text
    assert "custom_ui_origin" in text
    assert (
        '"ui_public_hostname": os.environ.get("DEPLOY_UI_PUBLIC_HOSTNAME") or ""'
        in text
    )
    assert '"custom_ui_origin": os.environ.get("DEPLOY_CUSTOM_UI_ORIGIN") or ""' in text


def test_ui_runtime_deploy_workflow_keeps_rendered_manifest_out_of_published_artifacts() -> (
    None
):
    text = workflow_text("deploy-ui-runtime.yml")
    assert (
        'rendered_manifest_path="${AGENT_TEMPDIRECTORY:-${TMPDIR:-/tmp}}/app_ui.rendered.yaml"'
        in text
    )
    assert (
        'Path(os.environ["RENDERED_MANIFEST_PATH"]).write_text(template, encoding="utf-8")'
        in text
    )
    assert '--yaml "${rendered_manifest_path}"' in text
    assert "artifacts/deploy-support/app_ui.rendered.yaml" not in text
    assert 'Path("artifacts/deploy-support/deploy-provenance.json").write_text' in text
    assert (
        "python scripts/azure-devops/assert_clean_artifacts.py artifacts/deploy-support"
        in text
    )
    assert "- publish: artifacts/deploy-support" in text


def test_ui_rollback_workflow_requires_guarded_release_provenance() -> None:
    text = workflow_text("rollback-prod.yml")
    assert "trigger: none" in text
    assert "imageDigest" in text
    assert "releaseSourceSha" in text
    assert "rollbackReason" in text
    assert "apiUpstream" not in text
    assert "contracts_version:" not in text
    assert "Validate rollback input" in text
    assert 'case "${IMAGE_DIGEST}" in' in text
    assert "templates/deploy-ui-runtime.yml" in text


def test_setup_env_discovers_api_upstream_host_and_scheme() -> None:
    text = (repo_root() / "scripts" / "setup-env.ps1").read_text(encoding="utf-8")
    assert "$app.properties.configuration.ingress.fqdn" in text
    assert '"https://$($app.properties.configuration.ingress.fqdn)"' not in text
    assert '"API_UPSTREAM_SCHEME"' in text
    assert 'return (New-Resolution -Value "https" -Source "azure")' in text


def test_ui_manifest_carries_upstream_and_auth_runtime_env() -> None:
    text = (repo_root() / "deploy" / "app_ui.yaml").read_text(encoding="utf-8")
    assert "- name: API_UPSTREAM" in text
    assert 'value: "${API_UPSTREAM}"' in text
    assert "- name: API_UPSTREAM_SCHEME" in text
    assert 'value: "${API_UPSTREAM_SCHEME}"' in text
    assert "- name: UI_AUTH_PROVIDER" not in text
    assert 'value: "${UI_AUTH_PROVIDER}"' not in text
    assert "ipSecurityRestrictions:" in text
    assert "__UI_IP_SECURITY_RESTRICTIONS__" in text
    assert "- name: UI_OIDC_AUTHORITY" in text
    assert 'value: "${UI_OIDC_AUTHORITY}"' in text
    assert "- name: UI_OIDC_CLIENT_ID" in text
    assert "- name: UI_OIDC_SCOPES" in text
    assert "oauth2-proxy-client-secret" in text
    assert "oauth2-proxy-cookie-secret" in text
    assert (
        "quay.io/oauth2-proxy/oauth2-proxy:v7.15.2@sha256:aa0bd8dd5ab0c78e4c91c92755ad573a5f92241f88138b4141b8ec803463b4fd"
        in text
    )
    assert "- name: OAUTH2_PROXY_PROVIDER" in text
    assert 'value: "entra-id"' in text
    assert "- name: OAUTH2_PROXY_OIDC_ISSUER_URL" in text
    assert 'value: "${UI_OAUTH2_PROXY_OIDC_ISSUER_URL}"' in text
    assert "- name: OAUTH2_PROXY_CLIENT_ID" in text
    assert 'value: "${UI_OAUTH2_PROXY_CLIENT_ID}"' in text
    assert "- name: OAUTH2_PROXY_CLIENT_SECRET" in text
    assert "secretRef: oauth2-proxy-client-secret" in text
    assert "- name: OAUTH2_PROXY_COOKIE_SECRET" in text
    assert "secretRef: oauth2-proxy-cookie-secret" in text
    assert "- name: OAUTH2_PROXY_SCOPE" in text
    assert 'value: "${UI_OAUTH2_PROXY_SCOPE}"' in text
    assert "- name: OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE" in text
    assert 'value: "${UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE}"' in text
    assert "- name: OAUTH2_PROXY_REDIRECT_URL" in text
    assert 'value: "${UI_OAUTH2_PROXY_REDIRECT_URL}"' in text
    assert "- name: OAUTH2_PROXY_SKIP_CLAIMS_FROM_PROFILE_URL" in text
    assert 'value: "true"' in text
    assert "- name: OAUTH2_PROXY_PASS_ACCESS_TOKEN" in text
    assert "- name: OAUTH2_PROXY_SET_XAUTHREQUEST" in text
    assert "- name: OAUTH2_PROXY_COOKIE_SECURE" in text
    assert "- name: OAUTH2_PROXY_COOKIE_HTTPONLY" in text
    assert "- name: OAUTH2_PROXY_COOKIE_SAMESITE" in text
    assert "- name: OAUTH2_PROXY_TRUSTED_PROXY_IPS" in text
    assert 'value: "127.0.0.1/32,::1/128"' in text
    assert "- name: OAUTH2_PROXY_SESSION_STORE_TYPE" in text
    assert 'value: "redis"' in text
    assert "- name: OAUTH2_PROXY_REDIS_CONNECTION_URL" in text
    assert 'value: "redis://127.0.0.1:6379/0"' in text
    assert (
        "redis:7.4-alpine@sha256:6ab0b6e7381779332f97b8ca76193e45b0756f38d4c0dcda72dbb3c32061ab99"
        in text
    )
    assert "name: oauth2-redis" in text
    assert "maxReplicas: 1" in text


def test_ui_manifest_container_resource_total_matches_aca_consumption_pair() -> None:
    text = (repo_root() / "deploy" / "app_ui.yaml").read_text(encoding="utf-8")

    assert text.count("cpu: 0.25") == 3
    assert text.count("memory: 0.5Gi") == 3


def test_nginx_https_proxying_enables_sni() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    assert "proxy_ssl_server_name on;" in text
    assert "proxy_ssl_name $proxy_host;" in text
    assert "proxy_set_header Host $proxy_host;" in text
    assert "proxy_set_header X-Forwarded-Host $http_host;" in text

    api_location = text[text.index("location /api/ {") :]
    assert "proxy_set_header Host $http_host;" not in api_location


def test_nginx_uses_oauth2_proxy_auth_request_for_api() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    assert "location /oauth2/ {" in text
    assert "proxy_pass http://127.0.0.1:4180;" in text
    assert "location = /oauth2/auth {" in text
    assert "internal;" in text
    assert "proxy_pass_request_body off;" in text
    assert "location /api/ {" in text
    assert "auth_request /oauth2/auth;" in text
    assert "error_page 401 = /oauth2/start" not in text
    assert (
        "auth_request_set $auth_access_token "
        "$upstream_http_x_auth_request_access_token;"
    ) in text
    assert "proxy_set_header Authorization $auth_bearer;" in text
    assert "proxy_set_header X-Request-ID $request_id;" in text
    assert "proxy_set_header X-Forwarded-Host $http_host;" in text
    assert "proxy_set_header X-Forwarded-Proto $client_forwarded_proto;" in text
    assert "proxy_set_header Upgrade $http_upgrade;" in text
    assert "proxy_set_header Connection $connection_upgrade;" in text
    assert "$reject_cross_site_unsafe" in text
    assert "$http_sec_fetch_site" in text
    assert "$http_origin|$client_forwarded_proto://$http_host" in text
    assert "return 403;" in text


def test_nginx_provider_callback_paths_bypass_edge_auth_request() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    marker = "location ~ ^/api/providers/(schwab|etrade)/connect/callback$ {"

    assert marker in text
    assert text.index(marker) < text.index("location /api/ {")

    callback_location = nginx_location_block(text, marker)
    assert "auth_request" not in callback_location
    assert "proxy_set_header Authorization" not in callback_location
    assert "proxy_pass ${API_UPSTREAM_SCHEME}://${API_UPSTREAM};" in callback_location
    assert "proxy_set_header Host $proxy_host;" in callback_location
    assert "proxy_set_header X-Request-ID $request_id;" in callback_location
    assert "proxy_set_header X-Forwarded-Host $http_host;" in callback_location
    assert (
        "proxy_set_header X-Forwarded-Proto $client_forwarded_proto;"
        in callback_location
    )


def test_nginx_access_log_redacts_query_strings() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    match = re.search(r"log_format access_redacted (?P<body>.*?);\n", text, re.S)

    assert match
    log_format = match.group("body")
    assert "$request_method $uri $server_protocol" in log_format
    assert re.search(r"\$request(?!_method)\b", log_format) is None
    assert "$request_uri" not in log_format
    assert "$args" not in log_format
    assert "access_log /var/log/nginx/access.log access_redacted;" in text


def test_nginx_oauth2_proxy_paths_allow_large_auth_headers() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")

    assert "client_header_buffer_size 16k;" in text
    assert "large_client_header_buffers 8 64k;" in text

    for marker in (
        "location /oauth2/ {",
        "location = /oauth2/auth {",
        "location ~ ^/api/providers/(schwab|etrade)/connect/callback$ {",
        "location /api/ {",
    ):
        location = nginx_location_block(text, marker)
        assert "proxy_buffer_size 32k;" in location
        assert "proxy_buffers 8 32k;" in location
        assert "proxy_busy_buffers_size 64k;" in location


def test_nginx_static_asset_requests_do_not_fall_back_to_spa_shell() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    match = re.search(r"location \^~ /assets/ \{(?P<body>.*?)\n  \}", text, re.S)
    assert match
    asset_location = match.group("body")
    assert 'Cache-Control "public, max-age=31536000, immutable"' in asset_location
    assert "try_files $uri =404;" in asset_location
    assert "try_files $uri $uri/ /index.html;" not in asset_location


def test_nginx_deep_spa_routes_use_no_store_shell_fallback() -> None:
    text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    route_location = re.search(r"location / \{(?P<body>.*?)\n  \}", text, re.S)
    assert route_location
    assert "try_files $uri $uri/ @spa_shell;" in route_location.group("body")

    fallback_location = re.search(
        r"location @spa_shell \{(?P<body>.*?)\n  \}", text, re.S
    )
    assert fallback_location
    fallback_body = fallback_location.group("body")
    assert (
        'Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate"'
        in fallback_body
    )
    assert "try_files /index.html =404;" in fallback_body


def test_browser_bootstrap_loads_only_ui_config() -> None:
    text = (repo_root() / "index.html").read_text(encoding="utf-8")
    assert '<script src="/ui-config.js"></script>' in text
    assert '<script src="/config.js"></script>' not in text


def test_ui_proxy_surface_is_limited_to_api_and_health_routes() -> None:
    nginx_text = (repo_root() / "nginx.conf").read_text(encoding="utf-8")
    vite_text = (repo_root() / "vite.config.ts").read_text(encoding="utf-8")
    assert "location = /config.js" not in nginx_text
    assert "location /asset-allocation/api/" not in nginx_text
    assert "'/config.js'" not in vite_text
    assert "API_ROOT_PREFIX" not in vite_text


def test_ui_runtime_deploy_workflow_verifies_ui_owned_runtime_contract() -> None:
    text = workflow_text("deploy-ui-runtime.yml")
    validator_text = (
        repo_root() / "scripts" / "validate_deployed_ui_oidc.py"
    ).read_text(encoding="utf-8")
    asset_validator_text = (
        repo_root() / "scripts" / "validate_deployed_ui_assets.py"
    ).read_text(encoding="utf-8")
    assert '"API_UPSTREAM_SCHEME": "$(API_UPSTREAM_SCHEME)"' in text
    assert '"UI_PUBLIC_HOSTNAME": "$(UI_PUBLIC_HOSTNAME)"' in text
    assert '"UI_ALLOWED_INGRESS_CIDRS": "$(UI_ALLOWED_INGRESS_CIDRS)"' in text
    assert '"UI_OIDC_AUTHORITY": "$(UI_OIDC_AUTHORITY)"' in text
    assert '"UI_OIDC_CLIENT_ID": "$(UI_OIDC_CLIENT_ID)"' in text
    assert '"UI_OIDC_SCOPES": "$(UI_OIDC_SCOPES)"' in text
    assert '"UI_OAUTH2_PROXY_CLIENT_ID": "$(UI_OAUTH2_PROXY_CLIENT_ID)"' in text
    assert '"UI_OAUTH2_PROXY_REDIRECT_URL": "$(UI_OAUTH2_PROXY_REDIRECT_URL)"' in text
    assert (
        '"UI_OAUTH2_PROXY_OIDC_ISSUER_URL": "$(UI_OAUTH2_PROXY_OIDC_ISSUER_URL)"'
        in text
    )
    assert '"UI_OAUTH2_PROXY_SCOPE": "$(UI_OAUTH2_PROXY_SCOPE)"' in text
    assert (
        '"UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE": "$(UI_OAUTH2_PROXY_OIDC_EXTRA_AUDIENCE)"'
        in text
    )
    assert "python scripts/validate_deployed_ui_oidc.py \\" in text
    assert "python scripts/validate_deployed_ui_assets.py \\" in text
    assert "python scripts/validate_nginx_large_cookie_header.py \\" in text
    assert "/oauth2/start" in text
    assert 'expected_prefix="${acr_login_server}/asset-allocation-ui@sha256:"' in text
    assert 'test "${actual_image}" = "${image_digest}"' in text
    assert '--ui-origin "https://${fqdn}"' in text
    assert "--ui-auth-enabled" not in text
    assert "--ui-auth-provider" not in text
    assert text.count("--retry-attempts 18") >= 2
    assert text.count("--retry-delay-seconds 10") >= 2
    assert "https://${fqdn}/ui-config.js" in text
    assert "${custom_ui_origin}/ui-config.js" in text
    assert "ui-config.js advertises apiBaseUrl=" in validator_text
    assert "deepRouteShell=" in asset_validator_text
    assert "missingAssetCheck=" in asset_validator_text
    assert "expected JavaScript" in asset_validator_text


def test_ui_runtime_config_sources_publish_same_origin_api_bootstrap_and_auth_provider() -> (
    None
):
    required_fragments = {
        "public/ui-config.js": [
            "apiBaseUrl: '/api'",
            "authProvider: 'oidc'",
            "authSessionMode: 'cookie'",
            "oidcScopes: []",
        ],
        "docker/write-ui-runtime-config.sh": [
            "UI_CONFIG_OUTPUT_PATH",
            '"apiBaseUrl": "/api"',
            '"authProvider": "oidc"',
            '"authSessionMode": "cookie"',
            "UI_OIDC_AUTHORITY is required",
            "UI_OIDC_CLIENT_ID is required",
            "UI_OIDC_SCOPES is required",
            "is_unresolved_placeholder",
        ],
    }
    for relative_path, fragments in required_fragments.items():
        text = (repo_root() / relative_path).read_text(encoding="utf-8")
        missing = [fragment for fragment in fragments if fragment not in text]
        assert not missing, (
            f"{relative_path} is missing auth bootstrap fragments: {missing}"
        )


def test_ui_runtime_config_writer_suppresses_unresolved_optional_audience(
    tmp_path: Path,
) -> None:
    sh_path = shutil.which("sh")
    if sh_path is None:
        return

    output_path = tmp_path / "ui-config.js"
    env = {
        **os.environ,
        "UI_CONFIG_OUTPUT_PATH": str(output_path),
        "UI_OIDC_AUTHORITY": "https://login.microsoftonline.com/example-tenant",
        "UI_OIDC_CLIENT_ID": "example-client-id",
        "UI_OIDC_SCOPES": "openid profile api://asset-allocation-api/user_impersonation",
        "UI_OIDC_AUDIENCE": "${UI_OIDC_AUDIENCE}",
    }

    result = subprocess.run(
        [sh_path, str(repo_root() / "docker" / "write-ui-runtime-config.sh")],
        check=False,
        capture_output=True,
        env=env,
        text=True,
    )

    assert result.returncode == 0, result.stderr
    assert "oidcAudience" not in output_path.read_text(encoding="utf-8")

    env["UI_OIDC_AUDIENCE"] = "api://asset-allocation-api"
    result = subprocess.run(
        [sh_path, str(repo_root() / "docker" / "write-ui-runtime-config.sh")],
        check=False,
        capture_output=True,
        env=env,
        text=True,
    )

    assert result.returncode == 0, result.stderr
    assert '"oidcAudience": "api://asset-allocation-api"' in output_path.read_text(
        encoding="utf-8"
    )


def test_ui_deploy_template_fails_fast_when_required_ado_vars_are_missing() -> None:
    text = workflow_text("deploy-ui-runtime.yml")
    assert "Validate deploy variables" in text
    assert "python scripts/validate_azure_devops_deploy_vars.py" in text
    assert "--mode prod-runtime" in text
    assert "ADO_VARS_JSON" in text


def test_ui_release_workflow_publishes_release_manifest_artifact() -> None:
    text = workflow_text("release.yml")
    assert "artifact: ui-release" in text
    assert "artifacts/release-manifest.json" in text
    assert '"artifact_kind": "container-image"' in text
    assert '"artifact_ref": os.environ["IMAGE_REF"]' in text
    assert '"image_digest": os.environ["IMAGE_DIGEST"]' in text
    assert (
        'os.environ.get("SYSTEM_DEFINITIONID") or os.environ.get("BUILD_DEFINITIONID")'
        in text
    )
    assert '"run_id": os.environ["BUILD_BUILDID"]' in text
    assert '"run_attempt": os.environ["BUILD_BUILDNUMBER"]' in text
    assert '"trigger_kind": trigger_kind' in text
    assert '"trigger_source_pipeline": trigger_source_pipeline' in text
    assert '"trigger_source_run_id": trigger_source_run_id' in text
    assert '"trigger_source_run_number": trigger_source_run_number' in text
    assert '"agent_name": agent_name' in text


def test_ui_release_workflow_is_packaging_only() -> None:
    text = workflow_text("release.yml")

    assert "template: templates/ui-node-auth.yml" in text
    assert "template: templates/ui-pnpm-validation.yml" not in text


def test_shared_ui_validation_template_excludes_image_governance() -> None:
    text = workflow_text("ui-pnpm-validation.yml")

    assert "validatePinnedImages" not in text
    assert "validate_pinned_image_digests.py" not in text


def test_ui_ci_runs_smoke_playwright_subset() -> None:
    text = workflow_text("ci.yml")

    assert "pnpm test:e2e:smoke" in text
    assert "pnpm test:e2e:ci" not in text


def test_ui_container_workflows_reject_stale_image_paths() -> None:
    workflow_dir = repo_root() / "azure-pipelines"
    workflow_texts = "\n".join(
        path.read_text(encoding="utf-8") for path in sorted(workflow_dir.rglob("*.yml"))
    )
    dockerfile = (repo_root() / "Dockerfile").read_text(encoding="utf-8")

    assert ":latest" not in workflow_texts
    assert "az acr repository show-manifests" not in workflow_texts
    assert "docker build --pull" in workflow_texts
    assert "python scripts/workflows/validate_pinned_image_digests.py" in workflow_texts
    assert re.search(
        r"^FROM node:20-slim@sha256:[0-9a-f]{64} AS builder$", dockerfile, re.M
    )
    assert re.search(r"^FROM nginx:alpine@sha256:[0-9a-f]{64}$", dockerfile, re.M)


def test_ui_release_pipeline_is_ci_resource_driven() -> None:
    text = workflow_text("release.yml")
    assert "trigger: none" in text
    assert "pr: none" in text
    assert "pipeline: uiCi" in text
    assert "source: asset-allocation-ui-ci" in text
    assert "condition: eq(variables['Build.SourceBranch'], 'refs/heads/main')" in text


def test_setup_env_dry_run_reports_sources_without_prompting(tmp_path: Path) -> None:
    script = repo_root() / "scripts" / "setup-env.ps1"
    env_file = tmp_path / ".env.web"
    local_env_file = tmp_path / ".env.local"
    write_synthetic_env_file(env_file)
    completed = subprocess.run(
        [
            powershell_exe(),
            "-NoProfile",
            "-File",
            str(script),
            "-DryRun",
            "-EnvFilePath",
            str(env_file),
            "-LocalEnvFilePath",
            str(local_env_file),
        ],
        cwd=repo_root(),
        check=True,
        capture_output=True,
        text=True,
    )
    stdout = completed.stdout
    assert any(
        marker in stdout
        for marker in (
            "source=existing",
            "source=azure",
            "source=default",
            "source=git",
            "source=github",
        )
    )
    assert "prompt_required=" in stdout
    assert "# Preview (.env.local)" in stdout
    assert "VITE_API_PROXY_TARGET=" in stdout
    assert "VITE_UI_AUTH_PROVIDER=" not in stdout
    assert "VITE_OIDC_AUTHORITY=" in stdout
    assert "VITE_PROXY_CONFIG_JS=" not in stdout


def test_setup_env_writes_local_vite_env_file(tmp_path: Path) -> None:
    root = repo_root()
    script = root / "scripts" / "setup-env.ps1"
    env_file = tmp_path / ".env.web"
    local_env_file = tmp_path / ".env.local"
    write_synthetic_env_file(env_file)

    subprocess.run(
        [
            powershell_exe(),
            "-NoProfile",
            "-File",
            str(script),
            "-EnvFilePath",
            str(env_file),
            "-LocalEnvFilePath",
            str(local_env_file),
        ],
        cwd=root,
        check=True,
        capture_output=True,
        text=True,
    )

    local_env_text = local_env_file.read_text(encoding="utf-8")
    assert "VITE_API_BASE_URL=/api" in local_env_text
    assert "VITE_API_PROXY_TARGET=https://example.internal.test" in local_env_text
    assert "VITE_UI_AUTH_ENABLED=" not in local_env_text
    assert "VITE_UI_AUTH_PROVIDER=" not in local_env_text
    assert (
        "VITE_OIDC_AUTHORITY=https://login.microsoftonline.com/example-tenant"
        in local_env_text
    )
    assert "VITE_OIDC_CLIENT_ID=example-client-id" in local_env_text
    assert (
        "VITE_OIDC_SCOPES=openid profile api://asset-allocation-api/user_impersonation"
        in local_env_text
    )
    assert "VITE_OIDC_AUDIENCE=api://asset-allocation-api" in local_env_text
