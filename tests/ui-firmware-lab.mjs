/* Actual Chromium file:// verification with a synthetic raw image, no USB. */
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const labHtml = path.join(root, 'flashforge', 'dist', 'FlashForge-Ultimate-2.0-Standalone-HTML5.html');

/* The lab is a build artifact. Build it rather than failing with ERR_FILE_NOT_FOUND,
   so `npm run test:ui` works on a fresh clone and in CI regardless of step order. */
try {
  await access(labHtml);
} catch {
  console.log('  (building flashforge/dist first — it is a build artifact, not a source file)');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build-flashforge.mjs')], { cwd: root, stdio: 'inherit' });
}

const tmp = await mkdtemp(path.join(tmpdir(), 'fd-lab-browser-'));
let browser;
try {
  const image = path.join(tmp, 'boot.img');
  await writeFile(image, Buffer.alloc(4096, 65));
  browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/local/bin/chromium-headless-shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  const errors = [],
    remote = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) remote.push(request.url());
  });
  await page.goto(pathToFileURL(labHtml).href);
  await page.waitForSelector('[data-page="firmware"]');
  assert.match(await page.title(), /FlashForge Ultimate 2.0/);
  await page.click('[data-page="firmware"]');
  await page.waitForSelector('#firmwareFile');
  await (await page.$('#firmwareFile')).uploadFile(image);
  await page.waitForFunction(() => document.body.innerText.includes('boot.img'));
  await page.click('[data-action="inspect-file"]');
  await page.waitForFunction(() => /sha.?256/i.test(document.querySelector('#view').innerText), { timeout: 10000 });
  assert.match(await page.$eval('#safety', (e) => e.textContent), /disabled/i);
  assert.deepEqual(remote, []);
  assert.deepEqual(errors, []);
  console.log(
    'Firmware lab — actual browser opens standalone, inspects local image, no HTTP traffic, writes disabled, no runtime errors.',
  );
} finally {
  await browser?.close();
  await rm(tmp, { recursive: true, force: true });
}
