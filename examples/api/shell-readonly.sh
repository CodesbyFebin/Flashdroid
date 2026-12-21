#!/usr/bin/env bash
# The ADB passthrough is read-only on purpose. This shows both sides.
set -euo pipefail
BASE="${FLASHDROID_URL:-http://127.0.0.1:8756}"
H='x-flashdroid: 1'

SERIAL=$(curl -fsS -H "$H" "$BASE/api/devices" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const a=d.android.find(x=>x.transport==="adb");process.stdout.write(a?a.serial:"")')
[ -n "$SERIAL" ] || { echo "no adb device connected"; exit 0; }

echo "→ getprop ro.product.device"
curl -fsS -H "$H" -H 'content-type: application/json' \
  -d "{\"serial\":\"$SERIAL\",\"cmd\":\"getprop ro.product.device\"}" "$BASE/api/adb/shell" \
  | node -e 'console.log("  ",JSON.parse(require("fs").readFileSync(0)).out.trim())'

echo "→ dumpsys battery (battery level)"
curl -fsS -H "$H" -H 'content-type: application/json' \
  -d "{\"serial\":\"$SERIAL\",\"cmd\":\"dumpsys battery\"}" "$BASE/api/adb/shell" \
  | node -e 'const o=JSON.parse(require("fs").readFileSync(0)).out;console.log("  ",o.split("\n").filter(l=>/level|health|temperature/.test(l)).map(s=>s.trim()).join(" · "))'

echo "→ rm -rf /sdcard (this must be refused)"
CODE=$(curl -s -o /tmp/fd-refuse.json -w '%{http_code}' -H "$H" -H 'content-type: application/json' \
  -d "{\"serial\":\"$SERIAL\",\"cmd\":\"rm -rf /sdcard\"}" "$BASE/api/adb/shell")
echo "   HTTP $CODE — $(node -e 'try{console.log(JSON.parse(require("fs").readFileSync("/tmp/fd-refuse.json")).error)}catch{console.log("(no body)")}')"
echo
echo "State-changing work goes through /api/plan → /api/jobs instead, so it is gated and"
echo "receipted. That is the whole point of the split."
