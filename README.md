# FLASHDROID

**Flash. Root. Repair. Mirror. All-in-one — built for power users, modders & repair pros.**
Intense hacker-green Matrix rain UI, safety-gated verified flashing workflow, and every
tool in one place.

`v4.1.0 · Final Max · Matrix Edition`

![FLASHDROID](docs/poster.png)

---

## What this actually is

A **local backend** that owns the USB stack (`adb`, `fastboot`, `libimobiledevice`,
`idevicerestore`, `heimdall`, opt-in Qualcomm EDL) plus a **React UI** that drives it.
The browser never touches a device — it asks the server, and the server enforces six
gates before anything is written.

Every tool in the app is labelled **LIVE**, **GUIDED** or **NOT BUILT**. Nothing claims
a flash, a jailbreak or a restore that did not happen. The in-app scorecard lists what
is missing instead of rounding up.

## Download

Everything is published on the **[release page](https://github.com/CodesbyFebin/Flashdroid/releases/latest)**
with `SHA256SUMS.txt`. Links posted in chats or file-sharing CDNs expire — use the release page.

| build | what it is | needs |
|---|---|---|
| `Flashdroid-Windows-*.zip` | launcher + app | Node.js 18+ |
| `Flashdroid-macOS-*.zip` | launcher + `.app` builder + app | Node.js 18+ |
| `Flashdroid-Linux-*.zip` | launcher + `.desktop` + `install.sh` + app | Node.js 18+ |
| `Flashdroid-AllOS-*.zip` | all of the above + Electron project + source | — |
| `.exe` / `.dmg` / `.AppImage` / `.deb` | native installers built by CI | nothing (bundles its runtime) |

Building the installers yourself — or why cross-building fails — is in
[`desktop/BUILD.md`](desktop/BUILD.md).

The launcher ZIPs start the backend with the Node already on your machine and open the
UI in a Chrome/Edge app window. The native installers (Electron) bundle their own Node,
so they need nothing installed. All builds are unsigned: SmartScreen and Gatekeeper will
warn, and "Run anyway / Open Anyway" is the expected step.

## GitHub Pages

`docs/` is a ready Pages site: a landing page with the per-platform downloads, and
`docs/demo.html` — the single-file UI with a banner saying it has no backend.

One-time setup (Settings → Pages): **Source: Deploy from a branch**, branch `main`,
folder **`/docs`**. Social preview (Settings → General → Social preview) uses
`docs/social-preview.png` (1280×640).

Nothing in `docs/` claims the demo can flash: the landing page states that device
actions need the local backend, because a web page has no USB stack.

## Quick start

```bash
git clone https://github.com/CodesbyFebin/Flashdroid.git
cd Flashdroid
node --version        # Node 18+; the server has zero npm dependencies
node server/index.js  # http://127.0.0.1:8756
```

The backend serves the built React app from `web-app/dist` and the single-file build at
`/legacy`. Nothing needs installing to run it — `web-app/dist` is committed.

Rebuild the UI only if you change it:

```bash
cd web-app && npm install && npm run build && cd ..
npm run build          # rebuilds the legacy single-file UI too
```

### Host tools

The app lists exactly what is missing, with the install command for your OS.

| need | Debian/Ubuntu | macOS |
|---|---|---|
| Android (adb, fastboot) | `sudo apt install android-tools-adb android-tools-fastboot` | `brew install --cask android-platform-tools` |
| OTA payload (`REPLACE_XZ`/`REPLACE_BZ`) | `sudo apt install xz-utils bzip2` | `brew install xz bzip2` |
| iOS restore | `sudo apt install libimobiledevice-utils libirecovery-utils idevicerestore` | `brew install libimobiledevice idevicerestore libirecovery` |
| Samsung Odin (heimdall + lz4) | `sudo apt install heimdall-flash lz4` | `brew install heimdall lz4` |
| Screen mirror (scrcpy) | `sudo apt install scrcpy` | `brew install scrcpy` |
| SHSH blobs (optional) | build `tsschecker` | `brew install tsschecker` |
| Qualcomm EDL (opt-in) | `pipx install edlclient` | `pipx install edlclient` |

Windows: run the backend in WSL2 with `usbipd` USB passthrough.

## The 23 sections

| section | what it does | state |
|---|---|---|
| Dashboard | device card, safety checks, ROM library, partitions, controls, live progress, terminal | LIVE |
| ROM Library | 12-entry catalogue, opens the official project site — no invented builds or hashes | REFERENCE |
| Fastboot | read-only console + flash/erase/format/unlock/lock/set-active as gated jobs | LIVE |
| ADB | read-only shell, debloat, restore, push, sideload | LIVE |
| Tools | package lab: OTA/payload/Odin inspection, payload extraction, package flash | LIVE |
| Toolbox | SHA-256 hasher, IMEI Luhn, hex viewer, scrcpy builder, scorecard | LIVE |
| Safety | six-gate verdict, pre-flight checklist, consent, plan self-test | LIVE |
| Flash Queue | drag-and-drop images, browser hash + server re-hash, typed confirmation | LIVE |
| Partitions | real `partition-size:*` from the device, per-partition flash, protected list | LIVE |
| Root Lab | stock image stored, patched image flashed, root verified, unroot | LIVE |
| Recovery | sideload + reboot targets | LIVE |
| Recovery+ | recovery catalogue, boot-vs-flash, format data, vbmeta, DSU commands, DFU timer, iTunes error decoder | LIVE / GUIDED |
| Jailbreak | chip + iOS verdict from public tool ranges — no automation, honest no-match path | VERDICT |
| Privacy | score ring, Private DNS, AppOps generator, telemetry killer, ROM comparison, log scrubber | LOCAL |
| Diagnostics | 11 tests: real browser tests + real `dumpsys battery`, report with SHA-256 | LIVE |
| Odin | `tar.md5` verify → unpack → map → PIT check → one heimdall session | LIVE |
| Rescue | unbrick playbooks | REFERENCE |
| Backup | pull persist/modem/boot/storage, manifest | LIVE |
| Receipts | append-only hash chain, verify, export | LIVE |
| Devices | 17-device unlock/root/relock/ARB intelligence | REFERENCE |
| Drivers | udev rules, WinUSB, macOS, iOS notes | REFERENCE |
| iOS | identity, pair, recovery/DFU, restore (signed IPSW), SHSH | LIVE |
| Logs | full transcript | LIVE |

## Safety model (server-side)

1. **Upload first, hash on the server** — the browser's hash is never trusted.
2. **Plan** — six gates: identity, compatibility (battery ≥30%, codename, anti-rollback,
   protected partitions, USB mode), signatures (SHA-256), consent, **package integrity**
   (MD5, OTA `pre-device`, downgrade flag, board) and **capacity & mode** (image vs
   partition size, fastbootd for logical partitions).
3. **Single-use plan token** with a parameter digest and a 10-minute expiry.
4. **Typed word** (`FLASH`, `UNLOCK`, `ROOT`, `ODIN`, `RESTORE`, `SHSH`, …).
5. **Serialised, cancellable job** with streamed output.
6. **Hash-chained receipt** in `data/receipts.jsonl`; verification recomputes the chain.

Battery and device identity are re-read at execution, so a stale plan cannot run on a
changed device. Calls from other origins are refused; mutating calls need
`x-flashdroid: 1` (and `x-flashdroid-token` when `FLASHDROID_TOKEN` is set).

## Layout

```
desktop/                 launchers (windows/macos/linux), Electron shell, icons
scripts/build-desktop.mjs  builds the four launcher ZIPs into dist-desktop/
.github/workflows/       CI: launcher bundles + native installers on a v* tag
server/index.js          HTTP + SSE + static UI (127.0.0.1:8756)
server/lib/api.js        routes: inspect, plan, jobs, receipts, records
server/lib/safety.js     operation catalogue, six gates, plan tokens
server/lib/jobs.js       queue, streaming, cancel, receipts
server/lib/archive.js    ZIP / TAR / tar.md5 / sparse
server/lib/payload.js    CrAU payload parser + extractor
server/lib/package.js    package identification, OTA metadata
server/lib/providers/    android · ios · samsung · sim
web-app/                 React 18 + Vite + Tailwind + lucide-react UI
web/parts/               legacy single-file UI (served at /legacy)
tests/                   units · e2e · ui-flash · ui-package · ui-suites · ui-smoke · fakebin
```

## Tests

```bash
npm test          # 21 unit + 80 API/job assertions
npm run test:ui   # 15 smoke + 12 flash + 12 package lab + 43 suites
```

183 assertions total. The USB toolchain is faked (`tests/fakebin`) so the pipeline,
gates, extraction, jobs and receipts run without hardware — it proves the wiring, not
a phone.

## Honest limits

- **iOS** — Apple-signed IPSW only. No downgrade past the signing window, no Activation
  Lock removal; SHSH blobs only help A7–A11-era devices.
- **Delta OTAs** are refused (they need the exact source build).
- **Odin** — `.lz4` needs `lz4`; SW REV refusals come from the bootloader and are never
  bypassed.
- **Jailbreak** — verdicts from public tool ranges, no automation, and the no-match path
  says so.
- **Magisk patching happens in the Magisk app**; this tool stores the stock image,
  flashes the patched one and verifies root.
- **Not built**: App Manager, a file-transfer browser (only `adb push`/`pull`), repair-shop
  job cards, QR generator.
- `persist`, `modem`, `modemst1/2`, `fsg`, `keystore`, `frp`, `efs` are never writable —
  no override.

## License

Apache-2.0 — see [LICENSE](LICENSE). Some third-party export packs for this project ship
an MIT licence; this repository is Apache-2.0 and that is deliberate. Changing it is the
copyright holder's call, not a packaging detail.
