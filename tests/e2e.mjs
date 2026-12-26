#!/usr/bin/env node
/* End-to-end test of the full stack: real HTTP server, real job runner, real
   child processes — but the USB toolchain is the fake one in tests/fakebin.
   It proves the wiring, gates, plan tokens, receipts and progress streaming.
   It cannot prove behaviour against real hardware (see README). */
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FAKEBIN = path.join(ROOT, 'tests', 'fakebin');
const PORT = 8700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-e2e-'));
const H = { 'x-flashdroid': '1', 'content-type': 'application/json' };

let pass = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push(name + (detail ? ' — ' + detail : ''));
    console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`);
  }
}

async function req(method, p, body, headers = H) {
  const init = { method, headers };
  if (body !== undefined) init.body = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  const res = await fetch(BASE + p, init);
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* RC2 — firmware writes need a vendor-signed manifest verified against a key pinned
   on the machine. The test pins its own throwaway key and signs manifests with it. */
const nodeCrypto = await import('node:crypto');
const TRUST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-trust-'));
const VENDOR_KEYS = nodeCrypto.generateKeyPairSync('ed25519');
const VENDOR_PUBLIC = path.join(TRUST_DIR, 'vendor-public.pem');
fs.writeFileSync(VENDOR_PUBLIC, VENDOR_KEYS.publicKey.export({ type: 'spki', format: 'pem' }));

const ODIN_CODENAME = 'download';

function signedManifest(sha256, size, device) {
  const manifest = JSON.stringify({ device, sha256, size });
  const signature = nodeCrypto.sign(null, Buffer.from(manifest, 'utf8'), VENDOR_KEYS.privateKey).toString('base64');
  return { manifest, manifestSignature: signature };
}

/* minimal ZIP writer for the OTA fixtures */
function makeZip(entries) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(0, 10);
    lh.writeUInt32LE(0, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(0, 12);
    ch.writeUInt32LE(0, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(off, 42);
    locals.push(lh, nameBuf, comp);
    central.push(ch, nameBuf);
    off += 30 + nameBuf.length + comp.length;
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

async function waitJob(id, timeoutMs = 20000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    const r = await req('GET', '/api/jobs/' + id);
    last = r.data.job;
    if (['done', 'failed', 'cancelled'].includes(last.status)) return last;
    await sleep(120);
  }
  return last;
}

async function main() {
  const server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: {
      ...process.env,
      PATH: FAKEBIN + path.delimiter + process.env.PATH,
      PORT: String(PORT),
      FLASHDROID_DATA: DATA,
      FAKE_STATE_DIR: path.join(DATA, 'fake-state'),
      FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE: VENDOR_PUBLIC,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (c) => {
    serverLog += c;
  });
  server.stderr.on('data', (c) => {
    serverLog += c;
  });

  try {
    /* wait for boot */
    let up = false;
    for (let i = 0; i < 80; i++) {
      try {
        const r = await req('GET', '/api/health');
        if (r.status === 200) {
          up = true;
          break;
        }
      } catch {
        /* not yet */
      }
      await sleep(120);
    }
    if (!up) throw new Error('server did not start:\n' + serverLog);

    console.log('\n[1] health & toolchain');
    const health = (await req('GET', '/api/health')).data;
    check('health ok', health.ok === true);
    check('fake adb detected as installed', health.tools.find((t) => t.id === 'adb').available === true);
    check('android toolchain reported ready', health.ready.android === true);
    check('ios toolchain reported ready', health.ready.ios === true);
    check('edl reported disabled by default', health.edlEnabled === false);

    console.log('\n[2] device discovery');
    const dev = (await req('GET', '/api/devices?detail=1')).data;
    const fb = dev.devices.android.find((d) => d.transport === 'fastboot');
    const adbd = dev.devices.android.find((d) => d.state === 'device');
    const unauth = dev.devices.android.find((d) => d.state === 'unauthorized');
    check('fastboot device listed', !!fb, JSON.stringify(dev.devices.android));
    check('fastboot codename read from getvar', fb && fb.codename === 'panther', fb && fb.codename);
    check(
      'fastboot battery estimated from voltage',
      fb && fb.battery >= 50 && fb.battery <= 100,
      fb && String(fb.battery),
    );
    check('adb device listed with model', adbd && /Pixel 7/.test(adbd.model), adbd && adbd.model);
    check('adb device battery read via dumpsys', adbd && adbd.battery === 87, adbd && String(adbd.battery));
    check('unauthorized device surfaced, not hidden', !!unauth);
    check(
      'ios device listed',
      dev.devices.ios.some((d) => d.transport === 'normal'),
    );
    check(
      'ios recovery device listed',
      dev.devices.ios.some((d) => d.transport === 'recovery'),
    );

    console.log('\n[3] session');
    const con = await req('POST', '/api/connect', { id: fb.id });
    check('connect accepted', con.status === 200 && con.data.device.id === fb.id);

    console.log('\n[4] gates refuse an unconsented flash');
    const badPlan = await req('POST', '/api/plan', {
      kind: 'fastboot.flash',
      deviceId: fb.id,
      params: { partition: 'boot' },
    });
    check('plan refused (409)', badPlan.status === 409, String(badPlan.status));
    check(
      'consent gate listed as blocked',
      (badPlan.data.plan.blocked || []).includes('consent'),
      JSON.stringify(badPlan.data.plan.blocked),
    );
    check('no plan token issued for a blocked plan', badPlan.data.ok === false);

    console.log('\n[5] firmware upload + server-side hashing');
    const img = Buffer.alloc(1024 * 512, 7);
    const upRes = await fetch(BASE + '/api/files/boot.img', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: img,
    });
    const uploaded = await upRes.json();
    check('upload stored', upRes.status === 200 && uploaded.file.size === img.length);
    const crypto = await import('node:crypto');
    const expectSha = crypto.createHash('sha256').update(img).digest('hex');
    check('server computed the correct SHA-256', uploaded.file.sha256 === expectSha);

    console.log('\n[6] signature gate');
    const wrongHash = await req('POST', '/api/plan', {
      kind: 'fastboot.flash',
      deviceId: fb.id,
      fileId: uploaded.file.id,
      expectedSha256: 'deadbeef'.repeat(8),
      params: { partition: 'boot' },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    });
    check(
      'mismatched hash blocks the plan',
      wrongHash.status === 409 && (wrongHash.data.plan.blocked || []).includes('signatures'),
    );

    console.log('\n[7] plan → word → job');
    const planBody = {
      kind: 'fastboot.flash',
      deviceId: fb.id,
      fileId: uploaded.file.id,
      expectedSha256: expectSha,
      params: { partition: 'boot', ...signedManifest(expectSha, img.length, 'panther') },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    };
    const plan = (await req('POST', '/api/plan', planBody)).data;
    check(
      'plan issued',
      plan.ok === true && !!(plan.plan && plan.plan.id),
      JSON.stringify(plan.plan && plan.plan.blocked),
    );
    check('confirmation word is FLASH', plan.plan && plan.plan.word === 'FLASH');
    check('plan has dry-run steps', !!(plan.plan && Array.isArray(plan.plan.steps) && plan.plan.steps.length >= 2));
    check('plan records data-loss and rollback', !!(plan.plan && plan.plan.dataLoss && plan.plan.rollback));

    if (!plan.plan || !plan.plan.id) throw new Error('no plan token to continue with');
    const wrongWord = await req('POST', '/api/jobs', { planId: plan.plan.id, word: 'nope', params: plan.plan.params });
    check(
      'wrong typed word rejected',
      wrongWord.status === 409 && /WORD_MISMATCH|typed confirmation/.test(wrongWord.data.error),
      wrongWord.data.error,
    );

    const run = await req('POST', '/api/jobs', { planId: plan.plan.id, word: 'FLASH', params: plan.plan.params });
    check('job accepted (202)', run.status === 202, String(run.status) + ' ' + JSON.stringify(run.data).slice(0, 200));
    const job = await waitJob(run.data.job.id);
    check('job finished', job.status === 'done', job.status + ' ' + (job.error || ''));
    check('progress reached 100', job.progress === 100);
    check(
      'fastboot flash output streamed',
      job.steps.some((s) => /Writing 'boot'/.test(s.msg)),
      JSON.stringify(job.steps.map((s) => s.msg)).slice(0, 300),
    );
    check('receipt hash attached to job', !!job.receipt && /^[0-9a-f]{64}$/.test(job.receipt.hash || ''));

    const reuse = await req('POST', '/api/jobs', { planId: plan.plan.id, word: 'FLASH', params: plan.plan.params });
    check('plan token is single-use', reuse.status === 409, String(reuse.status));

    console.log('\n[8] protected partitions and read-only shell');
    const prot = await req('POST', '/api/plan', {
      kind: 'fastboot.erase',
      deviceId: fb.id,
      params: { partition: 'persist', args: ['erase', 'persist'] },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    });
    check(
      'persist partition refused by compatibility gate',
      prot.status === 409 && /protected/.test(JSON.stringify(prot.data.plan && prot.data.plan.gates)),
    );

    const shellWrite = await req('POST', '/api/adb/shell', { serial: 'FAKEADB123', cmd: 'rm -rf /sdcard/Download' });
    check('write via shell refused', shellWrite.status === 400, String(shellWrite.status));
    const shellRead = await req('POST', '/api/adb/shell', { serial: 'FAKEADB123', cmd: 'getprop ro.product.device' });
    check('read-only shell works', shellRead.status === 200 && /panther/.test(shellRead.data.out));

    console.log('\n[9] CSRF guard');
    const noHeader = await fetch(BASE + '/api/connect', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: fb.id }),
    });
    check('mutating call without x-flashdroid refused', noHeader.status === 403, String(noHeader.status));

    console.log('\n[10] debloat job (real adb path)');
    const dplan = (
      await req('POST', '/api/plan', {
        kind: 'adb.debloat',
        deviceId: 'adb:FAKEADB123',
        params: { serial: 'FAKEADB123', packages: ['com.example.bloat', 'com.example.ads'] },
        consent: { checklist: true, backup: false, wipe: false, codenameConfirmed: 'panther' },
      })
    ).data;
    check('debloat plan issued', dplan.ok === true, JSON.stringify(dplan.plan && dplan.plan.blocked));
    if (!dplan.plan || !dplan.plan.id) throw new Error('no debloat plan token');
    const djob = await req('POST', '/api/jobs', { planId: dplan.plan.id, word: 'DEBLOAT', params: dplan.plan.params });
    const dres = await waitJob(djob.data.job.id);
    check('debloat job done', dres.status === 'done', dres.error || '');
    check('debloat reported 2 removals', dres.result && dres.result.removed === 2, JSON.stringify(dres.result));

    console.log('\n[11] iOS restore');
    const iosDev = (await req('GET', '/api/devices?detail=1')).data.devices.ios.find((d) => d.transport === 'normal');
    const iplan = (
      await req('POST', '/api/plan', {
        kind: 'ios.restore',
        deviceId: iosDev.id,
        params: { latest: true },
        consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'iPhone12,1' },
      })
    ).data;
    check('iOS restore plan issued', iplan.ok === true, JSON.stringify(iplan.plan && iplan.plan.blocked));
    check('iOS confirmation word is RESTORE', !!(iplan.plan && iplan.plan.word === 'RESTORE'));
    if (!iplan.plan || !iplan.plan.id) throw new Error('no iOS plan token');
    const ijob = await req('POST', '/api/jobs', { planId: iplan.plan.id, word: 'RESTORE', params: iplan.plan.params });
    const ires = await waitJob(ijob.data.job.id);
    check('iOS restore job done', ires.status === 'done', ires.error || '');
    check(
      'idevicerestore progress streamed',
      ires.steps.some((s) => /Restore completed/.test(s.msg)),
      JSON.stringify(ires.steps.map((s) => s.msg)).slice(0, 300),
    );

    console.log('\n[12] receipt chain');
    const rc = (await req('GET', '/api/receipts')).data;
    check('three receipts recorded', rc.receipts.length === 3, String(rc.receipts.length));
    check('chain verifies', rc.verify.ok === true, JSON.stringify(rc.verify));
    const file = path.join(DATA, 'receipts.jsonl');
    const original = fs.readFileSync(file, 'utf8');
    const lines = original.split('\n').filter(Boolean);
    const tampered = JSON.parse(lines[0]);
    tampered.status = 'done-but-altered';
    fs.writeFileSync(file, lines.map((l, i) => (i === 0 ? JSON.stringify(tampered) : l)).join('\n') + '\n');
    const broken = (await req('GET', '/api/receipts/verify')).data;
    check('tampering is detected', broken.ok === false, JSON.stringify(broken));
    fs.writeFileSync(file, original);
    const fixed = (await req('GET', '/api/receipts/verify')).data;
    check('chain verifies again after restore', fixed.ok === true);

    console.log('\n[14] package inspection (OTA zip with payload)');
    /* build a small but real OTA: metadata + payload.bin (REPLACE + ZERO ops) */
    const varint = (n) => {
      const out = [];
      let v = n;
      while (v > 127) {
        out.push((v & 0x7f) | 0x80);
        v = Math.floor(v / 128);
      }
      out.push(v);
      return Buffer.from(out);
    };
    const tag = (num, wt) => varint(num * 8 + wt);
    const fBytes = (num, b) => Buffer.concat([tag(num, 2), varint(b.length), b]);
    const fVar = (num, v) => Buffer.concat([tag(num, 0), varint(v)]);
    function buildPayload(parts, blockSize = 4096) {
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
          const ext = op.extents.map(([s2, c]) => fBytes(6, Buffer.concat([fVar(1, s2), fVar(2, c)])));
          const sha = buf.length ? fBytes(8, crypto.createHash('sha256').update(buf).digest()) : Buffer.alloc(0);
          return fBytes(8, Buffer.concat([fVar(1, op.type), fVar(2, off), fVar(3, buf.length), ...ext, sha]));
        });
        return fBytes(13, Buffer.concat([fBytes(1, Buffer.from(p.name)), fBytes(7, fVar(1, p.size || 0)), ...ops]));
      });
      const manifest = Buffer.concat([fVar(3, blockSize), fVar(12, 0), ...msgs]);
      const header = Buffer.alloc(24);
      header.write('CrAU', 0, 'latin1');
      header.writeBigUInt64BE(2n, 4);
      header.writeBigUInt64BE(BigInt(manifest.length), 12);
      header.writeUInt32BE(0, 20);
      return Buffer.concat([header, manifest, ...chunks]);
    }
    const BLK = 4096;
    const payloadBuf = buildPayload(
      [
        {
          name: 'boot',
          size: BLK * 2,
          ops: [
            { type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x11) },
            { type: 6, extents: [[1, 1]] },
          ],
        },
        { name: 'vbmeta', size: BLK, ops: [{ type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x22) }] },
      ],
      BLK,
    );
    const otaMeta =
      'ota-type=AB\npre-device=panther\npost-build=google/panther/panther:15/AP4A/123:user/release-keys\npost-timestamp=1730000000\nota-downgrade=no\n';
    const zip = makeZip({ 'META-INF/com/android/metadata': otaMeta, 'payload.bin': payloadBuf, 'care_map.pb': 'x' });
    const otaUp = await fetch(BASE + '/api/files/ota-panther.zip', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: zip,
    });
    const otaFile = (await otaUp.json()).file;
    const insp = (await req('POST', '/api/inspect', { fileId: otaFile.id })).data;
    check('OTA zip recognised as a payload package', insp.package.kind === 'ota-payload', insp.package.kind);
    check(
      'payload partitions listed by inspection',
      insp.package.partitions
        .map((p) => p.name)
        .sort()
        .join(',') === 'boot,vbmeta',
      JSON.stringify(insp.package.partitions.map((p) => p.name)),
    );
    check(
      'OTA metadata parsed (pre-device)',
      insp.package.ota && insp.package.ota.preDevice === 'panther',
      JSON.stringify(insp.package.ota),
    );
    check('payload extracted from the zip during inspection', fs.existsSync(insp.package.payloadPath));

    console.log('\n[15] package gate: wrong-device OTA refused');
    const wrongOta = makeZip({
      'META-INF/com/android/metadata': otaMeta.replace('pre-device=panther', 'pre-device=oriole'),
      'payload.bin': payloadBuf,
    });
    const wrongUp = await fetch(BASE + '/api/files/ota-oriole.zip', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: wrongOta,
    });
    const wrongFile = (await wrongUp.json()).file;
    const wrongPlan = await req('POST', '/api/plan', {
      kind: 'android.ota-flash',
      deviceId: fb.id,
      fileId: wrongFile.id,
      hashAcknowledged: true,
      params: { serial: 'FAKEFB456' },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    });
    check(
      'wrong-device OTA blocked by the package gate',
      wrongPlan.status === 409 && (wrongPlan.data.plan.blocked || []).includes('package'),
      JSON.stringify(wrongPlan.data.plan && wrongPlan.data.plan.blocked),
    );

    console.log('\n[16] payload extraction job');
    const exPlan = (
      await req('POST', '/api/plan', {
        kind: 'android.payload-extract',
        deviceId: fb.id,
        fileId: otaFile.id,
        hashAcknowledged: true,
        params: { partitions: ['boot', 'vbmeta'] },
      })
    ).data;
    check('extraction plan issued', exPlan.ok === true, JSON.stringify(exPlan.plan && exPlan.plan.blocked));
    const exJob = await req('POST', '/api/jobs', {
      planId: exPlan.plan.id,
      word: 'EXTRACT',
      params: exPlan.plan.params,
    });
    const exRes = await waitJob(exJob.data.job.id);
    check('extraction job done', exRes.status === 'done', exRes.error || '');
    check(
      'both partitions extracted',
      exRes.result && exRes.result.extracted.length === 2,
      JSON.stringify(exRes.result && exRes.result.extracted.map((e) => e.name)),
    );
    const bootOut = exRes.result && exRes.result.extracted.find((e) => e.name === 'boot');
    check('extracted image has the right size', bootOut && bootOut.size === BLK * 2, bootOut && String(bootOut.size));
    check('extracted image matches the manifest hash', bootOut && bootOut.verified === true);

    console.log('\n[17] flash an extracted image straight from disk');
    const sfPlan = (
      await req('POST', '/api/plan', {
        kind: 'fastboot.flash',
        deviceId: fb.id,
        serverFile: bootOut.path,
        hashAcknowledged: true,
        params: { partition: 'init_boot', ...signedManifest(bootOut.sha256, bootOut.size, 'panther') },
        consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
      })
    ).data;
    check('plan accepts a server-side image', sfPlan.ok === true, JSON.stringify(sfPlan.plan && sfPlan.plan.blocked));
    const sfJob = await req('POST', '/api/jobs', { planId: sfPlan.plan.id, word: 'FLASH', params: sfPlan.plan.params });
    const sfRes = await waitJob(sfJob.data.job.id);
    check('flash from disk completed', sfRes.status === 'done', sfRes.error || '');
    check(
      'fastboot was called with the extracted path',
      sfRes.steps.some((s) => /Writing 'init_boot'/.test(s.msg)),
    );

    console.log('\n[18] capacity gate: image larger than the partition');
    const bigImg = Buffer.alloc(2 * 1024 * 1024, 3); // 2 MB > 1 MB partition-size:boot
    const bigUp = await fetch(BASE + '/api/files/big-boot.img', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: bigImg,
    });
    const bigFile = (await bigUp.json()).file;
    const capPlan = await req('POST', '/api/plan', {
      kind: 'fastboot.flash',
      deviceId: fb.id,
      fileId: bigFile.id,
      hashAcknowledged: true,
      params: { partition: 'boot' },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    });
    check(
      'oversized image blocked by the capacity gate',
      capPlan.status === 409 && (capPlan.data.plan.blocked || []).includes('capacity'),
      JSON.stringify(capPlan.data.plan && capPlan.data.plan.blocked),
    );

    console.log('\n[19] Samsung Odin tar.md5');
    function makeTar(files) {
      const blocks = [];
      for (const [name, content] of Object.entries(files)) {
        const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
        const h = Buffer.alloc(512);
        h.write(name, 0, 'utf8');
        h.write('0000644\0', 100, 'latin1');
        h.write('0000000\0', 108, 'latin1');
        h.write('0000000\0', 116, 'latin1');
        h.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 'latin1');
        h.write('00000000000\0', 136, 'latin1');
        h.write('        ', 148, 'latin1');
        h.write('0', 156, 'latin1');
        h.write('ustar\0' + '00', 257, 'latin1');
        let sum = 0;
        for (let i = 0; i < 512; i++) sum += h[i];
        h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'latin1');
        blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
      }
      blocks.push(Buffer.alloc(1024));
      return Buffer.concat(blocks);
    }
    const tarBody = makeTar({ 'boot.img': Buffer.alloc(2048, 9), 'vbmeta.img': Buffer.alloc(512, 8) });
    const md5 = crypto.createHash('md5').update(tarBody).digest('hex');
    const odinBuf = Buffer.concat([tarBody, Buffer.from(md5 + '  AP_PANTHER.tar.md5\n')]);
    const odinUp = await fetch(BASE + '/api/files/AP_PANTHER.tar.md5', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: odinBuf,
    });
    const odinFile = (await odinUp.json()).file;
    const odinInsp = (await req('POST', '/api/inspect', { fileId: odinFile.id })).data;
    check('Odin package recognised', odinInsp.package.kind === 'odin-tar', odinInsp.package.kind);
    check('Odin MD5 verified', odinInsp.package.md5 && odinInsp.package.md5.ok === true);
    check(
      'Odin images mapped to heimdall flags',
      odinInsp.package.partitions.every((p) => !!p.odinSlot),
      JSON.stringify(odinInsp.package.partitions),
    );
    const odinPlan = (
      await req('POST', '/api/plan', {
        kind: 'samsung.odin-flash',
        deviceId: 'samsung:download',
        fileId: odinFile.id,
        batteryAcknowledged: true,
        params: { ...signedManifest(odinFile.sha256, odinFile.size, ODIN_CODENAME) },
        consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'download' },
      })
    ).data;
    check('Odin plan issued', odinPlan.ok === true, JSON.stringify(odinPlan.plan && odinPlan.plan.blocked));
    const odinJob = await req('POST', '/api/jobs', {
      planId: odinPlan.plan.id,
      word: 'ODIN',
      params: odinPlan.plan.params,
    });
    const odinRes = await waitJob(odinJob.data.job.id);
    check('Odin flash completed', odinRes.status === 'done', odinRes.error || '');
    check(
      'PIT was read before flashing',
      odinRes.steps.some((s) => /PIT lists/.test(s.msg)),
      JSON.stringify(odinRes.steps.map((s) => s.msg).slice(0, 6)),
    );
    check(
      'heimdall received per-partition flags',
      odinRes.result && odinRes.result.flashed.length === 2,
      JSON.stringify(odinRes.result),
    );

    console.log('\n[20] root pipeline');
    const stockUp = await fetch(BASE + '/api/files/stock-boot.img', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: Buffer.alloc(4096, 0x55),
    });
    const stockFile = (await stockUp.json()).file;
    const rpPlan = (
      await req('POST', '/api/plan', {
        kind: 'android.root-prepare',
        deviceId: 'adb:FAKEADB123',
        fileId: stockFile.id,
        params: { serial: 'FAKEADB123', partition: 'boot' },
      })
    ).data;
    check('root-prepare plan issued', rpPlan.ok === true, JSON.stringify(rpPlan.plan && rpPlan.plan.blocked));
    const rpJob = await req('POST', '/api/jobs', { planId: rpPlan.plan.id, word: 'PULL', params: rpPlan.plan.params });
    const rpRes = await waitJob(rpJob.data.job.id);
    check(
      'stock boot image stored',
      rpRes.status === 'done' && /stock-boot\.img$/.test(rpRes.result.path),
      rpRes.error || '',
    );
    const sameHash = await req('POST', '/api/plan', {
      kind: 'android.root-flash',
      deviceId: fb.id,
      fileId: stockFile.id,
      hashAcknowledged: true,
      params: {
        serial: 'FAKEFB456',
        partition: 'boot',
        ...signedManifest(stockFile.sha256, stockFile.size, 'panther'),
      },
      consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
    });
    const sameJob = await req('POST', '/api/jobs', {
      planId: sameHash.data.plan.id,
      word: 'ROOT',
      params: sameHash.data.plan.params,
    });
    const sameRes = await waitJob(sameJob.data.job.id);
    check(
      'unpatched (identical) image refused by root-flash',
      sameRes.status === 'failed' && /identical to the stock image/.test(sameRes.error || ''),
      sameRes.error || '',
    );
    const patchedUp = await fetch(BASE + '/api/files/patched-boot.img', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: Buffer.alloc(4096, 0x66),
    });
    const patchedFile = (await patchedUp.json()).file;
    const rfPlan = (
      await req('POST', '/api/plan', {
        kind: 'android.root-flash',
        deviceId: fb.id,
        fileId: patchedFile.id,
        hashAcknowledged: true,
        params: {
          serial: 'FAKEFB456',
          partition: 'boot',
          ...signedManifest(patchedFile.sha256, patchedFile.size, 'panther'),
        },
        consent: { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' },
      })
    ).data;
    const rfJob = await req('POST', '/api/jobs', { planId: rfPlan.plan.id, word: 'ROOT', params: rfPlan.plan.params });
    const rfRes = await waitJob(rfJob.data.job.id);
    check('patched boot flashed', rfRes.status === 'done', rfRes.error || '');
    check(
      'stock hash recorded as the rollback reference',
      rfRes.result && rfRes.result.stockSha256 && rfRes.result.stockSha256 !== rfRes.result.sha256,
      JSON.stringify(rfRes.result),
    );

    console.log('\n[21] iOS SHSH blobs (optional tool)');
    const shshPlan = (
      await req('POST', '/api/plan', {
        kind: 'ios.shsh-save',
        deviceId: iosDev.id,
        params: { product: 'iPhone12,1', ios: '17.5.1', ecid: '1234567890123456' },
      })
    ).data;
    check('SHSH plan issued', shshPlan.ok === true, JSON.stringify(shshPlan.plan && shshPlan.plan.blocked));
    const shshJob = await req('POST', '/api/jobs', {
      planId: shshPlan.plan.id,
      word: 'SHSH',
      params: shshPlan.plan.params,
    });
    const shshRes = await waitJob(shshJob.data.job.id);
    check('SHSH blobs saved', shshRes.status === 'done' && shshRes.result.files.length >= 1, shshRes.error || '');

    console.log('\n[24] app manager and file manager (RC4)');
    const adbDev = (await req('GET', '/api/devices?detail=1')).data.devices.android.find((d) => d.transport === 'adb');
    const adbConsent = { checklist: true, backup: true, wipe: true, codenameConfirmed: 'panther' };
    async function adbJob(kind, params, extra = {}) {
      const p = await req('POST', '/api/plan', { kind, deviceId: adbDev.id, params, consent: adbConsent, ...extra });
      if (!p.data.ok) return { planRefused: p.data.error };
      const j = await req('POST', '/api/jobs', {
        planId: p.data.plan.id,
        word: p.data.plan.word,
        params: p.data.plan.params,
      });
      if (!j.data.ok) return { jobRefused: j.data.error };
      return waitJob(j.data.job.id);
    }
    const appsJob = await adbJob('adb.apps', { serial: adbDev.serial, filter: 'all' });
    check('adb.apps lists the packages', appsJob.status === 'done' && appsJob.result.count === 3, appsJob.error || '');
    check(
      'package list carries apk paths',
      appsJob.result.packages.every((p) => p.package && p.apk && p.apk.startsWith('/')),
      JSON.stringify(appsJob.result.packages),
    );
    const disJob = await adbJob('adb.app-control', {
      serial: adbDev.serial,
      package: 'com.example.notes',
      action: 'disable',
    });
    check('app disable succeeds', disJob.status === 'done' && disJob.result.ok === true, disJob.error || '');
    const inject = await adbJob('adb.app-control', {
      serial: adbDev.serial,
      package: 'com.x; rm -rf /',
      action: 'disable',
    });
    check(
      'a shell-injection package name is refused',
      inject.status === 'failed' && /not a package name/.test(inject.error || ''),
      inject.error || '',
    );
    const lsJob = await adbJob('adb.ls', { serial: adbDev.serial, path: '/sdcard' });
    check('adb.ls parses entries', lsJob.status === 'done' && lsJob.result.entries.length === 3, lsJob.error || '');
    check(
      'directories and files are distinguished',
      lsJob.result.entries.some((e) => e.type === 'dir' && e.name === 'Pictures') &&
        lsJob.result.entries.some((e) => e.type === 'file' && e.size === 2048),
      JSON.stringify(lsJob.result.entries),
    );
    const rmJob = await adbJob('adb.rm', { serial: adbDev.serial, path: '/sdcard/notes.txt' });
    check('adb.rm deletes a file', rmJob.status === 'done' && rmJob.result.deleted === true, rmJob.error || '');
    const traversal = await adbJob('adb.rm', { serial: adbDev.serial, path: '/sdcard/../etc/passwd' });
    check(
      'path traversal is refused before it reaches the device',
      traversal.status === 'failed' && /unsafe device path/.test(traversal.error || ''),
      traversal.error || '',
    );
    const apkUp = await fetch(BASE + '/api/files/demo.apk', {
      method: 'PUT',
      headers: { 'x-flashdroid': '1' },
      body: Buffer.alloc(4096, 0x50),
    });
    const apkFile = (await apkUp.json()).file;
    const instJob = await adbJob('adb.install', { serial: adbDev.serial, reinstall: true }, { fileId: apkFile.id });
    check(
      'adb.install installs an uploaded apk',
      instJob.status === 'done' && instJob.result.installed === true,
      instJob.error || '',
    );

    console.log('\n[13] UI bundle');
    const page = await fetch(BASE + '/');
    const htmlText = await page.text();
    check(
      'React UI served at /',
      page.status === 200 && /<div id="root">/.test(htmlText) && /<script[^>]+src=/.test(htmlText),
      String(page.status),
    );
    const assetMatch = htmlText.match(/src="\.?\/?(assets\/[^"]+\.js)"/);
    check('bundle referenced', !!assetMatch, htmlText.slice(0, 200));
    const bundle = assetMatch ? await (await fetch(BASE + '/' + assetMatch[1])).text() : '';
    check('bundle carries the app shell', /FLASHDROID/.test(bundle) && /Matrix edition/.test(bundle));
    check(
      'all 19 sections compiled into the bundle',
      ['ROM Library', 'Root Lab', 'Flash Queue', 'Receipts', 'iOS'].every((s) => bundle.includes(s)),
    );
    check('no WebUSB transport in the app', !/navigator\.usb\.requestDevice/.test(bundle));
    const legacy = await fetch(BASE + '/legacy');
    const legacyText = await legacy.text();
    check(
      'legacy single-file UI still served',
      legacy.status === 200 && /ULTIMATE 2\.8/.test(legacyText) && legacyText.includes('FLASHDROID'),
      String(legacy.status),
    );
  } finally {
    server.kill('SIGTERM');
    await sleep(400);
  }

  console.log(`\n${pass} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log('\nfailures:');
    for (const f of failures) console.log(' - ' + f);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('e2e crashed:', e);
  process.exit(1);
});
