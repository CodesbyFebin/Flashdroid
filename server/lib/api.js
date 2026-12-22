'use strict';
/* HTTP API. The browser only ever talks to this; all device I/O happens here. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { sendJson, readJson, parseUrl } = require('./http');
const tools = require('./tools');
const store = require('./store');
const safety = require('./safety');
const jobs = require('./jobs');
const android = require('./providers/android');
const ios = require('./providers/ios');
const samsung = require('./providers/samsung');
const sim = require('./providers/sim');
const usb = require('./usb');
const pkgLib = require('./package');
const guards = require('./request-safety');

const VERSION = require('../../package.json').version;
const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');

const session = { device: null, at: null };
const hooks = { watcher: null };
function setWatcher(fn) {
  hooks.watcher = fn;
}

const READ_ONLY = new Set([
  'adb.backup',
  'adb.pull',
  'android.payload-extract',
  'samsung.print-pit',
  'ios.shsh-save',
  'sim.demo',
]);
const RUNNERS = { ...android.runners, ...ios.runners, ...samsung.runners, ...sim.runners };

function providerFor(kind) {
  if (kind.startsWith('fastboot.') || kind.startsWith('adb.')) return 'android';
  if (kind.startsWith('ios.')) return 'ios';
  if (kind.startsWith('samsung.')) return 'samsung';
  if (kind.startsWith('qualcomm.')) return 'qualcomm';
  return 'sim';
}

async function discover({ detail = false } = {}) {
  const [a, i, s, q] = await Promise.all([
    android.list({ detail }).catch(() => []),
    ios.list({ detail }).catch(() => []),
    samsung.listSamsung().catch(() => []),
    samsung.listEdl().catch(() => []),
  ]);
  return {
    android: a,
    ios: i,
    samsung: s,
    qualcomm: q,
    sim: process.env.FLASHDROID_ENABLE_TRAINING === '1' ? sim.list() : [],
  };
}

/* OS-level view of the USB bus. Observation only — see server/lib/usb.js. */
async function usbInventory() {
  const inv = await usb.inventory();
  return { entries: inv.entries, source: inv.source, error: inv.error || null, at: new Date().toISOString() };
}

async function resolveDevice(deviceId) {
  const all = await discover({ detail: true });
  const flat = [...all.android, ...all.ios, ...all.samsung, ...all.qualcomm, ...all.sim];
  return flat.find((d) => d.id === deviceId) || null;
}

function fail(res, status, message, extra = {}) {
  sendJson(res, status, { ok: false, error: message, ...extra });
}

function wrap(fn) {
  return async (req, res, params) => {
    try {
      await fn(req, res, params);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error('[api]', e);
      fail(res, status, e.message || String(e), { code: e.code || null, tool: e.tool || null });
    }
  };
}

