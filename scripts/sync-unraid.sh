#!/usr/bin/env bash
# Mirror this repo to the Unraid appdata copy after every change.
# Mac (SMB/NFS share): /Volumes/appdata/ArduBridge
# Unraid host:         /mnt/user/appdata/ArduBridge
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${UNRAID_ARDBRIDGE_DIR:-}"

if [[ -z "$DEST" ]]; then
  if [[ -d /Volumes/appdata ]]; then
    DEST="/Volumes/appdata/ArduBridge"
  elif [[ -d /mnt/user/appdata ]]; then
    DEST="/mnt/user/appdata/ArduBridge"
  else
    echo "Unraid share not mounted. Expected /Volumes/appdata or /mnt/user/appdata."
    echo "Mount the appdata share, then run: npm run sync:unraid"
    exit 0
  fi
fi

mkdir -p "$DEST"

# --delete removes dest files that left the repo. Excluded dirs on Unraid
# (node_modules, .next) are kept so the container can reuse its Linux build.
rsync -a --delete \
  --exclude '.git/' \
  --exclude 'node_modules/' \
  --exclude '.next/' \
  --exclude 'out/' \
  --exclude 'coverage/' \
  --exclude '.DS_Store' \
  --exclude '.env' \
  --exclude '.env.*' \
  --exclude '*.pem' \
  "$ROOT/" "$DEST/"

echo "Synced ArduBridge → $DEST"
echo "Restart the Unraid container ArduBridge to pick up a new build if source changed."
