# Flashdroid Ultimate 5.0 — release candidate audit

**Date:** 22 December 2026 (IST)
**Review base:** CodesbyFebin/Flashdroid main, commit `765226e01773f7dfbcb4fefb98ead95078a22a72d43de3bb6da31fcbbfd0ff85` (4.1.0).
**Candidate:** 5.0.0-rc.1. Review branch only; no automatic merge or production deployment.

## Evidence and scope

The repository tree contained 151 tracked files. The working snapshot includes all 151 baseline files, including generated UIs and binary assets. The prior 23-item report is a baseline, not a fresh certification. The existing unit/stack tests ran before modifications (21 + 80 passed). The user-supplied FlashForge 2.0 Hostinger archive was recovered from the project library. Its SHA-256 was independently reproduced:
`dd36c104ce3b1e94bb603833ee787a4b85d1e1e45c594757f699100c947662bb`.
The imported source is kept under `flashforge/`, rather than replacing the existing Flashdroid backend or 23-section React workspace. The prior repository's static demo, providers, desktop launchers, feature catalog and release history are retained.

## Findings addressed

| Severity / scope | Observed problem | Remediation and evidence |
|---|---|---|
| P0 device write | ADB shell's blacklist and Fastboot raw prefix check were not reliable read-only boundaries. | Explicit diagnostic command allowlists, exact arity, validated serial, discovery of a matching device; negative unit and HTTP tests. |
| P0 target | User-controlled operation identifiers could differ from the reviewed connected device; operation transport/platform and Fastboot simple argv were not uniformly bound. | Exact target binding, transport validation, strict simple command argument compilation; revalidate when each queued job starts. |
| P0 artifact | Missing artifacts could pass the hash gate; execution recomputed hashes without comparing to the reviewed hash. | Require applicable artifacts, bind the SHA-256 to plan, compare before acceptance and again in queue; resolve nested and top-level references identically, reject conflicts. Multi-file Samsung/EDL references are also hash-bound. |
| P0 safety | Real state-changing jobs were enabled by default; the simulation provider was always advertised. | Explicit experimental-writes opt-in for state-changing jobs; opt-in training only; no hardware fallback to simulated data. |
| P1 local API | Host not checked, loopback origin pattern accepted unrelated loopback origins, GET endpoints leaked data when token configured, malformed path decoding could escape error handler. | Exact loopback Host/Origin, safe URL/route decoding, private endpoint token check and minimal health probe, browser fragment import, defensive headers, non-loopback bind refused except documented container mode. |
| P1 partitions | Protected slot-suffixed names, arbitrary shell package IDs / command args, unsafe extracted paths, and unclear capacity evidence. | Partition aliases checked; explicit bootloader-unlocked check for selected legacy writes; constrained package IDs, paths and reboot commands; extracted image regular-file and realpath checks; logical partition check independent of size; capacity text no longer claims unavailable evidence. |
| P1 archive / payload | ZIP metadata allocations and streamed expansion lacked limits/CRC; payload names, offsets and geometry insufficiently bounded; failed output could persist. | ZIP32 bounds, duplicate/traversal checks, local member identity/size/CRC, bounded expansion and atomic output. Payload v2 geometry, names, extents, operation limits, exclusive outputs and cleanup; synthetic fixture ZIPs now contain actual CRCs. Strict browser/native FlashForge validation remains available alongside the legacy parser. |
| P1 durable state | Partial uploads could be discoverable; job identifiers were not strictly checked; verifyChain ignored malformed receipt lines; cancelled jobs could display 100%. | Atomic upload staging, file/job identifier validation, malformed log and sequence detection, corrupt chain append refusal, honest cancelled progress. |
| P1 dependencies | Fresh npm audit found critical Vite advisories and moderate coverage-tool advisories; desktop tooling had high and moderate transitive advisories. | Patched Vite 8 and React plugin; pinned Puppeteer and lockfile; patched transitive coverage and Electron build dependencies via scoped overrides; package-lock for Electron. Fresh local audit reported zero advisories for root, web and Electron. Native installer compatibility with these overrides requires CI/real OS validation. |
| P1 distribution | Docker runtime copied a nonexistent server artifact from UI build stage; Electron package omitted required server-control module; browser test dependency missing; CI smoke exposed host port on all interfaces. | Correct Docker COPY, Node 24 build, explicit container bind opt-in, loopback published smoke port; include server-control, limit Electron in-window navigation, pin browser driver; build all UIs and package static lab. |
| P2 test quality | Browser tests navigated before backend readiness; package UI success assertion could credit extraction completion as flash completion. | Wait for actual health response, validate real requested job kind/status; full browser and local stack tests. |
| P2 distribution | Static Pages demo was the old UI without verified FlashForge workbench. | Add `docs/firmware-lab/` with relative assets and build script, link from existing landing and local React navigation; prepare standalone HTML and Hostinger ZIP alongside launcher bundles. |

## Integration map

