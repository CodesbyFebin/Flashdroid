# Audit — Flashdroid 2.5 MAX, and what 2.6 changed

Scope: the single-file build `flashdroid-legacy-2.5-max.html` (231 KB, one
`<script>` assembled from `scripts/ff_01..ff_11.js`), the two React sources in
`extracted/v2|v3`, and the claims in `download/README.md`.

Method: read every part of the build; reproduced the transport logic by hand;
ran the app's own self-audit probes headless; rebuilt the app from its parts to
confirm the build is reproducible (concatenating `ff_01..ff_11` reproduces the
shipped HTML exactly, apart from the closing tags).

## Verified claims (they hold)

| Claim                                 | Result                                                                                                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17-device intelligence DB             | 17 entries in `DEVICE_DB`                                                                                                                                      |
| 12-entry ROM catalog                  | 12 entries in `OSES`                                                                                                                                           |
| 8 self-audit probes pass              | 8/8 pass headless (SHA-256 vector, ZIP central directory, sparse header, payload CrAU header, gate logic, simulation isolation, receipt chain, record adapter) |
| Build is reproducible from the parts  | yes, byte-identical apart from `</script></body></html>`                                                                                                       |
| Simulation/live separation is visible | amber stripe, watermark, SIMULATION-labelled receipts                                                                                                          |

## Critical

**1. Every safety gate lived in the page.**
`computeGates()`, `gate()`, `compilePlan()`, `askConfirm()` and the typed word were
all client-side (`scripts/ff_06_gates.js`). One line in the devtools console —
`flashBuffer('x.img', buf, 'boot', ()=>{})` — wrote to flash with no gate, no plan
and no receipt. The "safety engine" was a UI state machine, not an enforcement
point.
_2.6:_ gates, plans, tokens and the word moved to `server/lib/safety.js`; the page
holds a session id and nothing else. A failing gate returns 409 before a token
exists.

**2. The ADB host key could never be accepted by a device.**
`adbEnsureKey()` built the public key as `'androiddebugkey\0' + base64(SPKI) + '\0'`.
ADB's AUTH protocol wants the 524-byte `RSAPublicKey` struct — `len`, `n0inv`,
`n[64]` little-endian words, `rr[64]`, `exponent` — base64-encoded. On top of that
`generateKey(..., extractable=false, ...)` makes the _public_ key non-extractable,
so `crypto.subtle.exportKey('spki', kp.publicKey)` throws before any of it matters.
The README's headline feature ("this build signs the token with a locally generated
RSA-2048 host key and runs a live shell") could not work.
_2.6:_ ADB runs on the host through real `adb`, which uses `~/.android/adbkey`
correctly.

**3. The AUTH flow never sent the public key.**
Only `AUTH type=1 (TOKEN)` → `AUTH type=2 (SIGNATURE)` was implemented. When the
signature is unknown the device answers `AUTH TOKEN` again and expects
`AUTH type=3 (RSAPUBLICKEY)`; without it the on-phone prompt never appears. The code
then logged "likely waiting for you to tap Allow" — a prompt the phone could not show.

**4. ADB framing was not safe for real hardware.**
`adbReceive()` did one `transferIn` per ADB message and treated the buffer as exactly
one packet: no length-prefixed accumulation of split transfers, no checksum
verification, no handling of coalesced messages. Shell output on a real device would
be truncated or corrupt. `adbShellOnce()` opened `shell:<cmd>` but had no write path
for long commands, no `shell,v2`, and no `OKAY/CLSE` bookkeeping. There was no
push or pull at all, so "pull the stock boot image, patch it, flash it back" and
"back up before you flash" were not possible.

**5. iOS did not exist.** Not a limitation of the design — there was no code path,
no section, no provider. "Android & iOS" was not what was delivered.

**6. The receipt chain certified itself.**
Receipts were hashed in the page and stored in the same origin's `localStorage`.
Anyone with devtools can rewrite history and recompute every hash, so
"tamper-evident" only meant "tamper-evident if you do not open devtools".
_2.6:_ receipts are appended by the server to `data/receipts.jsonl` and verified by
recomputation; the test suite tampers with a record and confirms the chain reports
the exact broken link.

