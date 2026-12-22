import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, readdir, mkdir, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, request } from 'node:http';
const require = createRequire(import.meta.url);
const guards = require('../server/lib/request-safety');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('read-only command policy is exact, never a prefix or blacklist', () => {
  for (const cmd of ['id', 'getprop ro.product.device', 'pm list packages -3', 'df -h', 'dumpsys battery'])
    assert(guards.adbReadOnly(cmd));
  for (const cmd of [
    'id; reboot',
    'id\nreboot',
    'sh -c id',
    'getprop $(id)',
    'setprop x y',
    'pm disable-user com.example',
    'echo x > /sdcard/x',
  ])
    assert(!guards.adbReadOnly(cmd));
  assert(guards.fastbootReadOnly(['getvar', 'all']));
  assert(!guards.fastbootReadOnly(['getvar', 'all', 'erase', 'userdata']));
  assert(!guards.fastbootReadOnly(['getvariable', 'all']));
});
test('same transport and exact device target, protected aliases, strict argv', () => {
  const device = { platform: 'android', transport: 'fastboot', serial: 'device-a' };
  assert.throws(
    () => guards.validateTarget({ platform: 'android', transport: 'fastboot' }, device, { serial: 'device-b' }),
    /identifier/,
  );
  assert.throws(() => guards.validateTarget({ platform: 'ios', transport: 'ios' }, device, {}), /platform/);
  assert.throws(() => guards.validateParams('fastboot.reboot', { args: ['erase', 'userdata'] }, []), /reboot/);
  assert.throws(
    () => guards.validateParams('fastboot.erase', { partition: 'boot', args: ['erase', 'userdata'] }, []),
    /match/,
  );
  assert.throws(() => guards.validateParams('adb.debloat', { packages: ['com.example; id'] }, []), /package/);
  assert(guards.protectedPartition('persist_a', ['persist']));
});
function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
  });
}
async function withServer(writes, fn) {
  const data = await mkdtemp(path.join(tmpdir(), 'fd-security-'));
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(root, 'server', 'index.js')], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      PATH: path.join(root, 'tests', 'fakebin') + path.delimiter + process.env.PATH,
      FLASHDROID_DATA: data,
      FAKE_STATE_DIR: path.join(data, 'fake'),
      FLASHDROID_ENABLE_EXPERIMENTAL_WRITES: writes ? '1' : '0',
      FLASHDROID_ENABLE_TRAINING: '0',
      FLASHDROID_TOKEN: '',
    },
    stdio: 'ignore',
  });
  const base = 'http://127.0.0.1:' + port;
  const send = async (method, p, body, extra = {}) => {
    const headers = { 'x-flashdroid': '1', 'content-type': 'application/json', ...extra };
    const r = await fetch(base + p, {
      method,
      headers,
      body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    const value = await r.json();
    return { status: r.status, value };
  };
  try {
    let live = false;
    for (let i = 0; i < 75; i++) {
      try {
        if ((await send('GET', '/api/health')).status === 200) {
          live = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 60));
    }
    assert(live, 'test server must start');
    await fn({ send, port, data, base });
  } finally {
    await new Promise((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', resolve);
      child.kill('SIGTERM');
    });
    await rm(data, { recursive: true, force: true });
  }
}
const consent = { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' };
const planBody = {
  kind: 'fastboot.flash',
  deviceId: 'fastboot:FAKEFB456',
  params: { partition: 'boot' },
  hashAcknowledged: true,
  consent,
};

test('real HTTP server denies foreign Host and Origin, default writes, invalid URL, hidden training device', async () => {
  await withServer(false, async ({ send, port, base, data }) => {
    const status = await new Promise((resolve, reject) => {
      const q = request(
        { host: '127.0.0.1', port, path: '/api/health', headers: { host: 'rebind.invalid:' + port } },
        (r) => {
          r.resume();
          resolve(r.statusCode);
        },
      );
      q.on('error', reject);
      q.end();
    });
    assert.equal(status, 421);
    assert.equal((await send('GET', '/api/devices', undefined, { origin: 'http://localhost:1234' })).status, 403);
    assert.equal((await send('GET', '/api/jobs/%zz')).status, 400);
    assert.equal((await send('POST', '/api/plan', planBody)).status, 403);
    const devices = (await send('GET', '/api/devices')).value.devices;
    assert.equal(devices.sim.length, 0);
    await appendFile(path.join(data, 'receipts.jsonl'), 'not-json\n');
    assert.equal((await send('GET', '/api/receipts/verify')).value.ok, false);
    // Firmware lab uses its actual static HTML, not the SPA fallback.
    const redirect = await fetch(base + '/firmware-lab', { redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), '/firmware-lab/');
    const html = await (await fetch(base + '/firmware-lab/')).text();
    assert.match(html, /FlashForge Ultimate/);
    for (const [asset, type] of [
      ['index.html', 'text/html'],
      ['manifest.webmanifest', 'application/manifest+json'],
      ['icon.svg', 'image/svg+xml'],
      ['sw.js', 'text/javascript'],
    ]) {
      const response = await fetch(base + '/firmware-lab/' + asset);
      assert.equal(response.status, 200);
      assert(response.headers.get('content-type').startsWith(type));
      if (asset === 'manifest.webmanifest') assert.equal((await response.json()).start_url, './');
    }
    assert.equal((await fetch(base + '/firmware-lab/not-public')).status, 404);
  });
});
test('real HTTP server refuses alternate serials, shell injection, raw commands, altered artifacts and bad server file paths', async () => {
  await withServer(true, async ({ send, data }) => {
    assert.equal((await send('POST', '/api/adb/shell', { serial: 'FAKEADB123', cmd: 'id; reboot' })).status, 400);
    assert.equal(
      (await send('POST', '/api/fastboot/raw', { serial: 'FAKEFB456', args: ['getvar', 'all', 'erase', 'userdata'] }))
        .status,
      400,
    );
    assert.equal(
      (await send('POST', '/api/plan', { ...planBody, params: { partition: 'boot', serial: 'OTHER' } })).status,
      400,
    );
    assert.equal(
      (
        await send('POST', '/api/plan', {
          kind: 'fastboot.reboot',
          deviceId: planBody.deviceId,
          params: { args: ['erase', 'userdata'] },
        })
      ).status,
      400,
    );
    assert.equal((await send('POST', '/api/plan', planBody)).status, 409);
    const upload = (await send('PUT', '/api/files/boot.img', Buffer.alloc(4096, 1))).value.file;
    const plan = (await send('POST', '/api/plan', { ...planBody, fileId: upload.id })).value.plan;
    assert(plan && !plan.blocked.length);
    const [f] = await readdir(path.join(data, 'files'));
    await writeFile(path.join(data, 'files', f), Buffer.alloc(4096, 2));
    assert.equal(
      (await send('POST', '/api/jobs', { planId: plan.id, word: 'FLASH', params: plan.params })).status,
      409,
    );
    await mkdir(path.join(data, 'private'), { recursive: true });
    const invalid = path.join(data, 'private', 'a.img');
    await writeFile(invalid, 'x');
    assert.equal((await send('POST', '/api/plan', { ...planBody, serverFile: invalid })).status, 400);
    assert.equal(
      (await send('POST', '/api/plan', { ...planBody, fileId: upload.id, params: { partition: 'persist_a' } })).status,
      409,
    );
  });
});
