#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

NAME="check"
trap 'trap_error "$NAME"' ERR
lock_job "$NAME"

now="$(date +%s)"
problems=()

read_status() {
  local file="$STATE_DIR/$1.status" max_age="$2" label="$3"
  if [ ! -f "$file" ]; then
    problems+=("$label: no status file")
    return
  fi
  local updated status message
  updated="$(awk -F= '$1=="updated_at" {print $2; exit}' "$file")"
  status="$(awk -F= '$1=="status" {print $2; exit}' "$file")"
  message="$(awk -F= '$1=="message" {sub(/^[^=]*=/,""); print; exit}' "$file")"
  if [ -z "$updated" ] || ! [[ "$updated" =~ ^[0-9]+$ ]]; then
    problems+=("$label: invalid status file")
    return
  fi
  local age=$(( now - updated ))
  if [ "$status" != "ok" ]; then
    problems+=("$label: $status — $message")
  elif [ "$age" -gt "$max_age" ]; then
    problems+=("$label: stale ${age}s (max ${max_age}s)")
  fi
}

read_status db 1800 "DB backup"
read_status minio 7200 "MinIO backup"
read_status config 93600 "Config backup"
read_status prune 180000 "Prune"
read_status restore-test 3024000 "Restore test"

disk_pct="$(df -P /home/ubuntu | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
if [ "${disk_pct:-0}" -gt 80 ]; then
  problems+=("Local disk: ${disk_pct}% used")
fi

box_pct="$(rclone about storagebox: --json 2>/dev/null | python3 -c 'import json,sys; d=json.load(sys.stdin); print(int(d["used"]*100/d["total"]) if d.get("total") else 0)' 2>/dev/null || echo 0)"
if [ "${box_pct:-0}" -gt 80 ]; then
  problems+=("Storage Box: ${box_pct}% used")
fi

if [ "${#problems[@]}" -gt 0 ]; then
  body="$(printf '%s\n' "${problems[@]}")"
  log "check: FAILED"
  printf '%s\n' "$body"
  node "$ROOT/scripts/backup/notify.mjs" "Backup check failed" "$body" || true
  write_status "$NAME" fail "$(printf '%s; ' "${problems[@]}")"
  exit 1
fi

write_status "$NAME" ok "all backups fresh; disk ${disk_pct}%, box ${box_pct}%"
log "check: ok (disk ${disk_pct}%, box ${box_pct}%)"
