'use strict';
/* Android provider — real adb + fastboot over the host's USB stack.
   The browser never touches USB; it asks this module to run the command. */
const path = require('node:path');
const fs = require('node:fs');
const tools = require('../tools');
const store = require('../store');
const archive = require('../archive');
const payloadLib = require('../payload');
const pkgLib = require('../package');

const CACHE_MS = 2500;
let cache = { at: 0, devices: [] };

function parseAdbDevices(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || /^List of devices/.test(line)) continue;
    const parts = line.trim().split(/\s+/);
    const serial = parts[0];
    const state = parts[1] || 'unknown';
    const props = {};
    for (const p of parts.slice(2)) {
      const i = p.indexOf(':');
      if (i > 0) props[p.slice(0, i)] = p.slice(i + 1);
    }
    out.push({
      id: 'adb:' + serial,
      platform: 'android',
      transport: state === 'recovery' || state === 'sideload' ? state : 'adb',
      serial,
      state,
      model: (props.model || '').replace(/_/g, ' '),
      codename: props.device || props.product || '',
      product: props.product || '',
      usb: props.usb || '',
    });
  }
  return out;
}

function parseFastbootDevices(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || /^< waiting for/.test(t)) continue;
    const serial = t.split(/\s+/)[0];
    if (!serial) continue;
    out.push({
      id: 'fastboot:' + serial,
      platform: 'android',
      transport: 'fastboot',
      serial,
      state: 'fastboot',
      model: '',
      codename: '',
      product: '',
    });
  }
  return out;
}

/* One shell round-trip for the properties the UI and gates need. */
async function adbDetail(serial, signal) {
  const cmd =
    'getprop ro.product.device; getprop ro.product.model; getprop ro.build.version.release; ' +
    'getprop ro.boot.slot_suffix; getprop ro.boot.verifiedbootstate; getprop ro.build.version.security_patch; ' +
    'getprop ro.build.id; which su 2>/dev/null || echo -; ' +
    'dumpsys battery | grep -m1 "level:"; getprop ro.serialno';
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', cmd], { timeoutMs: 8000, signal });
  const lines = r.stdout.split(/\r?\n/).map((l) => l.trim());
  const level = (r.stdout.match(/level:\s*(\d+)/) || [])[1];
  return {
    codename: lines[0] || '',
    model: lines[1] || '',
    android: lines[2] || '',
    slot: (lines[3] || '').replace('_', '') || '',
    verifiedBoot: lines[4] || '',
    securityPatch: lines[5] || '',
    build: lines[6] || '',
    rooted: !!(lines[7] && lines[7] !== '-'),
    battery: level ? Number(level) : null,
    serialno: lines[lines.length - 1] || serial,
  };
}

async function fastbootDetail(serial, signal) {
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, 'getvar', 'all'], { timeoutMs: 12000, signal });
  const text = r.stdout + '\n' + r.stderr;
  const gv = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\(bootloader\)\s*([\w.:-]+):\s*(.*)$/) || line.match(/^([\w.:-]+):\s*(.*)$/);
    if (m) gv[m[1]] = m[2].trim();
  }
  const mv = gv['battery-voltage'];
  let battery = null;
  if (mv && /^\d+$/.test(mv)) {
    const volts = Number(mv) / 1000;
    // Rough Li-ion mapping: 3.5V ≈ 10%, 4.2V ≈ 95%. Shown as an estimate only.
    if (volts > 2 && volts < 5) battery = Math.max(1, Math.min(100, Math.round(((volts - 3.4) / (4.2 - 3.4)) * 100)));
  }
  return {
    codename: gv.product || '',
    model: gv['product-name'] || '',
    slot: (gv['current-slot'] || '').trim(),
    unlocked: gv.unlocked ? /yes|true/i.test(gv.unlocked) : undefined,
    battery,
    batteryVoltage: mv || '',
    maxDownloadSize: gv['max-download-size'] || '',
    isUserspace: gv['is-userspace'] || '',
    bootloader: gv['version-bootloader'] || '',
    getvar: gv,
  };
}

