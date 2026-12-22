'use strict';
/* Flashdroid 2.6 — local backend.
   Binds to 127.0.0.1 by default: the USB stack it drives is this machine's. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { sendJson, sendText, Hub, createRouter, parseUrl } = require('./lib/http');
const api = require('./lib/api');
const jobs = require('./lib/jobs');
const store = require('./lib/store');
const tools = require('./lib/tools');

const PORT = Number(process.env.PORT || 8756);
const HOST = process.env.HOST || '127.0.0.1';
const DIST = path.join(__dirname, '..', 'web', 'dist'); /* legacy single-file build */
const APP = path.join(__dirname, '..', 'web-app', 'dist'); /* React app (v3) */
const TOKEN = process.env.FLASHDROID_TOKEN || '';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);
if (!LOOPBACK.has(HOST) && process.env.FLASHDROID_ALLOW_CONTAINER_BIND !== '1') {
  throw new Error('Non-loopback bind refused; use the documented container-only opt-in.');
}
const REQUIRE_HEADER = process.env.FLASHDROID_RELAX_CSRF !== '1';

store.ensureDirs();
const hub = new Hub();
jobs.bindHub(hub);

const router = createRouter();
api.routes(router);

/* ---------- SSE ---------- */
router.get('/api/events', (req, res) => {
  hub.attach(req, res);
});

/* ---------- static UI ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

function sendFile(res, file) {
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  /* The React app is the UI. /legacy keeps the single-file 2.8 build reachable. */
  if (pathname === '/legacy' || pathname === '/legacy/') {
    const legacy = path.join(DIST, 'flashdroid-legacy-4.0.html');
    if (!fs.existsSync(legacy)) return sendText(res, 404, 'legacy UI not built — run: npm run build');
    return sendFile(res, legacy);
  }
  if (pathname === '/firmware-lab') {
    res.writeHead(308, { location: '/firmware-lab/' });
    return res.end();
  }
  if (pathname.startsWith('/firmware-lab/')) {
    // Exact public asset allowlist; never expose the app data or companion.
    const name = pathname.slice('/firmware-lab/'.length) || 'index.html';
    if (!['index.html', 'manifest.webmanifest', 'icon.svg', 'sw.js'].includes(name))
      return sendText(res, 404, 'Firmware lab asset not found');
    const lab = path.join(__dirname, '..', 'docs', 'firmware-lab', name);
    return fs.existsSync(lab)
      ? sendFile(res, lab)
      : sendText(res, 404, 'Firmware lab not built — run npm run build:flashforge');
  }
  const root = APP;
  const rel = pathname === '/' ? 'index.html' : pathname;
  const file = path.join(root, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(root + path.sep)) return sendText(res, 403, 'forbidden');
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file);
  /* SPA fallback for client routes */
  const index = path.join(APP, 'index.html');
  if (fs.existsSync(index)) return sendFile(res, index);
  return sendText(res, 404, 'UI not built yet — run: npm run build');
}

/* ---------- request handling ---------- */
const MUTATING = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);

const server = http.createServer(async (req, res) => {
  const expectedHosts = new Set(['127.0.0.1', 'localhost', '[::1]'].map((h) => h + ':' + PORT));
  if (!expectedHosts.has(req.headers.host)) return sendJson(res, 421, { ok: false, error: 'unexpected Host header' });
  const origin = req.headers.origin;
  if (origin && origin !== 'http://' + req.headers.host)
    return sendJson(res, 403, { ok: false, error: 'cross-origin request refused' });
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  let pathname;
  try {
    pathname = parseUrl(req).pathname;
  } catch {
    return sendJson(res, 400, { ok: false, error: 'invalid URL' });
  }
  if (TOKEN && pathname === '/api/health' && req.headers['x-flashdroid-token'] !== TOKEN) {
    return sendJson(res, 200, { ok: true, version: api.VERSION, build: api.BUILD, authenticationRequired: true });
  }
  if (TOKEN && pathname.startsWith('/api/') && req.headers['x-flashdroid-token'] !== TOKEN) {
    return sendJson(res, 401, { ok: false, error: 'invalid or missing FLASHDROID_TOKEN' });
  }

  if (MUTATING.has(req.method)) {
    /* Local-tool guard: a mutating call must come from our own page, and carry
       the token when one is configured. Blocks a random web page from driving
       the flashing API through the user's browser. */
    if (REQUIRE_HEADER && req.headers['x-flashdroid'] !== '1') {
      return sendJson(res, 403, {
        ok: false,
        error:
          'missing x-flashdroid header — this API only accepts calls from the Flashdroid UI or a client that sets it',
      });
    }
    if (TOKEN && req.headers['x-flashdroid-token'] !== TOKEN) {
      return sendJson(res, 401, { ok: false, error: 'invalid or missing FLASHDROID_TOKEN' });
    }
  }

  if (pathname.startsWith('/api/')) {
    let hit;
    try {
      hit = router.match(req.method, pathname);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'invalid route encoding' });
    }
    if (!hit) return sendJson(res, 404, { ok: false, error: `no route for ${req.method} ${pathname}` });
    try {
      return await hit.handler(req, res, hit.params);
    } catch (e) {
      console.error('[server]', e);
      if (!res.headersSent) sendJson(res, e.status || 500, { ok: false, error: e.message || String(e) });
      else res.end();
      return;
    }
  }

  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);
  return sendText(res, 405, 'method not allowed');
});