## High

**7. Real flashing only worked in Chromium, and the README knew it.** WebUSB needs
a secure context; the README hedged that `file://` works "in most versions". No
Firefox, no Safari, no mobile, and nothing at all when the browser refuses the
interface claim.

**8. No `fastboot update`, no `--slot` on flash, no `max-download-size` chunking.**
`download:` was sent as one size and then written in 64 KB `transferOut` slices; a
device that advertises a smaller `max-download-size` (most do, 256 MB) rejects it.
A/B flashing required the user to queue `boot_a` and `boot_b` by hand.

**9. Protected partitions were under-specified.** The UI blocked `persist` and
`modem` only (`PROTECTED=['persist','modem']`). `modemst1`, `modemst2`, `fsg`, `fsc`,
`keystore`, `frp`, `efs`, `nvram`, `nvdata`, `sec` were all erasable — a single
`erase:modemst1` destroys IMEI and calibration data.
_2.6:_ 19 protected names, enforced server-side, no override.

**10. Samsung / EDL / sideload were guidance text.** The UI implied capability
("Odin slot validation", "sideload validation") that amounted to generating the
desktop command. Honest in places, misleading in others.

## Medium

**11. The battery gate had no real source.** In real mode the battery read `—`; the
only way to pass was the manual slider on the Dashboard. The 30% floor was
self-reported.
_2.6:_ battery comes from `dumpsys battery` over ADB or from `getvar battery-voltage`
over fastboot (converted, labelled an estimate); when unreadable the operator must
explicitly acknowledge it and the receipt records that.

**12. "Verified ROM catalog" means "listed".** Nothing verifies a download; the only
verification is the SHA-256 the user pastes. The hash gate did compare, but a blank
expected hash plus the "I verified it" checkbox passed.

**13. `localStorage` quota silently degraded receipts.** Handled with a warning, not
a failure — acceptable, but it means a long session can end with no receipts.

## What 2.6 is, in one line

A local backend (`node server/index.js`, zero dependencies) that owns USB I/O and
enforces the safety model, plus the same UI rebuilt as its console — with Android
(adb + fastboot), iOS (libimobiledevice + idevicerestore), Samsung (heimdall) and
Qualcomm EDL providers, and a test suite that drives the real HTTP API, the real job
runner and the real page.

## Still not done (deliberately, and listed in the UI)

- iOS restore needs an Apple-signed IPSW; no unsigned install, no downgrade past the
  signing window, no Activation Lock removal. Not possible for anyone.
- Odin `.tar.md5` auto-unpacking, and OTA `payload.bin` extraction (needs
  `payload-dumper-go`).
- Magisk/KernelSU patching itself stays on-device; this tool flashes the result.
- EDL is opt-in (`FLASHDROID_ALLOW_EDL=1`) and needs a SoC-matching loader.
- No SHSH blob save/restore for iOS.

## Not verified here

This sandbox has no Android phone, no iPhone and no USB stack, so every claim about
real hardware is untested. The suite runs against `tests/fakebin`, which reproduces
the argv/stdout contract of the real binaries. What that proves is the pipeline:
discovery, gates, plan tokens, hashing, job execution, progress streaming, receipts,
cancellation, CSRF refusal and UI rendering. It does not prove that a Pixel accepts
a flash or that an iPhone restores. Run `node server/index.js` on a machine with the
tools installed and a device attached for that.

---

# 2.7 — the remaining roadmap gates, closed

Every item that 2.6 listed as "still not done" was either implemented or narrowed
to a limit that is stated in the UI. Evidence is the test suite, which now runs
21 unit assertions and 78 stack assertions, plus 29 through the browser.

## P2 — real sideload, OTA processing, backups

