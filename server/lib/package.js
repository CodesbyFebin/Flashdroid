'use strict';
/* Package inspection: decide what an uploaded file actually is before anything
   touches a device. This is what the "package" gate reads, so a wrong-device or
   downgrade OTA is refused on facts parsed from the file, not on its name. */
const fs = require('node:fs');
const path = require('node:path');
const archive = require('./archive');
const payload = require('./payload');

const MAX_INSPECT = 2 * 1024 * 1024 * 1024; // read-in-memory cap for inspection

function parseOtaMetadata(text) {
  const kv = {};
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0) kv[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return {
    type: kv['ota-type'] || '',
    preDevice: kv['pre-device'] || '',
    postBuild: kv['post-build'] || '',
    preBuild: kv['pre-build'] || '',
    postTimestamp: kv['post-timestamp'] || '',
    downgrade: (kv['ota-downgrade'] || kv['downgrade'] || '').toLowerCase() || 'no',
    streaming: kv['ota-streaming-property-files'] || '',
    raw: kv,
  };
}

function partitionFromName(name) {
  const base = path.basename(name).replace(/\.(img|lz4|gz|xz|bin)(\.\w+)?$/i, '');
  const known = [
    'boot',
    'init_boot',
    'vendor_boot',
    'recovery',
    'dtbo',
    'vbmeta',
    'vbmeta_system',
    'super',
    'system',
    'vendor',
    'product',
    'odm',
    'system_ext',
    'userdata',
    'cache',
    'metadata',
    'modem',
    'persist',
    'xbl',
    'abl',
    'tz',
    'hyp',
    'keymaster',
    'devcfg',
    'dsp',
    'aop',
    'featenabler',
    'qupfw',
    'uefisecapp',
    'logfs',
    'mdm1m9kefs1',
  ];
  const hit = known.find(
    (k) => base === k || base.startsWith(k + '_') || base.startsWith(k + '-') || base.startsWith(k + '.'),
  );
  return hit || base;
}

/* Inner image name → heimdall partition flag (Samsung AP tars). */
const AP_MAP = [
  [/^boot\.img/i, 'BOOT'],
  [/^recovery\.img/i, 'RECOVERY'],
  [/^vbmeta(_system)?\.img/i, 'VBMETA'],
  [/^super\.img/i, 'SUPER'],
  [/^system\.img/i, 'SYSTEM'],
  [/^vendor\.img/i, 'VENDOR'],
  [/^product\.img/i, 'PRODUCT'],
  [/^odm\.img/i, 'ODM'],
  [/^dtbo\.img/i, 'DTBO'],
  [/^modem\.bin/i, 'MODEM'],
  [/^cache\.img/i, 'CACHE'],
  [/^userdata\.img/i, 'USERDATA'],
  [/^bootloader\.bin/i, 'BOOTLOADER'],
  [/^sboot\.bin/i, 'BOOTLOADER'],
  [/^abl\.elf/i, 'ABL'],
  [/^tz\.mbn/i, 'TZ'],
  [/^xbl\.elf/i, 'XBL'],
  [/^hyp\.mbn/i, 'HYP'],
  [/^keymaster\.mbn/i, 'KEYMASTER'],
];
function apPartitionFor(name) {
  const base = path.basename(name);
  const hit = AP_MAP.find(([re]) => re.test(base));
  return hit ? hit[1] : null;
}

/* Odin tar.md5: which heimdall flag each entry maps to. */
const ODIN_MAP = [
  [/^bootloader/i, 'BOOTLOADER'],
  [/^modem/i, 'MODEM'],
  [/^(home_)?csc/i, 'CSC'],
  [/^userdata/i, 'USERDATA'],
  [/^ap/i, 'AP'],
  [/^bl/i, 'BOOTLOADER'],
  [/^cp/i, 'MODEM'],
];
function odinSlot(fileName) {
  const hit = ODIN_MAP.find(([re]) => re.test(path.basename(fileName)));
  return hit ? hit[1] : null;
}