- Existing React UI, local Node backend, legacy single-file UI, iOS/Samsung/EDL/Android provider code and desktop shell remain.
- Firmware Lab: dependency-free HTML, local SHA-256, sparse validation, ZIP32 CRC/extraction, supported full OTA payload extraction, offline receipts, actual read-only WebUSB Fastboot protocol.
- Optional FlashForge companion: local-only independent process, private session, official installed Android tools, signed Ed25519 artifact review and strict preflight for experimental allowed writes; selected shared-folder backup/restore and reversible app controls.
- **Do not run both backends against the same physical device concurrently.** There is no shared cross-process queue or device lock. Keep the companion separate from the hosted site. The static lab cannot call the local companion automatically.
- Existing legacy write paths remain experimental and are not upgraded to FlashForge's signed-plan policy by this integration. Full factory/OTA packages, raw EDL/Samsung multi-image paths, iOS restore, bootloader relocking, and cancellation/recovery behavior require separate hardware/vendor-specific qualification. Hashes prove local content integrity, not upstream authenticity or successful installation. A receipt chain is not a signed external transparency log.

## Local verification

Node 24.24.0, isolated workspace, no attached phones and no installed Android or iOS hardware tools.
- Original baseline: 21 unit + 80 full-stack checks passed.
- Candidate: 21 legacy unit + 80 local HTTP/child-process stack + 4 added security + 60 FlashForge checks = **165 passing**.
- Server coverage (c8): **78.49% lines/statements, 61.60% branches, 74.46% functions**; existing gate passed.
- Desktop backend control: **12 passing**.
- Chromium smoke: 15 checks; flash workflow: 12 checks; package extraction + actual reviewed flash job fixture: 12 checks; suite flows: 43 checks; standalone firmware lab real Chromium local file inspection: 1 check. All pass after the harness and artifact-reference fixes. These are browser/fixture tests, not physical USB writes.
- TypeScript compile, lint zero-warning gate, real Vite build, legacy JS syntax check, FlashForge deterministic build, YAML parsing, launcher/Hostinger archive build.
- Fresh npm advisory audit: root, web-app and Electron lockfiles each zero findings at the time checked. No claim about future advisories.
- Test-only `tests/fakebin` and USB interface fixtures never go into the Hostinger/static package. The tests prove code and integration wiring, not hardware compatibility.

## Release, Pages and review gates

1. Open review PR from the separate branch; keep main and the current Pages site unchanged during review.
2. Require GitHub Actions CI / CodeQL / Chromium / Docker and native installer jobs to actually run and verify their conclusions. Native installer signing, Docker smoke, real USB fixtures/hardware lab and Node 22 cross-version validation remain outstanding in this environment.
3. Review and approve the PR. Publish `v5.0.0-rc.1` as a prerelease only after these checks and sign-off. The desktop workflow builds launcher ZIPs, native installers, static lab ZIP, standalone HTML and SHA-256 checksums. Do not use v4.1 release URLs for the new candidate.
4. Deploy the existing GitHub Pages `main:/docs` source after merging (or use a separately authorized preview setting). The prepared location is `/Flashdroid/firmware-lab/`. No live deployment is claimed.
5. Native hardware qualification is separate from software tests. Do not advertise a universal flasher or 100/100 readiness. No provider credentials are invented. No automatic root, bootloader bypass, signing-key provisioning or unverified firmware downloads.

No repository description/topics change is attempted here: the earlier audit reported administration permission denial. The user owns the integrated projects; the imported FlashForge notice retains the original licensing caveat for review. No third-party firmware or executable is bundled.

## Hosted CI follow-up

Initial PR #11 CI and CodeQL jobs stopped before validation because actions/checkout could not resolve the synthetic pull-request merge ref (git exit 128). The first remediation explicitly checked out the PR head SHA; the runner interpreted the 64-character SHA as a branch/tag and again failed before validation. The second remediation resolves the named PR head ref with read-only credentials and asserts that git rev-parse HEAD equals the event head before validation. A subsequent hosted run must confirm checkout and validation; no green-check claim.

Third hosted run reached the correct named branch, but git fetch reported `mismatched algorithms: client sha1; server sha256` (git exit 128). The workflows now select the Git initialization object format from the event head length (40/64) before checkout and retain exact revision verification. The actual hosted rerun remains the release gate.

The next hosted CI run (50931904359) checked out and verified the exact candidate revision. Docker image build and HTTP health smoke passed; CodeQL run 50931904367 passed. The lint job stopped on one unnecessary regex escape in archive-member validation. The browser job passed its first 15 checks but failed the file hash/upload flow when it selected Ubuntu's confined `/snap/bin/chromium`. The observed errors are consistent with snap's isolated temporary directory; the precise cause awaits the rerun. The follow-up removes the lint warning without changing ZIP path rejection, provisions an unconfined Chrome-family browser (preferring installed Chrome, otherwise Puppeteer's compatible headless-shell download), and checks the real CDP-selected fixture against the expected SHA-256 before asserting the UI result. CI still needs a fresh successful run. No hardware certification follows from these software tests.
