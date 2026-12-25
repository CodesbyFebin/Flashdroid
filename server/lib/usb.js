'use strict';
/* OS-level USB inventory.
 *
 * This is *observation only*. It answers "is there a cable / a phone plugged in",
 * including phones that have not authorised ADB yet, because it reads the operating
 * system's device tree instead of the flashing tools. It never authorises a device,
 * never claims one is flashable, and never starts a job — those still need the six
 * gates, the plan token and the typed word.
 *
 * Backends:
 *   darwin  system_profiler SPUSBDataType -json   (what the macOS package uses)
 *   linux   lsusb, falling back to /sys/bus/usb/devices
 *   win32   PowerShell Get-PnpDevice -Class USB
 *   fixture FLASHDROID_USB_FIXTURE=<file>          (tests, and demos without hardware)
 */
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const VENDORS = {
  '18d1': 'Google',
  '04e8': 'Samsung',
  2717: 'Xiaomi',
  '2a70': 'OnePlus',
  '05c6': 'Qualcomm',
  '22b8': 'Motorola',
  '0fce': 'Sony',
  1004: 'LG',
  '0bb4': 'HTC',
  '12d1': 'Huawei',
  '22d9': 'OPPO',
  '2d95': 'Realme',
  '0b05': 'ASUS',
  '05ac': 'Apple',
  '1d6b': 'Linux Foundation',
};

/* Interface product IDs, per vendor. A phone in bootloader or EDL mode shows up here
   and cannot be reached by adb — which is exactly the case this inventory exists for. */
const ADB_PIDS = new Set(['4ee7']); // Google adb interface
const BOOTLOADER_PIDS = new Set([
  '4ee0', // Google fastboot
  '4ee2', // Google fastbootd
  '685d', // Samsung download mode
  '685e',
  '9001', // Xiaomi fastboot
  'ff48', // OnePlus fastboot
]);
const EDL_PIDS = new Set(['9008', '901d']); // Qualcomm EDL 9008

const hex = (v) => {
  const match = String(v || '')
    .trim()
    .match(/^(?:0x)?([0-9a-f]{1,4})(?:\s|$)/i);
  return match ? match[1].toLowerCase().padStart(4, '0') : '0000';
};

function classify(vendorId, productId, name = '') {
  const vid = hex(vendorId);
  const pid = hex(productId);
  const label = String(name).toLowerCase();
  if (/root hub|usb hub|hub$/.test(label) && !/phone|android/.test(label)) return 'hub';
  if (vid === '05ac') return 'apple';
  if (EDL_PIDS.has(pid) && (vid === '05c6' || vid === '18d1')) return 'edl';
  if (BOOTLOADER_PIDS.has(pid)) return 'android-bootloader';
  if (ADB_PIDS.has(pid)) return 'android';
  if (VENDORS[vid] && !['1d6b', '05ac'].includes(vid)) return 'android';
  if (/android|pixel|oneplus|xiaomi|redmi|samsung|galaxy|motorola|sony|huawei|oppo|realme/.test(label))
    return 'android';
  return 'other';
}

function normalise(raw) {
  const vendorId = hex(raw.vendorId);
  const productId = hex(raw.productId);
  const serial = raw.serial ? String(raw.serial).trim() : '';
  const kind = classify(vendorId, productId, raw.name);
  return {
    id: ['usb', raw.bus || '?', vendorId, productId, serial || raw.address || raw.name || '?'].join(':'),
    kind,
    vendorId,
    productId,
    vendor: raw.vendor || VENDORS[vendorId] || '',
    name: String(raw.name || '').trim() || VENDORS[vendorId] || 'USB device',
    serial,
    bus: raw.bus || '',
    address: raw.address || '',
    speed: raw.speed || '',
    source: raw.source || 'os',
    /* What the operator may infer from this row — deliberately narrow. */
    phoneLikely: kind === 'android' || kind === 'android-bootloader' || kind === 'apple' || kind === 'edl',
  };
}

/* ---------------- macOS: system_profiler ---------------- */
function flattenProfiler(node, out = []) {
  for (const item of node || []) {
    const name = item._name || item.name || '';
    const raw = {
      name,
      vendorId: item.vendor_id || '',
      productId: item.product_id || '',
      serial: item.serial_num || '',
      vendor: item.manufacturer || '',
      bus: item.location_id || item.bus_power || '',
      address: item.location_id || '',
      speed: item.device_speed || '',
      source: 'system_profiler',
    };
    if (raw.vendorId || /android|phone|pixel|iphone|ipad|samsung/i.test(name)) out.push(raw);
    if (item._items) flattenProfiler(item._items, out);
  }
  return out;
}

function parseDarwin(json) {
  const root = typeof json === 'string' ? JSON.parse(json) : json;
  if (!root || !Array.isArray(root.SPUSBDataType)) throw new Error('invalid USB profiler inventory');
  const list = root.SPUSBDataType;
  return flattenProfiler(list).map(normalise);
}

