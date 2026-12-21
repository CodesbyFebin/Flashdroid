#!/usr/bin/env bash
# The complete gate flow over HTTP — the same calls the UI makes.
#
#   node server/index.js &
#   ./examples/api/plan-and-flash.sh boot.img boot
#
# With no hardware, put the fake toolchain on PATH first:
#   PATH="$PWD/tests/fakebin:$PATH" node server/index.js &
#
# Every step prints what came back. The job only starts after the server accepts the
# typed word; a blocked gate returns 409 with the reasons, and nothing runs.
set -euo pipefail

BASE="${FLASHDROID_URL:-http://127.0.0.1:8756}"
FILE="${1:-}"
PARTITION="${2:-boot}"
H="x-flashdroid: 1"
[ -n "${FLASHDROID_TOKEN:-}" ] && H="x-flashdroid: 1
authorization: Bearer $FLASHDROID_TOKEN"

say() { printf '\n\033[38;5;47m%s\033[0m\n' "$*"; }
json() { curl -fsS -H "$H" -H 'content-type: application/json' "$@"; }

say "1. backend"
json "$BASE/api/health" | node -e 'const h=JSON.parse(require("fs").readFileSync(0));console.log("   version",h.version,"| tools ready:",Object.entries(h.ready).filter(([,v])=>v).map(([k])=>k).join(",")||"none")'

say "2. devices"
DEVICES=$(json "$BASE/api/devices?detail=1")
echo "$DEVICES" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;for(const x of [...d.android,...d.ios])console.log("   ",x.id,"·",x.state||x.transport,"·",x.codename||x.productType||"")'
SERIAL=$(echo "$DEVICES" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const f=d.android.find(x=>x.transport==="fastboot");process.stdout.write(f?f.serial:"")')
DEV_ID=$(echo "$DEVICES" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const f=d.android.find(x=>x.transport==="fastboot");process.stdout.write(f?f.id:"")')
CODENAME=$(echo "$DEVICES" | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices;const f=d.android.find(x=>x.transport==="fastboot");process.stdout.write((f&&f.codename)||"")')
[ -n "$SERIAL" ] || { echo "   no fastboot device — nothing to flash"; exit 0; }
json -X POST -d "{\"id\":\"$DEV_ID\"}" "$BASE/api/connect" >/dev/null
echo "   connected to $SERIAL ($CODENAME)"

say "3. upload + server-side hash"
SHA=""
if [ -n "$FILE" ]; then
  UP=$(curl -fsS -H "$H" -X PUT --data-binary "@$FILE" "$BASE/api/files/$(basename "$FILE")")
  echo "$UP" | node -e 'const u=JSON.parse(require("fs").readFileSync(0)).file;console.log("   id",u.id.slice(0,16)+"…","|",u.size,"bytes","| sha256",u.sha256.slice(0,16)+"…")'
  FILE_ID=$(echo "$UP" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0)).file.id)')
  SHA=$(echo "$UP" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0)).file.sha256)')
fi

say "4. plan (dry run + six gates)"
BODY=$(node -e '
  const [serial,partition,fileId,sha]=process.argv.slice(1);
  console.log(JSON.stringify({
    kind:"fastboot.flash",
    params:{ serial, partition },
    fileId: fileId || undefined,
    expectedSha256: sha || undefined,
    consent:{ checklist:true, backup:true, wipe:true, codenameConfirmed: process.argv[5] }
  }));' "$SERIAL" "$PARTITION" "${FILE_ID:-}" "$SHA" "$CODENAME")
RESP=$(curl -sS -H "$H" -H 'content-type: application/json' -X POST -d "$BODY" -w '\n%{http_code}' "$BASE/api/plan")
CODE=${RESP##*$'\n'}
PLAN=${RESP%$'\n'*}
echo "$PLAN" | node -e '
  const p=JSON.parse(require("fs").readFileSync(0));
  for(const g of (p.plan?.gates||[])) console.log("   ",g.pass?"PASS ":"BLOCK","·",g.label,"—",String(g.detail||"").slice(0,88));
  if(!p.ok) console.log("   refused:", String(p.error||"").slice(0,200));'
if [ "$CODE" != "200" ]; then echo "   HTTP $CODE — the server refused this plan; fix the gate above and retry"; exit 1; fi

WORD=$(echo "$PLAN" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0)).plan.word||"")')
PLAN_ID=$(echo "$PLAN" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0)).plan.id)')
PARAMS=$(echo "$PLAN" | node -e 'process.stdout.write(JSON.stringify(JSON.parse(require("fs").readFileSync(0)).plan.params))')
echo "   plan $PLAN_ID · type \"$WORD\" to authorise"

say "5. job"
JOB=$(json -X POST -d "{\"planId\":\"$PLAN_ID\",\"word\":\"$WORD\",\"params\":$PARAMS}" "$BASE/api/jobs")
JOB_ID=$(echo "$JOB" | node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0)).job.id)')
echo "   job $JOB_ID started"

for i in $(seq 1 120); do
  S=$(json "$BASE/api/jobs/$JOB_ID")
  echo "$S" | node -e 'const j=JSON.parse(require("fs").readFileSync(0)).job;console.log("   ",j.status,j.progress+"%",j.phase||"");if(j.status!=="running"&&j.status!=="queued")process.exit(j.status==="done"?0:4)'
  case $? in 0) break;; 4) echo "   job failed"; break;; esac
  sleep 0.5
done

say "6. receipt"
json "$BASE/api/receipts?limit=1" | node -e 'const r=JSON.parse(require("fs").readFileSync(0));const x=(r.receipts||[])[0];if(x)console.log("   #"+x.seq,x.kind,"·",x.status,"·",x.hash.slice(0,16)+"…");else console.log("   none")'
json "$BASE/api/receipts/verify" | node -e 'const v=JSON.parse(require("fs").readFileSync(0));console.log("   chain:",v.ok?"OK":"BROKEN","·",v.count,"receipts")'
