# Contributing

Thanks for looking. This is a tool that writes to phones, so the bar for a change is
"it cannot make a bad flash easier".

## Ground rules

1. **Never weaken a gate to make a feature convenient.** Gates live in
   `server/lib/safety.js` and are re-evaluated on the server. If a new operation needs
   one, add it there, not in the UI.
2. **Label honestly.** Every capability in the UI carries `LIVE`, `GUIDED`, `REFERENCE`
   or `NOT BUILT`. Do not describe a simulation as a flash.
3. **No invented data.** No fabricated build numbers, hashes, sizes, battery health or
   firmware URLs. If a value is unavailable, say so in the UI.
4. **Small, focused PRs.** One concern per pull request; the template asks for the risk.

## Setup

```bash
git clone https://github.com/CodesbyFebin/Flashdroid.git
cd Flashdroid
node --version            # 18+ (CI uses 20)
npm install               # dev tooling: eslint, prettier, c8
cd web-app && npm install && npm run build && cd ..
node scripts/build-web.mjs   # legacy single-file UI
node server/index.js         # http://127.0.0.1:8756
```

## Before you push

```bash
npm run setup     # once: installs root + web-app dependencies from the lockfiles
npm run ci        # lint + typecheck + unit + stack tests
npm run test:ui   # browser flows (needs Chromium; see tests/ui-*.mjs)
```

`npm run ci` is what the workflow runs. It does not need a phone: the USB toolchain is
faked by `tests/fakebin`, which reproduces the argv/stdout contract of the real binaries.

## Where things live

| path                    | what                                                                              |
| ----------------------- | --------------------------------------------------------------------------------- |
| `server/lib/safety.js`  | operation catalogue, six gates, plan tokens — start here for anything destructive |
| `server/lib/jobs.js`    | queue, streaming, cancellation, receipts                                          |
| `server/lib/providers/` | `android.js`, `ios.js`, `samsung.js`, `sim.js` — the real tool wrappers           |
| `web-app/src/sections/` | one file per screen; `src/lib/api.ts` is the only place that talks to the backend |
| `web/parts/`            | the legacy single-file UI, concatenated by `scripts/build-web.mjs`                |
| `tests/`                | `units` (pure), `e2e` (HTTP + jobs), `ui-*` (Chromium), `fakebin` (fake tools)    |

## Adding an operation

1. Add it to `OPS` in `server/lib/safety.js` with a `word`, `destr` and `gates`.
2. Add a runner in the matching provider and dispatch it in `server/lib/api.js`.
3. Add a `planSteps` case so the dry run reads sensibly.
4. Test it in `tests/e2e.mjs` — including the refusal path when a gate is unmet.
5. Surface it in the UI with the correct honesty label.

## Style

- `npm run lint` (ESLint, zero warnings) and `npm run format` (Prettier).
- TypeScript for the UI, CommonJS for the server. No new runtime dependencies in
  `server/` — it is deliberately dependency-free so it runs from a checkout.
- Commit messages: a short imperative subject, then _why_ in the body.

## Reporting bugs

Use the issue templates. For a flashing bug, include the device codename, the transport
(fastboot / fastbootd / adb / recovery / DFI), the plan steps shown before you confirmed,
and the receipt hash if one was written. **Redact IMEI, serial and account names** — the
Privacy → Log scrubber does it for you.
