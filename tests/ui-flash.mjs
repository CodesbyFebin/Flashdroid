#!/usr/bin/env node
/* Full flash path through the React UI: connect → consent → queue → plan →
   typed FLASH → job → receipt chain. Fake USB toolchain, real server. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9400 + Math.floor(Math.random() * 90);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-flash-'));
const OUT = process.argv[2] || path.join(process.cwd(), 'artifacts');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* a small but real image to flash */
const IMG = path.join(DATA, 'boot.img');
fs.writeFileSync(IMG, Buffer.alloc(8192, 0x41));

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
const text = () => page.evaluate(() => document.body.innerText);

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
  await sleep(2000);

  /* connect the fastboot device */
  const chip = await page.evaluateHandle(() =>
    [...document.querySelectorAll('[data-testid="device-chip"]')].find((b) => /fastboot/.test(b.textContent || '')),
  );
  await chip.asElement().click();
  await sleep(1600);
  check('fastboot device connected', /REAL DEVICE CONNECTED/.test(await text()));

  /* gates must block before consent */
  await page.click('[data-nav="safety"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('pre-flight checklist'), {
    timeout: 8000,
  });
  await sleep(300);
  const before = await text();
  check(
    'consent gate shows BLOCK before consent',
    /CONSENT/i.test(before) && /BLOCK/.test(before),
    before.slice(0, 200),
  );

  /* fill the checklist + consent */
  for (const id of ['battery', 'backup', 'codename', 'cable', 'drivers']) {
    await page.click(`[data-testid="check-${id}"]`);
    await sleep(80);
  }
  await page.click('[data-testid="consent-fill"]');
  await sleep(500);
  const after = await text();
  check('all four gates pass after consent', !/4 · CONSENT[\s\S]{0,120}BLOCK/i.test(after));
  const codenameVal = await page.$eval('[data-testid="consent-codename"]', (el) => el.value);
  check('codename filled from the device', codenameVal === 'panther', codenameVal);

  /* queue an image and flash it */
  await page.click('[data-nav="queue"]');
  await sleep(400);
  const input = await page.$('[data-testid="queue-input"]');
  await input.uploadFile(IMG);
  const expectedHash = createHash('sha256').update(fs.readFileSync(IMG)).digest('hex');
  // Diagnose browser/runner file-access failures before the flash flow.
  // Read the actual CDP-selected fixture, not a synthetic browser-side File.
  const fixture = await input.evaluate(async (el) => {
    try {
      if (!window.isSecureContext || !crypto.subtle) throw new Error('WebCrypto unavailable');
      const file = el.files?.[0];
      if (!file) throw new Error('No file selected');
      const bytes = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return { hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') };
    } catch (error) {
      return { error: String(error) };
    }
  });
  if (fixture.hash !== expectedHash)
    throw new Error('Browser cannot read/hash the uploaded fixture: ' + JSON.stringify(fixture));
  const displayedHash = expectedHash.slice(0, 16);
  await page.waitForFunction(
    (hash) => document.body.innerText.includes('sha256 ' + hash),
    { timeout: 10000 },
    displayedHash,
  );
  check('image queued with a local hash', (await text()).includes('sha256 ' + displayedHash));

  await page.click('[data-testid="queue-flash"]');
  let asked = false;
  for (let i = 0; i < 40 && !asked; i++) {
    await sleep(200);
    asked = !!(await page.$('[data-testid="confirm-input"]'));
  }
  check('typed-word overlay appears', asked);
  if (asked) {
    const word = await page.$eval('[data-testid="confirm-input"]', (el) => el.getAttribute('placeholder'));
    check('word requested is FLASH', word === 'FLASH', String(word));
    await page.type('[data-testid="confirm-input"]', 'FLASH');
    await page.waitForFunction(
      () => {
        const b = document.querySelector('[data-testid="confirm-go"]');
        return !!b && !b.disabled;
      },
      { timeout: 5000 },
    );
    await page.click('[data-testid="confirm-go"]');
    await page.waitForFunction(() => !document.querySelector('[data-testid="confirm-go"]'), { timeout: 8000 });
  }

  let done = false;
  for (let i = 0; i < 100 && !done; i++) {
    await sleep(250);
    const t = await text();
    done = /job [0-9a-f]{6,} finished|receipt #\d/.test(t);
  }
  check('flash job completed', done);
  const afterJob = await text();
  check(
    'fastboot flash output streamed into the terminal',
    /Writing 'boot'|flash:boot|Writing .boot/.test(afterJob),
    afterJob.slice(-400),
  );

  /* receipts */
  await page.click('[data-nav="receipts"]');
  await page.waitForSelector('[data-testid="verify-chain"]', { timeout: 8000 });
  await sleep(400);
  await page.click('[data-testid="verify-chain"]');
  await sleep(900);
  const receipts = await text();
  check('receipt chain verifies in the UI', /CHAIN OK/.test(receipts), receipts.slice(0, 300));
  check('a receipt is listed', /#1/.test(receipts));
  await page.screenshot({ path: path.join(OUT, 'ui-receipts.png') });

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
