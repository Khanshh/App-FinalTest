#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
[[ $(git branch --show-current) == deploy && -z $(git status --porcelain) ]] ||
  { echo 'Use a clean deploy checkout on the server.' >&2; exit 1; }

# Reload the scripts from the target commit before reading Compose settings.
if [[ ${1:-} != --apply ]]; then
  exec 9>"$(git rev-parse --git-path shuttle-update.lock)"
  flock -n 9 || { echo 'Another update is in progress.' >&2; exit 1; }
  git fetch origin deploy
  git merge --ff-only FETCH_HEAD
  [[ $(git rev-parse HEAD) == "$(git rev-parse FETCH_HEAD)" ]] ||
    { echo 'Local deploy is ahead of origin. Stop and review.' >&2; exit 1; }
  exec bash scripts/update-server.sh --apply
fi
source scripts/server-common.sh
srv config -q
for service in postgres backend cloudflared; do require_healthy "$service"; done
origin=$(tunnel_origin)
check_public_api "$origin"
old_container=$(srv ps -q backend)
old_image=$(docker inspect --format '{{.Image}}' "$old_container")
current_db=$(srv exec -T backend printenv POSTGRES_DB)
srv build backend
target_db=$(srv run --rm --no-deps -T backend printenv POSTGRES_DB)
[[ -n $current_db && $current_db == "$target_db" ]] ||
  fail 'Database changed. Check .env.server and the running backend before continuing.'
srv run --rm --no-deps -T backend python server.py preflight

umask 077
backup_root="$HOME/shuttle-backups"
mkdir -p "$backup_root"
backup=$(mktemp -d "$backup_root/$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
echo "Backup: $backup"
printf '%s\n' "$old_image" > "$backup/previous-image"
docker image tag "$old_image" "shuttle-backup:$(basename "$backup")"
# Stop writes while copying both stores. Only restart the old container before migration.
phase=backup
on_exit() {
  local code=$?
  if (( code != 0 )); then
    if [[ $phase == backup ]]; then
      echo 'Backup interrupted. Restarting the original backend.' >&2
      docker start "$old_container" >/dev/null || echo 'Check the backend manually.' >&2
    else
      echo "Update interrupted during $phase. Check srv ps and docs/DEPLOYMENT.md. Backup: $backup" >&2
    fi
  fi
}
trap on_exit EXIT
srv stop backend
srv exec -T postgres sh -ec 'pg_dump -U "$POSTGRES_USER" -Fc -- "$1"' sh "$current_db" > "$backup/database.dump"
srv exec -T postgres pg_restore --list < "$backup/database.dump" >/dev/null
docker run --rm --network none --volumes-from "$old_container:ro" --entrypoint tar "$old_image" \
  -C /var/lib/shuttle/media -czf - . > "$backup/media.tar.gz"
tar -tzf "$backup/media.tar.gz" >/dev/null
touch "$backup/complete"

phase=migration
srv run --rm --no-deps -T backend alembic upgrade head
srv run --rm --no-deps -T backend python server.py status
phase=startup
srv up -d --no-build --no-deps --wait --wait-timeout 120 backend
phase=verification
bash scripts/check-server.sh
[[ "$(tunnel_origin)" == "$origin" ]] || fail 'Tunnel URL changed. Update Expo, Admin and SePay.'
echo 'Backend updated. Verify OTP, SePay and push on test devices.'
