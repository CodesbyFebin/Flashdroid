# Changelog

Versions before 3.0 were a browser-only single-file UI. From 3.0 the app is a React UI
driven by a local backend that owns the USB stack. Entries say which is which.

## 6.2.0 — RC2–RC5 (Ultimate 6.x line)

- **RC2 firmware trust**: a seventh gate on every operation that writes firmware — a
  vendor-signed manifest verified against a key pinned on the machine and against the
  file the server hashed. Receipts are signed mandatorily (Ed25519 key auto-generated in
  the data directory); an unsigned ledger is invalid and blocks appends.
- **RC3 native USB hotplug**: `server/lib/hotplug.js` watches udev on Linux and WMI on
  Windows and triggers an immediate rescan; macOS has no CLI event source, so the 2 s
  poll stays the mechanism there. Electron 31 → 45, electron-builder 24 → 26.
- **RC4 App Manager and File Manager**: five new adb operations (`adb.apps`,
  `adb.app-control`, `adb.install`, `adb.ls`, `adb.rm`) with two new UI sections.
  Package names and device paths are validated against allowlists before they reach
  `adb shell`; traversal and injection attempts are refused.
- **RC5 installer verification**: the desktop workflow gains a `verify` job that fails if
  any expected installer is missing or implausibly small, and records a SHA-256 for every
  artifact before the release job publishes.
- Tests: 10 server-level (trust + hotplug) and 9 new e2e assertions for the app and file
  manager, including the injection and traversal refusals.

## 4.1.0 — desktop packaging

- Launchers for Windows (`Flashdroid.bat`), macOS (`Flashdroid.command`, `make-app-bundle.sh`
  producing a real `.app`) and Linux (`launch.sh`, `Flashdroid.desktop`, `install.sh`).
  Each starts the backend, waits for `/api/health`, then opens the UI in a Chrome/Edge app window.
- Electron shell (`desktop/electron`): runs the backend with Electron's own Node
  (`ELECTRON_RUN_AS_NODE`), sandboxed renderer, empty preload bridge; electron-builder
  targets NSIS + portable / dmg / AppImage + deb.
- `desktop/electron/server-control.js` split out so the shell's logic is testable without
  Electron; `tests/desktop-shell.mjs` starts the real backend through it.
- `scripts/build-desktop.mjs` builds the four release ZIPs + `SHA256SUMS.txt`.
- `.github/workflows/build-desktop.yml` builds launcher bundles and native installers.
- App icon set (png / ico / icns) and a Downloads card in Settings.

## 4.0.0 — Final Max

- Rebrand and 23 sections: Dashboard, ROM Library, Fastboot, ADB, Tools, Toolbox, Safety,
  Settings, Flash Queue, Partitions, Root Lab, Recovery, Recovery+, Jailbreak, Privacy,
  Diagnostics, Odin, Rescue, Backup, Receipts, Devices, Drivers, iOS, Logs.
- Toolbox: SHA-256 hasher, IMEI Luhn validator, hex viewer, scrcpy command builder,
  scorecard that lists what is _not_ built.
- Single-file UI kept at `/legacy`.

## 3.4.0 — Recovery+, Jailbreak, Privacy, Diagnostics, Toolbox

- Recovery+: recovery catalogue, boot-vs-flash, format data, vbmeta, DSU commands,
  recovery-loop tree, iOS DFU helper with a timer, iTunes/Finder error decoder.
- Jailbreak: chip + iOS verdicts from public tool ranges; no automation, honest no-match path.
- Privacy: score ring, Private DNS, AppOps generator, per-brand telemetry script,
  privacy ROM comparison, local log scrubber.
- Diagnostics: 11 tests — real browser tests plus real `dumpsys battery`; report with SHA-256.
- Toolbox additions listed under 4.0.0.

## 3.0 — React UI on the backend

- Replaced the single-file UI with React 18 + Vite + Tailwind + lucide-react.
- 19 sections wired to the backend; typed-word modal; job streaming; receipt verification.

## 2.7 — package pipelines

- OTA `payload.bin` (CrAU) parsing and extraction (REPLACE / ZERO / XZ / BZ), manifest
  hash verification; Odin `tar.md5` verify → unpack → map → PIT check; root pipeline
  (stock image, patched flash, unroot); SHSH blobs.
- Gates 5 and 6: package integrity, capacity & mode. Execution-time battery/identity re-checks.

## 2.6 — full-stack rewrite

- Local backend (zero npm deps) driving adb, fastboot, libimobiledevice, idevicerestore,
  heimdall, opt-in EDL. Six gates, single-use plan tokens, hash-chained receipts.
- iOS support added (restore, recovery, activation, diagnostics).

## 2.5 — browser-only build (superseded)

- Single-file HTML, WebUSB fastboot/ADB. Gates, plan compiler and receipts existed but ran
  in the page; see `AUDIT.md` for what was wrong with that.
