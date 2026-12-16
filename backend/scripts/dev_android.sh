#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$root"

migrate=false
case "${1:-}" in
  "") ;;
  --migrate) migrate=true ;;
  -h|--help)
    printf '%s\n' 'Dùng: bash backend/scripts/dev_android.sh [--migrate]'
    printf '%s\n' '--migrate: áp dụng các migration hiện có vào PostgreSQL local trước khi chạy app.'
    exit 0
    ;;
  *) fail 'Dùng: bash backend/scripts/dev_android.sh [--migrate]' ;;
esac
(( $# <= 1 )) || fail 'Dùng: bash backend/scripts/dev_android.sh [--migrate]'

for command in adb curl docker node ss timeout uv; do
  command -v "$command" >/dev/null || fail "Chưa tìm thấy $command trong PATH."
done
[[ -f .env ]] || fail 'Thiếu .env ở thư mục gốc. Xem backend/README.md để cấu hình PostgreSQL local.'
[[ -x mobile/node_modules/.bin/expo ]] || fail 'Chưa cài Expo. Chạy npm ci trong mobile/ bằng WSL.'

for port in 8080 8081; do
  if [[ -n $(ss -H -ltn "sport = :$port") ]]; then
    fail "Cổng $port đang được sử dụng. Dừng backend hoặc Metro đã mở, rồi chạy lại."
  fi
done

devices=$(timeout 10s adb devices) || fail 'ADB không phản hồi. Kiểm tra adb devices trước khi chạy lại.'
emulator=$(awk '{ sub(/\r$/, "") } $1 ~ /^emulator-/ && $2 == "device" { print $1; exit }' <<< "$devices")
[[ -n "$emulator" ]] || fail 'Chưa thấy Android Emulator ở trạng thái device. Mở máy ảo trong Android Studio.'

backend=(uv run --locked --directory "$root/backend")
"${backend[@]}" python - <<'PY'
from app.core.config import get_settings

settings = get_settings()
if settings.app_env != "local" or settings.postgres_host not in {"localhost", "127.0.0.1"}:
    raise SystemExit("Lệnh này chỉ chạy với APP_ENV=local và PostgreSQL trên localhost.")
PY

docker info --format 'Docker engine: {{.Name}} ({{.OperatingSystem}})'
docker compose --env-file .env -f infra/compose.yml up -d --wait --wait-timeout 45 postgres

if "$migrate"; then
  "${backend[@]}" alembic upgrade head
fi
if ! "${backend[@]}" alembic current --check-heads; then
  fail 'Không xác nhận được schema hiện tại. Nếu DB chỉ thiếu migration, chạy lại với --migrate.'
fi

"${backend[@]}" uvicorn app.main:app --reload --host 127.0.0.1 --port 8080 &
backend_pid=$!
cleanup() {
  kill "$backend_pid" 2>/dev/null || true
  wait "$backend_pid" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

api=http://127.0.0.1:8080/api/v1
curl --fail --silent --retry-all-errors --retry 12 --retry-delay 1 --retry-max-time 18 \
  --max-time 2 "$api/health/ready" >/dev/null || fail 'Backend chưa kết nối được PostgreSQL. Xem log ở trên.'
timeout 8s adb -s "$emulator" shell 'toybox nc -z -w 4 10.0.2.2 8080' \
  || fail 'Android Emulator không truy cập được cổng 8080 của máy host.'

curl --fail --silent --show-error --max-time 5 "$api/venues?size=1" | node -e '
const data = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
console.log(`API sẵn sàng: ${data.totalElements} cơ sở công khai.`);
if (data.totalElements === 0) console.log("DB chưa có sân công khai; Tìm sân có thể hiển thị dữ liệu minh họa.");
'

cd "$root/mobile"
export EXPO_PUBLIC_API_URL=http://10.0.2.2:8080/api/v1
export EXPO_NO_DEV_MENU=1
./node_modules/.bin/expo start --go --android --localhost --port 8081
