#!/bin/sh
set -eu

log() {
  echo "[ardubridge $(date -Iseconds)] $*"
}

DEBUG_ON=0
case "${ARDUBRIDGE_DEBUG:-}" in
  1|true|TRUE|yes|YES) DEBUG_ON=1 ;;
esac

if [ "$DEBUG_ON" = "1" ]; then
  set -x
  export npm_config_loglevel="${npm_config_loglevel:-verbose}"
  export DEBUG="${DEBUG:-next:*,ardubridge:*}"
  export NODE_OPTIONS="${NODE_OPTIONS:---trace-uncaught --trace-warnings}"
fi

cd /app

log "debug=${DEBUG_ON} node=$(node -v) npm=$(npm -v) pwd=$(pwd)"
log "listen ${HOSTNAME:-0.0.0.0}:${PORT:-3000} NODE_ENV=${NODE_ENV:-} DEBUG=${DEBUG:-}"

if [ ! -f package.json ]; then
  echo "ArduBridge source missing in /app."
  echo "Sync the project to /mnt/user/appdata/ArduBridge (Mac: /Volumes/appdata/ArduBridge) and restart."
  exit 1
fi

# next build needs TypeScript and other devDependencies
LOCK_HASH_FILE=node_modules/.ardubridge-lockhash
CURRENT_HASH="$(sha256sum package-lock.json 2>/dev/null | awk '{print $1}')"
PREV_HASH="$(cat "$LOCK_HASH_FILE" 2>/dev/null || true)"

if [ ! -d node_modules ] || [ "$CURRENT_HASH" != "$PREV_HASH" ]; then
  log "Installing npm dependencies (lock ${CURRENT_HASH:-none})..."
  NODE_ENV=development npm ci
  mkdir -p node_modules
  echo "$CURRENT_HASH" > "$LOCK_HASH_FILE"
fi

NEED_BUILD=0
if [ ! -d .next ] || [ ! -f .next/.ardubridge-stamp ]; then
  NEED_BUILD=1
else
  STAMP="$(stat -c %Y .next/.ardubridge-stamp)"
  LATEST="$(find src public package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs \
    -type f -printf '%T@\n' 2>/dev/null | sort -n | tail -1 | cut -d. -f1)"
  if [ -n "${LATEST:-}" ] && [ "$LATEST" -gt "$STAMP" ]; then
    NEED_BUILD=1
  fi
fi

if [ "$NEED_BUILD" = "1" ]; then
  log "Building ArduBridge..."
  NODE_ENV=production ARDUBRIDGE_SKIP_LINT=1 npx next build
  date +%s > .next/.ardubridge-stamp
  log "Build finished."
else
  log "Reuse existing .next build."
fi

HOSTNAME="${HOSTNAME:-0.0.0.0}"
PORT="${PORT:-3000}"
log "Starting ArduBridge on ${HOSTNAME}:${PORT}"
exec npx next start -H "$HOSTNAME" -p "$PORT"
