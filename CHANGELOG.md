# 5.0.0-rc.1 — Flashdroid Ultimate 5.0 (review candidate)

- Integrate verified FlashForge Ultimate 2.0 RC1 source, dependency-free offline firmware lab, local companion, and separate static PWA.
- Bind plans to selected device and artifact hashes; revalidate in serialized queue; restrict raw consoles to exact diagnostic commands.
- Default-disable state-changing legacy operations and isolate training. Harden loopback Host/Origin, upload staging, extracted paths, payload bounds, receipts, and desktop navigation.
- Fix CI browser dependency, Docker build-stage source, Electron helper packaging and release artifact/checksum workflow.
- Preserve old release, legacy demo and native providers; hardware and remote deployment are not yet certified.

# Changelog

Versions before 3.0 were a browser-only single-file UI. From 3.0 the app is a React UI
driven by a local backend that owns the USB stack. Entries say which is which.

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