async function list({ detail = false, signal } = {}) {
  const now = Date.now();
  if (!detail && now - cache.at < CACHE_MS) return cache.devices;
  const devices = [];
  if (tools.toolInfo('adb').available) {
    const r = await tools.run(tools.require('adb'), ['devices', '-l'], { timeoutMs: 6000, signal });
    devices.push(...parseAdbDevices(r.stdout));
  }
  if (tools.toolInfo('fastboot').available) {
    const r = await tools.run(tools.require('fastboot'), ['devices'], { timeoutMs: 6000, signal });
    devices.push(...parseFastbootDevices(r.stdout));
  }
  const seen = new Set();
  const unique = devices.filter((d) => (seen.has(d.id) ? false : (seen.add(d.id), true)));
  if (detail) {
    /* Enrich every device in parallel; a device that is busy or drops off USB
       keeps its basic entry plus detailError instead of vanishing. */
    const enriched = await Promise.all(
      unique.map(async (d) => {
        try {
          const extra =
            d.transport === 'fastboot' ? await fastbootDetail(d.serial, signal) : await adbDetail(d.serial, signal);
          return { ...d, ...extra, id: d.id, transport: d.transport, platform: 'android' };
        } catch (e) {
          return { ...d, detailError: e.message };
        }
      }),
    );
    return enriched;
  }
  cache = { at: now, devices: unique };
  return unique;
}

async function detail(id, signal) {
  const all = await list({ detail: true, signal });
  const dev = all.find((d) => d.id === id);
  if (!dev) return null;
  try {
    const extra =
      dev.transport === 'fastboot' ? await fastbootDetail(dev.serial, signal) : await adbDetail(dev.serial, signal);
    return { ...dev, ...extra, id: dev.id, transport: dev.transport, platform: 'android' };
  } catch (e) {
    return { ...dev, detailError: e.message };
  }
}

/* ---------------- fastboot raw ---------------- */
async function fastbootRaw(serial, args, signal) {
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, ...args], { timeoutMs: 30000, signal });
  return { code: r.code, out: (r.stdout + '\n' + r.stderr).trim() };
}

/* ---------------- app manager / file manager (RC4) ----------------
 * Everything here runs through adb shell, which concatenates its arguments into a
 * single shell string — so every value that reaches the device is validated against
 * a strict allowlist first. No quoting games, no user-supplied shell syntax. */
const PKG_RE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_][A-Za-z0-9_-]*)+$/;
const DEVICE_PATH_RE = /^\/[A-Za-z0-9._/-]*$/;
const APP_ACTIONS = {
  disable: (pkg) => ['shell', 'pm', 'disable-user', '--user', '0', pkg],
  enable: (pkg) => ['shell', 'pm', 'enable', pkg],
  'force-stop': (pkg) => ['shell', 'am', 'force-stop', pkg],
  clear: (pkg) => ['shell', 'pm', 'clear', pkg],
  uninstall: (pkg) => ['shell', 'pm', 'uninstall', '--user', '0', pkg],
};

function assertPackage(pkg) {
  if (!PKG_RE.test(String(pkg || ''))) throw new Error(`not a package name: ${JSON.stringify(String(pkg || ''))}`);
  return pkg;
}
function assertDevicePath(p) {
  if (!DEVICE_PATH_RE.test(String(p || '')) || String(p).includes('..'))
    throw new Error(`unsafe device path: ${JSON.stringify(String(p || ''))}`);
  return String(p);
}

async function runAdbApps(job, ctx) {
  const { serial, filter = 'all' } = job.params;
  const args = ['-s', serial, 'shell', 'pm', 'list', 'packages', '-f'];
  if (filter === 'third-party') args.push('-3');
  else if (filter === 'system') args.push('-s');
  const r = await tools.run(tools.require('adb'), args, {
    timeoutMs: 60000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
  });
  const packages = [];
  for (const line of String(r.stdout || '').split(/\r?\n/)) {
    const m = line.match(/^package:(.+)=([A-Za-z0-9_.]+)\s*$/);
    if (m) packages.push({ package: m[2], apk: m[1] });
  }
  packages.sort((a, b) => a.package.localeCompare(b.package));
  ctx.log('OKAY', `${packages.length} package(s) listed (${filter})`);
  ctx.progress(100, 'listed');
  return { filter, count: packages.length, packages };
}

