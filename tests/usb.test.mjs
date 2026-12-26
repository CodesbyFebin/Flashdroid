#!/usr/bin/env node
/* USB inventory: the parsers, the classifier, and the connect/disconnect diff.
   Pure functions, plus one real run of the watcher against a fixture file. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const usb = require(path.join(ROOT, 'server', 'lib', 'usb.js'));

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

/* ---- a real `system_profiler SPUSBDataType -json` shape (macOS) ---- */
const PROFILER = {
  SPUSBDataType: [
    { _name: 'USB31Bus', host_controller: 'AppleT8103USBXHCI', pci_device: '00:00.0' },
    {
      _name: 'Pixel 7',
      manufacturer: 'Google Inc.',
      vendor_id: '0x18d1',
      product_id: '0x4ee7',
      serial_num: '2A081FDH2004KL',
      location_id: '0x01100000',
      device_speed: '480 Mb/s',
    },
    {
      _name: 'USB 2.0 Hub',
      vendor_id: '0x05e3',
      product_id: '0x0610',
      _items: [
        {
          _name: 'iPhone 15',
          manufacturer: 'Apple Inc.',
          vendor_id: '0x05ac',
          product_id: '0x12a8',
          serial_num: 'F17ABCDEF',
        },
        {
          _name: 'Fastboot',
          manufacturer: 'Google Inc.',
          vendor_id: '0x18d1',
          product_id: '0x4ee0',
          serial_num: '9A1BCDEF',
        },
      ],
    },
    { _name: 'USB Keyboard', vendor_id: '0x046d', product_id: '0xc31c' },
  ],
};

console.log('\n[1] macOS parser');
const mac = usb.parseDarwin(PROFILER);
check(
  'finds the phone',
  mac.some((e) => e.name === 'Pixel 7' && e.kind === 'android'),
  JSON.stringify(mac.map((e) => e.name)),
);
check(
  'walks into hubs',
  mac.some((e) => e.name === 'iPhone 15' && e.kind === 'apple'),
);
check(
  'classifies fastboot as bootloader mode',
  mac.some((e) => e.productId === '4ee0' && e.kind === 'android-bootloader'),
);
check('keeps the serial', mac.find((e) => e.name === 'Pixel 7').serial === '2A081FDH2004KL');
check('marks a phone as phoneLikely', mac.find((e) => e.name === 'Pixel 7').phoneLikely === true);
check('a keyboard is not a phone', mac.find((e) => e.name === 'USB Keyboard').phoneLikely === false);
check(
  'ids are stable across scans',
  JSON.stringify(usb.parseDarwin(PROFILER).map((e) => e.id)) === JSON.stringify(mac.map((e) => e.id)),
);

console.log('\n[2] Linux and Windows parsers');
const lin = usb.parseLsusb(
  'Bus 003 Device 002: ID 18d1:4ee0 Google Inc. Nexus/Pixel (fastboot)\n' +
    'Bus 001 Device 001: ID 1d6b:0002 Linux Foundation 2.0 root hub\n' +
    'garbage line that must be ignored\n',
);
check('parses lsusb rows', lin.length === 2, String(lin.length));
check('detects fastboot on linux', lin[0].kind === 'android-bootloader');
const win = usb.parseWindows([
  { FriendlyName: 'Pixel 7', InstanceId: 'USB\\VID_18D1&PID_4EE7\\2A081FDH2004KL', Status: 'OK' },
  { FriendlyName: 'Root Hub', InstanceId: 'USB\\ROOT_HUB30\\4&2f8e1', Status: 'OK' },
]);
check('parses PnP rows, skips non-VIN instances', win.length === 1 && win[0].vendorId === '18d1', JSON.stringify(win));
check('extracts the windows serial', win[0].serial === '2A081FDH2004KL');

console.log('\n[3] EDL and hub classification');
check('qualcomm 9008 is EDL', usb.classify('05c6', '9008', 'QUSB_BULK') === 'edl');
check('samsung download mode is bootloader', usb.classify('04e8', '685d', 'SAMSUNG') === 'android-bootloader');
check('root hubs are hubs', usb.classify('1d6b', '0002', 'Linux Foundation 2.0 root hub') === 'hub');

console.log('\n[4] connect / disconnect diff');
const before = usb.parseDarwin(PROFILER);
const unplugged = usb.parseDarwin({ SPUSBDataType: [PROFILER.SPUSBDataType[0], PROFILER.SPUSBDataType[3]] });
const events = usb.diff(before, unplugged);
check(
  'unplugging emits only disconnects',
  events.length === 4 && events.every((e) => e.type === 'disconnected'),
  JSON.stringify(events.map((e) => e.type + ':' + e.entry.name)),
);
check('no events when nothing changed', usb.diff(before, before).length === 0);
const replug = usb.diff(unplugged, before);
check('replugging emits only connects', replug.length === 4 && replug.every((e) => e.type === 'connected'));
const changedSerial = usb.parseDarwin({
  SPUSBDataType: [{ _name: 'Pixel 7', vendor_id: '0x18d1', product_id: '0x4ee7', serial_num: 'DIFFERENT' }],
});
const serialEvents = usb.diff(usb.parseDarwin({ SPUSBDataType: [PROFILER.SPUSBDataType[1]] }), changedSerial);
check(
  'a new serial is a disconnect plus a connect',
  serialEvents.length === 2 &&
    serialEvents.some((e) => e.type === 'connected') &&
    serialEvents.some((e) => e.type === 'disconnected'),
);

console.log('\n[5] inventory() against a fixture');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-usb-'));
const fixture = path.join(tmp, 'usb.json');
fs.writeFileSync(fixture, JSON.stringify(PROFILER));
process.env.FLASHDROID_USB_FIXTURE = fixture;
const inv = await usb.inventory();
check(
  'reads the fixture instead of the host bus',
  inv.source.startsWith('fixture') && inv.entries.length === mac.length,
  inv.source,
);
delete process.env.FLASHDROID_USB_FIXTURE;
const real = await usb.inventory();
check(
  'falls back to the host bus without a fixture',
  typeof real.source === 'string' && Array.isArray(real.entries),
  real.source,
);

console.log(`\n${pass} passed, ${bad.length} failed`);
if (bad.length) {
  bad.forEach((b) => console.log(' - ' + b));
  process.exit(1);
}
