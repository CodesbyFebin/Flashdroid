'use strict';
/* Backend control for the desktop shell — deliberately free of any `electron`
   import so it can be unit-tested with plain Node. main.js supplies the binary
   path (Electron's own runtime) and the app directory. */
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');

function freePort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, host, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, { tries = 80, delay = 250, fetchImpl = globalThis.fetch } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetchImpl(`${baseUrl}/api/health`);
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, delay));
  }
  return false;
}

/* Prefer the packaged resources/app, then a staged ../app, then the repo root. */
function resolveAppDir({ resourcesPath = process.resourcesPath, here = __dirname } = {}) {
  const candidates = [
    resourcesPath ? path.join(resourcesPath, 'app') : null,
    path.resolve(here, '..', 'app'),
    path.resolve(here, '..', '..'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'server', 'index.js'))) return dir;
  }
  return candidates[candidates.length - 1];
}

function startBackend({ appDir, port, execPath = process.execPath, extraEnv = {}, onStdout, onStderr, onExit } = {}) {
  const entry = path.join(appDir, 'server', 'index.js');
  if (!fs.existsSync(entry)) throw new Error(`backend not found at ${entry}`);
  const child = spawn(execPath, [entry], {
    cwd: appDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      FLASHDROID_PORT: String(port),
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (onStdout) child.stdout.on('data', onStdout);
  if (onStderr) child.stderr.on('data', onStderr);
  if (onExit) child.on('exit', onExit);
  return child;
}

module.exports = { freePort, waitForHealth, resolveAppDir, startBackend };
