'use strict';
/* Samsung Download-mode (heimdall) and Qualcomm EDL providers.
   Both are real wrappers around the host binaries. EDL stays disabled unless
   the operator sets FLASHDROID_ALLOW_EDL=1: a wrong loader in EDL can hard-brick
   a phone, so it must be an explicit decision, not a button that is one tap away. */
const path = require('node:path');
const fs = require('node:fs');
const tools = require('../tools');
const store = require('../store');
const archive = require('../archive');
const pkgLib = require('../package');

/* ---------------- Samsung / heimdall ---------------- */
async function listSamsung(signal) {
  if (!tools.toolInfo('heimdall').available) return [];
  const r = await tools.run(tools.require('heimdall'), ['detect'], { timeoutMs: 8000, signal });
  const text = (r.stdout + '\n' + r.stderr).trim();
  if (!/detected/i.test(text)) return [];
  const serial = (text.match(/serial[^0-9a-fA-F]*([0-9a-fA-F]{8,})/) || [])[1] || 'download';
  return [
    {
      id: 'samsung:' + serial,
      platform: 'samsung',
      transport: 'download',
      serial,
      state: 'download',
      model: '',
      codename: '',
      battery: null,
    },
  ];
}

/* The image → partition mapping lives in lib/package.js so inspection and
   flashing always agree. */
const apPartitionFor = pkgLib.apPartitionFor;

async function readPit(ctx) {
  const r = await tools.run(tools.require('heimdall'), ['print-pit', '--no-reboot'], {
    timeoutMs: 60000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (l, m) => ctx.log('OUT', m),
  });
  if (r.code !== 0)
    throw new Error('could not read the PIT — is the phone in Download mode? ' + (r.stderr || '').trim().slice(0, 200));
  const names = [...(r.stdout + r.stderr).matchAll(/Partition Name:\s*(\S+)/g)].map((m) => m[1].toUpperCase());
  return names;
}

async function runOdinFlash(job, ctx, file) {
  if (!file) throw new Error('no Odin package uploaded');
  const pkg = await pkgLib.inspectFile(file.path, { name: file.name });
  if (pkg.kind !== 'odin-tar') throw new Error('this is not a tar.md5 package');
  if (!pkg.md5 || !pkg.md5.ok)
    throw new Error('package digest failed: ' + ((pkg.md5 && (pkg.md5.reason || 'MD5 mismatch')) || 'unknown'));

  const entries = archive.readTarFromFile(file.path, pkg.md5.bodyEnd);
  const outDir = path.join(store.DATA, 'odin', Date.now().toString(36));
  fs.mkdirSync(outDir, { recursive: true });

  /* Unpack every image, decompress .lz4 when the host has lz4. */
  const unpacked = [];
  for (const e of entries) {
    if (!/\.(img|lz4|bin|elf)$/i.test(e.name)) continue;
    const fd = fs.openSync(file.path, 'r');
    const data = Buffer.alloc(e.size);
    fs.readSync(fd, data, 0, e.size, e.offset);
    fs.closeSync(fd);
    let outName = path.basename(e.name);
    let outData = data;
    if (/\.lz4$/i.test(outName)) {
      outName = outName.replace(/\.lz4$/i, '');
      if (!tools.toolInfo('lz4').available)
        throw new Error(
          'this package uses LZ4-compressed images — install lz4 (sudo apt install lz4 / brew install lz4) and retry',
        );
      /* stream through lz4 instead of buffering the image twice */
      const child = require('node:child_process').spawn(tools.require('lz4'), ['-dc'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      ctx.register(child);
      const chunks = [];
      child.stdout.on('data', (c) => chunks.push(c));
      child.stdin.end(data);
      await new Promise((res, rej) => {
        child.on('close', (code) => (code === 0 ? res() : rej(new Error('lz4 failed on ' + e.name))));
        child.on('error', rej);
      });
      outData = Buffer.concat(chunks);
    }
    const dest = path.join(outDir, outName);
    fs.writeFileSync(dest, outData);
    const flag = /^(bl|ap|cp|(home_)?csc|userdata)/i.test(outName) ? pkgLib.odinSlot(outName) : apPartitionFor(outName);
    unpacked.push({ entry: e.name, file: dest, partition: flag, size: outData.length });
    ctx.log(
      'INFO',
      `${e.name} → ${outName} (${(outData.length / 1048576).toFixed(1)} MB) · heimdall flag ${flag || 'unmapped'}`,
    );
  }
  if (!unpacked.length) throw new Error('no flashable images inside the package');

  const unmapped = unpacked.filter((u) => !u.partition);
  if (unmapped.length)
    throw new Error(
      'cannot map these images to a partition: ' +
        unmapped.map((u) => u.entry).join(', ') +
        ' — name the partitions explicitly (params.partitions) or check the package',
    );

  /* The PIT decides what the device actually has. */
  ctx.progress(10, 'reading PIT');
  const pit = await readPit(ctx);
  const missing = unpacked.filter((u) => !pit.includes(u.partition));
  if (missing.length)
    throw new Error(
      'the device PIT has no partition for: ' +
        missing.map((m) => m.partition).join(', ') +
        ' — this package is for a different model',
    );
  ctx.log('OKAY', `PIT lists ${pit.length} partitions; all ${unpacked.length} package images match`);

  /* One heimdall session writes everything — that is how Odin does it too. */
  const args = ['flash', '--no-reboot'];
  const seen = new Set();
  for (const u of unpacked) {
    if (seen.has(u.partition)) {
      ctx.log('WARN', `duplicate image for ${u.partition} — using the first`);
      continue;
    }
    seen.add(u.partition);
    args.push('--' + u.partition, u.file);
  }
  ctx.log('SYS', 'heimdall ' + args.map((a) => (a.startsWith('--') ? a : path.basename(a))).join(' '));
  const r = await tools.run(tools.require('heimdall'), args, {
    timeoutMs: 90 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'OUT' : 'OUT', line);
      const m = line.match(/(\d{1,3})\s*%/);
      if (m) ctx.progress(15 + Number(m[1]) * 0.8, 'flashing');
      if (/SW REV|binary.*revision|FAILED/i.test(line)) ctx.log('WARN', 'bootloader refused something: ' + line);
    },
  });
  if (r.code !== 0)
    throw new Error(
      'heimdall flash failed (exit ' +
        r.code +
        ') — see the log; a SW REV refusal means the package bootloader is older than the device allows',
    );
  return {
    flashed: unpacked.map((u) => ({ partition: u.partition, size: u.size })),
    pitPartitions: pit.length,
    ms: r.ms,
  };
}

