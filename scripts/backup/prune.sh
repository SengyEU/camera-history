#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="prune"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

started="$(date +%s)"

log "prune: restic forget db"
restic forget --tag db \
  --keep-last 96 \
  --keep-daily 14 \
  --keep-weekly 8 \
  --keep-monthly 12 \
  --prune

log "prune: restic forget config"
restic forget --tag config \
  --keep-daily 30 \
  --keep-monthly 12 \
  --prune

find "$BACKUP_DIR/db" -type f -name '*.dump' -mmin +240 -delete

cutoff="$(date -d '30 days ago' +%Y-%m-%d)"
log "prune: removing MinIO version dirs older than $cutoff"
while IFS= read -r entry; do
  dir="${entry%/}"
  case "$dir" in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) ;;
    *) continue ;;
  esac
  if [[ "$dir" < "$cutoff" ]]; then
    log "prune: purge $STORAGEBOX_REMOTE/versions/$dir"
    rclone purge "$STORAGEBOX_REMOTE/versions/$dir"
  fi
done < <(rclone lsf "$STORAGEBOX_REMOTE/versions" --dirs-only 2>/dev/null || true)

duration=$(( $(date +%s) - started ))
write_status "$NAME" ok "prune completed, ${duration}s"
log "prune: ok ($duration s)"
