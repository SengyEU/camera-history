#!/usr/bin/env bash
# Shared environment for Camera History backup jobs.
set -euo pipefail

ROOT="/home/ubuntu/camera-history"
STATE_DIR="/var/lib/camera-history"
BACKUP_DIR="/var/backups/camera-history"
RESTIC_REPO="sftp:u733398@u733398.your-storagebox.de:/backups/restic"
RESTIC_PASSWORD_FILE="/root/.config/camera-history/restic-password"
STORAGEBOX_REMOTE="storagebox:backups"
MINIO_REMOTE="minio:org"
HOST="$(hostname -s)"

mkdir -p "$STATE_DIR" "$BACKUP_DIR/db" "$BACKUP_DIR/config"
chmod 700 "$STATE_DIR" "$BACKUP_DIR"

export RESTIC_REPOSITORY="$RESTIC_REPO"
export RESTIC_PASSWORD_FILE="$RESTIC_PASSWORD_FILE"
export RESTIC_CACHE_DIR="/var/cache/restic"
export RESTIC_PROGRESS_FPS="0"
mkdir -p "$RESTIC_CACHE_DIR"

log() {
  printf '%s %s\n' "$(date -Is)" "$*"
}

write_status() {
  local name="$1" status="$2" message="$3"
  {
    printf 'updated_at=%s\n' "$(date +%s)"
    printf 'status=%s\n' "$status"
    printf 'message=%s\n' "$message"
  } > "$STATE_DIR/$name.status"
  chmod 644 "$STATE_DIR/$name.status"
}

trap_error() {
  local name="$1"
  write_status "$name" fail "line $LINENO: $BASH_COMMAND"
  log "FAILED $name at line $LINENO: $BASH_COMMAND"
}

lock_job() {
  local name="$1"
  exec 9>"$STATE_DIR/$name.lock"
  if ! flock -n 9; then
    log "$name is already running; skipping"
    exit 0
  fi
}

env_value() {
  local key="$1"
  grep -E "^${key}=" "$ROOT/.env" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'
}