async function runAdbAppControl(job, ctx) {
  const { serial, package: pkg, action } = job.params;
  assertPackage(pkg);
  const build = APP_ACTIONS[action];
  if (!build) throw new Error(`unknown app action: ${JSON.stringify(String(action || ''))}`);
  const r = await tools.run(tools.require('adb'), ['-s', serial, ...build(pkg)], {
    timeoutMs: 30000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
  });
  const out = (r.stdout + r.stderr).trim();
  const ok = /Success|Package .* (disabled|enabled|cleared|installed)|stopped/i.test(out) && r.code === 0;
  ctx.log(ok ? 'OKAY' : 'WARN', `${action} ${pkg}: ${out || 'no output'}`);
  ctx.progress(100, action);
  return { package: pkg, action, ok, out };
}

async function runAdbInstall(job, ctx, file) {
  const { serial, reinstall = true } = job.params;
  if (!file || !file.path) throw new Error('APK missing on the server — upload it first');
  const args = ['-s', serial, 'install'];
  if (reinstall) args.push('-r');
  args.push(file.path);
  const r = await tools.run(tools.require('adb'), args, {
    timeoutMs: 10 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})%/);
      if (m) ctx.progress(Number(m[1]), 'installing');
    },
  });
  const out = (r.stdout + r.stderr).trim();
  if (r.code !== 0 || !/Success/i.test(out)) throw new Error(`adb install failed: ${out.slice(0, 200)}`);
  ctx.progress(100, 'installed');
  return { file: file.name, installed: true, out };
}

async function runAdbLs(job, ctx) {
  const { serial, path: dir = '/sdcard' } = job.params;
  assertDevicePath(dir);
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', 'ls', '-la', dir], {
    timeoutMs: 30000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
  });
  if (r.code !== 0) throw new Error(`ls failed: ${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
  const entries = [];
  for (const line of String(r.stdout || '').split(/\r?\n/)) {
    /* drwxrwx--x 2 root sdcard_rw 4096 2025-11-05 10:00 Pictures */
    const m = line.match(/^([dl-])\S{9}\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+(.+)$/);
    if (!m) continue;
    const name = m[3].trim();
    if (!name || name === '.' || name === '..') continue;
    entries.push({ name, type: m[1] === 'd' ? 'dir' : 'file', size: Number(m[2]) });
  }
  ctx.log('OKAY', `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} in ${dir}`);
  ctx.progress(100, 'listed');
  return { path: dir, entries };
}

async function runAdbRm(job, ctx) {
  const { serial, path: target } = job.params;
  assertDevicePath(target);
  if (target === '/' || target.split('/').filter(Boolean).length < 2)
    throw new Error('refusing to delete a top-level path');
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', 'rm', '-rf', target], {
    timeoutMs: 60000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
  });
  if (r.code !== 0) throw new Error(`rm failed: ${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
  ctx.log('OKAY', `deleted ${target}`);
  ctx.progress(100, 'deleted');
  return { path: target, deleted: true };
}

/* ---------------- runners ---------------- */
function progressFromFastboot(ctx) {
  return (level, line) => {
    /* fastboot prints its progress on stderr; only real failures are errors */
    const lvl = /FAILED|error:|cannot|not allowed/i.test(line) ? 'ERR' : 'OUT';
    ctx.log(lvl, line);
    if (/^Sending\s+'/i.test(line)) ctx.progress(8, 'sending image');
    else if (/^Writing\s+'/i.test(line)) ctx.progress(62, 'writing partition');
    else if (/^Finished\./i.test(line)) ctx.progress(96, 'finalising');
    else if (/FAILED|error:/i.test(line)) ctx.progress(100, 'failed');
  };
}

async function runFastbootFlash(job, ctx, file) {
  const { serial, partition, slot } = job.params;
  /* An extracted payload image can be flashed straight from disk. */
  let imagePath = file ? file.path : null;
  if (!imagePath && job.params.serverFile) {
    const p = path.resolve(job.params.serverFile);
    if (!p.startsWith(store.DATA + path.sep) || !fs.existsSync(p))
      throw new Error('server-side image path is outside the data directory or missing');
    imagePath = p;
    file = { path: p, name: path.basename(p), size: fs.statSync(p).size, sha256: await store.hashFile(p) };
  }
  if (!imagePath) throw new Error('image file missing on the server — upload it again');
  if (!partition) throw new Error('partition is required');
  const args = ['flash'];
  if (slot) args.push('--slot', slot);
  args.push(partition, imagePath);
  ctx.progress(3, 'starting');
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, ...args], {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onLine: progressFromFastboot(ctx),
    onSpawn: (child) => ctx.register(child),
  });
  if (r.code !== 0) throw new Error(`fastboot flash failed (exit ${r.code}${r.killedFor ? ', ' + r.killedFor : ''})`);
  return { partition, file: file.name, sha256: file.sha256, ms: r.ms };
}