| Was                                                 | Now                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `payload.bin` unreadable, "needs payload-dumper-go" | `server/lib/payload.js` parses the CrAU header and protobuf manifest itself, then extracts `REPLACE`, `ZERO`, `DISCARD`, `REPLACE_XZ` and `REPLACE_BZ` by random access — a 3 GB payload never enters memory. Every operation's `data_sha256_hash` is verified, and the finished image is checked against the manifest partition hash. |
| delta payloads silently produced wrong images       | refused by operation name with the reason ("incremental (delta) OTA … needs the exact source build")                                                                                                                                                                                                                                   |
| OTA metadata was advisory text                      | parsed server-side from `META-INF/com/android/metadata`; `pre-device`, `ota-downgrade`, `post-timestamp` and `android-info.txt board` are enforced by the **package gate**                                                                                                                                                             |
| sideload had no package validation                  | the same gate runs before `adb sideload`                                                                                                                                                                                                                                                                                               |
| sparse images were expanded in the page             | `archive.expandSparse` in the server, used wherever a raw image is required                                                                                                                                                                                                                                                            |

## P4 — Samsung and advanced rescue

| Was                        | Now                                                                                                                                                                                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Odin tab was guidance text | `samsung.odin-flash`: MD5 verified over the tar body (streaming, not in memory), tar unpacked (ustar prefix + GNU long names), `.lz4` images decompressed via `lz4`, images mapped to heimdall partition flags, device PIT read and cross-checked, then one heimdall session |
| "no fake Samsung flashing" | the mapping and PIT check are shared with the inspector (`lib/package.js`), so what the UI shows is what gets flashed                                                                                                                                                        |
| EDL was text only          | `qualcomm.flash` / `qualcomm.reset` behind `FLASHDROID_ALLOW_EDL=1`, with loader + rawprogram/patch XML and the same gates                                                                                                                                                   |

## P1/P3 — transport and root workflows

| Was                                          | Now                                                                                                                                                                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root Lab was simulation                      | stock image stored (upload or on-device dump), patched image flashed with the stock hash as the rollback reference, root verified over `su -c id`, stock restore for unroot. An image identical to stock is refused. |
| battery only checked at plan time            | re-read at execution; a device that dropped below 30% is refused before the command runs                                                                                                                             |
| image size never compared with the partition | **capacity gate**: `partition-size:<part>` vs file size, and logical partitions refused outside fastbootd                                                                                                            |

## Gates now enforced on the server

1 identity · 2 compatibility · 3 signatures · 4 consent · **5 package integrity** ·
**6 capacity & mode** — then a single-use plan token, the typed word, execution-time
re-checks, and a hash-chained receipt.

## Still not done, and why

- **Delta (incremental) OTAs** — they need the exact source build; refusing is correct.
- **Odin SW REV downgrade** — the bootloader refuses it; bypassing it is a brick, not a feature.
- **iOS unsigned restore / downgrade / Activation Lock** — Apple-side, impossible.
- **SHSH usefulness** — A7–A11 bootrom era only; newer chips are signed every time.
- **Magisk patching** — stays in the Magisk app by design; this tool supplies the stock
  image, flashes the result and verifies root.

## Not verified here

No Android phone, iPhone or USB stack exists in this sandbox. The suite drives the
real server, real job runner, real extraction code and the real page, with fake
`adb`/`fastboot`/`idevice*`/`heimdall`/`lz4`/`xz` binaries that reproduce the tools'
argv/stdout contract. What that proves: discovery, all six gates, plan tokens,
package identification, payload extraction (including XZ and BZ operations, verified
against a synthetic payload), sparse expansion, Odin MD5/unpack/mapping, the root
pipeline, receipts and tamper detection, cancellation, CSRF refusal, and the UI.
What it does not prove: that a specific phone accepts a specific package. Do that on
a machine with the tools installed and the device attached.

---

# 2.8 — UI/UX rebrand (Matrix edition)

Visual only. The backend, the six gates, the plan tokens, the job runner and the
receipt chain are unchanged; the test suite that covers them still passes.

What changed:

- **New shell** (`web/parts/ff_16_matrix.js`): window frame with matrix-rain canvas
  (18 fps, disabled under `prefers-reduced-motion`), top bar with the wordmark,
  `NEW VERSION V2.8.0` and `MATRIX EDITION` badges, quick tabs and a Ctrl-K search,
  icon sidebar with the operator footer, and a status bar that reports the live device,
  transport, ADB serial, rain engine state, gate count and clock.
