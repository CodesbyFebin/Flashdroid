'use strict';
/* Native USB hotplug notifications, where the OS gives us a cheap stream, so a
 * plug or unplug is noticed at once instead of at the next poll.
 *
 *   linux   udevadm monitor --udev --subsystem-match=usb
 *   win32   PowerShell WMI Win32_DeviceChangeEvent (arrival / removal)
 *   darwin  none from a CLI — IOKit notifications need a native module, so the 2 s
 *           poll stays the mechanism there and still sees every change
 *
 * A notification only triggers an immediate rescan. It cannot authorise a device,
 * cannot change what discovery reports, and cannot start a job.
 *
 * FLASHDROID_HOTPLUG_CMD overrides the command (a JSON array: [cmd, ...args]) —
 * used by the tests to drive the watcher without a USB bus.
 */
const { spawn } = require('node:child_process');

const DEBOUNCE_MS = Number(process.env.FLASHDROID_HOTPLUG_DEBOUNCE_MS || 250);

function commandFor(platform) {
  const override = process.env.FLASHDROID_HOTPLUG_CMD;
  if (override) {
    try {
      const parsed = JSON.parse(override);
      if (Array.isArray(parsed) && parsed.length) return { cmd: parsed[0], args: parsed.slice(1), mechanism: 'custom' };
    } catch {
      /* fall through to the platform default */
    }
  }
  if (platform === 'linux') {
    return { cmd: 'udevadm', args: ['monitor', '--udev', '--subsystem-match=usb'], mechanism: 'udev' };
  }
  if (platform === 'win32') {
    return {
      cmd: 'powershell',
      args: [
        '-NoProfile',
        '-Command',
        "Register-WmiEvent -Query 'SELECT * FROM Win32_DeviceChangeEvent WHERE EventType = 2 OR EventType = 3' | Out-Null; while ($true) { $e = Wait-Event -Timeout 3600; if ($e) { Write-Output 'usb-event'; Remove-Event -EventIdentifier $e.EventIdentifier } }",
      ],
      mechanism: 'wmi',
    };
  }
  return null;
}

function start({ nudge, platform = process.platform, log = () => {} } = {}) {
  const spec = commandFor(platform);
  const state = { mechanism: 'none', running: false, events: 0, lastEventAt: null, restarts: 0 };

  if (!spec) {
    log('hotplug: no native event source on this platform — polling only');
    return { state, stop() {} };
  }

  let child = null;
  let stopped = false;
  let timer = null;
  let backoff = 1000;

  const fire = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      state.events++;
      state.lastEventAt = new Date().toISOString();
      try {
        nudge();
      } catch (e) {
        log('hotplug: nudge failed: ' + e.message);
      }
    }, DEBOUNCE_MS);
    if (timer.unref) timer.unref();
  };

  const launch = () => {
    if (stopped) return;
    try {
      child = spawn(spec.cmd, spec.args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      log(`hotplug: ${spec.cmd} could not start (${e.message}) — polling only`);
      return;
    }
    state.running = true;
    state.mechanism = spec.mechanism;
    child.stdout.on('data', (c) => {
      backoff = 1000;
      for (const line of String(c).split(/\r?\n/)) {
        if (line.trim()) fire();
      }
    });
    child.stderr.on('data', () => {});
    child.on('error', () => {
      state.running = false;
      state.mechanism = 'none';
    });
    child.on('exit', () => {
      state.running = false;
      if (stopped) return;
      /* the watcher died (or the command does not exist) — retry with a backoff and
         keep the poll running meanwhile */
      state.restarts++;
      const wait = backoff;
      backoff = Math.min(backoff * 2, 30000);
      const t = setTimeout(launch, wait);
      if (t.unref) t.unref();
    });
  };

  launch();
  log(`hotplug: ${spec.mechanism} watcher started (${spec.cmd})`);

  return {
    state,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (child && !child.killed) child.kill('SIGTERM');
      state.running = false;
    },
  };
}

module.exports = { start, commandFor, DEBOUNCE_MS };
