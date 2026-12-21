'use strict';
/* FLASHDROID desktop shell.
   Runs the bundled backend with Electron's own Node runtime (ELECTRON_RUN_AS_NODE),
   waits for it to answer, then shows the UI in a real window. No system Node needed. */
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');

let server = null;
let win = null;
let baseUrl = null;

const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

async function waitForHealth(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function serverDir() {
  const packaged = path.join(process.resourcesPath || '', 'app');
  if (fs.existsSync(path.join(packaged, 'server', 'index.js'))) return packaged;
  // dev: desktop/electron -> ../../  (repo root) -> app/ if built by scripts/build-desktop.mjs
  const dev = path.resolve(__dirname, '..', 'app');
  if (fs.existsSync(path.join(dev, 'server', 'index.js'))) return dev;
  return path.resolve(__dirname, '..', '..');
}

async function startServer() {
  const dir = serverDir();
  const entry = path.join(dir, 'server', 'index.js');
  if (!fs.existsSync(entry)) throw new Error(`backend not found at ${entry}`);
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [entry], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',       /* use Electron's bundled Node */
      PORT: String(port),
      FLASHDROID_PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => process.stdout.write(`[backend] ${d}`));
  server.stderr.on('data', (d) => process.stderr.write(`[backend] ${d}`));
  server.on('exit', (code) => {
    if (code !== 0 && win && !win.isDestroyed()) {
      dialog.showErrorBox('FLASHDROID backend stopped', `The local backend exited with code ${code}. Restart the app; if it repeats, run "node server/index.js" in the app folder to see the error.`);
    }
  });
  const ok = await waitForHealth(baseUrl);
  if (!ok) throw new Error('the backend did not answer on ' + baseUrl);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1560,
    height: 1000,
    minWidth: 980,
    minHeight: 700,
    backgroundColor: '#020604',
    title: 'FLASHDROID',
    icon: path.join(__dirname, '..', 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL(baseUrl);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'FLASHDROID',
      submenu: [
        { label: 'Open in browser', click: () => baseUrl && shell.openExternal(baseUrl) },
        { label: 'Reload UI', click: () => win && win.reload() },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [{ role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'toggleDevTools' }],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Flashdroid on GitHub', click: () => shell.openExternal('https://github.com/CodesbyFebin/Flashdroid') },
        { label: 'Releases & downloads', click: () => shell.openExternal('https://github.com/CodesbyFebin/Flashdroid/releases') },
      ],
    },
  ]));
}

app.whenReady().then(async () => {
  buildMenu();
  try {
    await startServer();
    createWindow();
  } catch (e) {
    dialog.showErrorBox('FLASHDROID could not start', String(e && e.message ? e.message : e));
    app.quit();
  }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0 && baseUrl) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

app.on('before-quit', () => {
  if (server && !server.killed) { try { server.kill(); } catch { /* already gone */ } }
});