- **New dashboard**, built from real state only: device status (model, codename,
  Android version, build, masked serial, bootloader, root, slot, battery, connection)
  with Refresh/Disconnect; safety checks rendered from `computeGates()` plus the
  server's last verdict; ROM library from the shipped catalog (no invented builds or
  hashes — the button goes to the official source); partition table sized from the
  device's own `partition-size:*` getvar values; bootloader/root controls wired to the
  real fastboot and root operations; flash progress driven by the live job (percentage,
  segmented bar, phase, elapsed, step track); live terminal card mirroring the job log.
- **Theme applied across all 16 sections** by re-pointing the existing CSS variables and
  restyling the shared components (cards, buttons, tables, checks, gate panel), so the
  package lab, root pipeline, Odin, iOS and receipts tabs match without markup changes.
- Fixed in the process: `getvar` keys containing colons (`partition-size:boot`) were
  parsed as `partition-size`, so the partition table showed no sizes; the build number
  showed `release-keys` instead of the build id; a `.steps` class collision broke the
  Root Lab ordered lists.

Unchanged and still enforced: six gates, single-use plan tokens, typed words,
execution-time battery/identity re-checks, hash-chained receipts, CSRF guard, read-only
shell, protected partitions, EDL opt-in.

---

# 3.0 — React UI (Vite + Tailwind), same backend

The uploaded `App.tsx` (React + Tailwind + lucide-react, mock data, calls a host
`actions` bridge) was used as the design reference, as asked. The result is a real
Vite project, not a mock.

- **`web-app/`** — React 18, TypeScript, Vite 5, Tailwind 3, lucide-react. Builds to
  `web-app/dist`, served by the backend at `/`. The 2.8 single-file UI stays at
  `/legacy`.
- **19 sections**, all live: Dashboard, ROM Library, Fastboot, ADB, Tools (package
  lab), Safety, Settings, Flash Queue, Partitions, Root Lab, Recovery, Odin, Rescue,
  Backup, Receipts, Devices, Drivers, iOS, Logs.
- **Real data only.** Device card, battery, build id, serial, bootloader state and
  partition sizes come from the device via the backend (`getvar`, `dumpsys battery`,
  `getprop`). ROM library lists the shipped catalogue and opens the official project
  site — no invented build numbers, download sizes or hashes.
- **Same safety path.** Consent + checklist in Safety feed `POST /api/plan`; a failing
  gate shows the server's reason; destructive operations require the typed word in a
  modal; every job streams its steps into the live terminal and ends in a receipt.
- **Design details taken from the reference**: glass cards, chips, segmented progress
  cells, toggle, LIVE terminal with `[OK]/[INFO]` tags, 19-item icon sidebar with the
  operator footer, matrix-rain canvas (18 fps, off under reduced-motion), status bar
  with transport, gate count, clock and version.
- **Backend additions**: `adb` detail now also reports `ro.build.id` and whether `su`
  exists, so the dashboard's build number and root status are real rather than "—".

Tests were rewritten for the React DOM (data-testid hooks): smoke 15, flash 12,
package lab 12, plus the unchanged 21 unit and 80 API/stack assertions.

Still not verified here: real hardware. Everything runs against `tests/fakebin`.

---

# 3.4 — Recovery+, Jailbreak, Privacy, Diagnostics, Toolbox

Ported from the uploaded artifacts (`Flashdroid+Android+Flashing_1|2|3_.tar.gz`,
`flashdroid-v4.0.0-final-max.zip`), keeping this app's rule: the screen must not claim
something happened that did not.

**Recovery+** — Android recovery catalog (TWRP/OrangeFox/PBRP/SHRP/Lineage/crDroid)
with the boot-vs-flash distinction; boot-once and flash run through the real fastboot
job runner; format data (ext4/f2fs) and vbmeta flash are gated and labelled
destructive; DSU/GSI commands are printed, not run; recovery-loop decision tree; iOS
DFU helper with a real per-step timer; iTunes/Finder error decoder with search.

