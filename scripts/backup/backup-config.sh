#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="config"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

started="$(date +%s)"
export_dir="$BACKUP_DIR/config"
mkdir -p "$export_dir"

if [ -r /root/cf-token ] && [ -r /root/cf-account ]; then
  if python3 - "$export_dir/cloudflare-dns.json" <<'PY'
import json
import sys
import urllib.request

out = sys.argv[1]
token = open("/root/cf-token", encoding="utf-8").read().strip()
account = open("/root/cf-account", encoding="utf-8").read().strip()
headers = {"Authorization": f"Bearer {token}"}


def get(url):
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=20) as res:
        return json.load(res)


zones = get("https://api.cloudflare.com/client/v4/zones?name=camera-history.com")
zone = zones["result"][0]
records = get(
    f"https://api.cloudflare.com/client/v4/zones/{zone['id']}/dns_records?per_page=1000"
)
payload = {
    "zone": {"id": zone["id"], "name": zone["name"]},
    "records": [
        {
            "type": item["type"],
            "name": item["name"],
            "content": item["content"],
            "ttl": item["ttl"],
            "proxied": item.get("proxied"),
        }
        for item in records["result"]
    ],
}
with open(out, "w", encoding="utf-8") as handle:
    json.dump(payload, handle, indent=2)
PY
  then
    log "config: exported Cloudflare DNS"
  else
    log "config: Cloudflare DNS export failed; continuing"
    rm -f "$export_dir/cloudflare-dns.json"
  fi
fi

paths=(
  "$ROOT/.env"
  "$ROOT/docker-compose.yml"
  "$ROOT/deploy"
  "$ROOT/packages/api/Dockerfile"
  "$ROOT/packages/worker/Dockerfile"
  "$ROOT/packages/admin/Dockerfile"
  "$ROOT/docs/infrastructure.md"
  "$ROOT/docs/domain-migration.md"
  "$ROOT/docs/backup-restore.md"
  "$ROOT/scripts/backup"
  "$export_dir/cloudflare-dns.json"
  "/etc/nginx/sites-available/camera-history.com"
  "/etc/nginx/sites-available/crm.camera-history.com"
  "/etc/nginx/sites-available/camera.sengycraft.cz"
)

existing=()
for path in "${paths[@]}"; do
  if [ -e "$path" ]; then
    existing+=("$path")
  fi
done

log "config: restic backup (${#existing[@]} paths)"
restic backup --quiet --tag config --host "$HOST" "${existing[@]}"

duration=$(( $(date +%s) - started ))
write_status "$NAME" ok "config snapshot, ${duration}s"
log "config: ok ($duration s)"
