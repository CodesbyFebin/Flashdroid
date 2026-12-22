'use strict';
const path = require('node:path');
const fs = require('node:fs');

const deny = (message) => {
  throw Object.assign(new Error(message), { status: 400 });
};
const partitionName = (name) => typeof name === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(name);
const serialName = (name) => typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(name);
const packageName = (name) => typeof name === 'string' && /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+$/.test(name);
function protectedPartition(name, protectedNames) {
  return protectedNames.includes(
    String(name)
      .toLowerCase()
      .replace(/_[ab]$/, ''),
  );
}
function adbReadOnly(cmd) {
  return (
    typeof cmd === 'string' &&
    !/[\r\n]/.test(cmd) &&
    /^(?:id|df(?: -h)?|getprop(?: [a-zA-Z0-9_.-]+)?|pm list packages(?: -[3fsdu])?|dumpsys (?:battery|meminfo|cpuinfo|display|power|thermalservice|diskstats)|settings get (?:global|system|secure) [a-zA-Z0-9_.-]+|uname(?: -a)?|uptime)$/.test(
      cmd,
    )
  );
}
function fastbootReadOnly(args) {
  if (!Array.isArray(args) || args.some((a) => typeof a !== 'string')) return false;
  return (
    (args.length === 2 && args[0] === 'getvar' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(args[1])) ||
    [
      '["devices"]',
      '["--version"]',
      '["help"]',
      '["oem","device-info"]',
      '["oem","unlock-check"]',
      '["flashing","get_unlock_ability"]',
    ].includes(JSON.stringify(args))
  );
}
function validateTarget(op, device, params) {
  if (op.transport === 'any') return;
  if (!device || device.platform !== op.platform) deny('Operation requires a matching connected device platform');
  const transports = {
    fastboot: ['fastboot', 'fastbootd'],
    adb: ['adb'],
    recovery: op.platform === 'ios' ? ['recovery', 'dfu'] : ['sideload'],
    ios: ['normal', 'recovery', 'dfu'],
    download: ['download'],
    edl: ['edl'],
    sim: ['sim'],
  };
  if (!transports[op.transport]?.includes(device.transport))
    deny('Operation requires the correct live device transport');
  if (device.transport === 'adb' && device.state !== 'device') deny('ADB device is not authorized and ready');
  for (const key of ['serial', 'udid', 'port']) {
    if (params[key] !== undefined && params[key] !== device[key])
      deny('Requested identifier differs from the selected device: ' + key);
    if (device[key]) params[key] = device[key];
  }
  if (device.serial && !serialName(device.serial)) deny('Unsupported device identifier');
}
function validateParams(kind, params, protectedNames) {
  if (params.partition !== undefined && !partitionName(params.partition)) deny('Invalid or protected partition');
  if (params.slot !== undefined && !['', 'a', 'b', 'all', 'other'].includes(params.slot)) deny('Invalid slot');
  if (
    params.packages !== undefined &&
    (!Array.isArray(params.packages) || params.packages.length > 100 || !params.packages.every(packageName))
  )
    deny('Invalid Android package list');
  if (
    params.mode !== undefined &&
    !['', 'system', 'bootloader', 'recovery', 'fastboot', 'sideload'].includes(params.mode)
  )
    deny('Invalid reboot mode');
  const remotePath = (p) =>
    typeof p === 'string' &&
    /^\/(?:[a-zA-Z0-9_.@ -]+\/)*[a-zA-Z0-9_.@ -]*$/.test(p) &&
    !p.split('/').some((x) => x === '..' || x === '.');
  if (params.remote !== undefined && !remotePath(params.remote)) deny('Invalid device path');
  if (kind === 'adb.push' && params.remote && !/^\/(?:sdcard|storage\/emulated\/0)\//.test(params.remote))
    deny('Push is limited to owner-accessible shared storage');
  if (params.targets !== undefined && (!Array.isArray(params.targets) || !params.targets.every(remotePath)))
    deny('Invalid backup paths');
  if (kind === 'adb.pull' && params.dest)
    deny('Custom host destination is unsupported; use the local backup directory');
  if (kind === 'ios.diagnostics' && params.action && !['restart', 'shutdown', 'sleep'].includes(params.action))
    deny('Invalid diagnostics action');
  if (
    ['android.root-prepare', 'android.root-flash', 'android.unroot'].includes(kind) &&
    params.partition &&
    !['boot', 'init_boot'].includes(params.partition)
  )
    deny('Root workflow requires boot or init_boot');
  if (
    kind === 'samsung.flash' &&
    (!Array.isArray(params.partitions) ||
      !params.partitions.length ||
      !params.partitions.every(
        (p) =>
          p && partitionName(p.name) && !protectedPartition(p.name, protectedNames) && /^[a-f0-9]{16}$/.test(p.fileId),
      ))
  )
    deny('Invalid Samsung partition map');
  if (
    ['android.ota-flash', 'android.payload-extract'].includes(kind) &&
    params.partitions !== undefined &&
    (!Array.isArray(params.partitions) ||
      !params.partitions.every((p) => partitionName(p) && !protectedPartition(p, protectedNames)))
  )
    deny('Invalid or protected OTA partition list');
  const simple = {
    'fastboot.erase': params.partition ? ['erase', params.partition] : null,
    'fastboot.format':
      params.partition && ['ext4', 'f2fs'].includes(params.fs) ? [`format:${params.fs}:${params.partition}`] : null,
    'fastboot.unlock': ['flashing', 'unlock'],
    'fastboot.lock': ['flashing', 'lock'],
    'fastboot.set-active': [`--set-active=${params.slot}`],
  };
  if (Object.hasOwn(simple, kind)) {
    const expected = simple[kind];
    if (!expected || (kind === 'fastboot.set-active' && !['a', 'b'].includes(params.slot)))
      deny('Missing or invalid operation arguments');
    if (params.args !== undefined && JSON.stringify(params.args) !== JSON.stringify(expected))
      deny('Command arguments do not match the reviewed operation');
    params.args = expected;
  }
  if (
    kind === 'fastboot.reboot' &&
    ![['reboot'], ['reboot-bootloader'], ['reboot-fastboot'], ['reboot-recovery']].some(
      (a) => JSON.stringify(a) === JSON.stringify(params.args),
    )
  )
    deny('Invalid Fastboot reboot command');
  if (kind === 'fastboot.flash' && !params.partition) deny('Partition is required');
}
function extractedFile(root, input) {
  const base = path.resolve(root, 'extracted');
  const requested = path.resolve(String(input));
  if (!requested.startsWith(base + path.sep) || !fs.existsSync(requested))
    deny('serverFile must be an extracted partition image');
  const real = fs.realpathSync(requested);
  if (!real.startsWith(base + path.sep) || real !== requested || !fs.statSync(real).isFile() || !/\.img$/i.test(real))
    deny('Invalid extracted image path');
  return { id: 'server:' + path.basename(real), name: path.basename(real), path: real, size: fs.statSync(real).size };
}
module.exports = {
  adbReadOnly,
  fastbootReadOnly,
  serialName,
  validateTarget,
  validateParams,
  protectedPartition,
  extractedFile,
};
