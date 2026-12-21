# Examples

Small, runnable things. Each one assumes the backend is running:

```bash
node server/index.js          # http://127.0.0.1:8756
```

| example                                                    | what it shows                                                                                             |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`api/plan-and-flash.sh`](api/plan-and-flash.sh)           | the whole gate flow over HTTP: inspect → upload → plan → typed word → job → receipt                       |
| [`api/shell-readonly.sh`](api/shell-readonly.sh)           | the read-only ADB passthrough, and the refusal when you try a write                                       |
| [`packages/make-test-ota.mjs`](packages/make-test-ota.mjs) | builds a synthetic OTA zip with a real CrAU payload, so you can exercise the package lab with no firmware |

Nothing here needs a phone: pair them with `tests/fakebin` (see the comment in each
script) to get a fake fastboot/adb on `PATH`.
