#!/usr/bin/env bash
set -euo pipefail
# shellcheck source=common.sh
source "$(dirname "$0")/common.sh"

unit="${1:-unknown}"
[[ "$unit" == *.* ]] || unit="$unit.service"
body="Backup unit failed: $unit
Time: $(date -Is)
Host: $HOST

Last log:
$(journalctl -u "$unit" -n 40 --no-pager 2>/dev/null || true)"

node "$ROOT/scripts/backup/notify.mjs" "Backup job failed: $unit" "$body" || true
