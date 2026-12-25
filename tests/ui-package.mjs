#!/usr/bin/env node
/* Package lab through the React UI: upload a real OTA zip, inspect it, extract the
   payload, then flash an extracted image through the typed-word gate. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9500 + Math.floor(Math.random() * 90);
/* Upload fixtures must live under the workspace, not in os.tmpdir(): the Chromium on
   the CI runner is a snap, and snap confinement cannot read /tmp, so input.uploadFile()
   silently does nothing there. */
const FIXTURE_ROOT = path.join(process.cwd(), 'artifacts');
fs.mkdirSync(FIXTURE_ROOT, { recursive: true });
const DATA = fs.mkdtempSync(path.join(FIXTURE_ROOT, 'ff-pkg-'));
const OUT = process.argv[2] || path.join(process.cwd(), 'artifacts');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- fixture: a real OTA zip with a CrAU payload ---- */
const varint = (n) => {
  const o = [];
  let v = n;
  while (v > 127) {
    o.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  o.push(v);
  return Buffer.from(o);
};
const tag = (n, w) => varint(n * 8 + w);
const fB = (n, b) => Buffer.concat([tag(n, 2), varint(b.length), b]);
const fV = (n, v) => Buffer.concat([tag(n, 0), varint(v)]);
function buildPayload(parts, blk = 4096) {
  const chunks = [];
  let len = 0;
  const msgs = parts.map((p) => {
    const ops = p.ops.map((op) => {
      const buf = op.data || Buffer.alloc(0);
      const off = len;
      if (buf.length) {
        chunks.push(buf);
        len += buf.length;
      }
      const ext = op.extents.map(([s, c]) => fB(6, Buffer.concat([fV(1, s), fV(2, c)])));
      const sha = buf.length ? fB(8, crypto.createHash('sha256').update(buf).digest()) : Buffer.alloc(0);
      return fB(8, Buffer.concat([fV(1, op.type), fV(2, off), fV(3, buf.length), ...ext, sha]));
    });
    return fB(13, Buffer.concat([fB(1, Buffer.from(p.name)), fB(7, fV(1, p.size || 0)), ...ops]));
  });
  const manifest = Buffer.concat([fV(3, blk), fV(12, 0), ...msgs]);
  const h = Buffer.alloc(24);
  h.write('CrAU', 0, 'latin1');
  h.writeBigUInt64BE(2n, 4);
  h.writeBigUInt64BE(BigInt(manifest.length), 12);
  h.writeUInt32BE(0, 20);
  return Buffer.concat([h, manifest, ...chunks]);
}
function makeZip(entries) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const nb = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nb.length, 28);
    ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, comp);
    central.push(ch, nb);
    off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, eocd]);
}
const BLK = 4096;
const OTA = path.join(DATA, 'ota-panther.zip');
fs.writeFileSync(
  OTA,
  makeZip({
    'META-INF/com/android/metadata':
      'ota-type=AB\npre-device=panther\npost-build=google/panther/panther:15/AP4A/1:user/release-keys\npost-timestamp=1730000000\nota-downgrade=no\n',
    'payload.bin': buildPayload(
      [
        {
          name: 'boot',
          size: BLK * 2,
          ops: [
            { type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x31) },
            { type: 6, extents: [[1, 1]] },
          ],
        },
        { name: 'vbmeta', size: BLK, ops: [{ type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x32) }] },
        { name: 'dtbo', size: BLK, ops: [{ type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x33) }] },
      ],
      BLK,
    ),
  }),
);

/* RC2 — the extracted boot image is flashed through the UI, so it needs a
   vendor-signed manifest checked against a key pinned for this run. The extracted
   bytes are known here: one 0x31 block followed by a ZERO block. */
const EXTRACTED_BOOT = Buffer.concat([Buffer.alloc(BLK, 0x31), Buffer.alloc(BLK, 0)]);
const VENDOR = crypto.generateKeyPairSync('ed25519');
const VENDOR_PUBLIC = path.join(DATA, 'vendor-public.pem');
fs.writeFileSync(VENDOR_PUBLIC, VENDOR.publicKey.export({ type: 'spki', format: 'pem' }));
const MANIFEST = JSON.stringify({
  device: 'panther',
  sha256: crypto.createHash('sha256').update(EXTRACTED_BOOT).digest('hex'),
  size: EXTRACTED_BOOT.length,
});
const MANIFEST_SIG = crypto.sign(null, Buffer.from(MANIFEST, 'utf8'), VENDOR.privateKey).toString('base64');

