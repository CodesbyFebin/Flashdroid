'use strict';
/* Binary detection and child-process execution.
   Everything here talks to the real host tooling (adb, fastboot, libimobiledevice,
   heimdall, edl). If a tool is missing the API reports it as missing — it never
   silently pretends an operation happened. */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const TOOLS = [
  {
    id: 'adb',
    bin: 'adb',
    group: 'android',
    purpose: 'Android Debug Bridge — shell, push/pull, sideload, debloat',
    install: {
      linux: 'sudo apt install android-tools-adb',
      macos: 'brew install --cask android-platform-tools',
      win32: 'winget install Google.PlatformTools',
    },
  },
  {
    id: 'fastboot',
    bin: 'fastboot',
    group: 'android',
    purpose: 'Bootloader flashing, unlock/lock, partitions, slots',
    install: {
      linux: 'sudo apt install android-tools-fastboot',
      macos: 'brew install --cask android-platform-tools',
      win32: 'winget install Google.PlatformTools',
    },
  },
  {
    id: 'idevice_id',
    bin: 'idevice_id',
    group: 'ios',
    purpose: 'List connected iOS devices (libimobiledevice)',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'ideviceinfo',
    bin: 'ideviceinfo',
    group: 'ios',
    purpose: 'iOS device identity, iOS version, battery',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'idevicerestore',
    bin: 'idevicerestore',
    group: 'ios',
    purpose: 'Real iOS restore/flash in recovery & DFU mode (Apple-signed IPSW only)',
    install: {
      linux: 'sudo apt install libimobiledevice-utils  # or build https://github.com/libimobiledevice/idevicerestore',
      macos: 'brew install idevicerestore',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'irecovery',
    bin: 'irecovery',
    group: 'ios',
    purpose: 'DFU/recovery console: query mode, ECID, reboot, send iBSS',
    install: {
      linux: 'sudo apt install libirecovery-utils',
      macos: 'brew install libirecovery',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'idevicediagnostics',
    bin: 'idevicediagnostics',
    group: 'ios',
    purpose: 'Restart / shutdown a booted iOS device',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'idevicepair',
    bin: 'idevicepair',
    group: 'ios',
    purpose: 'Pair / trust an iOS device (required before shell & diagnostics)',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'ideviceenterrecovery',
    bin: 'ideviceenterrecovery',
    group: 'ios',
    purpose: 'Reboot a booted iOS device into recovery mode',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'ideviceactivation',
    bin: 'ideviceactivation',
    group: 'ios',
    purpose: 'Activate an iOS device after a restore',
    install: {
      linux: 'sudo apt install libimobiledevice-utils',
      macos: 'brew install libimobiledevice',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'xz',
    bin: 'xz',
    group: 'android',
    purpose: 'Decompress REPLACE_XZ operations inside OTA payloads',
    install: { linux: 'sudo apt install xz-utils', macos: 'brew install xz', win32: 'winget install XZUtils.XZ' },
  },
  {
    id: 'bzip2',
    bin: 'bzip2',
    group: 'android',
    purpose: 'Decompress REPLACE_BZ operations inside OTA payloads',
    install: { linux: 'sudo apt install bzip2', macos: 'brew install bzip2', win32: 'winget install bzip2.bzip2' },
  },
  {
    id: 'lz4',
    bin: 'lz4',
    group: 'samsung',
    purpose: 'Decompress .lz4 images inside Samsung AP packages',
    install: { linux: 'sudo apt install lz4', macos: 'brew install lz4', win32: 'winget install lz4.lz4' },
  },
  {
    id: 'tsschecker',
    bin: 'tsschecker',
    group: 'ios',
    optional: true,
    purpose: 'Save SHSH2 blobs for devices with a bootrom exploit (A7-A11 era)',
    install: {
      linux: 'build https://github.com/tihmstar/tsschecker',
      macos: 'brew install tsschecker',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'scrcpy',
    bin: 'scrcpy',
    group: 'android',
    optional: true,
    purpose: 'Screen mirroring / control on the host (the mirror panel builds the command)',
    install: {
      linux: 'sudo apt install scrcpy',
      macos: 'brew install scrcpy',
      win32: 'winget install Genymobile.scrcpy',
    },
  },
  {
    id: 'heimdall',
    bin: 'heimdall',
    group: 'samsung',
    purpose: 'Samsung Download-mode flashing (open-source Odin equivalent)',
    install: {
      linux: 'sudo apt install heimdall-flash',
      macos: 'brew install heimdall',
      win32: 'use WSL2 or a Linux VM',
    },
  },
  {
    id: 'edl',
    bin: 'edl',
    group: 'qualcomm',
    purpose: 'Qualcomm 9008 / EDL flashing (bkerler/edl). Disabled unless FLASHDROID_ALLOW_EDL=1',
    install: { linux: 'pipx install edlclient', macos: 'pipx install edlclient', win32: 'pip install edlclient' },
  },
];

const cache = new Map();

function findInPath(bin) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const d of dirs) {
    const p = path.join(d, bin);
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.mode & 0o111) return p;
    } catch {
      /* not here */
    }
  }
  return null;
}

