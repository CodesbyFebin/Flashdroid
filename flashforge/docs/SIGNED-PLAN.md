# Signed operation review — experimental, not a hardware support certification
The write mode is intentionally off by default. The user must own/authorize the device and use an independently trusted reviewer/key. A valid signature only proves the reviewed manifest was signed by the configured key holder; it is not an OEM firmware signature and cannot guarantee compatibility. Full AVB/rollback validation is not automated; model/build-specific review is mandatory.

A reviewer must independently confirm exact device model, current firmware baseline and target slot, upstream artifact authenticity, ROM/device instructions, legitimate authorization, rollback/AVB implications, local verified backup, battery/cable and recovery path. Use the artifact digest from a verified source; never sign unverified firmware or simply self-attest without evidence. Unsupported or unavailable device variables cause the operation to fail closed.

## Required JSON shape (illustrative placeholders, deliberately unusable)
```json
{
  "schema": "flashforge.operation.v1",
  "action": "fastboot-flash",
  "serial": "REVIEW_REQUIRED",
  "product": "REVIEW_REQUIRED",
  "partition": "boot_a",
  "mode": "bootloader",
  "currentSlot": "a",
  "bootloader": "REVIEW_REQUIRED",
  "baseband": "REVIEW_REQUIRED",
  "size": 0,
  "expandedSize": 0,
  "sha256": "REVIEW_REQUIRED",
  "source": "https://example.invalid/official-artifact",
  "recoveryReference": "https://example.invalid/official-device-recovery",
  "rollbackAssessment": "REVIEW_REQUIRED",
  "backupAssessment": "REVIEW_REQUIRED",
  "expires": "2000-01-01T00:00:00Z"
}
```
For `adb-sideload`, use exact `serial`, `product`, `fingerprint` from a recent authorized booted ADB inspection, `size`, `sha256`, `source`, `recoveryReference`, `rollbackAssessment`, `backupAssessment`, `expires` and schema/action; omit Fastboot-only fields. Recovery must verify upstream OTA signature itself. Fastboot uses exact approved active slot only, allowlisted partition, explicit live unlocked and battery-soc-ok=yes; logical partitions require fastbootd. Signed manifest's expandedSize must match parser raw/sparse geometry and fit the actual target. Artifact header must be recognized. Expiry may be at most 31 days from review.

Once an independent reviewer has prepared and checked the real JSON, they sign its exact UTF-8 bytes using their protected Ed25519 private key and provide the base64 detached signature and trusted public PEM. Example signature encoding for a review workstation with OpenSSL:
```sh
openssl pkeyutl -sign -rawin -inkey REVIEWER_PRIVATE.pem -in reviewed.json -out signature.bin
openssl base64 -A -in signature.bin -out signature.txt
```
Never upload or ship the private key. Verify the trusted public key fingerprint out-of-band.

Local operator, if authorized and using expendable test hardware only, starts:
```sh
node companion/server.mjs --trusted-key /private/trusted-reviewer-public.pem --allow-writes
```
Open the private loopback URL, check configured public-key fingerprint, select manifest, signature and exact artifact in Partition Control, stage and hash locally, run live preflight, review the actual matched device details, and type the exact confirmation only if all evidence matches. Preflight expires in two minutes and is bound to the stage and manifest. On execution, digest, format and device policy are rechecked. Attempted manifests cannot be retried in the same process. A restart resets in-memory replay tracking; use a fresh independent review, and never reuse a manifest after an uncertain operation. No automatic retry after failure. Tool acknowledgement does not prove a safe boot.
