# Security policy

## What this project is, security-wise

FLASHDROID runs a **local HTTP backend** that drives `adb`, `fastboot`,
`libimobiledevice`, `idevicerestore`, `heimdall` and (opt-in) Qualcomm EDL against
USB devices you plug in. That means the threat model is not a typical web app:

- The server binds **127.0.0.1** only. Do not expose it on a LAN interface.
- Anything that can talk to that port can start jobs. Mutating calls require the
  `x-flashdroid: 1` header and are rejected when the request's `Origin` is not the
  server itself; set `FLASHDROID_TOKEN` to require the private x-flashdroid-token header as well.
- Jobs are gated server-side: six checks, a single-use plan token with a parameter
  digest and a 10-minute expiry, a typed confirmation word, and a hash-chained receipt.
  A request that skips the UI cannot skip those.
- Uploaded files are stored under `data/files/` and hashed by the server. The client's
  hash is never trusted.

## Reporting a vulnerability

**Do not open a public issue for a security problem.**

- Preferred: [GitHub private vulnerability reporting](https://github.com/CodesbyFebin/Flashdroid/security/advisories/new)
  (Security → Advisories → _Report a vulnerability_).
- Or email the maintainer listed in `package.json` (`author`).

Please include: the version, your OS, the exact request or UI path, and what an
attacker gains. A proof of concept helps more than a description.

### What to expect

| stage                        | target                                           |
| ---------------------------- | ------------------------------------------------ |
| acknowledgement              | 3 working days                                   |
| initial assessment           | 10 working days                                  |
| fix or documented mitigation | 30 days for high severity, best effort otherwise |

This is a single-maintainer project, so those are targets, not a contract. You will be
credited in the advisory unless you ask otherwise.

## In scope

- Gate bypass: any request that starts a destructive job without passing all six gates.
- Plan-token weaknesses: reuse, replay after expiry, digest mismatch acceptance.
- Receipt-chain forgery: a modified `data/receipts.jsonl` that still verifies.
- Path traversal in file upload, extraction, or the static server.
- Command injection into `adb`/`fastboot`/`heimdall`/`idevicerestore` arguments.
- XSS in the UI through uploaded file names, device strings or log content.
- CSRF from a page on another origin.

## Out of scope

- **The device itself being bricked by a bad image.** Flashing is destructive by nature;
  that is why the gates exist. A user who confirms `FLASH` with a wrong image is not a
  vulnerability report.
- Missing hardening on a machine that is already compromised (a local attacker with your
  user account can read `data/` and run `adb` themselves).
- Unpatched host tools (`adb`, `libimobiledevice`, …) — report those upstream.
- The unsigned desktop builds tripping SmartScreen/Gatekeeper. That is documented, not a
  bug: code signing needs certificates this project does not have.
- Findings that require `FLASHDROID_ALLOW_EDL=1` and a wrong loader the user supplied.

## Supported versions

| version | supported                        |
| ------- | -------------------------------- |
| 4.1.x   | yes                              |
| 4.0.x   | security fixes only              |
| ≤ 3.x   | no — those are superseded builds |

## Hardening you can do

```bash
# keep it loopback-only and require a token
FLASHDROID_TOKEN=$(openssl rand -hex 24) node server/index.js
# then: curl -H "x-flashdroid: 1" -H "x-flashdroid-token: $FLASHDROID_TOKEN" ...
```

Never run the backend as root, and never bind it to `0.0.0.0` on a shared network.

## Ultimate 5.0 RC hardening

Private APIs require a loopback Host header and exact same-origin browser requests. State-changing legacy jobs are off by default. Do not set the experimental-writes opt-in for devices with important data. The separate FlashForge companion requires its own private session and a signed reviewed manifest for its firmware writers. These mechanisms do not certify hardware compatibility, upstream firmware signatures, or recovery feasibility.
