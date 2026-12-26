'use strict';
/* Server-side safety engine.
   The browser is a view. Every gate below is re-evaluated here from data the
   server itself collected (device state read from the phone, hashes computed on
   disk), so a tampered or scripted client cannot talk its way past a gate.
   A destructive job is only accepted with a live plan token + the typed word. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const store = require('./store');

const MIN_BATTERY = 30;

/* ---------------- operations catalogue ---------------- */
/* transport: which device state the operation requires
   word:      the exact string the operator must type
   gates:     which of the four gates are enforced
   destr:     causes data loss / irreversible change (extra consent) */
/* Operations that write firmware to the device. Every one of them now needs a
   vendor-signed manifest that verifies against a locally pinned public key. */
const FIRMWARE_WRITE_OPS = [
  'fastboot.flash',
  'fastboot.update',
  'adb.sideload',
  'android.ota-flash',
  'android.root-flash',
  'android.unroot',
  'samsung.flash',
  'samsung.odin-flash',
  'qualcomm.flash',
  'ios.restore',
];

const OPS = {
  'fastboot.flash': {
    label: 'Flash partition image',
    platform: 'android',
    transport: 'fastboot',
    word: 'FLASH',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'capacity', 'trust'],
  },
  'fastboot.update': {
    label: 'Flash full fastboot package (update.zip)',
    platform: 'android',
    transport: 'fastboot',
    word: 'FLASH',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'package', 'capacity', 'trust'],
  },
  'fastboot.boot': {
    label: 'Boot image once (not flashed)',
    platform: 'android',
    transport: 'fastboot',
    word: 'BOOT',
    destr: false,
    gates: ['identity', 'signatures'],
  },
  'fastboot.erase': {
    label: 'Erase partition',
    platform: 'android',
    transport: 'fastboot',
    word: 'ERASE',
    destr: true,
    gates: ['identity', 'compatibility', 'consent'],
  },
  'fastboot.format': {
    label: 'Format partition (filesystem)',
    platform: 'android',
    transport: 'fastboot',
    word: 'FORMAT',
    destr: true,
    gates: ['identity', 'compatibility', 'consent'],
  },
  'fastboot.unlock': {
    label: 'Unlock bootloader',
    platform: 'android',
    transport: 'fastboot',
    word: 'UNLOCK',
    destr: true,
    gates: ['identity', 'compatibility', 'consent'],
  },
  'fastboot.lock': {
    label: 'Re-lock bootloader',
    platform: 'android',
    transport: 'fastboot',
    word: 'LOCK',
    destr: true,
    gates: ['identity', 'compatibility', 'consent'],
  },
  'fastboot.set-active': {
    label: 'Switch active slot',
    platform: 'android',
    transport: 'fastboot',
    word: 'SLOT',
    destr: false,
    gates: ['identity'],
  },
  'fastboot.reboot': {
    label: 'Reboot device (bootloader/recovery/fastbootd/system)',
    platform: 'android',
    transport: 'fastboot',
    word: '',
    destr: false,
    gates: [],
  },
  'adb.sideload': {
    label: 'ADB sideload OTA package',
    platform: 'android',
    transport: 'recovery',
    word: 'SIDELOAD',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'trust'],
  },
  'adb.apps': {
    label: 'List installed apps',
    platform: 'android',
    transport: 'adb',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'adb.app-control': {
    label: 'Disable, enable, clear, force-stop or uninstall an app',
    platform: 'android',
    transport: 'adb',
    word: 'APP',
    destr: false,
    gates: ['identity', 'consent'],
  },
  'adb.install': {
    label: 'Install an APK',
    platform: 'android',
    transport: 'adb',
    word: 'INSTALL',
    destr: false,
    gates: ['identity', 'consent'],
  },
  'adb.ls': {
    label: 'List a directory on the device',
    platform: 'android',
    transport: 'adb',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'adb.rm': {
    label: 'Delete a file on the device',
    platform: 'android',
    transport: 'adb',
    word: 'DELETE',
    destr: true,
    gates: ['identity', 'consent'],
  },
  'adb.debloat': {
    label: 'Debloat (pm uninstall --user 0)',
    platform: 'android',
    transport: 'adb',
    word: 'DEBLOAT',
    destr: false,
    gates: ['identity', 'consent'],
  },
  'adb.restore-package': {
    label: 'Restore debloated package (pm install-existing)',
    platform: 'android',
    transport: 'adb',
    word: 'RESTORE',
    destr: false,
    gates: ['identity'],
  },
  'adb.backup': {
    label: 'Pull backup set to this machine',
    platform: 'android',
    transport: 'adb',
    word: 'BACKUP',
    destr: false,
    gates: ['identity'],
  },
  'adb.push': {
    label: 'Push file to device',
    platform: 'android',
    transport: 'adb',
    word: 'PUSH',
    destr: false,
    gates: ['identity'],
  },
  'adb.pull': {
    label: 'Pull file from device',
    platform: 'android',
    transport: 'adb',
    word: 'PULL',
    destr: false,
    gates: ['identity'],
  },
  'adb.reboot': {
    label: 'Reboot device (system/bootloader/recovery/edl)',
    platform: 'android',
    transport: 'adb',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'ios.restore': {
    label: 'Restore / reinstall iOS firmware (idevicerestore)',
    platform: 'ios',
    transport: 'ios',
    word: 'RESTORE',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'trust'],
  },
  'ios.enter-recovery': {
    label: 'Reboot iOS device into recovery mode',
    platform: 'ios',
    transport: 'ios',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'ios.exit-recovery': {
    label: 'Exit recovery/DFU mode (normal boot)',
    platform: 'ios',
    transport: 'recovery',
    word: 'EXIT',
    destr: false,
    gates: ['identity'],
  },
  'ios.diagnostics': {
    label: 'iOS restart / shutdown',
    platform: 'ios',
    transport: 'ios',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'ios.pair': {
    label: 'Pair / trust iOS device',
    platform: 'ios',
    transport: 'ios',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'ios.activate': {
    label: 'Activate iOS device after restore',
    platform: 'ios',
    transport: 'ios',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'samsung.flash': {
    label: 'Samsung Download-mode flash (heimdall)',
    platform: 'samsung',
    transport: 'download',
    word: 'ODIN',
    destr: true,
    gates: ['identity', 'compatibility', 'consent', 'trust'],
  },
  'samsung.print-pit': {
    label: 'Read Samsung PIT (partition table)',
    platform: 'samsung',
    transport: 'download',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'qualcomm.flash': {
    label: 'Qualcomm EDL flash (rawprogram/patch XML)',
    platform: 'qualcomm',
    transport: 'edl',
    word: 'EDL',
    destr: true,
    gates: ['identity', 'compatibility', 'consent', 'trust'],
  },
  'qualcomm.reset': {
    label: 'Qualcomm EDL reset to normal boot',
    platform: 'qualcomm',
    transport: 'edl',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'sim.demo': {
    label: 'Simulated flash (dry run, no hardware)',
    platform: 'android',
    transport: 'sim',
    word: 'SIM',
    destr: false,
    gates: ['identity'],
  },

  /* --- package pipelines (2.7) --- */
  'android.payload-extract': {
    label: 'Extract OTA payload partitions to disk',
    platform: 'android',
    transport: 'any',
    word: '',
    destr: false,
    gates: ['package'],
  },
  'android.ota-flash': {
    label: 'Flash an OTA / factory package (payload or fastboot package)',
    platform: 'android',
    transport: 'fastboot',
    word: 'FLASH',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'package', 'capacity', 'trust'],
  },
  'android.root-prepare': {
    label: 'Pull the stock boot image for patching',
    platform: 'android',
    transport: 'adb',
    word: '',
    destr: false,
    gates: ['identity'],
  },
  'android.root-flash': {
    label: 'Flash a patched boot image (root)',
    platform: 'android',
    transport: 'fastboot',
    word: 'ROOT',
    destr: true,
    gates: ['identity', 'compatibility', 'signatures', 'consent', 'capacity', 'trust'],
  },
  'android.unroot': {
    label: 'Restore the stock boot image (unroot)',
    platform: 'android',
    transport: 'fastboot',
    word: 'UNROOT',
    destr: true,
    gates: ['identity', 'compatibility', 'consent', 'trust'],
  },
  'samsung.odin-flash': {
    label: 'Flash an Odin tar.md5 package (heimdall)',
    platform: 'samsung',
    transport: 'download',
    word: 'ODIN',
    destr: true,
    gates: ['identity', 'compatibility', 'package', 'consent', 'trust'],
  },
  'ios.shsh-save': {
    label: 'Save SHSH2 blobs (bootrom-exploit devices only)',
    platform: 'ios',
    transport: 'ios',
    word: 'SHSH',
    destr: false,
    gates: ['identity'],
  },
};

/* Partitions that must never be erased/flashed by this tool. */
const PROTECTED_PARTITIONS = [
  'persist',
  'modem',
  'modemst1',
  'modemst2',
  'fsg',
  'fsc',
  'ssd',
  'keystore',
  'frp',
  'sec',
  'efs',
  'nvram',
  'nvdata',
  'nvcfg',
  'protect1',
  'protect2',
  'spersist',
];

/* ---------------- plan registry ---------------- */
const plans = new Map();
const PLAN_TTL_MS = 10 * 60 * 1000;

function prunePlans() {
  const now = Date.now();
  for (const [id, p] of plans) if (p.expiresAt < now) plans.delete(id);
}

function digest(params) {
  return store.sha256Hex(store.canonical(params || {}));
}

/* ---------------- gate evaluation ---------------- */
function gateIdentity(device) {
  if (!device)
    return {
      id: 'identity',
      label: '1 · Device identity',
      pass: false,
      detail: 'No device selected.',
      fix: 'Connect a device on the Dashboard (ADB, fastboot, iOS, Download mode or EDL).',
    };
  const known =
    device.platform === 'ios'
      ? device.udid || device.ecid
      : device.platform === 'qualcomm'
        ? device.port
        : device.serial;
  const name = device.codename || device.productType || device.model || device.serial || device.udid || device.port;
  return {
    id: 'identity',
    label: '1 · Device identity',
    pass: !!known,
    detail: known
      ? `${device.platform.toUpperCase()} · ${device.transport} · ${name}${device.codename ? ' (codename ' + device.codename + ')' : ''}${device.slot ? ' · slot ' + device.slot : ''}${device.unlocked === true ? ' · unlocked' : device.unlocked === false ? ' · locked' : ''}`
      : 'Device identity not readable.',
    fix: 'Reconnect the device and refresh the device list.',
  };
}

function gateCompatibility(op, device, params) {
  const problems = [];
  const notes = [];
  if (!device) problems.push('no device');
  if (device) {
    const battery = Number(device.battery);
    if (Number.isFinite(battery) && battery > 0) {
      if (battery < MIN_BATTERY) problems.push(`battery ${battery}% is below the ${MIN_BATTERY}% floor`);
    } else if (!params.batteryAcknowledged) {
      problems.push(
        `battery level unknown for this transport — confirm the phone shows ≥${MIN_BATTERY}% (params.batteryAcknowledged)`,
      );
    } else {
      notes.push(`battery not readable over ${device.transport}; operator confirmed ≥${MIN_BATTERY}%`);
    }
    if (device.codename && params.expectCodename && params.expectCodename !== device.codename) {
      problems.push(
        `codename mismatch: image/plan targets "${params.expectCodename}" but device is "${device.codename}"`,
      );
    }
    if (params.antiRollback === 'older')
      problems.push('target firmware is older than the installed build (anti-rollback downgrade)');
    if (params.partition && PROTECTED_PARTITIONS.includes(String(params.partition).toLowerCase())) {
      problems.push(
        `partition "${params.partition}" is protected by design (persist/modem/keystore class) and cannot be written`,
      );
    }
    if (
      device.platform === 'android' &&
      op.transport === 'fastboot' &&
      device.transport !== 'fastboot' &&
      device.transport !== 'fastbootd'
    ) {
      problems.push(`device is in ${device.transport} mode — this operation needs bootloader/fastboot mode`);
    }
    if (device.platform === 'android' && op.transport === 'adb' && device.transport !== 'adb') {
      problems.push(`device is in ${device.transport} mode — this operation needs ADB (USB debugging)`);
    }
    if (
      device.platform === 'android' &&
      op.transport === 'recovery' &&
      device.transport !== 'recovery' &&
      device.transport !== 'sideload'
    ) {
      problems.push('device must be in recovery with "Apply update from ADB" selected');
    }
  }
  return {
    id: 'compatibility',
    label: '2 · Compatibility',
    pass: problems.length === 0,
    detail: problems.length
      ? problems.join('; ')
      : notes.length
        ? notes.join('; ')
        : `transport ${device ? device.transport : '?'} matches the operation; no anti-rollback or protected-partition conflict`,
    fix: 'Charge above 30%, use firmware built for this exact device, keep anti-rollback direction forward, and never target persist/modem/keystore partitions.',
  };
}

function gateSignatures(op, file, params) {
  const needsFile = [
    'fastboot.flash',
    'fastboot.update',
    'fastboot.boot',
    'adb.sideload',
    'ios.restore',
    'samsung.flash',
    'qualcomm.flash',
  ].includes(op.key);
  if (!needsFile || !file) {
    return {
      id: 'signatures',
      label: '3 · Signatures & hashes',
      pass: true,
      detail: 'No image file involved — not applicable.',
      fix: '',
    };
  }
  const expected = (params.expectedSha256 || '').trim().toLowerCase();
  const actual = file.sha256;
  if (expected) {
    const ok = expected === actual;
    return {
      id: 'signatures',
      label: '3 · Signatures & hashes',
      pass: ok,
      detail: ok
        ? `SHA-256 verified on the server against the hash you supplied: ${actual.slice(0, 24)}…`
        : `SHA-256 MISMATCH — file is ${actual.slice(0, 16)}…, expected ${expected.slice(0, 16)}…. This gate cannot be overridden.`,
      fix: ok ? '' : 'Re-download the image from the official source. A mismatched hash is never flashable.',
    };
  }
  if (params.hashAcknowledged) {
    return {
      id: 'signatures',
      label: '3 · Signatures & hashes',
      pass: true,
      detail: `Server computed SHA-256 ${actual} (${file.size} bytes). No expected hash supplied — you acknowledged comparing it manually against the official source.`,
      fix: '',
    };
  }
  return {
    id: 'signatures',
    label: '3 · Signatures & hashes',
    pass: false,
    detail: `Server computed SHA-256 ${actual}. Paste the expected hash from the official source, or acknowledge you checked it yourself.`,
    fix: 'Supply expectedSha256 (preferred) or set hashAcknowledged once you have compared it.',
  };
}

/* 7 · Firmware trust — mandatory for every operation that writes firmware.
   The manifest is vendor-signed JSON {device, sha256, size}; the signature is
   verified against a public key the operator pinned on this machine, never one
   that arrived with the bundle. A missing key or a missing signature is a refusal,
   not a warning. */
function deviceIdentity(device) {
  if (!device) return '';
  return device.codename || device.productType || device.model || device.serial || '';
}

function gateTrust(op, file, params, device) {
  const label = '7 · Firmware trust';
  if (!FIRMWARE_WRITE_OPS.includes(op.key)) {
    return {
      id: 'trust',
      label,
      pass: true,
      detail: 'This operation does not write firmware — not applicable.',
      fix: '',
    };
  }
  /* iOS restore with no local IPSW: the firmware comes from Apple and the device
     only accepts Apple-signed images, so the trust anchor is TSS, not a manifest. */
  if (op.key === 'ios.restore' && params.latest === true) {
    return {
      id: 'trust',
      label,
      pass: true,
      detail:
        'Apple-signed firmware: the device accepts only images signed by Apple (TSS). No local artifact, so no manifest is required.',
      fix: '',
    };
  }
  const keyPath = process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE;
  if (!keyPath || !fs.existsSync(keyPath)) {
    return {
      id: 'trust',
      label,
      pass: false,
      detail:
        'No trusted firmware key is pinned on this machine. Set FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE to the vendor public key (PEM) before flashing firmware.',
      fix: 'Pin the vendor public key: export FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE=/path/to/vendor-public.pem',
    };
  }
  const manifestText =
    typeof params.manifest === 'string' ? params.manifest : params.manifest ? JSON.stringify(params.manifest) : '';
  const signature = params.manifestSignature;
  if (!manifestText || !signature) {
    return {
      id: 'trust',
      label,
      pass: false,
      detail: 'Firmware writes require a vendor-signed manifest (manifest + manifestSignature). Nothing was flashed.',
      fix: 'Supply the manifest JSON and its base64 Ed25519 signature from the firmware release.',
    };
  }
  let manifest;
  try {
    manifest = require('./trust').verifyManifest(
      manifestText,
      signature,
      fs.readFileSync(keyPath),
      deviceIdentity(device),
    );
  } catch (e) {
    return {
      id: 'trust',
      label,
      pass: false,
      detail: `Manifest rejected: ${e.message}. This gate cannot be overridden.`,
      fix: 'Use the manifest and signature published with the firmware for this exact device.',
    };
  }
  if (!file || file.sha256 !== manifest.sha256 || file.size !== manifest.size) {
    return {
      id: 'trust',
      label,
      pass: false,
      detail: `The uploaded image does not match the signed manifest (manifest ${manifest.sha256.slice(0, 16)}… ${manifest.size} bytes${
        file ? `, file ${String(file.sha256).slice(0, 16)}… ${file.size} bytes` : ', no file'
      }).`,
      fix: 'Upload the exact image the manifest was issued for.',
    };
  }
  return {
    id: 'trust',
    label,
    pass: true,
    detail: `Vendor manifest verified against the pinned key · ${manifest.device} · sha256 ${manifest.sha256.slice(0, 24)}… · ${manifest.size} bytes`,
    fix: '',
  };
}

function gateConsent(op, device, consent = {}) {
  const need = [];
  if (!consent.checklist) need.push('pre-flight checklist');
  if (op.destr && !consent.backup) need.push('backup acknowledged');
  if (op.destr && !consent.wipe) need.push('data-loss acknowledgement');
  const codename = device && (device.codename || device.productType || device.model);
  if (op.destr && codename && consent.codenameConfirmed !== codename) {
    need.push(`typed device identity "${codename}" to confirm the target`);
  }
  return {
    id: 'consent',
    label: '4 · Consent',
    pass: need.length === 0,
    detail: need.length
      ? 'Missing: ' + need.join(', ')
      : `Consent recorded for ${codename || 'device'} at ${new Date().toISOString()}`,
    fix: 'Complete the checklist and consent boxes on the Dashboard, then type the exact device codename/model.',
  };
}

/* ---------------- package + capacity gates (2.7) ---------------- */
const LOGICAL_PARTITIONS = [
  'system',
  'vendor',
  'product',
  'odm',
  'system_ext',
  'vendor_dlkm',
  'system_dlkm',
  'odm_dlkm',
  'my_product',
  'my_stock',
  'my_heytap',
  'my_carrier',
  'my_company',
  'my_preload',
  'my_bigball',
];

function gatePackage(op, pkg, params) {
  const problems = [];
  const notes = [];
  if (!pkg) {
    return {
      id: 'package',
      label: '5 · Package integrity',
      pass: false,
      detail: 'No package supplied for this operation.',
      fix: 'Upload the OTA / factory / Odin package first.',
    };
  }
  if (pkg.md5) {
    if (pkg.md5.ok) notes.push(`MD5 verified ${pkg.md5.expected}`);
    else problems.push('MD5 check failed: ' + (pkg.md5.reason || 'digest does not match the file'));
  }
  if (pkg.kind === 'odin-tar' && (!pkg.partitions || !pkg.partitions.length))
    problems.push('the tar contains no flashable images');
  if (pkg.ota) {
    const dev = params.deviceCodename || params.expectCodename || null;
    const pre = String(pkg.ota.preDevice || '');
    if (
      pre &&
      dev &&
      !pre
        .split('|')
        .map((x) => x.trim())
        .includes(dev)
    ) {
      problems.push(`OTA pre-device "${pre}" does not include this device ("${dev}")`);
    }
    if (pkg.ota.downgrade === 'yes') problems.push('OTA is marked ota-downgrade=yes — anti-rollback risk');
    if (pkg.ota.postTimestamp && params.deviceBuildTimestamp) {
      if (Number(pkg.ota.postTimestamp) < Number(params.deviceBuildTimestamp))
        problems.push('package build is older than the installed build (anti-rollback)');
      else notes.push('package build is newer than the installed build');
    }
  }
  if (pkg.board && params.deviceCodename && !String(pkg.board).split(' ').includes(params.deviceCodename)) {
    problems.push(`android-info.txt board "${pkg.board}" does not match device "${params.deviceCodename}"`);
  }
  if (Array.isArray(pkg.warnings) && pkg.warnings.length)
    problems.push(...pkg.warnings.filter((w) => /delta|corrupt|unreadable|no flashable|MISMATCH/i.test(w)));
  if (!problems.length) notes.push(`${pkg.kind} · ${(pkg.partitions || []).length} partition image(s)`);
  return {
    id: 'package',
    label: '5 · Package integrity',
    pass: problems.length === 0,
    detail: problems.length ? problems.join('; ') : notes.join('; '),
    fix: 'Download the package again from the vendor, verify its hash/MD5, and make sure it is built for this exact model.',
  };
}

function gateCapacity(op, device, params, file, pkg) {
  if (!device || !device.getvar) {
    return {
      id: 'capacity',
      label: '6 · Capacity & mode',
      pass: true,
      detail: 'Partition sizes not readable over this transport — checked again at execution.',
      fix: '',
    };
  }
  const problems = [];
  const notes = [];
  const gv = device.getvar;
  const isUserspace = String(gv['is-userspace'] || '').toLowerCase() === 'yes';
  const targets = [];
  if (params.partition)
    targets.push({ partition: String(params.partition).replace(/_[ab]$/, ''), size: file ? file.size : null });
  if (pkg && Array.isArray(pkg.partitions)) {
    for (const p of pkg.partitions) targets.push({ partition: p.partition || p.name, size: p.size || null });
  }
  for (const t of targets) {
    if (!t.partition) continue;
    const key = 'partition-size:' + t.partition;
    const raw = gv[key];
    if (raw) {
      const cap = parseInt(String(raw), 16);
      if (Number.isFinite(cap) && t.size && t.size > cap) {
        problems.push(
          `${t.partition}: image is ${(t.size / 1048576).toFixed(1)} MB but the partition is ${(cap / 1048576).toFixed(1)} MB`,
        );
      }
    } else if (LOGICAL_PARTITIONS.includes(t.partition) && !isUserspace) {
      problems.push(
        `${t.partition} is a logical partition — reboot to fastbootd (is-userspace=yes) before flashing it`,
      );
    }
  }
  if (!problems.length)
    notes.push(
      `slot ${device.slot || '?'} · ${isUserspace ? 'fastbootd' : 'bootloader'} mode · ${targets.length} target(s) size-checked`,
    );
  return {
    id: 'capacity',
    label: '6 · Capacity & mode',
    pass: problems.length === 0,
    detail: problems.length ? problems.join('; ') : notes.join('; '),
    fix: 'Use an image built for this device/partition size, and switch to fastbootd for logical partitions.',
  };
}

/* ---------------- plan compilation ---------------- */
function planSteps(opKey, op, device, params, file) {
  const steps = [];
  const who = device
    ? `${device.platform}/${device.transport} ${device.codename || device.productType || device.model || device.serial || device.udid || device.port || ''}`.trim()
    : 'no device';
  steps.push({
    step: `Target: ${who}`,
    expect: 'identity gate PASS',
    abort: 'abort if the device changed since the plan was created',
  });
  switch (opKey) {
    case 'fastboot.flash':
      steps.push({
        step: `fastboot flash ${params.partition}${params.slot ? ' --slot ' + params.slot : ''} ← ${file ? file.name : '?'} (${file ? file.size : 0} bytes, sha256 ${file ? file.sha256.slice(0, 12) : '?'}…)`,
        expect: 'Sending → Writing → OKAY',
        abort: 'abort on FAILED (remote:) / write error — device state unchanged but boot may be broken',
      });
      steps.push({
        step: 'Re-verify partition table and slot after flash',
        expect: 'getvar:current-slot and partition-size respond',
        abort: 'if the device drops off USB, stop and use Rescue',
      });
      break;
    case 'fastboot.update':
      steps.push({
        step: `fastboot update ${file ? file.name : '?'}`,
        expect: 'archive parsed, bootloader/system images sent in order',
        abort: 'abort on FAILED — do not reboot until resolved',
      });
      break;
    case 'fastboot.boot':
      steps.push({
        step: `fastboot boot ${file ? file.name : '?'}`,
        expect: 'download then boot (nothing written to flash)',
        abort: 'if it does not boot, power-cycle: no partition was modified',
      });
      break;
    case 'fastboot.erase':
      steps.push({
        step: `fastboot erase ${params.partition}`,
        expect: 'OKAY',
        abort: 'abort on FAIL — some partitions are write-protected',
      });
      break;
    case 'fastboot.format':
      steps.push({
        step: `fastboot format ${params.partition} (${params.fs || 'ext4'})`,
        expect: 'new filesystem created',
        abort: 'abort if partition holds user data you need',
      });
      break;
    case 'fastboot.unlock':
      steps.push({
        step: 'fastboot flashing unlock',
        expect: 'on-device confirmation screen appears',
        abort: 'press Volume Down on the phone to refuse — nothing changes',
      });
      steps.push({
        step: 'Device wipes userdata and reboots',
        expect: 'factory reset completes',
        abort: 'none — data loss already accepted',
      });
      break;
    case 'fastboot.lock':
      steps.push({
        step: 'fastboot flashing lock',
        expect: 'device verifies boot images are signed/stock',
        abort: 'do NOT lock on a custom OS — it can refuse to boot (brick)',
      });
      break;
    case 'fastboot.set-active':
      steps.push({
        step: `fastboot --set-active=${params.slot}`,
        expect: 'OKAY, slot marked active',
        abort: 'abort if the target slot holds no bootable image',
      });
      break;
    case 'adb.sideload':
      steps.push({
        step: `adb sideload ${file ? file.name : '?'}`,
        expect: 'recovery verifies signature, then installs',
        abort: 'abort on signature/downgrade rejection — nothing is written',
      });
      break;
    case 'adb.debloat':
      steps.push({
        step: `pm uninstall --user 0 for ${(params.packages || []).length} package(s)`,
        expect: 'Success per package',
        abort: 'stop on first failure; every removal is reversible with pm install-existing',
      });
      break;
    case 'adb.restore-package':
      steps.push({
        step: `pm install-existing for ${(params.packages || []).length} package(s)`,
        expect: 'installed for user 0',
        abort: 're-adding is non-destructive; failures are reported per package',
      });
      break;
    case 'adb.backup':
      steps.push({
        step: `adb pull ${(params.targets || []).length} path(s) to data/backups/`,
        expect: 'files copied, sizes recorded',
        abort: 'abort if the device reports permission denied on /data — use root or an app-level backup',
      });
      break;
    case 'adb.push':
      steps.push({
        step: `adb push ${file ? file.name : '?'} → ${params.remote || '/sdcard/'}`,
        expect: 'file transferred',
        abort: 'abort on "no space left" / permission denied',
      });
      break;
    case 'adb.pull':
      steps.push({
        step: `adb pull ${params.remote} → data/backups/`,
        expect: 'file transferred',
        abort: 'abort on permission denied',
      });
      break;
    case 'ios.restore':
      steps.push({
        step: `idevicerestore ${params.ipsw ? 'with ' + (file ? file.name : params.ipsw) : '--latest'}`,
        expect: 'device enters recovery, Apple TSS signs the restore, firmware installed',
        abort: 'abort on "device is not in DFU/recovery" or TSS signing refusal (Apple stopped signing that build)',
      });
      steps.push({
        step: 'Device reboots to setup assistant; activate if needed',
        expect: 'Hello screen',
        abort: 'if it returns to recovery, retry with a current signed IPSW',
      });
      break;
    case 'ios.enter-recovery':
      steps.push({
        step: 'ideviceenterrecovery',
        expect: 'device shows the recovery (cable + laptop) screen',
        abort: 'none — reversible with exit-recovery',
      });
      break;
    case 'ios.exit-recovery':
      steps.push({
        step: 'irecovery -n (normal boot)',
        expect: 'device boots iOS',
        abort: 'if it stays in recovery, the firmware is damaged — restore',
      });
      break;
    case 'samsung.flash':
      steps.push({
        step: `heimdall flash ${(params.partitions || []).map((p) => '--' + p.name).join(' ')}`,
        expect: 'PIT read, partitions written, device reboots',
        abort: 'abort on PIT mismatch or binary-revision (SW REV) refusal',
      });
      break;
    case 'qualcomm.flash':
      steps.push({
        step: `edl with rawprogram/patch XML (${params.rawprogram || '?'})`,
        expect: 'Sahara/Firehose handshake, partitions written',
        abort: 'abort if the loader does not match the SoC — wrong loader can hard-brick',
      });
      break;
    case 'android.payload-extract':
      steps.push({
        step: `Extract ${(params.partitions || []).join(', ') || 'all partitions'} from the payload to data/extracted/`,
        expect: 'per-partition .img with SHA-256 verified against the manifest',
        abort: 'abort on a delta operation or a hash mismatch — nothing is written to a device',
      });
      break;
    case 'android.ota-flash':
      steps.push({
        step: 'Verify package: OTA metadata / payload manifest / android-info.txt against this device',
        expect: 'pre-device and board match, no downgrade flag',
        abort: 'abort on mismatch — a wrong-device package bricks the radio or boot chain',
      });
      steps.push({
        step: 'Extract the payload to data/extracted/ and hash every partition image',
        expect: 'each image matches its manifest hash',
        abort: 'abort before flashing if any hash differs',
      });
      steps.push({
        step: 'Flash each partition (fastbootd for logical partitions), then reboot',
        expect: 'OKAY per partition, device boots',
        abort: 'stop at the first FAILED; do not reboot into a half-flashed system',
      });
      break;
    case 'android.root-prepare':
      steps.push({
        step: `adb pull the stock ${params.partition || 'boot'} image to data/backups/`,
        expect: 'file copied, SHA-256 recorded as the stock reference',
        abort: 'abort if the pull fails — never patch a boot image you cannot restore',
      });
      break;
    case 'android.root-flash':
      steps.push({
        step: `fastboot flash ${params.partition || 'boot'} ← patched image`,
        expect: 'OKAY; the patched hash must differ from the recorded stock hash',
        abort: 'abort if the hash equals the stock hash (nothing was patched)',
      });
      steps.push({
        step: 'Boot to system and confirm root (su -c id / Magisk app)',
        expect: 'uid=0 shell',
        abort: 'bootloop → flash the stock image from data/backups/',
      });
      break;
    case 'android.unroot':
      steps.push({
        step: `fastboot flash ${params.partition || 'boot'} ← stock image from data/backups/`,
        expect: 'OKAY, hash matches the stock reference',
        abort: 'abort if no stock image was recorded for this device',
      });
      break;
    case 'ios.shsh-save':
      steps.push({
        step: `tsschecker for ${params.product || 'the connected model'} on iOS ${params.ios || '?'} (ECID ${params.ecid || '?'})`,
        expect: 'SHSH2 blob saved to data/blobs/',
        abort:
          'only devices with a bootrom exploit (A7-A11 era) can use saved blobs later — for newer chips Apple decides every time',
      });
      break;
    case 'samsung.odin-flash':
      steps.push({
        step: 'Verify the tar.md5 digest and read the PIT from the device',
        expect: 'MD5 matches, PIT lists the target partitions',
        abort: 'abort on a digest mismatch or a partition the PIT does not have',
      });
      steps.push({
        step: `heimdall flash ${(params.partitions || []).map((p) => '--' + p).join(' ') || '(per package)'}`,
        expect: 'each partition written, device reboots',
        abort: 'abort on a binary-revision (SW REV) refusal — do not force an older bootloader',
      });
      break;
    default:
      steps.push({ step: `${op.label}`, expect: 'OKAY', abort: 'abort on any FAIL line' });
  }
  return steps;
}

function createPlan({ kind, params = {}, device, file, consent = {}, operator = 'local', pkg = null }) {
  prunePlans();
  const op = OPS[kind];
  if (!op) throw Object.assign(new Error(`unknown operation "${kind}"`), { status: 400 });
  const opFull = { ...op, key: kind };
  const gates = [];
  if (op.gates.includes('identity')) gates.push(gateIdentity(device));
  if (op.gates.includes('compatibility')) gates.push(gateCompatibility(opFull, device, params));
  if (op.gates.includes('signatures')) gates.push(gateSignatures(opFull, file, params));
  if (op.gates.includes('consent')) gates.push(gateConsent(opFull, device, consent));
  if (op.gates.includes('package'))
    gates.push(
      gatePackage(opFull, pkg, {
        ...params,
        deviceCodename: device && (device.codename || device.productType || device.model),
      }),
    );
  if (op.gates.includes('capacity')) gates.push(gateCapacity(opFull, device, params, file, pkg));
  if (op.gates.includes('trust')) gates.push(gateTrust(opFull, file, params, device));

  const blocked = gates.filter((g) => !g.pass);
  const base = {
    kind,
    op: { label: op.label, platform: op.platform, transport: op.transport, destructive: op.destr },
    device: device
      ? {
          id: device.id,
          platform: device.platform,
          transport: device.transport,
          name: device.codename || device.productType || device.model || device.serial || device.udid || device.port,
        }
      : null,
    gates,
    blocked: blocked.map((g) => g.id),
    steps: planSteps(kind, opFull, device, params, file),
    dataLoss: op.destr
      ? kind === 'fastboot.unlock'
        ? 'Full userdata wipe (device is factory reset by the bootloader).'
        : 'Writes to persistent storage; a wrong or interrupted write can leave the device unbootable.'
      : 'No persistent change.',
    rollback:
      kind === 'fastboot.flash'
        ? 'Re-flash the previous image for the same partition; keep a copy of the stock image and its hash before you start.'
        : kind === 'fastboot.unlock'
          ? 'Re-lock the bootloader, but the wipe cannot be undone.'
          : kind === 'ios.restore'
            ? 'Restore again from a signed IPSW; user data is gone unless you have a backup.'
            : 'Revert the single step that failed; nothing else was touched.',
    word: op.word,
    consent,
    pkg: pkg
      ? {
          kind: pkg.kind,
          partitions: pkg.partitions,
          md5: pkg.md5 ? { ok: pkg.md5.ok, expected: pkg.md5.expected } : null,
          ota: pkg.ota || null,
          warnings: pkg.warnings || [],
        }
      : null,
  };
  const planId = crypto.randomBytes(9).toString('hex');
  const paramsDigest = digest(params);
  const plan = {
    id: planId,
    ...base,
    paramsDigest,
    params,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + PLAN_TTL_MS,
    operator,
  };
  plans.set(planId, plan);
  return plan;
}

function consumePlan(planId, word, params) {
  prunePlans();
  const plan = plans.get(planId);
  if (!plan)
    throw Object.assign(new Error('plan not found or expired — create a new plan'), {
      status: 409,
      code: 'PLAN_MISSING',
    });
  if (plan.blocked.length)
    throw Object.assign(new Error('plan has failing gates: ' + plan.blocked.join(', ')), {
      status: 409,
      code: 'GATE_FAILED',
    });
  if (plan.expiresAt < Date.now()) {
    plans.delete(planId);
    throw Object.assign(new Error('plan expired — create a new one'), { status: 409, code: 'PLAN_EXPIRED' });
  }
  if (plan.word && String(word || '').trim() !== plan.word) {
    throw Object.assign(new Error(`typed confirmation does not match — type ${plan.word}`), {
      status: 409,
      code: 'WORD_MISMATCH',
    });
  }
  if (params && digest(params) !== plan.paramsDigest) {
    throw Object.assign(new Error('parameters changed after the plan was approved — create a new plan'), {
      status: 409,
      code: 'PARAMS_CHANGED',
    });
  }
  plans.delete(planId); // single use
  return plan;
}

module.exports = {
  OPS,
  MIN_BATTERY,
  PROTECTED_PARTITIONS,
  LOGICAL_PARTITIONS,
  createPlan,
  consumePlan,
  gateIdentity,
  gateCompatibility,
  gateSignatures,
  gateConsent,
  gatePackage,
  gateCapacity,
  gateTrust,
  FIRMWARE_WRITE_OPS,
  digest,
  prunePlans,
  plans,
};