function routes(router) {
  /* ---------- health / capabilities ---------- */
  router.get(
    '/api/health',
    wrap(async (req, res) => {
      const list = tools.allTools();
      const missing = list.filter((t) => !t.available);
      sendJson(res, 200, {
        ok: true,
        version: VERSION,
        build: BUILD,
        host: { platform: process.platform, node: process.version, cwd: process.cwd() },
        dataDir: store.DATA,
        edlEnabled: samsung.edlEnabled(),
        /* device watcher: interval, last scan, which USB backend answered */
        watcher: hooks.watcher ? hooks.watcher() : null,
        experimentalWrites: process.env.FLASHDROID_ENABLE_EXPERIMENTAL_WRITES === '1',
        trainingEnabled: process.env.FLASHDROID_ENABLE_TRAINING === '1',
        tools: list,
        ready: {
          android:
            list.some((t) => t.id === 'adb' && t.available) && list.some((t) => t.id === 'fastboot' && t.available),
          ios: list.filter((t) => t.group === 'ios' && !t.optional).every((t) => t.available),
          samsung: list.some((t) => t.id === 'heimdall' && t.available),
          qualcomm: list.some((t) => t.id === 'edl' && t.available) && samsung.edlEnabled(),
        },
        missingTools: missing.map((t) => ({ id: t.id, purpose: t.purpose, install: t.install })),
        session: session.device ? { id: session.device.id, at: session.at } : null,
      });
    }),
  );

  /* ---------- devices ---------- */
  router.get(
    '/api/devices',
    wrap(async (req, res) => {
      const url = parseUrl(req);
      const detail = url.searchParams.get('detail') === '1';
      const [devices, inventory] = await Promise.all([discover({ detail }), usbInventory()]);
      sendJson(res, 200, {
        ok: true,
        devices,
        /* what the OS sees, including phones that have not authorised adb yet */
        usb: inventory.entries,
        usbSource: inventory.source,
        session: session.device ? session.device.id : null,
        at: new Date().toISOString(),
      });
    }),
  );

  router.get(
    '/api/usb',
    wrap(async (req, res) => {
      const inventory = await usbInventory();
      sendJson(res, 200, {
        ok: true,
        entries: inventory.entries,
        source: inventory.source,
        error: inventory.error,
        at: inventory.at,
        note: 'Observation only: a row here never authorises a device or starts a job.',
      });
    }),
  );

  router.get(
    '/api/devices/:id',
    wrap(async (req, res, p) => {
      const d = await resolveDevice(p.id);
      if (!d) return fail(res, 404, 'device not found — reconnect it and refresh');
      sendJson(res, 200, { ok: true, device: d });
    }),
  );

  router.post(
    '/api/connect',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const d = await resolveDevice(body.id);
      if (!d) return fail(res, 404, 'device not found');
      session.device = d;
      session.at = new Date().toISOString();
      sendJson(res, 200, { ok: true, device: d, session: session.at });
    }),
  );

  router.post(
    '/api/disconnect',
    wrap(async (req, res) => {
      session.device = null;
      session.at = null;
      sendJson(res, 200, { ok: true });
    }),
  );

  /* ---------- read-only device queries ---------- */
  router.post(
    '/api/fastboot/raw',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const serial = body.serial || (session.device && session.device.serial);
      if (!serial) return fail(res, 400, 'no fastboot serial — connect a device in bootloader mode first');
      let args = Array.isArray(body.args)
        ? body.args.map(String)
        : String(body.cmd || '')
            .split(/\s+/)
            .filter(Boolean);
      if (args.length === 1 && /^getvar:[a-zA-Z0-9_.:-]+$/.test(args[0])) args = ['getvar', args[0].slice(7)];
      if (!guards.serialName(serial) || !guards.fastbootReadOnly(args))
        return fail(res, 400, 'Only exact read-only Fastboot commands are allowed');
      const device = await resolveDevice('fastboot:' + serial);
      if (!device || !['fastboot', 'fastbootd'].includes(device.transport))
        return fail(res, 409, 'Fastboot target is not connected');
      const out = await android.fastbootRaw(serial, args);
      sendJson(res, 200, { ok: out.code === 0, ...out });
    }),
  );

  router.post(
    '/api/adb/shell',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const serial = body.serial || (session.device && session.device.serial);
      if (!serial) return fail(res, 400, 'no adb serial — connect a device with USB debugging first');
      const cmd = String(body.cmd || '').trim();
      if (!cmd) return fail(res, 400, 'command is required');
      /* Read-only shell: writes/deletes/installs must go through a planned job so
       the safety gates and the receipt chain always apply. */
      if (!guards.serialName(serial) || !guards.adbReadOnly(cmd))
        return fail(
          res,
          400,
          'Only allowlisted read-only ADB diagnostics are permitted; use a reviewed job for changes.',
        );
      const device = await resolveDevice('adb:' + serial);
      if (!device || device.state !== 'device') return fail(res, 409, 'ADB target is not authorized and connected');
      const out = await android.adbShell(serial, cmd);
      sendJson(res, 200, { ok: out.code === 0, ...out });
    }),
  );

  /* ---------- firmware uploads ---------- */
  router.put(
    '/api/files/:name',
    wrap(async (req, res, p) => {
      const meta = await store.saveUpload(p.name, req);
      sendJson(res, 200, {
        ok: true,
        file: { id: meta.id, name: meta.name, size: meta.size, sha256: meta.sha256, at: meta.at },
      });
    }),
  );

  router.get(
    '/api/files/:id',
    wrap(async (req, res, p) => {
      const f = store.fileById(p.id);
      if (!f) return fail(res, 404, 'file not found on the server');
      const sha256 = await store.hashFile(f.path);
      sendJson(res, 200, { ok: true, file: { ...f, path: undefined, sha256 } });
    }),
  );

  router.get(
    '/api/files/:id/download',
    wrap(async (req, res, p) => {
      const f = store.fileById(p.id);
      if (!f) return fail(res, 404, 'file not found');
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': f.size,
        'content-disposition': `attachment; filename="${f.name}"`,
      });
      fs.createReadStream(f.path).pipe(res);
    }),
  );

  /* ---------- package inspection (no device, no writes) ---------- */
  router.post(
    '/api/inspect',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const f = body.fileId ? store.fileById(body.fileId) : null;
      if (!f) return fail(res, 404, 'upload the package first (PUT /api/files/:name)');
      const pkg = await pkgLib.inspectFile(f.path, { name: f.name });
      sendJson(res, 200, { ok: true, file: { id: f.id, name: f.name, size: f.size }, package: pkg });
    }),
  );

  router.get(
    '/api/extracted',
    wrap(async (req, res) => {
      const root = path.join(store.DATA, 'extracted');
      const out = [];
      const walk = (dir, depth = 0) => {
        if (depth > 2 || !fs.existsSync(dir)) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) walk(full, depth + 1);
          else {
            const st = fs.statSync(full);
            out.push({
              name: e.name,
              path: full,
              size: st.size,
              at: st.mtime.toISOString(),
              partition: pkgLib.partitionFromName(e.name),
            });
          }
        }
      };
      walk(root);
      sendJson(res, 200, { ok: true, images: out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200) });
    }),
  );

  /* ---------- plan (dry run + gates) ---------- */
  router.post(
    '/api/plan',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const kind = String(body.kind || '');
      const op = safety.OPS[kind];
      if (!Object.hasOwn(safety.OPS, kind)) return fail(res, 400, `unknown operation "${kind}"`);
      const params =
        body.params && typeof body.params === 'object' && !Array.isArray(body.params) ? { ...body.params } : {};
      if (!READ_ONLY.has(kind) && process.env.FLASHDROID_ENABLE_EXPERIMENTAL_WRITES !== '1')
        return fail(res, 403, 'Experimental device writes are disabled on this host');
      // Preserve the legacy and React nested artifact references, but resolve and
      // bind them identically to top-level references. Conflicting references fail.
      if (body.fileId && params.fileId && body.fileId !== params.fileId)
        return fail(res, 400, 'Conflicting file references');
      if (body.serverFile && params.serverFile && body.serverFile !== params.serverFile)
        return fail(res, 400, 'Conflicting extracted file references');
      const fileId = body.fileId || params.fileId;
      const serverFile = body.serverFile || params.serverFile;
      if (fileId && serverFile) return fail(res, 400, 'Choose only one artifact reference');
      delete params.fileId;
      delete params.serverFile;
      const deviceId = body.deviceId || (session.device && session.device.id);
      const device = deviceId ? await resolveDevice(deviceId) : null;
      if (device && device.transport === 'sim' && kind !== 'sim.demo')
        return fail(res, 400, 'Training devices cannot execute real operations');
      guards.validateTarget(op, device, params);
      guards.validateParams(kind, params, safety.PROTECTED_PARTITIONS);
      if (kind === 'qualcomm.flash' && (!params.loaderId || !params.rawprogramId))
        return fail(res, 400, 'EDL requires loader and rawprogram uploads');
      let file = fileId ? store.fileById(fileId) : null;
      if (fileId && !file) return fail(res, 404, 'uploaded file not found — re-upload it');
      /* A partition image already extracted from a payload lives in data/extracted. */
      if (!file && serverFile) {
        file = guards.extractedFile(store.DATA, serverFile);
        params.serverFile = file.path;
      }
      let pkg = null;
      if (file && file.path) {
        try {
          pkg = await pkgLib.inspectFile(file.path, { name: file.name });
        } catch (e) {
          pkg = {
            kind: 'unknown',
            name: file.name,
            size: file.size,
            warnings: ['inspection failed: ' + e.message],
            partitions: [],
          };
        }
      }
      if (file) {
        const sha256 = await store.hashFile(file.path);
        file.sha256 = sha256;
        if (body.expectedSha256) params.expectedSha256 = String(body.expectedSha256).toLowerCase();
        if (body.hashAcknowledged) params.hashAcknowledged = true;
        if (fileId) {
          params.fileId = fileId;
          params.fileName = file.name;
          params.fileSize = file.size;
        }
      }
      if (body.batteryAcknowledged) params.batteryAcknowledged = true;
      if (body.antiRollback) params.antiRollback = String(body.antiRollback);
      if (body.expectCodename) params.expectCodename = String(body.expectCodename);

      const extraFileIds =
        kind === 'samsung.flash'
          ? params.partitions.map((p) => p.fileId)
          : kind === 'qualcomm.flash'
            ? [params.loaderId, params.rawprogramId, params.patchId].filter(Boolean)
            : [];
      delete params.extraArtifactHashes;
      if (extraFileIds.length) {
        params.extraArtifactHashes = {};
        for (const id of extraFileIds) {
          const extra = store.fileById(id);
          if (!extra) return fail(res, 404, 'Referenced firmware artifact not uploaded');
          params.extraArtifactHashes[id] = await store.hashFile(extra.path);
        }
      }
      if (kind === 'ios.restore' && params.latest && file)
        return fail(res, 400, 'Select either an explicit IPSW or latest signed firmware, not both');
      const plan = safety.createPlan({ kind, params, device, file, consent: body.consent || {}, pkg });
      if (plan.blocked.length) {
        const reasons = plan.gates
          .filter((g) => !g.pass)
          .map((g) => `${g.label}: ${g.detail}`)
          .join(' | ');
        return sendJson(res, 409, { ok: false, error: `safety gates blocked this operation — ${reasons}`, plan });
      }
      sendJson(res, 200, { ok: true, plan });
    }),
  );

  /* ---------- jobs ---------- */
  router.post(
    '/api/jobs',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const plan = safety.consumePlan(String(body.planId || ''), body.word, body.params);
      const device = await resolveDevice(plan.device && plan.device.id);
      if (!device && safety.OPS[plan.kind].transport !== 'any')
        return fail(res, 409, 'the device from this plan is no longer connected — nothing was executed');
      /* Execution-time re-check: the plan was made up to 10 minutes ago, so the
       battery and the device identity are read again right now. */
      if (
        plan.op.destructive &&
        device &&
        device.battery !== null &&
        device.battery !== undefined &&
        Number(device.battery) < safety.MIN_BATTERY
      ) {
        return fail(
          res,
          409,
          `battery is now ${device.battery}% — below the ${safety.MIN_BATTERY}% floor. Charge the device and create a new plan.`,
        );
      }
      let file = plan.params.fileId ? store.fileById(plan.params.fileId) : null;
      if (plan.params.fileId && !file)
        return fail(res, 409, 'the uploaded image is gone from the server — re-upload and re-plan');
      if (!file && plan.params.serverFile) {
        file = guards.extractedFile(store.DATA, plan.params.serverFile);
      }
      if (file) file.sha256 = await store.hashFile(file.path);
      if ((plan.artifactSha256 || null) !== (file?.sha256 || null))
        return fail(res, 409, 'Artifact changed after review — create a new plan');
      const runner = RUNNERS[plan.kind];
      if (!runner) return fail(res, 400, `no runner for ${plan.kind}`);
      const job = jobs.create(plan.kind, plan.op.label, { params: plan.params, device, planId: plan.id });
      jobs.start(job, async (j, ctx) => {
        const fresh = plan.device ? await resolveDevice(plan.device.id) : null;
        guards.validateTarget(safety.OPS[plan.kind], fresh, { ...plan.params });
        if (
          plan.device &&
          (!fresh ||
            fresh.transport !== plan.device.transport ||
            (fresh.codename || fresh.productType || fresh.model || fresh.serial || fresh.udid || fresh.port) !==
              plan.device.name)
        ) {
          throw new Error('Device identity or transport changed while queued; re-plan');
        }
        for (const [id, hash] of Object.entries(plan.params.extraArtifactHashes || {})) {
          const extra = store.fileById(id);
          if (!extra || (await store.hashFile(extra.path)) !== hash)
            throw new Error('Referenced artifact changed while queued; re-plan');
        }
        if (Date.now() >= plan.expiresAt) throw new Error('Plan expired while queued; re-plan');
        if (file && (await store.hashFile(file.path)) !== plan.artifactSha256)
          throw new Error('Artifact changed while queued; re-plan');
        const checks = safety.createPlan({
          kind: plan.kind,
          params: plan.params,
          device: fresh,
          file,
          consent: plan.consent,
          pkg: file ? await pkgLib.inspectFile(file.path, { name: file.name }) : null,
        });
        safety.plans.delete(checks.id);
        if (checks.blocked.length)
          throw new Error('Fresh safety gates refused execution: ' + checks.blocked.join(', '));
        j.device = fresh;
        return runner(j, ctx, file);
      });
      sendJson(res, 202, {
        ok: true,
        job: jobs.publicJob(job),
        plan: { id: plan.id, steps: plan.steps, word: plan.word },
      });
    }),
  );

  router.get(
    '/api/jobs',
    wrap(async (req, res) => {
      const url = parseUrl(req);
      sendJson(res, 200, { ok: true, jobs: jobs.list(Number(url.searchParams.get('limit') || 30)) });
    }),
  );

  router.get(
    '/api/jobs/:id',
    wrap(async (req, res, p) => {
      const job = jobs.get(p.id);
      if (!job) return fail(res, 404, 'job not found');
      sendJson(res, 200, { ok: true, job });
    }),
  );

  router.post(
    '/api/jobs/:id/cancel',
    wrap(async (req, res, p) => {
      const ok = jobs.cancel(p.id);
      if (!ok) return fail(res, 409, 'job is not running');
      sendJson(res, 200, { ok: true });
    }),
  );

  /* ---------- receipts ---------- */
  router.get(
    '/api/receipts',
    wrap(async (req, res) => {
      const all = store.readReceipts();
      sendJson(res, 200, { ok: true, receipts: all.slice(-200).reverse(), verify: store.verifyChain() });
    }),
  );

  router.get(
    '/api/receipts/verify',
    wrap(async (req, res) => {
      sendJson(res, 200, { ok: true, ...store.verifyChain() });
    }),
  );

  router.get(
    '/api/receipts/export',
    wrap(async (req, res) => {
      const all = store.readReceipts();
      const body = JSON.stringify(
        { exportedAt: new Date().toISOString(), verify: store.verifyChain(), receipts: all },
        null,
        2,
      );
      res.writeHead(200, {
        'content-type': 'application/json',
        'content-disposition': 'attachment; filename="flashdroid-receipts.json"',
      });
      res.end(body);
    }),
  );

  /* ---------- backups listing ---------- */
  router.get(
    '/api/backups',
    wrap(async (req, res) => {
      const dir = path.join(store.DATA, 'backups');
      const out = [];
      const walk = (d, depth = 0) => {
        if (depth > 2 || !fs.existsSync(d)) return;
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, e.name);
          if (e.isDirectory()) {
            out.push({ path: path.relative(store.DATA, full), dir: true });
            walk(full, depth + 1);
          } else {
            const st = fs.statSync(full);
            out.push({ path: path.relative(store.DATA, full), size: st.size });
          }
        }
      };
      walk(dir);
      sendJson(res, 200, { ok: true, backups: out.slice(0, 500) });
    }),
  );

  /* ---------- generic record store (checklists, profiles, history) ---------- */
  const RECORDS = path.join(store.DATA, 'records');
  const recPath = (c) => path.join(RECORDS, String(c).replace(/[^\w-]/g, '_') + '.json');
  const readRecs = (c) => {
    try {
      return JSON.parse(fs.readFileSync(recPath(c), 'utf8'));
    } catch {
      return [];
    }
  };
  const writeRecs = (c, list) => {
    fs.mkdirSync(RECORDS, { recursive: true });
    fs.writeFileSync(recPath(c), JSON.stringify(list, null, 2));
  };

  router.get(
    '/api/records',
    wrap(async (req, res) => {
      const url = parseUrl(req);
      const c = url.searchParams.get('collection') || 'default';
      const limit = Number(url.searchParams.get('limit') || 200);
      sendJson(res, 200, { records: readRecs(c).slice(-limit).reverse() });
    }),
  );

  router.post(
    '/api/records',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const c = body.collection || 'default';
      const list = readRecs(c);
      const rec = {
        id: 'rec-' + crypto.randomBytes(6).toString('hex'),
        at: new Date().toISOString(),
        ...(body.value || {}),
      };
      list.push(rec);
      writeRecs(c, list.slice(-2000));
      sendJson(res, 200, rec);
    }),
  );

  router.post(
    '/api/records/replace',
    wrap(async (req, res) => {
      const body = await readJson(req);
      const c = body.collection || 'default';
      const list = readRecs(c);
      const i = list.findIndex((r) => r.id === body.id);
      if (i < 0) return fail(res, 404, 'record not found');
      list[i] = { ...list[i], ...(body.value || {}) };
      writeRecs(c, list);
      sendJson(res, 200, list[i]);
    }),
  );

  return router;
}

module.exports = {
  setWatcher,
  usbInventory,
  usbDiff: usb.diff, routes, discover, resolveDevice, session, VERSION, BUILD, RUNNERS, providerFor };