async function runFastbootUpdate(job, ctx, file) {
  const { serial } = job.params;
  if (!file) throw new Error('package file missing on the server');
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, 'update', file.path], {
    timeoutMs: 90 * 60 * 1000,
    signal: ctx.signal,
    onLine: progressFromFastboot(ctx),
    onSpawn: (child) => ctx.register(child),
  });
  if (r.code !== 0) throw new Error(`fastboot update failed (exit ${r.code})`);
  return { file: file.name, sha256: file.sha256, ms: r.ms };
}

async function runFastbootBoot(job, ctx, file) {
  const { serial } = job.params;
  if (!file) throw new Error('image file missing on the server');
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, 'boot', file.path], {
    timeoutMs: 20 * 60 * 1000,
    signal: ctx.signal,
    onLine: progressFromFastboot(ctx),
    onSpawn: (child) => ctx.register(child),
  });
  if (r.code !== 0) throw new Error(`fastboot boot failed (exit ${r.code}) — nothing was written to flash`);
  return { booted: file.name, sha256: file.sha256, ms: r.ms };
}

async function runFastbootSimple(job, ctx) {
  const { serial, args } = job.params;
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, ...args], {
    timeoutMs: 30 * 60 * 1000,
    signal: ctx.signal,
    onLine: progressFromFastboot(ctx),
    onSpawn: (child) => ctx.register(child),
  });
  if (r.code !== 0) throw new Error(`fastboot ${args.join(' ')} failed (exit ${r.code})`);
  return { args, ms: r.ms };
}

async function runAdbSideload(job, ctx, file) {
  const { serial } = job.params;
  if (!file) throw new Error('package file missing on the server');
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'sideload', file.path], {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (child) => ctx.register(child),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})%/);
      if (m) ctx.progress(Number(m[1]), 'sideloading');
      if (/Total xfer/i.test(line)) ctx.progress(99, 'install complete');
    },
  });
  if (r.code !== 0) throw new Error(`adb sideload failed (exit ${r.code})`);
  return { file: file.name, sha256: file.sha256, ms: r.ms };
}

async function runAdbDebloat(job, ctx) {
  const { serial, packages = [] } = job.params;
  const results = [];
  let i = 0;
  for (const pkg of packages) {
    if (ctx.signal.aborted) throw new Error('cancelled');
    const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', 'pm', 'uninstall', '--user', '0', pkg], {
      timeoutMs: 20000,
      signal: ctx.signal,
      onSpawn: (c) => ctx.register(c),
    });
    const out = (r.stdout + r.stderr).trim();
    const ok = /Success/i.test(out);
    results.push({ package: pkg, ok, out });
    ctx.log(ok ? 'OKAY' : 'WARN', `${pkg}: ${out || 'no output'}`);
    ctx.progress((++i / packages.length) * 100, 'debloating');
  }
  return { removed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
}

async function runAdbRestorePackages(job, ctx) {
  const { serial, packages = [] } = job.params;
  const results = [];
  let i = 0;
  for (const pkg of packages) {
    if (ctx.signal.aborted) throw new Error('cancelled');
    const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', 'pm', 'install-existing', pkg], {
      timeoutMs: 20000,
      signal: ctx.signal,
      onSpawn: (c) => ctx.register(c),
    });
    const out = (r.stdout + r.stderr).trim();
    const ok = /installed for user|Success/i.test(out);
    results.push({ package: pkg, ok, out });
    ctx.log(ok ? 'OKAY' : 'WARN', `${pkg}: ${out || 'no output'}`);
    ctx.progress((++i / packages.length) * 100, 'restoring packages');
  }
  return { restored: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
}