async function runSamsungFlash(job, ctx) {
  const { partitions = [] } = job.params;
  if (!partitions.length) throw new Error('no partitions supplied');
  const args = ['flash', '--no-reboot'];
  for (const p of partitions) {
    if (!p.name || !p.fileId) throw new Error('each partition needs {name, fileId}');
    const f = require('../store').fileById(p.fileId);
    if (!f) throw new Error(`file ${p.fileId} not found on the server`);
    args.push('--' + String(p.name).toUpperCase(), f.path);
  }
  ctx.log('SYS', 'heimdall ' + args.join(' '));
  const r = await tools.run(tools.require('heimdall'), args, {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})\s*%/);
      if (m) ctx.progress(Number(m[1]), 'flashing');
    },
  });
  if (r.code !== 0) throw new Error(`heimdall flash failed (exit ${r.code})`);
  return { partitions: partitions.map((p) => p.name) };
}

async function runPrintPit(job, ctx) {
  const r = await tools.run(tools.require('heimdall'), ['print-pit', '--no-reboot'], {
    timeoutMs: 30000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line),
  });
  if (r.code !== 0) throw new Error(`heimdall print-pit failed (exit ${r.code})`);
  return { pit: r.stdout.slice(0, 200000) };
}

/* ---------------- Qualcomm / EDL ---------------- */
function edlEnabled() {
  return String(process.env.FLASHDROID_ALLOW_EDL || '') === '1';
}

async function listEdl(signal) {
  if (!edlEnabled() || !tools.toolInfo('edl').available) return [];
  const r = await tools.run(tools.require('edl'), ['printgpt'], { timeoutMs: 15000, signal });
  const text = (r.stdout + '\n' + r.stderr).trim();
  if (!/Sahara|Firehose|Qualcomm/i.test(text)) return [];
  return [
    {
      id: 'qualcomm:9008',
      platform: 'qualcomm',
      transport: 'edl',
      port: '9008',
      state: 'edl',
      model: 'Qualcomm 9008',
      codename: '',
      battery: null,
    },
  ];
}

async function runEdlFlash(job, ctx) {
  if (!edlEnabled()) throw new Error('EDL is disabled on this host — set FLASHDROID_ALLOW_EDL=1 to enable it');
  const { loaderId, rawprogramId, patchId } = job.params;
  const store = require('../store');
  const loader = loaderId ? store.fileById(loaderId) : null;
  const rawprogram = rawprogramId ? store.fileById(rawprogramId) : null;
  if (!loader || !rawprogram) throw new Error('loader and rawprogram XML are both required for EDL');
  const args = ['--loader=' + loader.path, 'qfil', rawprogram.path];
  if (patchId) {
    const patch = store.fileById(patchId);
    if (patch) args.push(patch.path);
  }
  ctx.log('SYS', 'edl ' + args.join(' '));
  const r = await tools.run(tools.require('edl'), args, {
    timeoutMs: 90 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})\s*%/);
      if (m) ctx.progress(Number(m[1]), 'writing');
    },
  });
  if (r.code !== 0) throw new Error(`edl qfil failed (exit ${r.code})`);
  return { loader: loader.name, rawprogram: rawprogram.name };
}

async function runEdlReset(job, ctx) {
  if (!edlEnabled()) throw new Error('EDL is disabled on this host — set FLASHDROID_ALLOW_EDL=1 to enable it');
  const r = await tools.run(tools.require('edl'), ['reset'], { timeoutMs: 60000, signal: ctx.signal });
  if (r.code !== 0) throw new Error(`edl reset failed (exit ${r.code})`);
  return { reset: true };
}

module.exports = {
  listSamsung,
  listEdl,
  edlEnabled,
  runners: {
    'samsung.flash': runSamsungFlash,
    'samsung.odin-flash': runOdinFlash,
    'samsung.print-pit': runPrintPit,
    'qualcomm.flash': runEdlFlash,
    'qualcomm.reset': runEdlReset,
  },
};
