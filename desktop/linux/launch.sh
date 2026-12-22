#!/usr/bin/env bash
# FLASHDROID launcher (Linux)
# Starts the local backend, then opens the UI in a Chrome/Edge app window.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP="$HERE/app"
PORT="${FLASHDROID_PORT:-8756}"
NO_WINDOW="${1:-}"

say() { printf '\033[38;5;47m%s\033[0m\n' "$*"; }
die() { printf '\033[38;5;203m%s\033[0m\n' "$*" >&2; exit 1; }

command -v node >/dev/null 2>&1 || die "Node.js 22.15+ is required. Install it from https://nodejs.org (or your package manager: sudo apt install nodejs npm)."
node -e 'process.exit((()=>{const [m,n]=process.versions.node.split(".").map(Number);return m>22||m===22&&n>=15?0:1})())' \
  || die "Node.js $(node -v) is too old — FLASHDROID needs 22.15 or newer."

[ -f "$APP/server/index.js" ] || die "app/server/index.js is missing — unzip the whole archive, do not move files out of it."

say "FLASHDROID · starting the local backend on 127.0.0.1:$PORT"
cd "$APP" || die "cannot enter $APP"
FLASHDROID_PORT="$PORT" PORT="$PORT" node server/index.js &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null' EXIT INT TERM

URL="http://127.0.0.1:$PORT"
for _ in $(seq 1 60); do
  if node -e "fetch('$URL/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    break
  fi
  sleep 0.25
done
node -e "fetch('$URL/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null \
  || die "the backend did not start — run 'node server/index.js' inside app/ to see the error."

say "backend ready · $URL"

if [ "$NO_WINDOW" = "--no-window" ]; then
  say "running headless (--no-window). Open $URL yourself. Ctrl+C stops the server."
  wait "$SERVER_PID"
  exit 0
fi

# Chrome/Edge app mode gives a real window and keeps WebUSB-style permissions tidy.
for BROWSER in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$BROWSER" >/dev/null 2>&1; then
    say "opening $BROWSER in app mode"
    "$BROWSER" --app="$URL" --class=Flashdroid --new-window >/dev/null 2>&1 &
    OPENED=1
    break
  fi
done
if [ -z "${OPENED:-}" ]; then
  if command -v xdg-open >/dev/null 2>&1; then
    say "no Chrome/Edge found — opening your default browser"
    xdg-open "$URL" >/dev/null 2>&1 &
  else
    say "open $URL in your browser (Chrome or Edge recommended)"
  fi
fi

wait "$SERVER_PID"
