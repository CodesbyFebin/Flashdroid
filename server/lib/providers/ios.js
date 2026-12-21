'use strict';
/* iOS provider — libimobiledevice + idevicerestore + irecovery.
   Honest scope: iOS "flashing" means restoring an Apple-signed IPSW in
   Recovery/DFU mode. There is no unsigned firmware path and no way to do this
   from a browser — the restore runs on this host over USB. */
const path = require('node:path');
const fs = require('node:fs');
const tools = require('../tools');
const store = require('../store');

let cache = { at: 0, devices: [] };
const CACHE_MS = 2000;

async function infoFor(udid, signal) {
  const get = async (domain, key) => {
    const args = ['-u', udid];
    if (domain) args.push('-q', domain);
    if (key) args.push('-k', key);
    const r = await tools.run(tools.require('ideviceinfo'), args, { timeoutMs: 8000, signal });
    return r.code === 0 ? r.stdout.trim() : '';
  };
  const [productType, version, name, serial, battery, model] = await Promise.all([
    get('', 'ProductType'),
    get('', 'ProductVersion'),
    get('', 'DeviceName'),
    get('', 'SerialNumber'),
    get('com.apple.mobile.battery', 'BatteryCurrentCapacity'),
    get('', 'HardwareModel'),
  ]);
  return { productType, ios: version, name, serial, model, battery: battery ? Number(battery) : null };
}

async function recoveryInfo(signal) {
  if (!tools.toolInfo('irecovery').available) return null;
  const r = await tools.run(tools.require('irecovery'), ['-q'], { timeoutMs: 6000, signal });
  const text = r.stdout + '\n' + r.stderr;
  if (!/MODE:/i.test(text)) return null;
  const pick = (k) => (text.match(new RegExp('^' + k + ':\\s*(.+)$', 'mi')) || [])[1] || '';
  return {
    mode: pick('MODE'),
    product: pick('PRODUCT'),
    model: pick('MODEL'),
    ecid: pick('ECID'),
    cpid: pick('CPID'),
    bdid: pick('BDID'),
  };
}

async function list({ detail = false, signal } = {}) {
  if (!detail && Date.now() - cache.at < CACHE_MS) return cache.devices;
  const devices = [];
  if (tools.toolInfo('idevice_id').available) {
    const r = await tools.run(tools.require('idevice_id'), ['-l'], { timeoutMs: 6000, signal });
    for (const udid of r.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)) {
      const base = {
        id: 'ios:' + udid,
        platform: 'ios',
        transport: 'normal',
        udid,
        state: 'normal',
        codename: '',
        model: '',
        battery: null,
      };
      if (detail) {
        try {
          Object.assign(base, await infoFor(udid, signal));
        } catch (e) {
          base.detailError = e.message;
        }
      }
      devices.push(base);
    }
  }
  const rec = await recoveryInfo(signal);
  if (rec) {
    const mode = /dfu/i.test(rec.mode) ? 'dfu' : 'recovery';
    devices.push({
      id: 'ios:' + (rec.ecid || 'recovery'),
      platform: 'ios',
      transport: mode,
      state: mode,
      udid: '',
      ecid: rec.ecid,
      codename: rec.product || '',
      model: rec.model || rec.product || '',
      cpid: rec.cpid,
      bdid: rec.bdid,
      battery: null,
    });
  }
  cache = { at: Date.now(), devices };
  return devices;
}

async function detail(id, signal) {
  const all = await list({ detail: true, signal });
  return all.find((d) => d.id === id) || null;
}

/* ---------------- runners ---------------- */
async function runRestore(job, ctx, file) {
  const { udid, latest } = job.params;
  const args = [];
  if (udid) args.push('-u', udid);
  if (latest || !file) args.push('-l');
  else args.push(file.path);

  ctx.log('SYS', 'idevicerestore ' + args.join(' '));
  ctx.log(
    'INFO',
    'The device must be in Recovery or DFU mode. Apple TSS must still be signing the target build — otherwise the restore is refused by Apple, not by this tool.',
  );
  const r = await tools.run(tools.require('idevicerestore'), args, {
    timeoutMs: 2 * 60 * 60 * 1000,
    signal: ctx.signal,
    onSpawn: (child) => ctx.register(child),
    onLine: (lvl, line) => {
      ctx.log(lvl === 'err' ? 'ERR' : 'OUT', line);
      const m = line.match(/(\d{1,3})\s*%/);
      if (m) ctx.progress(Number(m[1]), 'restoring');
      if (/Restore completed|DONE/i.test(line)) ctx.progress(99, 'restore complete');
      if (/not signed|TSS|SHSH/i.test(line)) ctx.log('WARN', 'signing response from Apple: ' + line);
    },
  });
  if (r.code !== 0)
    throw new Error(
      `idevicerestore failed (exit ${r.code}) — see the log; the usual causes are an unsigned build, a device not in recovery/DFU, or a USB/permissions problem`,
    );
  return { restored: true, ipsw: file ? file.name : 'latest signed', sha256: file ? file.sha256 : null, ms: r.ms };
}