async function runAdbBackup(job, ctx) {
  const { serial, targets = [] } = job.params;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(store.DATA, 'backups', String(serial).replace(/[^\w-]/g, '_'), stamp);
  fs.mkdirSync(dir, { recursive: true });
  const pulled = [];
  let i = 0;
  for (const remote of targets) {
    if (ctx.signal.aborted) throw new Error('cancelled');
    const r = await tools.run(tools.require('adb'), ['-s', serial, 'pull', remote, dir], {
      timeoutMs: 30 * 60 * 1000,
      signal: ctx.signal,
      onSpawn: (c) => ctx.register(c),
      onLine: (lvl, line) => ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line),
    });
    pulled.push({ remote, ok: r.code === 0, dir });
    ctx.progress((++i / targets.length) * 100, 'pulling ' + remote);
  }
  return { dir, pulled };
}

async function runAdbPush(job, ctx, file) {
  const { serial, remote = '/sdcard/Download/' } = job.params;
  if (!file) throw new Error('file missing on the server');
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'push', file.path, remote], {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})%/);
      if (m) ctx.progress(Number(m[1]), 'pushing');
    },
  });
  if (r.code !== 0) throw new Error(`adb push failed (exit ${r.code})`);
  return { file: file.name, remote, ms: r.ms };
}

async function runAdbPull(job, ctx) {
  const { serial, remote, dest } = job.params;
  const dir = dest || path.join(store.DATA, 'backups', String(serial).replace(/[^\w-]/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'pull', remote, dir], {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (lvl, line) => ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line),
  });
  if (r.code !== 0) throw new Error(`adb pull failed (exit ${r.code})`);
  return { remote, dir, ms: r.ms };
}

async function runAdbReboot(job, ctx) {
  const { serial, mode } = job.params;
  const args = ['-s', serial, 'reboot'];
  if (mode) args.push(mode);
  const r = await tools.run(tools.require('adb'), args, { timeoutMs: 20000, signal: ctx.signal });
  if (r.code !== 0) throw new Error(`adb reboot failed (exit ${r.code}) ${r.stderr.trim()}`);
  return { mode: mode || 'system' };
}

async function adbShell(serial, cmd, signal) {
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', cmd], { timeoutMs: 30000, signal });
  return { code: r.code, out: (r.stdout + (r.stderr ? '\n' + r.stderr : '')).trim() };
}

