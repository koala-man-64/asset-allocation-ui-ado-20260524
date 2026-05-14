#!/bin/sh
set -eu

output_path="${UI_CONFIG_OUTPUT_PATH:-/usr/share/nginx/html/ui-config.js}"
ui_oidc_authority="${UI_OIDC_AUTHORITY:-}"
ui_oidc_client_id="${UI_OIDC_CLIENT_ID:-}"
ui_oidc_scopes="${UI_OIDC_SCOPES:-}"
ui_oidc_audience="${UI_OIDC_AUDIENCE:-}"
ui_oidc_redirect_uri="${UI_OIDC_REDIRECT_URI:-}"
ui_oidc_post_logout_redirect_uri="${UI_OIDC_POST_LOGOUT_REDIRECT_URI:-}"

: "${ui_oidc_authority:?UI_OIDC_AUTHORITY is required for the OIDC-only UI runtime.}"
: "${ui_oidc_client_id:?UI_OIDC_CLIENT_ID is required for the OIDC-only UI runtime.}"
: "${ui_oidc_scopes:?UI_OIDC_SCOPES is required for the OIDC-only UI runtime.}"

escape_json_string() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

is_unresolved_placeholder() {
  case "$1" in
    \$\(*\)|\$\{*\})
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

if is_unresolved_placeholder "${ui_oidc_audience}"; then
  ui_oidc_audience=""
fi

escaped_ui_oidc_authority=$(escape_json_string "${ui_oidc_authority}")
escaped_ui_oidc_client_id=$(escape_json_string "${ui_oidc_client_id}")
escaped_ui_oidc_scopes=$(escape_json_string "${ui_oidc_scopes}")
escaped_ui_oidc_audience=$(escape_json_string "${ui_oidc_audience}")
escaped_ui_oidc_redirect_uri=$(escape_json_string "${ui_oidc_redirect_uri}")
escaped_ui_oidc_post_logout_redirect_uri=$(escape_json_string "${ui_oidc_post_logout_redirect_uri}")

cat > "${output_path}" <<EOF
// Runtime UI bootstrap injected by the UI container.
// This file must not contain secrets. authSessionMode=cookie means the
// UI-edge oauth2-proxy cookie session; secrets live in Container Apps refs.
/* global window */

window.__API_UI_CONFIG__ = {
  "apiBaseUrl": "/api",
  "authProvider": "oidc",
  "authSessionMode": "cookie",
  "oidcAuthority": "${escaped_ui_oidc_authority}",
  "oidcClientId": "${escaped_ui_oidc_client_id}",
  "oidcScopes": "${escaped_ui_oidc_scopes}"
EOF

if [ -n "${ui_oidc_audience}" ]; then
  printf '  ,"oidcAudience": "%s"\n' "${escaped_ui_oidc_audience}" >> "${output_path}"
fi

if [ -n "${ui_oidc_redirect_uri}" ]; then
  printf '  ,"oidcRedirectUri": "%s"\n' "${escaped_ui_oidc_redirect_uri}" >> "${output_path}"
fi

if [ -n "${ui_oidc_post_logout_redirect_uri}" ]; then
  printf '  ,"oidcPostLogoutRedirectUri": "%s"\n' "${escaped_ui_oidc_post_logout_redirect_uri}" >> "${output_path}"
fi

cat >> "${output_path}" <<EOF
};
EOF