/* ---------- device watcher ----------
 * Two independent views, both read-only:
 *   1. transports  — adb / fastboot / libimobiledevice, i.e. what can be operated on
 *   2. USB bus     — the OS device tree, which sees a plugged phone before (and
 *                    without) ADB authorisation
 * Neither authorises a device, and nothing here can start a job.
 */
const WATCH_MS = Number(process.env.FLASHDROID_WATCH_MS || 2000);
let lastTransportSig = '';
let lastUsb = [];
let watcherState = { intervalMs: WATCH_MS, scans: 0, lastScanAt: null, usbSource: null, usbError: null };

function transportSig(d) {
  const flat = [...d.android, ...d.ios, ...d.samsung, ...d.qualcomm];
  return crypto
    .createHash('sha1')
    .update(flat.map((x) => x.id + ':' + x.transport + ':' + (x.state || '')).join('|'))
    .digest('hex');
}

api.setWatcher(() => ({ ...watcherState, transports: lastTransportSig ? 'seen' : 'pending', usbEntries: lastUsb.length }));

async function pollDevices() {
  try {
    const [devices, inventory] = await Promise.all([api.discover(), api.usbInventory()]);
    watcherState = {
      ...watcherState,
      scans: watcherState.scans + 1,
      lastScanAt: new Date().toISOString(),
      usbSource: inventory.source,
      usbError: inventory.error,
    };

    const sig = transportSig(devices);
    const transportChanged = sig !== lastTransportSig;
    const usbEvents = api.usbDiff(lastUsb, inventory.entries);

    if (transportChanged || usbEvents.length) {
      lastTransportSig = sig;
      lastUsb = inventory.entries;
      hub.emit('devices', {
        devices,
        usb: inventory.entries,
        usbSource: inventory.source,
        events: usbEvents.map((e) => ({
          type: 'usb-' + e.type,
          at: new Date().toISOString(),
          name: e.entry.name,
          kind: e.entry.kind,
          vendorId: e.entry.vendorId,
          productId: e.entry.productId,
          phoneLikely: e.entry.phoneLikely,
        })),
        watcher: watcherState,
        at: new Date().toISOString(),
      });
    }
  } catch (e) {
    hub.emit('log', { level: 'WARN', msg: 'device poll failed: ' + e.message });
  }
}

server.listen(PORT, HOST, () => {
  const missing = tools.allTools().filter((t) => !t.available);
  console.log(`Flashdroid ${api.VERSION} (build ${api.BUILD}) listening on http://${HOST}:${PORT}`);
  console.log(`data dir: ${store.DATA}`);
  if (missing.length) {
    console.log(`missing host tools (${missing.length}): ${missing.map((t) => t.id).join(', ')}`);
    for (const t of missing) console.log(`  - ${t.id}: ${t.install}`);
  }
  if (!fs.existsSync(path.join(APP, 'index.html'))) {
    console.log('React UI missing — run: npm run build (cd web-app && npm run build)');
  }
  if (!fs.existsSync(path.join(DIST, 'flashdroid-legacy-4.0.html'))) {
    console.log('legacy single-file UI missing — run: npm run build');
  }
  console.log(`device watcher: ${WATCH_MS} ms · transports + OS USB inventory (read-only)`);
  pollDevices();
  setInterval(pollDevices, WATCH_MS).unref();
});

const shutdown = (signal) => {
  console.log(`\n${signal} — shutting down`);
  server.close(() => process.exit(0));
  /* V8 writes its coverage profile on a clean exit; a hard kill loses it. */
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = server;
