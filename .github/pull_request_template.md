## What this changes

<!-- One paragraph. What was broken or missing, and what the change does. -->

## Why

<!-- The user-visible reason. Link the issue: Fixes #123 -->

## Risk

- [ ] Adds or changes a **destructive** operation
- [ ] Touches `server/lib/safety.js`, `jobs.js` or `store.js` (gates, plan tokens, receipts)
- [ ] Changes a gate, a confirmation word or a protected-partition list
- [ ] Changes the UI's honesty labels (`LIVE` / `GUIDED` / `REFERENCE` / `NOT BUILT`)
- [ ] Adds a runtime dependency to `server/` (please don't — it is dependency-free by design)

If any of the first four is ticked, say here what a user could break with this change:

<!-- e.g. "adds format:userdata; needs the consent gate + typed word" -->

## Tested

- [ ] `npm run ci` passes (lint, typecheck, unit, stack)
- [ ] `npm run test:ui` passes (if the UI changed)
- [ ] Tested against a real device: <!-- model + codename, or "no hardware available" -->
- [ ] New operation has a refusal test (a gate that blocks it) in `tests/e2e.mjs`

## Screenshots

<!-- For UI changes: before/after. For backend changes: the job output. -->