/* ---------------- Linux: lsusb ---------------- */
function parseLsusb(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^Bus\s+(\d+)\s+Device\s+(\d+):\s+ID\s+([0-9a-f]{4}):([0-9a-f]{4})\s*(.*)$/i);
    if (!m) continue;
    out.push(
      normalise({
        bus: m[1],
        address: m[2],
        vendorId: m[3],
        productId: m[4],
        name: m[5].trim(),
        source: 'lsusb',
      }),
    );
  }
  return out;
}

/* ---------------- Windows: PowerShell JSON ---------------- */
function parseWindows(json) {
  const root = typeof json === 'string' ? JSON.parse(json) : json;
  const rows = Array.isArray(root) ? root : [root];
  const out = [];
  for (const row of rows) {
    const instance = String(row.InstanceId || row.instanceId || '');
    const m = instance.match(/VID_([0-9A-F]{4})&PID_([0-9A-F]{4})/i);
    if (!m) continue;
    out.push(
      normalise({
        vendorId: m[1],
        productId: m[2],
        name: row.FriendlyName || row.friendlyName || instance,
        serial: (instance.match(/\\([0-9A-Z]{8,})$/i) || [])[1] || '',
        bus: instance.split('\\')[1] || '',
        source: 'pnp',
      }),
    );
  }
  return out;
}

function run(cmd, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

async function inventory() {
  const fixture = process.env.FLASHDROID_USB_FIXTURE;
  if (fixture) {
    try {
      const raw = fs.readFileSync(path.resolve(fixture), 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed.SPUSBDataType) return { entries: parseDarwin(parsed), source: 'fixture:system_profiler' };
      if (Array.isArray(parsed))
        return { entries: parsed.map((r) => normalise({ ...r, source: 'fixture' })), source: 'fixture' };
      return { entries: [], source: 'fixture:empty' };
    } catch (e) {
      return { entries: [], source: 'fixture:error', error: e.message };
    }
  }

  if (process.platform === 'darwin') {
    const out = await run('/usr/sbin/system_profiler', ['SPUSBDataType', '-json', '-detailLevel', 'mini'], 6000);
    if (!out) return { entries: [], source: 'system_profiler', error: 'system_profiler returned nothing' };
    try {
      return { entries: parseDarwin(out), source: 'system_profiler' };
    } catch (e) {
      return { entries: [], source: 'system_profiler', error: e.message };
    }
  }

  if (process.platform === 'linux') {
    const out = await run('lsusb', [], 4000);
    if (out) return { entries: parseLsusb(out), source: 'lsusb' };
    /* no lsusb: read sysfs directly, which needs no packages */
    try {
      const base = '/sys/bus/usb/devices';
      const entries = [];
      for (const d of fs.readdirSync(base)) {
        const dir = path.join(base, d);
        const read = (f) => {
          try {
            return fs.readFileSync(path.join(dir, f), 'utf8').trim();
          } catch {
            return '';
          }
        };
        const vid = read('idVendor');
        if (!vid) continue;
        entries.push(
          normalise({
            bus: read('busnum'),
            address: read('devnum'),
            vendorId: vid,
            productId: read('idProduct'),
            name: read('product') || read('manufacturer'),
            serial: read('serial'),
            vendor: read('manufacturer'),
            speed: read('speed'),
            source: 'sysfs',
          }),
        );
      }
      return { entries, source: 'sysfs' };
    } catch (e) {
      return { entries: [], source: 'none', error: e.message };
    }
  }

  if (process.platform === 'win32') {
    const out = await run(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        'Get-PnpDevice -PresentOnly -Class USB | Select-Object FriendlyName,InstanceId,Status | ConvertTo-Json -Compress',
      ],
      8000,
    );
    if (!out) return { entries: [], source: 'pnp', error: 'Get-PnpDevice returned nothing' };
    try {
      return { entries: parseWindows(out), source: 'pnp' };
    } catch (e) {
      return { entries: [], source: 'pnp', error: e.message };
    }
  }

  return { entries: [], source: 'unsupported' };
}

/* ---------------- diffing ---------------- */
/* Only two things are worth an event: something appeared, or something left.
   A changed serial is a disconnect plus a connect, which is what physically happened. */
function diff(previous, current) {
  const before = new Map((previous || []).map((e) => [e.id, e]));
  const after = new Map((current || []).map((e) => [e.id, e]));
  const events = [];
  for (const [id, entry] of after) if (!before.has(id)) events.push({ type: 'connected', entry });
  for (const [id, entry] of before) if (!after.has(id)) events.push({ type: 'disconnected', entry });
  return events;
}

module.exports = { inventory, diff, parseDarwin, parseLsusb, parseWindows, classify, normalise, VENDORS };
