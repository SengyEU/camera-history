#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="restore-test"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

WORK="$(mktemp -d /tmp/ch-restore-test.XXXXXX)"
PG_NAME="ch-restore-pg"
PG_PORT="${RESTORE_PG_PORT:-55432}"
started="$(date +%s)"

cleanup() {
  docker rm -f "$PG_NAME" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

log "restore: work dir $WORK"

# 1. Restore the latest DB snapshot from restic.
snapshot="$(restic snapshots --tag db --latest 1 --json | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["short_id"] if d else "")')"
if [ -z "$snapshot" ]; then
  log "restore: no db snapshot found"
  exit 1
fi
log "restore: restic restore db snapshot $snapshot"
restic restore "$snapshot" --target "$WORK/restore" --quiet
dump="$(find "$WORK/restore" -type f -name '*.dump' | sort | tail -1)"
if [ -z "$dump" ]; then
  log "restore: no dump in snapshot"
  exit 1
fi
log "restore: dump $(basename "$dump")"

# 2. Start an isolated PostgreSQL.
docker run -d --rm --name "$PG_NAME" \
  -e POSTGRES_USER=camera \
  -e POSTGRES_PASSWORD=restore-test \
  -e POSTGRES_DB=camera_history \
  -p "127.0.0.1:${PG_PORT}:5432" \
  postgres:16-alpine >/dev/null

for _ in $(seq 1 30); do
  if docker exec "$PG_NAME" pg_isready -U camera -d camera_history >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! docker exec "$PG_NAME" pg_isready -U camera -d camera_history >/dev/null 2>&1; then
  log "restore: temp PostgreSQL did not start"
  exit 1
fi

log "restore: pg_restore"
docker exec -i "$PG_NAME" pg_restore -U camera -d camera_history \
  --clean --if-exists --no-owner --no-privileges < "$dump"

prod_counts="$(docker exec camera-history-postgres-1 psql -U camera -d camera_history -tAc \
  "select (select count(*) from tenants)||'|'||(select count(*) from users)||'|'||(select count(*) from cameras)||'|'||(select count(*) from camera_groups);")"
restored_counts="$(docker exec "$PG_NAME" psql -U camera -d camera_history -tAc \
  "select (select count(*) from tenants)||'|'||(select count(*) from users)||'|'||(select count(*) from cameras)||'|'||(select count(*) from camera_groups);")"
log "restore: counts production=$prod_counts restored=$restored_counts"
if [ "$prod_counts" != "$restored_counts" ]; then
  log "restore: metadata count mismatch"
  exit 1
fi

# 3. Restore config and verify the secret file is present.
restic restore latest --tag config --target "$WORK/config" --quiet
if [ ! -f "$WORK/config/home/ubuntu/camera-history/.env" ]; then
  log "restore: config .env missing"
  exit 1
fi

# 4. Restore images from the Storage Box and verify a sample.
mkdir -p "$WORK/minio"
rclone copy "$STORAGEBOX_REMOTE/minio/org" "$WORK/minio" --fast-list --log-level ERROR
image_count="$(find "$WORK/minio" -type f | wc -l | tr -d ' ')"
if [ "$image_count" -lt 1 ]; then
  log "restore: no images restored"
  exit 1
fi
sample="$(find "$WORK/minio" -type f -size +1024c | head -1)"
if [ -z "$sample" ]; then
  log "restore: no usable sample image"
  exit 1
fi
magic="$(od -An -tx1 -N4 "$sample" | tr -d ' \n')"
if [ "$magic" != "52494646" ]; then
  log "restore: sample is not a RIFF/WebP file ($magic)"
  exit 1
fi
log "restore: verified $image_count images, sample $(basename "$sample")"

duration=$(( $(date +%s) - started ))
write_status "$NAME" ok "db=$snapshot counts=$restored_counts images=$image_count ${duration}s"
log "restore: ok ($duration s)"
