#!/bin/bash
# FLASHDROID launcher (macOS). Double-click this file.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/app"
PORT="${FLASHDROID_PORT:-8756}"
URL="http://127.0.0.1:$PORT"

say() { printf '\033[38;5;47m%s\033[0m\n' "$*"; }
die() { printf '\033[38;5;203m%s\033[0m\n' "$*" >&2; read -r -p "press return to close"; exit 1; }

# Finder-launched scripts get a bare PATH; add the usual suspects.
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

command -v node >/dev/null 2>&1 || die "Node.js 22.15+ is required. Install it from https://nodejs.org or 'brew install node'."
node -e 'process.exit((()=>{const [m,n]=process.versions.node.split(".").map(Number);return m>22||m===22&&n>=15?0:1})())' \
  || die "Node.js $(node -v) is too old — FLASHDROID needs 22.15 or newer."

[ -f "$APP/server/index.js" ] || die "app/server/index.js is missing — unzip the whole archive."

say "FLASHDROID · starting the local backend on 127.0.0.1:$PORT"
cd "$APP" || die "cannot enter $APP"
FLASHDROID_PORT="$PORT" PORT="$PORT" node server/index.js &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null' EXIT INT TERM

for _ in $(seq 1 60); do
  node -e "fetch('$URL/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null && break
  sleep 0.25
done
node -e "fetch('$URL/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null \
  || die "the backend did not start — run 'node server/index.js' inside app/ to see why."

say "backend ready · $URL"

if [ "${1:-}" = "--no-window" ]; then
  say "headless. Open $URL yourself; close this window to stop the server."
  wait "$SERVER_PID"; exit 0
fi

if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL" --new-window
elif [ -d "/Applications/Microsoft Edge.app" ]; then
  open -na "Microsoft Edge" --args --app="$URL" --new-window
else
  say "Chrome/Edge not found — opening your default browser"
  open "$URL"
fi

say "FLASHDROID is running. Close this window (or press Ctrl+C) to stop the backend."
wait "$SERVER_PID"
