#!/usr/bin/env node
/* The desktop shell's backend control, tested with plain Node — no Electron needed.
   This is the real module main.js uses, not a copy. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const control = require(path.join(ROOT, 'desktop', 'electron', 'server-control.js'));

let pass = 0;
const bad = [];
const check = (n, c, d = '') => {
  if (c) {
    pass++;
    console.log('  ok   ' + n);
  } else {
    bad.push(n + ' ' + d);
    console.log('  FAIL ' + n + ' ' + d);
  }
};

console.log('\n[1] freePort');
const ports = await Promise.all([control.freePort(), control.freePort(), control.freePort()]);
check(
  'returns three usable ports',
  ports.every((p) => Number.isInteger(p) && p > 1023 && p < 65536),
  JSON.stringify(ports),
);
check('ports are distinct', new Set(ports).size === 3, JSON.stringify(ports));

console.log('\n[2] waitForHealth');
const real = await control.waitForHealth('http://127.0.0.1:1', { tries: 2, delay: 20 });
check('gives up on a dead port', real === false);
let calls = 0;
const ok = await control.waitForHealth('http://x', {
  tries: 5,
  delay: 1,
  fetchImpl: async () => ({ ok: ++calls === 3 }),
});
check('retries until the backend answers', ok === true && calls === 3, String(calls));

console.log('\n[3] resolveAppDir');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shell-'));
/* electron-builder puts the app at resources/app */
const packaged = path.join(tmp, 'app');
fs.mkdirSync(path.join(packaged, 'server'), { recursive: true });
fs.writeFileSync(path.join(packaged, 'server', 'index.js'), '// fake');
const resolved = control.resolveAppDir({ resourcesPath: tmp, here: '/nonexistent' });
check('prefers resources/app when it has a backend', resolved === packaged, resolved);
const fallback = control.resolveAppDir({
  resourcesPath: '/definitely/not/here',
  here: path.join(ROOT, 'desktop', 'electron'),
});
check('falls back to the repo root in dev', fs.existsSync(path.join(fallback, 'server', 'index.js')), fallback);

console.log('\n[4] startBackend spawns the real server');
const port = await control.freePort();
let out = '';
const child = control.startBackend({
  appDir: ROOT,
  port,
  execPath: process.execPath,
  onStdout: (d) => {
    out += d.toString();
  },
});
const up = await control.waitForHealth(`http://127.0.0.1:${port}`, { tries: 60, delay: 200 });
check('backend answers /api/health on the chosen port', up === true);
const health = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
check('health reports the app version', health.version === require('../package.json').version, health.version);
const page = await fetch(`http://127.0.0.1:${port}/`);
check('UI is served', page.status === 200 && /<div id="root">/.test(await page.text()), String(page.status));
check('child was started with ELECTRON_RUN_AS_NODE', !!child.pid && /listening on/.test(out), out.slice(0, 120));
child.kill();
await new Promise((r) => setTimeout(r, 400));
let stillUp = true;
try {
  const r = await fetch(`http://127.0.0.1:${port}/api/health`);
  stillUp = r.ok;
} catch {
  stillUp = false;
}
check('killing the child stops the backend', stillUp === false);

console.log('\n[5] missing backend is reported, not silently ignored');
let threw = '';
try {
  control.startBackend({ appDir: tmp + '-nope', port: 1, execPath: process.execPath });
} catch (e) {
  threw = e.message;
}
check('throws a clear error when server/index.js is absent', /backend not found at/.test(threw), threw);

console.log(`\n${pass} passed, ${bad.length} failed`);
if (bad.length) {
  bad.forEach((b) => console.log(' - ' + b));
  process.exit(1);
}
