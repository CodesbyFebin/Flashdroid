# FLASHDROID desktop (Electron)

This wraps the same local backend + React UI in a native window. Electron ships its own
Node runtime, so **the machine does not need Node installed** — that is the difference
between this and the launcher ZIPs, which do.

## Run it

```bash
cd desktop/electron
npm install            # electron + electron-builder (first time only)
node ../build-app.mjs  # assembles ../app (server + built UI) — or copy it yourself
npm start
```

## Build installers

```bash
npm run dist:win     # NSIS installer + portable .exe   (build on Windows)
npm run dist:mac     # .dmg                              (build on macOS)
npm run dist:linux   # .AppImage + .deb                  (build on Linux)
```

Cross-compiling desktop installers is unreliable (mac needs macOS, Windows needs wine).
The GitHub Actions workflow `.github/workflows/build-desktop.yml` builds all three on
their own runners — push a tag `v*` or run it manually.

Unsigned builds trip SmartScreen / Gatekeeper. That is expected: the binaries are not
code-signed. Instructions for "Run anyway" / "Open Anyway" ship inside each ZIP.

## What the shell does

1. Finds a free port on 127.0.0.1.
2. Starts `resources/app/server/index.js` with `ELECTRON_RUN_AS_NODE=1`.
3. Waits for `/api/health`, then loads the UI in a window.
4. Kills the backend on quit.

The renderer has `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`,
and an empty preload bridge — the page only speaks HTTP to 127.0.0.1, exactly like the
browser build.