async function runEnterRecovery(job, ctx) {
  const { udid } = job.params;
  const r = await tools.run(tools.require('ideviceenterrecovery'), ['-u', udid], {
    timeoutMs: 20000,
    signal: ctx.signal,
  });
  if (r.code !== 0) throw new Error(`ideviceenterrecovery failed: ${r.stderr.trim() || 'exit ' + r.code}`);
  ctx.log('OKAY', 'device rebooting into recovery mode');
  return { mode: 'recovery' };
}

async function runExitRecovery(job, ctx) {
  const r = await tools.run(tools.require('irecovery'), ['-n'], { timeoutMs: 20000, signal: ctx.signal });
  if (r.code !== 0) throw new Error(`irecovery -n failed: ${r.stderr.trim() || 'exit ' + r.code}`);
  return { mode: 'normal' };
}

async function runDiagnostics(job, ctx) {
  const { udid, action = 'restart' } = job.params;
  const r = await tools.run(tools.require('idevicediagnostics'), ['-u', udid, action], {
    timeoutMs: 30000,
    signal: ctx.signal,
  });
  if (r.code !== 0) throw new Error(`idevicediagnostics ${action} failed: ${r.stderr.trim() || 'exit ' + r.code}`);
  return { action };
}

async function runPair(job, ctx) {
  const { udid } = job.params;
  const r = await tools.run(tools.require('idevicepair'), ['-u', udid, 'pair'], {
    timeoutMs: 30000,
    signal: ctx.signal,
  });
  const out = (r.stdout + r.stderr).trim();
  if (r.code !== 0 || /ERROR/i.test(out)) throw new Error(`pairing failed: ${out} — unlock the device and tap "Trust"`);
  ctx.log('OKAY', out);
  return { paired: true };
}

async function runShshSave(job, ctx) {
  const { product, ios, ecid } = job.params;
  if (!product || !ios || !ecid)
    throw new Error(
      'product (e.g. iPhone10,3), iOS version and ECID are required — connect the device in recovery/DFU so irecovery can report them',
    );
  if (!tools.toolInfo('tsschecker').available) {
    throw new Error(
      'tsschecker is not installed — build it from https://github.com/tihmstar/tsschecker (or brew install tsschecker)',
    );
  }
  const dir = path.join(store.DATA, 'blobs', String(product).replace(/[^\w-]/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  const r = await tools.run(
    tools.require('tsschecker'),
    ['-d', String(product), '-i', String(ios), '-e', String(ecid), '-s', '-o', dir],
    {
      timeoutMs: 10 * 60 * 1000,
      signal: ctx.signal,
      onSpawn: (c) => ctx.register(c),
      onLine: (lvl, line) => {
        ctx.log(lvl === 'err' ? 'OUT' : 'OUT', line);
        if (/saved|Saving/i.test(line)) ctx.progress(80, 'saving blobs');
      },
    },
  );
  if (r.code !== 0)
    throw new Error(
      'tsschecker failed: ' +
        (r.stderr || r.stdout).trim().slice(0, 400) +
        ' — Apple may have stopped signing that build',
    );
  const files = fs.readdirSync(dir);
  ctx.log('OKAY', `${files.length} blob file(s) in ${dir}`);
  return { dir, files };
}

async function runActivate(job, ctx) {
  const { udid } = job.params;
  const r = await tools.run(tools.require('ideviceactivation'), ['-u', udid, 'activate'], {
    timeoutMs: 60000,
    signal: ctx.signal,
  });
  if (r.code !== 0) throw new Error(`activation failed: ${r.stderr.trim() || 'exit ' + r.code}`);
  return { activated: true };
}

module.exports = {
  list,
  detail,
  runners: {
    'ios.restore': runRestore,
    'ios.enter-recovery': runEnterRecovery,
    'ios.exit-recovery': runExitRecovery,
    'ios.diagnostics': runDiagnostics,
    'ios.pair': runPair,
    'ios.activate': runActivate,
    'ios.shsh-save': runShshSave,
  },
};
