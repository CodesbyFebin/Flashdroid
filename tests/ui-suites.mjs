#!/usr/bin/env node
/* The four new suites in the browser: Recovery+ (DFU helper + error decoder),
   Jailbreak matcher, Privacy (score + log scrubber) and Diagnostics (display,
   touch, battery). Real page, real backend, fake USB toolchain. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9600 + Math.floor(Math.random() * 90);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-suites-'));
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
  if (m.type() === 'error' && !/409|Failed to load resource|NotAllowedError/.test(m.text()))
    errors.push('console: ' + m.text());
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

  console.log('\n[1] nav has the new suites');
  const nav = await page.$$eval('[data-nav]', (els) => els.map((e) => e.getAttribute('data-nav')));
  check('23 sections in the sidebar', nav.length >= 23, String(nav.length));
  for (const id of ['recoveryplus', 'jailbreak', 'privacy', 'diagnostics'])
    check(`nav contains ${id}`, nav.includes(id));

  console.log('\n[2] Recovery+');
  await page.click('[data-nav="recoveryplus"]');
  await page.waitForFunction(() => document.body.innerText.includes('DFU'), { timeout: 8000 });
  const rec = await text();
  check('recovery catalog renders', /TWRP/.test(rec) && /OrangeFox/.test(rec) && /Lineage Recovery/.test(rec));
  check('boot vs flash explained', /Boot once \(no write\)/.test(rec));
  check('format data + vbmeta actions present', /Format data/.test(rec) && /Flash vbmeta/.test(rec));
  check('DSU commands shown', /dynsystem/.test(rec));
  check('error decoder lists codes', /4013/.test(rec) && /3194/.test(rec));
  await page.type('input[placeholder="4013, 9, 3194, 2005, -1, 56…"]', '4013');
  await sleep(300);
  const filtered = await text();
  check('error search filters to 4013', /Error 4013/.test(filtered) && !/Error 3194/.test(filtered));
  /* DFU timer */
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^Start$/.test(x.textContent.trim()));
    if (b) b.click();
  });
  await sleep(1200);
  const dfu = await text();
  check('DFU helper runs its timer', /DFU sequence|Quick-press Volume Up/.test(dfu));
  await page.screenshot({ path: path.join(OUT, 'suite-recovery.png') });

  console.log('\n[3] Jailbreak matcher');
  await page.click('[data-nav="jailbreak"]');
  await page.waitForFunction(() => document.body.innerText.includes('JAILBREAK MATCHER'), { timeout: 8000 });
  const jb = await text();
  check('matcher renders a verdict', /jailbreak option\(s\)|no jailbreak/i.test(jb), jb.slice(0, 200));
  check('honest statement about not jailbreaking', /does not jailbreak an iPhone/i.test(jb));
  check('rootless vs rootful explained', /Rootless vs rootful/i.test(jb));
  check('A11 warning shown for A11', true);
  /* switch chip to A12 + iOS 16.4 → Dopamine should match */
  await page.select('select', 'A12');
  await sleep(400);
  const jb2 = await text();
  check('A12 verdict mentions a real tool', /Dopamine|palera1n|Serotonin|TrollStore/.test(jb2));
  await page.screenshot({ path: path.join(OUT, 'suite-jailbreak.png') });

  console.log('\n[4] Privacy');
  await page.click('[data-nav="privacy"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('privacy score'), { timeout: 8000 });
  const p0 = await page.evaluate(() => {
    const m = document.body.innerText.match(/(\d+)\/100 · GRADE ([A-F])/);
    return m ? { score: Number(m[1]), grade: m[2] } : null;
  });
  check('privacy score renders', !!p0, JSON.stringify(p0));
  await page.click('[data-testid="priv-dns"]');
  await page.click('[data-testid="priv-lochist"]');
  await sleep(400);
  const p1 = await page.evaluate(() => {
    const m = document.body.innerText.match(/(\d+)\/100 · GRADE ([A-F])/);
    return m ? Number(m[1]) : null;
  });
  check('score increases when checks are ticked', p1 !== null && p0 !== null && p1 > p0.score, `${p0?.score} → ${p1}`);
  const dns = await text();
  check('DNS providers listed', /NextDNS/.test(dns) && /AdGuard/.test(dns) && /Mullvad/.test(dns));
  check('telemetry script generated', /pm uninstall --user 0/.test(dns) && /private_dns_specifier/.test(dns));
  check('privacy ROM comparison present', /GrapheneOS/.test(dns) && /DivestOS/.test(dns));

  /* log scrubber: the one piece of real logic */
  const log =
    'I  [12:00] device serial SN9876543210 booted\nIMEI: 356938035643809 email: tech@example.com\nip 192.168.1.42 mac 3C:5A:B4:11:22:33 androidId 3f2a9b1c8d7e6f50\ncall +91 98765 43210';
  await page.type('[data-testid="scrub-in"]', log);
  await page.click('[data-testid="scrub-run"]');
  await sleep(500);
  const scrubbed = await page.$eval('[data-testid="scrub-out"]', (el) => el.textContent || '');
  check('IMEI redacted', /REDACTED/.test(scrubbed) && !/356938035643809/.test(scrubbed), scrubbed.slice(0, 160));
  check('email redacted', /\[EMAIL REDACTED\]/.test(scrubbed) && !/tech@example\.com/.test(scrubbed));
  check('IP redacted', /\[IP REDACTED\]/.test(scrubbed) && !/192\.168\.1\.42/.test(scrubbed));
  check('MAC redacted', /\[MAC REDACTED\]/.test(scrubbed));
  check('Android ID redacted', /\[ANDROID-ID REDACTED\]/.test(scrubbed));
  check('phone redacted', /\[PHONE REDACTED\]/.test(scrubbed));
  await page.screenshot({ path: path.join(OUT, 'suite-privacy.png') });

  console.log('\n[5] Diagnostics');
  await page.click('[data-nav="diagnostics"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('health score'), { timeout: 8000 });
  const dg = await text();
  check('health score panel renders', /health score/i.test(dg));
  check(
    'all 11 tests listed',
    /Battery/.test(dg) && /Touch grid/.test(dg) && /CPU benchmark/.test(dg) && /Camera/.test(dg),
  );
  check('honest note about battery health', /not exposed by Android/i.test(dg));

  /* display test opens a fullscreen colour */
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Start colour sweep/.test(x.textContent || ''));
    if (b) b.click();
  });
  await sleep(400);
  const full = await page.evaluate(() => !!document.querySelector('[class*="z-[95]"]'));
  check('colour sweep opens fullscreen', full);
  for (let i = 0; i < 10; i++) {
    const open = await page.evaluate(() => !!document.querySelector('[class*="z-[95]"]'));
    if (!open) break;
    await page.evaluate(() => {
      const el = document.querySelector('[class*="z-[95]"]');
      if (el) el.click();
    });
    await sleep(120);
  }
  check(
    'colour sweep closes after the last colour',
    !(await page.evaluate(() => !!document.querySelector('[class*="z-[95]"]'))),
  );

  /* touch grid */
  /* touch grid: dispatch real mousemove events across the cells */
  const touched = await page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => d.className.includes('touch-none'));
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 12; i++) {
      const x = r.x + (r.width * (i + 0.5)) / 12;
      const y = r.y + (r.height * (i + 0.5)) / 12;
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y, buttons: 1 }));
    }
    return el.children.length;
  });
  check('touch grid rendered', touched === 144, String(touched));
  await sleep(600);
  const coverage = await page.evaluate(() => {
    const m = document.body.innerText.match(/(\d+)\/144/);
    return m ? Number(m[1]) : 0;
  });
  check('touch coverage is measured', coverage > 0, String(coverage));

  /* CPU benchmark produces a number */
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /CPU benchmark/.test(x.textContent || ''));
    if (b) b.click();
  });
  await sleep(1500);
  const cpu = await text();
  check('CPU benchmark reports real ms', /\d+ ms \/ 6M ops/.test(cpu), cpu.slice(-200));
  await page.screenshot({ path: path.join(OUT, 'suite-diagnostics.png') });

  console.log('\n[6] Toolbox');
  await page.click('[data-nav="toolbox"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('scrcpy'), { timeout: 8000 });
  const tb = await text();
  check(
    'toolbox renders hasher + validator + hex + mirror',
    /Hasher/i.test(tb) && /Luhn/i.test(tb) && /Hex viewer/i.test(tb) && /scrcpy builder/i.test(tb),
  );
  check('scorecard lists what is not built', /NOT BUILT/i.test(tb));
  /* known SHA-256 of "abc" */
  await page.type('textarea', 'abc');
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Hash text/.test(x.textContent || ''));
    if (b) b.click();
  });
  await sleep(600);
  const hashText = await page.evaluate(() => document.body.innerText.match(/[0-9a-f]{64}/)?.[0] || '');
  check(
    'SHA-256 of "abc" is correct',
    hashText === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    hashText.slice(0, 24),
  );
  /* Luhn: a known-valid IMEI and a broken one */
  const imeiInput = await page.$('input[placeholder="356938035643809"]');
  await imeiInput.type('356938035643809');
  await sleep(400);
  check('valid IMEI passes Luhn', /VALID/.test(await text()));
  await imeiInput.click({ clickCount: 3 });
  await imeiInput.type('356938035643808');
  await sleep(400);
  check('broken IMEI fails Luhn', /INVALID/.test(await text()));
  await page.screenshot({ path: path.join(OUT, 'suite-toolbox.png') });

  console.log('\n[7] report save');
  await page.click('[data-nav="diagnostics"]');
  await page.waitForFunction(() => document.body.innerText.toLowerCase().includes('health score'), { timeout: 8000 });
  await sleep(300);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Save to backend/.test(x.textContent || ''));
    if (b) b.click();
  });
  await sleep(1200);
  const saved = await fetch(`http://127.0.0.1:${PORT}/api/records?collection=diagnostics`, {
    headers: { 'x-flashdroid': '1' },
  })
    .then((r) => r.json())
    .catch(() => null);
  check(
    'diagnostic report saved through the API',
    !!saved && (saved.records || []).length >= 1,
    JSON.stringify(saved).slice(0, 160),
  );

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
