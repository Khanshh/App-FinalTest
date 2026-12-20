#!/usr/bin/env bash
set -euo pipefail
source "$(dirname -- "$0")/server-common.sh"

srv config -q
srv ps
for service in postgres backend cloudflared; do require_healthy "$service"; done
check_public_api "$(tunnel_origin)"
# Inspect the running image, including the old deploy image before the first upgrade.
if ! srv exec -T backend python -c 'import server, sys; sys.exit(not hasattr(server, "check_database"))'; then
  srv exec -T backend alembic current
  srv exec -T backend python server.py check
  fail 'Legacy backend. Check SePay in the dashboard. Update to v4 for push and detailed status.'
fi
srv exec -T backend python server.py status
if [[ $fcm_requested == true ]]; then
  srv exec -T backend python -c 'from app.notifications.push import configured; raise SystemExit(0 if configured() else "FCM requested but not loaded. Recreate backend with the FCM overlay.")'
fi
