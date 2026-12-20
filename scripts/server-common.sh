# Source from Bash on the Docker host. Never evaluate .env.server as shell code.
server_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
cd "$server_root" || exit 1

fail() { printf '%s\n' "$*" >&2; exit 1; }

[[ -r .env.server ]] || fail 'Missing .env.server on this server.'
# Do not let a developer's exported local settings override the server file.
unset POSTGRES_USER POSTGRES_DB POSTGRES_PASSWORD OTP_SMTP_USER OTP_SMTP_PASSWORD OTP_HMAC_KEY \
      PAYMENT_MB_ACCOUNT_NUMBER PAYMENT_MB_RECIPIENT_NAME PAYMENT_REFERENCE_PREFIX \
      SEPAY_WEBHOOK_SECRET SEPAY_MODE FCM_CREDENTIALS_FILE PGADMIN_EMAIL PGADMIN_PASSWORD
compose_args=(-p shuttle-server --env-file .env.server -f infra/compose.server.yml)
fcm_requested=false
if grep -Eq '^[[:space:]]*(export[[:space:]]+)?FCM_CREDENTIALS_FILE[[:space:]]*=' .env.server; then
  grep -Eq "^[[:space:]]*(export[[:space:]]+)?FCM_CREDENTIALS_FILE[[:space:]]*=[[:space:]]*['\"]?/" .env.server ||
    fail 'Use an absolute FCM_CREDENTIALS_FILE on the Docker host or remove the line.'
  compose_args+=(-f infra/compose.fcm.yml)
  fcm_requested=true
fi

srv() { docker compose "${compose_args[@]}" "$@"; }

require_healthy() {
  local id
  id=$(srv ps -q "$1")
  [[ -n $id && $(docker inspect --format '{{.State.Health.Status}}' "$id") == healthy ]] ||
    fail "$1 is missing or unhealthy. Check srv ps."
}

tunnel_origin() {
  local url
  url=$(srv logs --no-color cloudflared | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1) ||
    fail 'Cannot find Quick Tunnel URL in logs. Check cloudflared before updating.'
  printf '%s\n' "$url"
}

check_public_api() {
  local origin=$1
  curl --fail --silent --show-error --connect-timeout 5 --max-time 12 --retry 2 \
    "$origin/api/v1/health/ready" | grep -Eq '^\{[[:space:]]*"status":[[:space:]]*"ok"[[:space:]]*\}$' ||
    fail 'Public API readiness failed. Check the tunnel, backend and PostgreSQL.'
  printf 'EXPO_PUBLIC_API_URL=%s/api/v1\nAPI_PROXY_TARGET=%s\nSePay webhook: %s/api/v1/payments/webhooks/sepay\n' \
    "$origin" "$origin" "$origin"
}