async function inspectFile(filePath, { name = path.basename(filePath) } = {}) {
  const st = fs.statSync(filePath);
  const lower = name.toLowerCase();
  const out = { name, path: filePath, size: st.size, kind: 'unknown', notes: [], warnings: [], partitions: [] };
  if (st.size > MAX_INSPECT) {
    out.notes.push(`file is ${(st.size / 1e9).toFixed(2)} GB — inspection reads headers only`);
  }

  /* Odin tar.md5 first: it is a tar with a digest line appended. */
  if (lower.endsWith('.tar.md5') || lower.endsWith('.tar') || lower.endsWith('.md5')) {
    const md5 = await archive.verifyTarMd5FromFile(filePath);
    out.kind = 'odin-tar';
    out.md5 = md5;
    if (md5.ok) out.notes.push(`MD5 verified (${md5.expected})`);
    else out.warnings.push('MD5 ' + (md5.reason || 'mismatch — package is corrupt or was modified'));
    try {
      const entries = archive.readTarFromFile(filePath, md5.bodyEnd || st.size);
      out.partitions = entries
        .filter((e) => /\.(img|lz4|bin|elf)$/i.test(e.name))
        .map((e) => ({
          name: e.name,
          partition: partitionFromName(e.name),
          odinSlot: odinSlot(e.name) || apPartitionFor(e.name),
          size: e.size,
        }));
      if (!out.partitions.length) out.warnings.push('no flashable images found inside the tar');
      const slots = [...new Set(out.partitions.map((p) => p.odinSlot).filter(Boolean))];
      out.odinSlots = slots;
      if (out.partitions.some((p) => /^home_csc/i.test(path.basename(p.name))))
        out.notes.push('HOME_CSC detected — keeps user data');
      if (out.partitions.some((p) => /^csc/i.test(path.basename(p.name)) && !/home_csc/i.test(path.basename(p.name))))
        out.warnings.push('CSC (not HOME_CSC) wipes user data — expected for a clean install');
    } catch (e) {
      out.warnings.push('tar parse failed: ' + e.message);
    }
    return out;
  }

  /* ZIP: OTA payload, factory image or fastboot package. */
  if (lower.endsWith('.zip') || lower.endsWith('.apk')) {
    let entries = [];
    try {
      entries = archive.readZipEntriesFromFile(filePath);
    } catch (e) {
      out.kind = 'unknown-zip';
      out.warnings.push('ZIP central directory unreadable: ' + e.message);
      return out;
    }
    const names = entries.map((e) => e.name);
    out.entries = names.slice(0, 60);
    const metaEntry = names.find((n) => /META-INF\/com\/android\/metadata$/.test(n));
    if (metaEntry) {
      try {
        out.ota = parseOtaMetadata(archive.extractZipEntryFromFile(filePath, metaEntry).toString('utf8'));
        out.notes.push(
          `OTA metadata: pre-device=${out.ota.preDevice || '?'} · post-build=${out.ota.postBuild || '?'} · downgrade=${out.ota.downgrade}`,
        );
        if (out.ota.downgrade === 'yes') out.warnings.push('OTA is flagged ota-downgrade=yes — anti-rollback risk');
      } catch (e) {
        out.warnings.push('OTA metadata unreadable: ' + e.message);
      }
    }
    const payloadEntry = names.find((n) => /(^|\/)payload\.bin$/.test(n));
    if (payloadEntry) {
      out.kind = 'ota-payload';
      const tmp = path.join(path.dirname(filePath), path.basename(filePath) + '.payload.bin');
      try {
        await archive.extractZipEntryToFile(filePath, payloadEntry, tmp);
        const p = payload.parsePayload(tmp);
        out.payloadPath = tmp;
        out.blockSize = p.blockSize;
        out.partitions = p.partitions.map((x) => ({
          name: x.name,
          partition: x.name,
          size: x.size,
          operations: x.ops.length,
        }));
        const delta = p.partitions.flatMap((x) => x.ops).filter((o) => ![0, 1, 6, 7, 8].includes(o.type));
        if (delta.length)
          out.warnings.push(
            `payload contains ${delta.length} delta operation(s) — this is an incremental OTA; a full OTA package is required`,
          );
        out.notes.push(
          `payload: ${p.partitions.length} partitions · block size ${p.blockSize} · minor version ${p.minorVersion}`,
        );
      } catch (e) {
        out.warnings.push('payload.bin present but unreadable: ' + e.message);
      }
      return out;
    }
    const imgs = names.filter((n) => /\.img$/i.test(n));
    if (imgs.length && names.some((n) => /android-info\.txt$/.test(n))) {
      out.kind = 'fastboot-package';
      out.notes.push(`fastboot package (android-info.txt + ${imgs.length} images) — flashable with fastboot update`);
      out.partitions = imgs.map((n) => ({ name: n, partition: partitionFromName(n) }));
      try {
        const info = archive
          .extractZipEntryFromFile(
            filePath,
            names.find((n) => /android-info\.txt$/.test(n)),
          )
          .toString('utf8');
        out.androidInfo = info.slice(0, 2000);
        const board = (info.match(/^board=(.+)$/m) || [])[1];
        if (board) out.board = board.trim();
      } catch {
        /* optional */
      }
      return out;
    }
    if (imgs.length) {
      out.kind = 'image-zip';
      out.partitions = imgs.map((n) => ({ name: n, partition: partitionFromName(n) }));
      out.notes.push(`${imgs.length} image(s) inside; no android-info.txt, so flash partitions individually`);
      return out;
    }
    out.kind = 'unknown-zip';
    return out;
  }

  /* Raw image (possibly sparse). */
  const fd = fs.openSync(filePath, 'r');
  const head = Buffer.alloc(4096);
  const read = fs.readSync(fd, head, 0, 4096, 0);
  fs.closeSync(fd);
  const h = head.subarray(0, read);
  if (h.length >= 4 && h.readUInt32LE(0) === archive.SPARSE_MAGIC) {
    const info = archive.sparseInfo(h.length >= 28 ? h : Buffer.concat([h, Buffer.alloc(28 - h.length)]));
    out.kind = 'sparse-image';
    out.partition = partitionFromName(name);
    out.sparse = info
      ? {
          blockSize: info.blockSize,
          totalBlocks: info.totalBlocks,
          chunks: info.totalChunks,
          outputSize: info.outputSize,
        }
      : null;
    out.notes.push(`Android sparse image · expands to ${info ? (info.outputSize / 1024 / 1024).toFixed(1) : '?'} MB`);
    out.partitions = [{ name, partition: out.partition, size: info ? info.outputSize : st.size }];
    return out;
  }
  if (h.toString('latin1', 0, 4) === 'CrAU') {
    out.kind = 'payload';
    const p = payload.parsePayload(filePath);
    out.partitions = p.partitions.map((x) => ({
      name: x.name,
      partition: x.name,
      size: x.size,
      operations: x.ops.length,
    }));
    out.notes.push(`bare payload.bin · ${p.partitions.length} partitions`);
    return out;
  }
  if (h.length > 8 && h.toString('latin1', 0, 8) === 'ANDROID!') {
    out.kind = 'boot-image';
    out.partition = partitionFromName(name);
    out.notes.push('Android boot image');
    out.partitions = [{ name, partition: out.partition, size: st.size }];
    return out;
  }
  if (h.length > 2 && h[0] === 0x1f && h[1] === 0x8b) {
    out.kind = 'gzip';
    out.partitions = [{ name, partition: partitionFromName(name), size: st.size }];
    return out;
  }
  out.kind = 'raw-image';
  out.partition = partitionFromName(name);
  out.partitions = [{ name, partition: out.partition, size: st.size }];
  out.notes.push('raw binary — treated as a partition image for ' + out.partition);
  return out;
}

module.exports = { inspectFile, parseOtaMetadata, partitionFromName, odinSlot, apPartitionFor };
