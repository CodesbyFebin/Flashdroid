# FLASHDROID

Flash, root, repair and mirror Android devices from one safety-gated workflow — built for power users, modders and repair pros.

[![CI](https://github.com/CodesbyFebin/Flashdroid/actions/workflows/ci.yml/badge.svg)](https://github.com/CodesbyFebin/Flashdroid/actions/workflows/ci.yml)
[![CodeQL](https://github.com/CodesbyFebin/Flashdroid/actions/workflows/codeql.yml/badge.svg)](https://github.com/CodesbyFebin/Flashdroid/actions/workflows/codeql.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-2dff8f.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-4.1.0-00ff41.svg)](CHANGELOG.md)
[![Node](https://img.shields.io/badge/node-18%2B-2dff8f.svg)](.nvmrc)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-2dff8f.svg)](#download)

A **local backend** owns the USB stack — `adb`, `fastboot`, `libimobiledevice`,
`idevicerestore`, `heimdall`, opt-in Qualcomm EDL — and a **React UI** is the console.
The browser never touches a device: it asks the server, and the server enforces six gates
before anything is written. Nothing leaves your machine.

![FLASHDROID](docs/poster.png)

## Contents

- [What it is](#what-it-is)
- [Download](#download)
- [Quick start](#quick-start)
- [The safety model](#the-safety-model)
- [What is in it](#what-is-in-it)
- [Troubleshooting](#troubleshooting)
- [Architecture](#architecture)
- [Testing](#testing)
- [Honest limits](#honest-limits)
- [Contributing](#contributing)

## What it is

Most "Android flashing tools" on GitHub are a UI that cannot touch a phone. This one is
the other way round: the interesting part is the backend, and the UI is a view over it.

The backend is a dependency-free Node server that binds `127.0.0.1` and shells out to the
tools you already trust — Google's `adb` and `fastboot`, libimobiledevice and
`idevicerestore` for iOS, heimdall for Samsung download mode. It identifies packages by
content rather than by filename: an OTA zip is opened, its `payload.bin` CrAU manifest is
parsed, every operation's hash is checked, and the partitions are extracted before
anything is written to a device. Samsung `tar.md5` packages are digest-verified, unpacked
and mapped to PIT partitions. Sparse images are expanded. Every upload is hashed **on the
server**, because a hash computed by the page that uploads the file proves nothing.

Around that sits a gate system, and it is the reason this project exists. Six checks run
server-side — device identity, compatibility (battery, codename, anti-rollback, protected
partitions, USB mode), signatures, consent, package integrity, and capacity/mode against
the real partition size. Passing them yields a single-use plan token with a parameter
digest and a ten-minute expiry; the operation then needs its typed word (`FLASH`,
`UNLOCK`, `ROOT`, `ODIN`, `RESTORE`) and runs as a cancellable job whose output streams
into the terminal. Each job ends in an append-only receipt, hash-chained to the previous
one, and the chain can be recomputed on demand. Battery and identity are re-read at
execution, so a plan made ten minutes ago cannot run on a device that changed.

The UI is 23 sections: flashing, partitions, root lab, recovery, iOS restore, Odin,
rescue playbooks, backups, receipts, a device database, package lab, plus four suites
added in 3.3–3.4 — Recovery+ (recovery catalogue, DFU helper, iTunes error decoder),
Jailbreak (chip + iOS verdicts from public tool ranges), Privacy (score, DNS, telemetry
killer, log scrubber) and Diagnostics (eleven tests, including a real `dumpsys battery`).

Every capability is labelled **LIVE**, **GUIDED**, **REFERENCE** or **NOT BUILT**, and the
in-app scorecard lists what is missing rather than rounding up. That rule is why there is
no App Manager and no file-transfer browser yet: they are named as not built instead of
being faked with mock data.

## Download

Everything is published on the **[release page](https://github.com/CodesbyFebin/Flashdroid/releases/latest)**
with `SHA256SUMS.txt`. Links posted in chats or file-sharing CDNs expire — use the release page.

| build                                  | what it is                                   | needs                         |
| -------------------------------------- | -------------------------------------------- | ----------------------------- |
| `Flashdroid-Windows-*.zip`             | launcher + app                               | Node.js 18+                   |
| `Flashdroid-macOS-*.zip`               | launcher + `.app` builder + app              | Node.js 18+                   |
| `Flashdroid-Linux-*.zip`               | launcher + `.desktop` + `install.sh` + app   | Node.js 18+                   |
| `Flashdroid-AllOS-*.zip`               | all of the above + Electron project + source | —                             |
| `.exe` / `.dmg` / `.AppImage` / `.deb` | native installers built by CI                | nothing (bundles its runtime) |

The launcher ZIPs start the backend with the Node already on your machine and open the UI
in a Chrome/Edge app window. The native installers (Electron) bundle their own Node, so
they need nothing installed. All builds are unsigned: SmartScreen and Gatekeeper will
warn, and "Run anyway / Open Anyway" is the expected step. Building the installers
yourself — or why cross-building fails — is in [`desktop/BUILD.md`](desktop/BUILD.md).

## Quick start

```bash
git clone https://github.com/CodesbyFebin/Flashdroid.git
cd Flashdroid
node --version        # 18+; the server has zero runtime dependencies
node server/index.js  # http://127.0.0.1:8756
```

The built UI is committed (`web-app/dist`), so nothing needs installing to run it. The
single-file build is served at `/legacy`. Rebuild only if you change the UI:

```bash
npm install                       # lint/format/coverage tooling
cd web-app && npm install && npm run build && cd ..
npm run build                     # also rebuilds the legacy single-file UI
```

Docker, with USB passthrough:

```bash
docker compose up --build         # http://127.0.0.1:8756
```

Host tools are listed by the app itself, with the install command for your OS:

| need                                    | Debian/Ubuntu                                                               | macOS                                                       |
| --------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Android (adb, fastboot)                 | `sudo apt install android-tools-adb android-tools-fastboot`                 | `brew install --cask android-platform-tools`                |
| OTA payload (`REPLACE_XZ`/`REPLACE_BZ`) | `sudo apt install xz-utils bzip2`                                           | `brew install xz bzip2`                                     |
| iOS restore                             | `sudo apt install libimobiledevice-utils libirecovery-utils idevicerestore` | `brew install libimobiledevice idevicerestore libirecovery` |
| Samsung Odin (heimdall + lz4)           | `sudo apt install heimdall-flash lz4`                                       | `brew install heimdall lz4`                                 |
| Screen mirror (scrcpy)                  | `sudo apt install scrcpy`                                                   | `brew install scrcpy`                                       |
| Qualcomm EDL (opt-in)                   | `pipx install edlclient`                                                    | `pipx install edlclient`                                    |

Windows: run the backend in WSL2 with `usbipd` USB passthrough, or use the launcher ZIP.

## Device discovery

Two independent, read-only views of what is plugged in:

| view              | source                                                                      | sees                                                                     |
| ----------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **transports**    | `adb devices`, `fastboot devices`, `idevice_id`                             | devices that can actually be operated on                                 |
| **USB inventory** | `system_profiler` (macOS), `lsusb`/sysfs (Linux), `Get-PnpDevice` (Windows) | everything on the bus, including a phone that has **not** authorised ADB |

Where the OS offers native hotplug it is used to rescan immediately: `udevadm monitor` on
Linux, a WMI device-change subscription on Windows. macOS has no CLI event source (IOKit
needs a native module), so the 2 s poll is the mechanism there. `GET /api/health` reports
which one is active under `watcher.hotplug`.

The watcher polls every 2 s and pushes a `devices` frame over SSE whenever a transport
appears or disappears, or the OS reports a USB connect/disconnect. The UI updates live
and logs `USB connected: Pixel 7 (18d1:4ee7)`; a phone on the bus with no transport
shows `NOT AUTHORISED` with the reason, because authorising is the phone's decision.

`GET /api/usb` returns the inventory alone; `GET /api/health` reports the watcher
(`intervalMs`, `scans`, `lastScanAt`, `usbSource`). Tests and demos can point it at a
fixture with `FLASHDROID_USB_FIXTURE=path/to/system_profiler.json`.

**Discovery never authorises a device and never starts a job.** It is a view.

## The safety model

1. **Upload first, hash on the server.** The browser's hash is never trusted.
2. **Plan** — seven gates: identity, compatibility, signatures, consent, package
   integrity, capacity & mode, **firmware trust**.
3. **Single-use plan token** with a parameter digest and a ten-minute expiry.
4. **Typed word** — `FLASH`, `UNLOCK`, `ROOT`, `ODIN`, `RESTORE`, `SHSH`.
5. **Serialised, cancellable job** with streamed output.
6. **Signed, hash-chained receipt** in `data/receipts.jsonl`. Every record carries an
   Ed25519 signature; an unsigned record makes the whole ledger invalid and blocks
   further writes. The key pair is generated in the data directory on first use
   (`receipts-key.pem`, mode 0600) unless `FLASHDROID_RECEIPT_PRIVATE_KEY_FILE` /
   `FLASHDROID_RECEIPT_PUBLIC_KEY_FILE` point elsewhere.

### Firmware trust (mandatory)

Every operation that writes firmware — `fastboot.flash`, `fastboot.update`,
`adb.sideload`, `android.ota-flash`, `android.root-flash`, `android.unroot`,
`samsung.flash`, `samsung.odin-flash`, `qualcomm.flash`, `ios.restore` — needs a
vendor-signed manifest that verifies against a public key **pinned on this machine**:

```bash
export FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE=/path/to/vendor-public.pem   # PEM, Ed25519
```

The manifest is JSON `{"device":"panther","sha256":"…64 hex…","size":123456}` and the
signature is base64 over those exact bytes. Paste both into **Settings → Firmware trust
manifest** (kept in the browser only) or send `manifest` + `manifestSignature` in the
plan params. The gate compares the manifest against the file the server hashed, so a
manifest for one image cannot authorise another. No pinned key, no manifest, a bad
signature or a mismatched image all block the plan — there is no override.

`ios.restore` with `latest: true` is the one exception: there is no local artifact and
the device only accepts Apple-signed firmware, so the trust anchor is Apple's TSS.

Calls from other origins are refused; mutating calls need `x-flashdroid: 1`, and
`FLASHDROID_TOKEN` adds a bearer token on top. See [`SECURITY.md`](SECURITY.md).

## What is in it

| section      | what it does                                                                                          | state         |
| ------------ | ----------------------------------------------------------------------------------------------------- | ------------- |
| Dashboard    | device card, safety checks, ROM library, partitions, controls, live progress, terminal                | LIVE          |
| ROM Library  | 12-entry catalogue, opens the official project site — no invented builds or hashes                    | REFERENCE     |
| Fastboot     | read-only console + flash/erase/format/unlock/lock/set-active as gated jobs                           | LIVE          |
| ADB          | read-only shell, debloat, restore, push, sideload                                                     | LIVE          |
| App Manager  | `pm list packages -f`, disable/enable/force-stop/clear/uninstall (`--user 0`), APK install            | LIVE          |
| File Manager | `ls -la`, pull, push, delete — paths allowlisted before they reach `adb shell`                        | LIVE          |
| Tools        | package lab: OTA/payload/Odin inspection, payload extraction, package flash                           | LIVE          |
| Toolbox      | SHA-256 hasher, IMEI Luhn, hex viewer, scrcpy builder, scorecard                                      | LIVE          |
| Safety       | seven-gate verdict, pre-flight checklist, consent, plan self-test                                     | LIVE          |
| Flash Queue  | drag-and-drop images, browser hash + server re-hash, typed confirmation                               | LIVE          |
| Partitions   | real `partition-size:*` from the device, per-partition flash, protected list                          | LIVE          |
| Root Lab     | stock image stored, patched image flashed, root verified, unroot                                      | LIVE          |
| Recovery     | sideload + reboot targets                                                                             | LIVE          |
| Recovery+    | recovery catalogue, boot-vs-flash, format data, vbmeta, DSU commands, DFU timer, iTunes error decoder | LIVE / GUIDED |
| Jailbreak    | chip + iOS verdict from public tool ranges — no automation, honest no-match path                      | VERDICT       |
| Privacy      | score ring, Private DNS, AppOps generator, telemetry killer, ROM comparison, log scrubber             | LOCAL         |
| Diagnostics  | 11 tests: real browser tests + real `dumpsys battery`, report with SHA-256                            | LIVE          |
| Odin         | `tar.md5` verify → unpack → map → PIT check → one heimdall session                                    | LIVE          |
| Rescue       | unbrick playbooks                                                                                     | REFERENCE     |
| Backup       | pull persist/modem/boot/storage, manifest                                                             | LIVE          |
| Receipts     | append-only hash chain, verify, export                                                                | LIVE          |
| Devices      | 17-device unlock/root/relock/ARB intelligence                                                         | REFERENCE     |
| Drivers      | udev rules, WinUSB, macOS, iOS notes                                                                  | REFERENCE     |
| iOS          | identity, pair, recovery/DFU, restore (signed IPSW), SHSH                                             | LIVE          |
| Logs         | full transcript                                                                                       | LIVE          |

## Troubleshooting

**`adb devices` shows `unauthorized`.** Unlock the phone and accept the RSA prompt. If it
never appears, revoke USB debugging authorizations on the device and replug. The dashboard
shows this state instead of hiding it.

**`fastboot devices` is empty on Windows.** Install the Google USB driver and bind WinUSB
to "Android Bootloader Interface" (Zadig). The app's Drivers page has the exact steps.

**`no permissions` / device node owned by root (Linux).** Add the udev rule from the
Drivers page and `sudo udevadm control --reload-rules`, or add yourself to `plugdev`.

**"backend offline" in the header.** The page is loaded but `node server/index.js` is not
running, or it is on another port. `GET /api/health` should answer.

**A plan is refused with a gate reason.** That is the product working. Battery below 30%,
codename mismatch, an unprotected-but-wrong partition, a hash mismatch or missing consent
all block by design. The panel names the gate and what fixes it.

**"REPLACE_XZ not supported".** Install `xz` (and `bzip2` for BZ ops). The payload
extractor shells out rather than shipping a decompressor.

**Docker sees no device.** `--device /dev/bus/usb` is required, and on Linux your container
user needs the host's `plugdev` gid. iOS will not work in a container (usbmuxd).

**Port already in use.** `PORT=8765 node server/index.js`.

**macOS says the app is damaged.** It is unsigned: `xattr -dr com.apple.quarantine
/Applications/FLASHDROID.app`.

## Architecture

```
server/index.js            HTTP + SSE + static UI (127.0.0.1:8756)
server/lib/api.js          routes: inspect, plan, jobs, receipts, records
server/lib/safety.js       operation catalogue, six gates, plan tokens
server/lib/jobs.js         queue, streaming, cancel, receipts
server/lib/archive.js      ZIP / TAR / tar.md5 / sparse, file-based readers
server/lib/payload.js      CrAU payload parser + extractor
server/lib/package.js      package identification, OTA metadata
server/lib/providers/      android · ios · samsung · sim
web-app/                   React 18 + Vite + Tailwind + lucide-react UI
web/parts/                 legacy single-file UI (served at /legacy)
desktop/                   launchers, Electron shell, icons, BUILD.md
examples/                  runnable API + package examples
tests/                     units · e2e · ui-* · desktop-shell · fakebin
```

## Testing

```bash
npm run ci            # lint (zero warnings) + typecheck + unit + stack tests
npm run test:coverage # the same suites under c8, with a coverage gate
npm run test:ui       # browser flows in Chromium
npm run test:desktop  # the Electron shell's backend control, without Electron
```

203 assertions: 21 unit, 80 API/job stack, 20 USB inventory, 15 UI smoke, 12 flash flow,
12 package lab, 43 suite tests. Coverage is ~79% of `server/` lines. The USB toolchain is faked by
`tests/fakebin`, which reproduces the argv/stdout contract of the real binaries — it
proves the wiring, not a phone.

## Honest limits

- **iOS** — Apple-signed IPSW only. No downgrade past the signing window, no Activation
  Lock removal; SHSH blobs only help A7–A11-era devices.
- **Delta OTAs** are refused (they need the exact source build).
- **Odin** — `.lz4` needs `lz4`; SW REV refusals come from the bootloader and are never
  bypassed.
- **Jailbreak** — verdicts from public tool ranges, no automation.
- **Magisk patching happens in the Magisk app**; this tool stores the stock image, flashes
  the patched one and verifies root.
- **Not built**: App Manager, a file-transfer browser (only `adb push`/`pull`), repair-shop
  job cards, QR generator.
- `persist`, `modem`, `modemst1/2`, `fsg`, `keystore`, `frp`, `efs` are never writable —
  no override.
- **No hardware in CI.** Everything is verified against the fake toolchain.

## Contributing

[`CONTRIBUTING.md`](CONTRIBUTING.md) has setup, the rules for adding a destructive
operation, and where things live. Issues and PRs use templates. Security problems go
through [`SECURITY.md`](SECURITY.md), privately.

## License

Apache-2.0 — see [LICENSE](LICENSE). Some third-party export packs for this project ship an
MIT licence; this repository is Apache-2.0 and that is deliberate. Changing it is the
copyright holder's call, not a packaging detail.