function toolInfo(id) {
  const t = TOOLS.find((x) => x.id === id);
  if (!t) return { id, available: false, path: null, purpose: 'unknown tool' };
  const hit = cache.get(id);
  if (hit && fs.existsSync(hit.path)) return hit;
  const p = findInPath(t.bin);
  const info = {
    id,
    bin: t.bin,
    group: t.group,
    purpose: t.purpose,
    optional: !!t.optional,
    available: !!p,
    path: p,
    install: t.install[process.platform] || t.install.linux,
  };
  if (p) cache.set(id, info);
  return info;
}

function allTools() {
  return TOOLS.map((t) => toolInfo(t.id));
}

function require_(id) {
  const info = toolInfo(id);
  if (!info.available) {
    const err = new Error(
      `required tool "${id}" is not installed on this host — ${info.purpose}. Install: ${info.install}`,
    );
    err.status = 501;
    err.code = 'TOOL_MISSING';
    err.tool = id;
    throw err;
  }
  return info.path;
}

/* Run a command, stream stdout/stderr line by line.
   opts: { timeoutMs, onLine(level,text), signal, env, cwd, maxBytes } */
function run(bin, args, opts = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    let killedFor = null;
    let child;
    try {
      child = spawn(bin, args, {
        env: { ...process.env, ...(opts.env || {}) },
        cwd: opts.cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      return resolve({ code: -1, stdout: '', stderr: String(e.message), ms: 0, error: String(e.message) });
    }
    if (opts.onSpawn) opts.onSpawn(child);
    const maxBytes = opts.maxBytes || 4 * 1024 * 1024;

    const pump = (stream, level) => {
      let buf = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        if (level === 'out') {
          if (stdout.length < maxBytes) stdout += chunk;
        } else if (stderr.length < maxBytes) stderr += chunk;
        buf += chunk;
        const lines = buf.split(/\r\n|\n|\r/);
        buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (t && opts.onLine) opts.onLine(level, t);
        }
      });
      stream.on('end', () => {
        const t = buf.trim();
        if (t && opts.onLine) opts.onLine(level, t);
      });
    };
    pump(child.stdout, 'out');
    pump(child.stderr, 'err');

    const timer = opts.timeoutMs
      ? setTimeout(() => {
          killedFor = 'timeout';
          try {
            child.kill('SIGKILL');
          } catch {
            /* gone */
          }
        }, opts.timeoutMs)
      : null;
    const onAbort = () => {
      killedFor = killedFor || 'cancelled';
      try {
        child.kill('SIGKILL');
      } catch {
        /* gone */
      }
    };
    if (opts.signal) {
      if (opts.signal.aborted) onAbort();
      else opts.signal.addEventListener('abort', onAbort, { once: true });
    }

    child.on('error', (e) => {
      if (timer) clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + '\n' + e.message, ms: Date.now() - started, error: e.message });
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
      resolve({ code: code == null ? -1 : code, stdout, stderr, ms: Date.now() - started, killedFor });
    });
  });
}

module.exports = { TOOLS, toolInfo, allTools, require: require_, run, findInPath };
