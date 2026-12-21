# Building the native installers

The launcher ZIPs run the app with whatever Node is already on the machine. The
installers below bundle their own runtime, so the machine needs nothing installed.

Three ways to get them, cheapest first.

---

## 1. GitHub Actions (no local setup)

`.github/workflows/build-desktop.yml` builds all three on their own runners.

- **On a tag**: pushing `v*` builds everything and attaches it to that release.
- **By hand**: Actions → _Build Flashdroid Desktop_ → **Run workflow**.

Artifacts appear on the run page; on a tag they are also attached to the release.

> The workflow's `workflow_dispatch` needs a token with `actions:write`. A GitHub App
> without that scope cannot start it — push a tag or use the Actions tab instead.

---

## 2. Locally, one OS at a time (what actually works)

Cross-building desktop installers is unreliable (a macOS `.dmg` needs macOS; Windows
needs wine on Linux). Build on the OS you want, or let CI do it.

```bash
# once
cd web-app && npm install && npm run build && cd ..
node scripts/build-web.mjs            # the single-file UI served at /legacy

# assemble what the desktop shell ships
mkdir -p desktop/app
cp -r server desktop/app/
mkdir -p desktop/app/web-app && cp -r web-app/dist desktop/app/web-app/dist
cp -r web desktop/app/ && rm -rf desktop/app/web/parts
cp package.json README.md LICENSE desktop/app/

# the shell itself
cd desktop/electron
npm install                           # electron + electron-builder (~250 MB)
npm run dist:linux                    # or dist:win / dist:mac
```

Output lands in `desktop/dist-native/`:

| command              | produces                                                                |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run dist:win`   | `FLASHDROID Setup 4.1.0.exe` (NSIS) + `FLASHDROID 4.1.0.exe` (portable) |
| `npm run dist:mac`   | `FLASHDROID-4.1.0.dmg`                                                  |
| `npm run dist:linux` | `FLASHDROID-4.1.0.AppImage` + `flashdroid_4.1.0_amd64.deb`              |

Linux needs `libarchive-tools`/`fakeroot` for the `.deb` target on some distros
(`sudo apt install fakeroot`).

---

## 3. Run the shell without packaging it

```bash
cd desktop/electron
npm install
node ../build-app.mjs      # or do the copy steps above
npm start
```

Useful while iterating: it opens the real Electron window against the real backend.

---

## What the shell does

1. Picks a free port on 127.0.0.1.
2. Starts `resources/app/server/index.js` with `ELECTRON_RUN_AS_NODE=1` — Electron's own
   Node, so no system Node is required.
3. Polls `/api/health` until the backend answers.
4. Loads the UI in a `BrowserWindow` (`nodeIntegration:false`, `contextIsolation:true`,
   `sandbox:true`, empty preload bridge).
5. Kills the backend when the app quits.

## Network requirement (the usual failure)

`npm install` in `desktop/electron` fetches two different things: the npm packages from
`registry.npmjs.org`, and the **Electron binary** from GitHub release assets. A machine
(or sandbox) that can reach the registry but not GitHub release hosts fails with:

```
npm error path .../node_modules/electron
npm error command sh -c node install.js
npm error RequestError: connect ECONNREFUSED <ip>:443
```

That is the network, not the project. Options: run it on a machine with normal internet,
let the GitHub Actions runner do it, or mirror the binary and point
`ELECTRON_MIRROR` / `ELECTRON_CUSTOM_DIR` at your mirror.

## Signing

The builds are **unsigned**. Expect:

- **Windows** — SmartScreen: _More info → Run anyway_.
- **macOS** — Gatekeeper: right-click the app → _Open_, or
  `xattr -dr com.apple.quarantine /Applications/FLASHDROID.app`.

To sign properly you need an Authenticode certificate (Windows) and an Apple Developer
ID with `notarytool` (macOS); set `CSC_LINK` / `CSC_KEY_PASSWORD` and
`APPLE_ID` / `APPLE_APP_SPECIFIC_PASSWORD` / `APPLE_TEAM_ID` for `electron-builder`.

## Verify what you downloaded

Every release carries `SHA256SUMS.txt`:

```bash
sha256sum -c SHA256SUMS.txt
```