**Jailbreak** — chip (A8–A17 Pro, M1/M2) + iOS range → verdict from public tool ranges
(palera1n, checkra1n, Dopamine, XinaA15, unc0ver, Taurine, Serotonin, NathanLR,
TrollStore, AltStore). No button pretends to jailbreak anything; the no-match path
lists what actually remains. Rootless vs rootful, Restore RootFS, SSHRD note, A11
passcode warning.

**Privacy** — 12-point score with ROM bonus and top-3 fixes, Private DNS picker with
copyable ADB, AppOps generator, per-brand telemetry script, privacy ROM comparison,
and a **log scrubber** that runs locally. The scrubber had a real bug: running the
bare-number rules before the keyed `IMEI:` rule let the key rule re-match the injected
placeholder (`IMEI: [[ID REDACTED]]`). Keyed values are now redacted first, and the
browser test asserts the digits are gone.

**Diagnostics** — health score over 11 tests; battery from `dumpsys battery` through
the backend; fullscreen colour sweep; touch grid with measured coverage; motion
sensors where the browser permits; L/R tones, mic meter, vibration; camera preview +
snapshot; CPU benchmark, storage estimate, backend ping; report saved to the backend
with a SHA-256. Deliberately **not** copied: the uploaded artifact derived "battery
health" from a hash of the device id. That is a fabricated number; this build reports
the health code Android actually exposes and says so.

**Toolbox** — SHA-256 hasher (text + file), IMEI Luhn validator, hex viewer, scrcpy
command builder with host tool detection, and a scorecard that lists what is _not_
built so it cannot lie.

**Not ported from v4.0.0**: App Manager (pm list/disable UI), a File Transfer browser
(only `adb push`/`pull` today), Repair Shop job cards, QR generator, and the Ctrl+K
command palette (the shell has Ctrl+K search). They appear in the in-app scorecard as
NOT BUILT rather than being faked.

Tests: 21 unit + 80 stack + 15 smoke + 12 flash + 12 package + **43 suites** = 183
assertions, all passing.

---

# 4.1 — desktop packaging

- `desktop/linux|macos|windows` — launchers that start the backend and open the UI in a
  Chrome/Edge app window, plus a `.desktop` entry, an `install.sh`, a `.command` and a
  `make-app-bundle.sh` that produces a real `Flashdroid.app`.
- `desktop/electron` — a shell that runs the backend with Electron's own Node
  (`ELECTRON_RUN_AS_NODE=1`) on a free port, waits for `/api/health`, then loads the UI.
  Renderer has `nodeIntegration:false`, `contextIsolation:true`, `sandbox:true` and an
  empty preload bridge. `electron-builder` targets NSIS+portable / dmg / AppImage+deb.
- `scripts/build-desktop.mjs` — assembles the four release ZIPs and `SHA256SUMS.txt`
  (verified locally: the Linux bundle's launcher starts the backend and serves both UIs).
- `.github/workflows/build-desktop.yml` — launcher bundles on Linux, native installers on
  their own runners, all attached to the release on a `v*` tag.

Honest correction: the "no Node needed" claim only holds for the Electron builds. The
launcher ZIPs run the backend with the machine's own Node and say so in the readme, in
the app and on the release page. The download links in the announcement point at
Facebook CDN attachments (`scontent.xx.fbcdn.net`) which expire and cannot be checked
against a checksum; the app links to the GitHub release instead.

### 4.1.1 — the desktop shell is testable without Electron

`npm install` for Electron failed in this sandbox (`connect ECONNREFUSED` on the binary
download — the registry is reachable, GitHub release assets are not), so the native
installers could not be produced here. Instead of leaving the shell unverified, its
backend control was extracted into `desktop/electron/server-control.js` (no `electron`
import): free-port selection, health polling, app-directory resolution and spawning the
backend. `tests/desktop-shell.mjs` exercises that real module with plain Node — including
starting the actual server, reading `/api/health`, fetching the UI, and confirming that
killing the child stops the backend. 12 assertions.

`main.js` now only does window/menu/dialog work on top of that module, which is why the
shell's logic is covered even though its window cannot be opened in a headless sandbox.
