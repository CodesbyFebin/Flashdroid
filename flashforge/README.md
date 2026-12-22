# FlashForge Ultimate 2.0 — CodesbyFebin
**2.0.0-rc.1 | Safety-first release candidate | 21 December 2026**

This is a dependency-free rebuild of the supplied FlashForge prototype. The browser supports local firmware inspection, a separate training workflow, real read-only Fastboot WebUSB interrogation, and local receipts. The optional Node companion calls installed official Android SDK Platform Tools and, optionally, Heimdall for detection. It is **not** a universal or hardware-certified flasher. The default disables firmware writes. Never use experimental writes on important devices.

## Quick start
- Standalone HTML: open the supplied HTML in a current browser. All app JS/CSS is embedded. Local firmware inspection works without a backend; WebUSB availability depends on browser and secure context. Chromium HTTPS/localhost is recommended for direct USB.
- Hosted app: deploy the contents of `public_html/` from the Hostinger archive to a static web root. No Node server, account, or cloud API is required. Do not upload the local companion directory to the public web root.
- Local companion: unpack `local-companion/` on the same computer as your phone. Install Node.js 22.15+ (tested v24.24.0) and official Platform Tools from https://developer.android.com/tools/releases/platform-tools . Set up applicable OS/device drivers and permissions using official instructions. Close competing ADB/Fastboot tools during operations.
- From the companion directory, run `npm ci --ignore-scripts --offline`, then `npm run check`, `npm run build`, `npm test`.
- Start `node companion/server.mjs`. Open the exact private http://127.0.0.1:<port>/#session=... URL printed in your terminal. The fragment is removed after import; reopen the printed URL after refreshing. Do not share the URL/token. The companion is intentionally loopback-only. Never expose it through a tunnel, proxy, Hostinger VPS, or public listener.
- If Platform Tools are not on PATH, provide `--adb /absolute/path/to/adb --fastboot /absolute/path/to/fastboot`. On Windows use the appropriate .exe paths. Optional `--heimdall /path/to/heimdall` enables detection if the executable is installed; no Samsung writes are supported.
- To enable local shared-file backups, add `--backup-dir /your/private/backup/folder`. Backup copies selected shared-storage folder, creates a local SHA-256 inventory, and never claims private app data or source-device completeness. Restore from the same running session verifies all local hashes and transfers to a new unique Download subfolder, not original paths. Review restored files on the phone.
- Package operations require an explicitly authorized booted ADB device; inspect first, select from discovered third-party packages, disable or restore with exact consent. Restore eligibility is recorded only for the current companion session. This avoids uninstalling system packages. A disable may still affect functionality; review the app and keep a separate backup.

## Firmware lab
- Select a recognized .img, .zip or payload.bin. No auto-assignment to boot.
- Local image/sparse validation up to 128 MiB expanded; CRC and geometry checked. Raw bytes alone do not establish compatibility.
- ZIP32 (stored or DEFLATE) metadata/CRC extraction, rejects paths, duplicate entries, invalid/truncated entries, encryption and unsupported ZIP64. 128 MiB per extracted browser member. Large stored payloads can be inspected via file slicing; this does not establish ZIP member/signature authenticity.
- Android CrAU v2 protobuf metadata and full REPLACE/ZERO extraction in browser, up to 128 MiB, verifies per-operation and final partition SHA-256. Delta/unsupported payload operations are inspection-only.
- Optional native extractor uses installed bzip2/xz for full REPLACE_BZ/REPLACE_XZ with bounded operation size (128 MiB) and up to 8 GiB final streamed output. No automatic external downloader or image flash. Example inspection:
  `node companion/payload.mjs /path/to/payload.bin`
  For an explicitly selected supported partition and new output filename:
  `node companion/payload.mjs /path/to/payload.bin boot /path/to/new-boot.img`
  Does not overwrite existing output; deletes incomplete output on verification failure. Ordinary ZIP32 with stored payload supported; deflated payload extraction limited to 128 MiB. A payload-internal hash is not an authenticated upstream signature. Review official source and signed write plan separately.

## Experimental firmware writes
Disabled by default. Requires independently reviewed and signed manifest, trusted local Ed25519 public key, exact artifact SHA-256 and size, live preflight, typed per-device/target consent, independent backup/recovery assessment, and fresh device checks. The manifest review process is in [docs/SIGNED-PLAN.md](docs/SIGNED-PLAN.md). No trusted signing key is shipped. No broadly certified device/build combinations are published. Use an expendable owner-authorized test device only; if uncertain, stop and follow official device-specific procedures.

Fastboot allowlist: boot, init_boot, vendor_boot, recovery, dtbo and selected logical OS partitions with raw or bounded validated sparse images, exact current slot, partition and download sizes, explicit unlocked state, logical-mode check and battery-soc-ok evidence. No protected partitions, super, erase, lock/unlock, boot-once, slot switch, rollback bypass, FRP, carrier/IMEI manipulation, or chipset exploit services. Android recovery sideload uses official ADB for a signed reviewed ZIP after recent matching booted device inspection and a reported recovery sideload state. ADB transfer acknowledgement is not recovery installation success; check device screen and subsequent boot manually. Never retry an uncertain write without inspection and fresh review.

## Privacy and architecture
Browser runtime has no external dependencies, telemetry, remote storage, or cross-origin API. Receipts are redacted and retained in memory unless local saving is enabled; export or clear at any time. Companion validates exact Host, Origin and private session token, rejects generic commands, runs tools via fixed argv with shell disabled, and serializes local operations. Staged firmware is streamed to private local temporary files, eligible for 30 minutes, periodically expired, consumed after a write attempt or cleaned on normal shutdown. A crash may leave a staging folder in the local OS temp directory; remove it after ensuring no operation is active. Do not publish the companion.
Static app has hashed CSP script and no CDN runtime. PWA service worker is registered on HTTPS only and never caches API responses. Installability and browser/USB compatibility need real browser/hardware verification.

## Release status
Software RC1: 60 automated tests passed with Node v24.24.0, including actual local HTTP security tests, fixture-based USB/platform-tool fault tests, real cryptography, ZIP/RAW/BZIP2/XZ decoding and local backup integrity. User-interface handlers executed in a non-rendering DOM harness, not a live browser. The environment did not contain actual ADB/Fastboot/Heimdall executables or attached Android hardware; all hardware paths remain uncertified. Source includes a Node 22/24 CI workflow that has not yet run remotely.
The prototype's real destructive controls with unverified policy are deliberately removed or blocked rather than advertised as working. No claim of universal compatibility, guaranteed safety, 100/100 readiness, or competitive supremacy.

## Third-party tools and references
No third-party executable, firmware, root manager, or driver bundled. Install upstream tools separately and comply with their licenses.
- AOSP Fastboot: https://android.googlesource.com/platform/system/core/+/refs/heads/build-tools-release/fastboot/
- AOSP bootloader: https://source.android.com/docs/core/architecture/bootloader/locking_unlocking
- AOSP Verified Boot: https://source.android.com/docs/security/features/verifiedboot/device-state
- AOSP update metadata: https://android.googlesource.com/platform/system/update_engine/+/refs/heads/main/update_metadata.proto
- Heimdall: https://github.com/Benjamin-Dobell/Heimdall
Brand: FlashForge Ultimate — CodesbyFebin. No new open-source license is asserted; the project owner must choose a license before external redistribution.