const server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
  env: {
    ...process.env,
    PATH: path.join(ROOT, 'tests', 'fakebin') + path.delimiter + process.env.PATH,
    PORT: String(PORT),
    FLASHDROID_DATA: DATA,
    FAKE_STATE_DIR: path.join(DATA, 'fake'),
    FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE: VENDOR_PUBLIC,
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
  await page.evaluateOnNewDocument((trust) => localStorage.setItem('flashdroid.trust', JSON.stringify(trust)), {
    manifest: MANIFEST,
    manifestSignature: MANIFEST_SIG,
  });
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle2' });
  await sleep(2000);

  /* connect the fastboot device so a flash is possible later */
  const chip = await page.evaluateHandle(() =>
    [...document.querySelectorAll('[data-testid="device-chip"]')].find((b) => /fastboot/.test(b.textContent || '')),
  );
  await chip.asElement().click();
  await sleep(1500);

  /* package lab */
  await page.click('[data-nav="tools"]');
  await page.waitForSelector('[data-testid="pkg-input"]', { timeout: 8000 });
  const input = await page.$('[data-testid="pkg-input"]');
  await input.uploadFile(OTA);

  let inspected = false;
  for (let i = 0; i < 50 && !inspected; i++) {
    await sleep(200);
    inspected = /ota-payload/i.test(await text());
  }
  check('package identified as an OTA payload', inspected, (await text()).slice(0, 200));
  const labText = await text();
  check('payload partitions listed', /boot/.test(labText) && /vbmeta/.test(labText) && /dtbo/.test(labText));
  check('OTA metadata shown (pre-device)', /panther/.test(labText));
  await page.screenshot({ path: path.join(OUT, 'ui-package.png') });

  /* extract through the UI (approve-only, no word) */
  await page.click('[data-testid="pkg-extract"]');
  await page.waitForSelector('[data-testid="confirm-go"]', { timeout: 8000 });
  const needsWord = !!(await page.$('[data-testid="confirm-input"]'));
  check('extraction asks for no typed word', needsWord === false);
  await page.click('[data-testid="confirm-go"]');
  let extracted = false;
  for (let i = 0; i < 60 && !extracted; i++) {
    await sleep(250);
    extracted = /extracted image|\.img/.test(await text()) && !/Nothing extracted yet/.test(await text());
  }
  check('extracted images listed for flashing', extracted);
  const afterExtract = await text();
  check('extracted boot image is offered', /boot\.img/.test(afterExtract));

  /* flash an extracted image: without consent the server must refuse */
  /* RC2: the manifest covers the boot image, so click the boot row's button. */
  const bootFlashHandle = async () =>
    page.evaluateHandle(() =>
      [...document.querySelectorAll('[data-testid="img-flash"]')].find((b) =>
        /boot\.img/.test((b.parentElement && b.parentElement.textContent) || ''),
      ),
    );
  const flashButtons = await page.$$('[data-testid="img-flash"]');
  check('flash buttons rendered for extracted images', flashButtons.length >= 3, String(flashButtons.length));
  const bootBtn = await bootFlashHandle();
  if (flashButtons.length && bootBtn.asElement()) await bootBtn.asElement().click();
  await sleep(1500);
  const refusal = await text();
  check('flash refused while the consent gate is unmet', /blocked|Consent/i.test(refusal), refusal.slice(0, 200));

  /* satisfy the gates, then retry */
  await page.click('[data-nav="safety"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('pre-flight checklist'), {
    timeout: 8000,
  });
  for (const id of ['battery', 'backup', 'codename', 'cable', 'drivers']) {
    await page.click(`[data-testid="check-${id}"]`);
    await sleep(80);
  }
  await page.click('[data-testid="consent-fill"]');
  await sleep(400);
  await page.click('[data-nav="tools"]');
  await page.waitForSelector('[data-testid="img-flash"]', { timeout: 8000 });
  await sleep(400);
  const retry = await bootFlashHandle();
  if (retry.asElement()) await retry.asElement().click();
  let asked = false;
  for (let i = 0; i < 40 && !asked; i++) {
    await sleep(200);
    asked = !!(await page.$('[data-testid="confirm-input"]'));
  }
  check('typed-word overlay for the extracted-image flash', asked);
  if (asked) {
    const word = await page.$eval('[data-testid="confirm-input"]', (el) => el.getAttribute('placeholder'));
    check('word is FLASH', word === 'FLASH', String(word));
    await page.type('[data-testid="confirm-input"]', 'FLASH');
    await page.waitForFunction(
      () => {
        const b = document.querySelector('[data-testid="confirm-go"]');
        return !!b && !b.disabled;
      },
      { timeout: 5000 },
    );
    await page.click('[data-testid="confirm-go"]');
  }
  await page.waitForFunction(() => !document.querySelector('[data-testid="confirm-go"]'), { timeout: 8000 });
  await page.click('[data-nav="logs"]');
  await page.waitForSelector('main', { timeout: 5000 });
  let flashed = false;
  for (let i = 0; i < 60 && !flashed; i++) {
    await sleep(250);
    const t = await text();
    flashed = /job [0-9a-f]{6,} finished|Writing '/.test(t);
  }
  check('extracted image flashed through the job runner', flashed, (await text()).slice(-300));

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
