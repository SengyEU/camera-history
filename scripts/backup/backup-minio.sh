#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="minio"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

started="$(date +%s)"
day="$(date +%Y-%m-%d)"

log "minio: syncing $MINIO_REMOTE to $STORAGEBOX_REMOTE/minio/org"
rclone sync "$MINIO_REMOTE" "$STORAGEBOX_REMOTE/minio/org" \
  --backup-dir "$STORAGEBOX_REMOTE/versions/$day" \
  --fast-list \
  --transfers 4 \
  --checkers 8 \
  --stats-one-line \
  --log-level INFO

duration=$(( $(date +%s) - started ))
write_status "$NAME" ok "minio sync $day, ${duration}s"
log "minio: ok ($duration s)"
