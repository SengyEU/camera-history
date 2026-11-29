#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="db"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

started="$(date +%s)"
ts="$(date +%Y%m%d-%H%M%S)"
dump="$BACKUP_DIR/db/camera_history-$ts.dump"

log "db: dumping $dump"
docker exec -i camera-history-postgres-1 pg_dump -U camera -Fc camera_history > "$dump"

size="$(stat -c %s "$dump")"
if [ "$size" -lt 1024 ]; then
  log "db: dump is suspiciously small ($size bytes)"
  exit 1
fi

log "db: restic backup ($size bytes)"
restic backup --quiet --tag db --host "$HOST" "$dump"

# Local cache is only for fast restores; offsite restic holds the long retention.
find "$BACKUP_DIR/db" -type f -name '*.dump' -mmin +240 -delete

duration=$(( $(date +%s) - started ))
write_status "$NAME" ok "snapshot $ts, ${size} bytes, ${duration}s"
log "db: ok ($duration s)"