/* ---------------- package pipelines (2.7) ---------------- */
function partitionOrder(names) {
  /* bootloader-critical first, then the rest: a half-written chain of trust is
     worse than an untouched device. */
  const first = [
    'bootloader',
    'xbl',
    'abl',
    'tz',
    'hyp',
    'keymaster',
    'devcfg',
    'aop',
    'qupfw',
    'uefisecapp',
    'modem',
    'vbmeta',
    'vbmeta_system',
    'dtbo',
    'boot',
    'init_boot',
    'vendor_boot',
    'recovery',
  ];
  return [...names].sort((a, b) => {
    const ia = first.indexOf(a);
    const ib = first.indexOf(b);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}

async function runPayloadExtract(job, ctx, file) {
  if (!file) throw new Error('no package uploaded');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(store.DATA, 'extracted', path.basename(file.name, path.extname(file.name)) + '-' + stamp);
  let source = file.path;
  /* Accept a zip that contains payload.bin as well as a bare payload.bin. */
  const head = Buffer.alloc(4);
  const fd = fs.openSync(file.path, 'r');
  fs.readSync(fd, head, 0, 4, 0);
  fs.closeSync(fd);
  if (head.toString('latin1', 0, 2) === 'PK') {
    const entry = archive.readZipEntriesFromFile(file.path).find((e) => /(^|\/)payload\.bin$/.test(e.name));
    if (!entry)
      throw new Error(
        'this zip has no payload.bin — it may be a fastboot package; flash it with "fastboot update" instead',
      );
    source = path.join(outDir, 'payload.bin');
    fs.mkdirSync(outDir, { recursive: true });
    await archive.extractZipEntryToFile(file.path, entry.name, source);
    ctx.log('INFO', `payload.bin extracted from ${file.name} (${(fs.statSync(source).size / 1048576).toFixed(1)} MB)`);
  }
  const only = (job.params.partitions || []).length ? job.params.partitions : null;
  const res = await payloadLib.extractPayload(source, {
    outDir,
    only,
    onProgress: ctx.progress,
    log: (l, m) => ctx.log(l, m),
    signal: ctx.signal,
  });
  ctx.log('OKAY', `${res.extracted.length} partition image(s) written to ${outDir}`);
  return { outDir, ...res };
}

async function fastbootFlashFile(serial, partition, filePath, ctx) {
  const r = await tools.run(tools.require('fastboot'), ['-s', serial, 'flash', partition, filePath], {
    timeoutMs: 60 * 60 * 1000,
    signal: ctx.signal,
    onLine: progressFromFastboot(ctx),
    onSpawn: (c) => ctx.register(c),
  });
  return { ok: r.code === 0, out: (r.stdout + r.stderr).trim().slice(-1500), ms: r.ms };
}

async function runOtaFlash(job, ctx, file) {
  if (!file) throw new Error('no package uploaded');
  const serial = job.params.serial;
  if (!serial) throw new Error('no device serial');
  const pkg = await pkgLib.inspectFile(file.path, { name: file.name });
  ctx.log('INFO', `package: ${pkg.kind} · ${(pkg.partitions || []).length} image(s)`);

  if (pkg.kind === 'fastboot-package') {
    ctx.progress(5, 'fastboot update');
    const r = await tools.run(tools.require('fastboot'), ['-s', serial, 'update', file.path], {
      timeoutMs: 90 * 60 * 1000,
      signal: ctx.signal,
      onLine: progressFromFastboot(ctx),
      onSpawn: (c) => ctx.register(c),
    });
    if (r.code !== 0) throw new Error('fastboot update failed (exit ' + r.code + ')');
    return { kind: pkg.kind, ms: r.ms };
  }
  if (pkg.kind !== 'ota-payload')
    throw new Error(
      `package type "${pkg.kind}" cannot be flashed as an OTA — use a full OTA zip or a fastboot package`,
    );

  const outDir = path.join(
    store.DATA,
    'extracted',
    path.basename(file.name, path.extname(file.name)) + '-' + Date.now(),
  );
  ctx.progress(2, 'extracting payload');
  const extracted = await payloadLib.extractPayload(pkg.payloadPath, {
    outDir,
    onProgress: (p, ph) => ctx.progress(2 + p * 0.5, ph),
    log: (l, m) => ctx.log(l, m),
    signal: ctx.signal,
  });
  const wanted = (job.params.partitions || []).length ? job.params.partitions : extracted.extracted.map((e) => e.name);
  const ordered = partitionOrder(wanted);
  const flashed = [];
  for (let i = 0; i < ordered.length; i++) {
    const name = ordered[i];
    const img = extracted.extracted.find((e) => e.name === name);
    if (!img) {
      ctx.log('WARN', `${name}: not in the payload — skipped`);
      continue;
    }
    ctx.progress(52 + Math.round(((i + 1) / ordered.length) * 46), 'flashing ' + name);
    const res = await fastbootFlashFile(serial, name, img.path, ctx);
    if (!res.ok)
      throw new Error(`flashing ${name} failed: ${res.out.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ')}`);
    flashed.push({ partition: name, size: img.size, sha256: img.sha256 });
  }
  if (job.params.reboot !== false) {
    ctx.progress(99, 'rebooting');
    await tools.run(tools.require('fastboot'), ['-s', serial, 'reboot'], { timeoutMs: 30000, signal: ctx.signal });
  }
  return { kind: pkg.kind, outDir, flashed };
}

/* ---------------- root pipeline ---------------- */
async function adbHasRoot(serial, ctx) {
  const r = await tools.run(tools.require('adb'), ['-s', serial, 'shell', 'su -c id'], {
    timeoutMs: 15000,
    signal: ctx.signal,
  });
  return r.code === 0 && /uid=0/.test(r.stdout);
}

async function runRootPrepare(job, ctx, file) {
  const serial = job.params.serial;
  const part = job.params.partition || 'boot';
  const dir = path.join(store.DATA, 'backups', String(serial).replace(/[^\w-]/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `stock-${part}.img`);

  /* Path A: the operator uploaded the stock image (factory package / OTA extract).
     This is the normal first-time flow — no root needed to obtain it. */
  if (file) {
    fs.copyFileSync(file.path, dest);
    const sha256 = await store.hashFile(dest);
    fs.writeFileSync(
      path.join(dir, 'stock.json'),
      JSON.stringify(
        {
          partition: part,
          sha256,
          at: new Date().toISOString(),
          codename: (job.device && job.device.codename) || '',
          source: 'uploaded: ' + file.name,
        },
        null,
        2,
      ),
    );
    ctx.progress(100, 'stored');
    ctx.log('OKAY', `stock ${part} stored from ${file.name} · sha256 ${sha256.slice(0, 16)}…`);
    ctx.log('INFO', 'patch it in the Magisk app (Install → Select and Patch a File), then Root → Flash patched image.');
    return { partition: part, path: dest, sha256, source: 'upload' };
  }

  /* Path B: dump it from the device, which needs root already. */
  const rooted = await adbHasRoot(serial, ctx);
  if (!rooted) {
    throw new Error(
      `cannot read /dev/block/by-name/${part} without root. Extract ${part}.img from the factory package or OTA payload for this exact build and upload it as the stock image — never patch a boot image you cannot restore.`,
    );
  }
  ctx.log('INFO', 'root available — dumping the partition through adb shell su');
  const dump = await tools.run(
    tools.require('adb'),
    ['-s', serial, 'shell', `su -c 'dd if=/dev/block/by-name/${part} of=/sdcard/ff-stock-${part}.img'`],
    {
      timeoutMs: 5 * 60 * 1000,
      signal: ctx.signal,
      onSpawn: (c) => ctx.register(c),
      onLine: (l, m) => ctx.log(l === 'err' ? 'OUT' : 'OUT', m),
    },
  );
  if (dump.code !== 0) throw new Error('dd failed: ' + (dump.stderr || dump.stdout).trim().slice(0, 300));
  const pull = await tools.run(tools.require('adb'), ['-s', serial, 'pull', `/sdcard/ff-stock-${part}.img`, dest], {
    timeoutMs: 10 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (c) => ctx.register(c),
    onLine: (l, m) => ctx.log('OUT', m),
  });
  if (pull.code !== 0) throw new Error('adb pull failed: ' + pull.stderr.trim().slice(0, 300));
  const sha256 = await store.hashFile(dest);
  fs.writeFileSync(
    path.join(dir, 'stock.json'),
    JSON.stringify(
      {
        partition: part,
        sha256,
        at: new Date().toISOString(),
        codename: (job.device && job.device.codename) || '',
        source: 'on-device dump',
      },
      null,
      2,
    ),
  );
  ctx.log('OKAY', `stock ${part} saved: ${dest} · sha256 ${sha256.slice(0, 16)}…`);
  ctx.log(
    'INFO',
    'copy it to the phone and patch it in the Magisk app (Install → Select and Patch a File), then flash the patched image with Root → Flash patched image.',
  );
  return { partition: part, path: dest, sha256 };
}

/* A phone reports different serials in adb and fastboot/download mode on several
   vendors, so the rollback copy is found by serial first, then by codename. */
function readStock(serial, part, codename) {
  const root = path.join(store.DATA, 'backups');
  if (!fs.existsSync(root)) return null;
  const want = String(serial || '').replace(/[^\w-]/g, '_');
  const dirs = fs.readdirSync(root).sort((a, b) => (a === want ? -1 : b === want ? 1 : 0));
  for (const d of dirs) {
    const meta = path.join(root, d, 'stock.json');
    if (!fs.existsSync(meta)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
      if (j.partition !== part) continue;
      if (d === want || (codename && j.codename && j.codename === codename)) {
        return { ...j, path: path.join(root, d, `stock-${part}.img`) };
      }
    } catch {
      /* skip unreadable */
    }
  }
  return null;
}

async function runRootFlash(job, ctx, file) {
  if (!file) throw new Error('patched boot image missing on the server');
  const serial = job.params.serial;
  const part = job.params.partition || 'boot';
  const stock = readStock(serial, part, job.device && job.device.codename);
  const patchedSha = await store.hashFile(file.path);
  if (stock && stock.sha256 === patchedSha) {
    throw new Error(
      'this file is identical to the stock image you pulled — nothing was patched. Patch it in the Magisk app first.',
    );
  }
  ctx.log(
    'INFO',
    stock
      ? `stock ${part} reference: ${stock.sha256.slice(0, 16)}… · patched: ${patchedSha.slice(0, 16)}…`
      : 'no stock reference recorded for this device — flashing the patched image without a rollback copy',
  );
  const res = await fastbootFlashFile(serial, part, file.path, ctx);
  if (!res.ok)
    throw new Error(`flashing patched ${part} failed: ${res.out.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ')}`);
  ctx.progress(85, 'rebooting to verify root');
  await tools.run(tools.require('fastboot'), ['-s', serial, 'reboot'], { timeoutMs: 30000, signal: ctx.signal });
  /* Best-effort verification: the device needs to boot and re-authorise ADB. */
  let rootVerified = false;
  try {
    await tools.run(tools.require('adb'), ['-s', serial, 'wait-for-device'], { timeoutMs: 120000, signal: ctx.signal });
    await new Promise((r) => setTimeout(r, 5000));
    rootVerified = await adbHasRoot(serial, ctx);
    ctx.log(
      rootVerified ? 'OKAY' : 'WARN',
      rootVerified
        ? 'root verified: su -c id returned uid=0'
        : 'device rebooted but su did not answer — open the Magisk app once, then re-check Root status',
    );
  } catch (e) {
    ctx.log('WARN', 'root verification skipped: ' + e.message);
  }
  return { partition: part, sha256: patchedSha, stockSha256: stock ? stock.sha256 : null, rootVerified };
}

async function runUnroot(job, ctx, file) {
  const serial = job.params.serial;
  const part = job.params.partition || 'boot';
  let stockPath = file ? file.path : null;
  const stock = readStock(serial, part, job.device && job.device.codename);
  if (!stockPath && stock) stockPath = stock.path;
  if (!stockPath || !fs.existsSync(stockPath)) {
    throw new Error(
      `no stock ${part} image for this device. Pull it first (Root → Prepare), or upload the stock image.`,
    );
  }
  const res = await fastbootFlashFile(serial, part, stockPath, ctx);
  if (!res.ok)
    throw new Error(`restoring stock ${part} failed: ${res.out.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ')}`);
  ctx.progress(95, 'rebooting');
  await tools.run(tools.require('fastboot'), ['-s', serial, 'reboot'], { timeoutMs: 30000, signal: ctx.signal });
  return { partition: part, restoredFrom: stockPath };
}

module.exports = {
  list,
  detail,
  fastbootRaw,
  adbShell,
  runners: {
    'fastboot.flash': runFastbootFlash,
    'fastboot.update': runFastbootUpdate,
    'fastboot.boot': runFastbootBoot,
    'fastboot.erase': runFastbootSimple,
    'fastboot.format': runFastbootSimple,
    'fastboot.unlock': runFastbootSimple,
    'fastboot.lock': runFastbootSimple,
    'fastboot.set-active': runFastbootSimple,
    'fastboot.reboot': runFastbootSimple,
    'adb.sideload': runAdbSideload,
    'adb.apps': runAdbApps,
    'adb.app-control': runAdbAppControl,
    'adb.install': runAdbInstall,
    'adb.ls': runAdbLs,
    'adb.rm': runAdbRm,
    'adb.debloat': runAdbDebloat,
    'adb.restore-package': runAdbRestorePackages,
    'adb.backup': runAdbBackup,
    'adb.push': runAdbPush,
    'adb.pull': runAdbPull,
    'adb.reboot': runAdbReboot,
    'android.payload-extract': runPayloadExtract,
    'android.ota-flash': runOtaFlash,
    'android.root-prepare': runRootPrepare,
    'android.root-flash': runRootFlash,
    'android.unroot': runUnroot,
  },
};
