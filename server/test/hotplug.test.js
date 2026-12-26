'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const hotplug = require('../lib/hotplug');

test('hotplug: platform command selection', () => {
  const previous = process.env.FLASHDROID_HOTPLUG_CMD;
  delete process.env.FLASHDROID_HOTPLUG_CMD;
  try {
    assert.equal(hotplug.commandFor('linux').mechanism, 'udev');
    assert.equal(hotplug.commandFor('linux').cmd, 'udevadm');
    assert.equal(hotplug.commandFor('win32').mechanism, 'wmi');
    /* macOS has no CLI event source: the poll stays the mechanism there */
    assert.equal(hotplug.commandFor('darwin'), null);
  } finally {
    if (previous !== undefined) process.env.FLASHDROID_HOTPLUG_CMD = previous;
  }
});

test('hotplug: a notification stream nudges, debounced', async () => {
  const previous = process.env.FLASHDROID_HOTPLUG_CMD;
  process.env.FLASHDROID_HOTPLUG_CMD = JSON.stringify([
    process.execPath,
    '-e',
    "setInterval(() => console.log('usb-event'), 60)",
  ]);
  let nudges = 0;
  const w = hotplug.start({ nudge: () => nudges++, platform: 'linux', log: () => {} });
  try {
    await new Promise((r) => setTimeout(r, 900));
    assert.ok(nudges >= 1, 'at least one nudge');
    assert.ok(nudges < 12, `debounced: ${nudges} nudges from ~15 events`);
    assert.ok(w.state.events >= nudges);
    assert.equal(w.state.mechanism, 'custom');
  } finally {
    w.stop();
    if (previous === undefined) delete process.env.FLASHDROID_HOTPLUG_CMD;
    else process.env.FLASHDROID_HOTPLUG_CMD = previous;
  }
});

test('hotplug: a missing watcher binary is harmless', async () => {
  const previous = process.env.FLASHDROID_HOTPLUG_CMD;
  process.env.FLASHDROID_HOTPLUG_CMD = JSON.stringify(['/nonexistent/udevadm-xyz']);
  const w = hotplug.start({ nudge: () => {}, platform: 'linux', log: () => {} });
  try {
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(w.state.running, false);
    assert.equal(w.state.mechanism, 'none');
  } finally {
    w.stop();
    if (previous === undefined) delete process.env.FLASHDROID_HOTPLUG_CMD;
    else process.env.FLASHDROID_HOTPLUG_CMD = previous;
  }
});
