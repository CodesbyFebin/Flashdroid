#!/usr/bin/env node
/* UI smoke test for the React app: shell renders, every section mounts, a device
   connects through the real backend, no console errors, no horizontal overflow. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9300 + Math.floor(Math.random() * 90);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-ui-'));
const OUT = process.argv[2] || path.join(process.cwd(), 'artifacts');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
  env: {
    ...process.env,
    PATH: path.join(ROOT, 'tests', 'fakebin') + path.delimiter + process.env.PATH,
    PORT: String(PORT),
    FLASHDROID_DATA: DATA,
    FLASHDROID_ENABLE_EXPERIMENTAL_WRITES: '1',
    FAKE_STATE_DIR: path.join(DATA, 'fake'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', () => {});
server.stderr.on('data', (c) => process.stderr.write(c));

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/local/bin/chromium-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  defaultViewport: { width: 1560, height: 1000 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/409|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text());
});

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

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      const health = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (health.ok) {
        ready = true;
        break;
      }
    } catch {
      /* server startup */
    }
    await sleep(100);
  }
  if (!ready) throw new Error('Local fixture server did not become ready');
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle2' });
  await sleep(2200);

  const shell = await page.evaluate(() => ({
    title: document.title,
    nav: document.querySelectorAll('[data-nav]').length,
    brand: document.body.innerText.includes('FLASHDROID'),
    edition: document.body.innerText.includes('MATRIX EDITION'),
    version: /V5\.0\.0-rc\.1/i.test(document.body.innerText),
    rain: !!document.querySelector('canvas'),
    status: document.body.innerText.includes('Ready'),
    backend: document.body.innerText.includes('LOCAL BACKEND') || document.body.innerText.includes('BACKEND'),
  }));
  check('document title is FLASHDROID', /FLASHDROID/.test(shell.title), shell.title);
  check('23 nav sections present', shell.nav >= 23, String(shell.nav));
  check('brand + edition badges render', shell.brand && shell.edition);
  check('version badge shows 5.0.0-rc.1', shell.version);
  check('matrix rain canvas mounted', shell.rain);
  check('status bar renders', shell.status);
  check('backend state visible', shell.backend);

  /* every section mounts without throwing */
  const sections = [
    'dashboard',
    'roms',
    'fastboot',
    'adb',
    'tools',
    'toolbox',
    'safety',
    'settings',
    'queue',
    'partitions',
    'root',
    'recovery',
    'recoveryplus',
    'jailbreak',
    'privacy',
    'diagnostics',
    'odin',
    'rescue',
    'backup',
    'receipts',
    'devices',
    'drivers',
    'ios',
    'logs',
  ];
  let mounted = 0;
  for (const s of sections) {
    await page.click(`[data-nav="${s}"]`);
    await sleep(180);
    const ok = await page.evaluate(() => {
      const main = document.querySelector('main');
      return !!main && main.innerText.trim().length > 40;
    });
    if (ok) mounted++;
  }
  check('all 24 sections render content', mounted === sections.length, `${mounted}/${sections.length}`);

  /* connect the fake fastboot device through the UI */
  await page.click('[data-nav="dashboard"]');
  await sleep(400);
  const chips = await page.$$('[data-testid="device-chip"]');
  check('device chips listed', chips.length >= 4, String(chips.length));
  const fastbootChip = await page.evaluateHandle(() =>
    [...document.querySelectorAll('[data-testid="device-chip"]')].find((b) => /fastboot/.test(b.textContent || '')),
  );
  await fastbootChip.asElement().click();
  await sleep(1800);
  const connected = await page.evaluate(() => ({
    connected: document.body.innerText.includes('CONNECTED'),
    codename: document.body.innerText.includes('panther'),
    battery: /8[0-9]%|100%/.test(document.body.innerText),
    mode: document.body.innerText.includes('REAL DEVICE CONNECTED'),
  }));
  check('device connects and dashboard shows CONNECTED', connected.connected);
  check('codename shown', connected.codename);
  check('battery read from the device', connected.battery);
  check('real-device strip active', connected.mode);
  await page.screenshot({ path: path.join(OUT, 'ui-dashboard.png') });

  /* mobile width */
  await page.setViewport({ width: 390, height: 844 });
  await sleep(600);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  check('no horizontal overflow at 390px', overflow === 0, String(overflow));
  await page.screenshot({ path: path.join(OUT, 'ui-mobile.png') });

  check('no page errors', errors.length === 0, JSON.stringify(errors.slice(0, 3)));
} finally {
  await browser.close();
  server.kill('SIGKILL');
}

console.log(`\n${pass} passed, ${bad.length} failed`);
if (bad.length) {
  bad.forEach((b) => console.log(' - ' + b));
  process.exit(1);
}
