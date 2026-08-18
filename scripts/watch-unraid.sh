#!/usr/bin/env bash
# Poll the repo and sync to Unraid appdata when files change.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
INTERVAL="${UNRAID_SYNC_INTERVAL:-2}"

echo "Watching $ROOT → Unraid appdata (every ${INTERVAL}s). Ctrl+C to stop."
LAST=""
while true; do
  CURRENT="$(find "$ROOT/src" "$ROOT/public" "$ROOT/scripts" "$ROOT/docker" \
    "$ROOT/package.json" "$ROOT/package-lock.json" "$ROOT/next.config.ts" \
    "$ROOT/tsconfig.json" "$ROOT/docker-compose.yml" "$ROOT/Dockerfile" \
    -type f -not -path '*/node_modules/*' -not -path '*/.next/*' \
    -printf '%T@ %p\n' 2>/dev/null | sort | sha256sum | awk '{print $1}')"
  if [[ "$CURRENT" != "$LAST" ]]; then
    bash "$ROOT/scripts/sync-unraid.sh"
    LAST="$CURRENT"
  fi
  sleep "$INTERVAL"
done
