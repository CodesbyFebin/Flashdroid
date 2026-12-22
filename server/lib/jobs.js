'use strict';
/* Job runner: one destructive operation at a time, streamed to the UI,
   cancellable, and sealed with a hash-chained receipt when it ends. */
const crypto = require('node:crypto');
const store = require('./store');

const jobs = new Map(); // id -> job (live)
const controllers = new Map(); // id -> AbortController
let queueTail = Promise.resolve(); // serialise destructive work
let hubRef = null;
let receiptsEnabled = true;

function bindHub(hub) {
  hubRef = hub;
}

function emit(type, data) {
  if (hubRef) hubRef.emit(type, data);
}

function publicJob(job) {
  return {
    id: job.id,
    kind: job.kind,
    title: job.title,
    status: job.status,
    progress: job.progress,
    phase: job.phase,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    endedAt: job.endedAt,
    device: job.device
      ? {
          id: job.device.id,
          platform: job.device.platform,
          transport: job.device.transport,
          name:
            job.device.codename ||
            job.device.productType ||
            job.device.model ||
            job.device.serial ||
            job.device.udid ||
            job.device.port,
        }
      : null,
    params: job.params,
    steps: job.steps.slice(-400),
    result: job.result || null,
    error: job.error || null,
    receipt: job.receipt || null,
    cancellable: job.status === 'running' || job.status === 'queued',
  };
}

function create(kind, title, { params = {}, device = null, planId = null } = {}) {
  const job = {
    id: crypto.randomBytes(8).toString('hex'),
    kind,
    title,
    params,
    device,
    planId,
    status: 'queued',
    progress: 0,
    phase: 'queued',
    createdAt: new Date().toISOString(),
    startedAt: null,
    endedAt: null,
    steps: [],
    result: null,
    error: null,
  };
  jobs.set(job.id, job);
  store.saveJob(job);
  emit('job', publicJob(job));
  return job;
}

function ctxFor(job) {
  const controller = new AbortController();
  controllers.set(job.id, controller);
  let lastSave = 0;
  const touch = (force) => {
    const now = Date.now();
    if (force || now - lastSave > 400) {
      lastSave = now;
      store.saveJob(job);
      emit('job', publicJob(job));
    }
  };
  return {
    signal: controller.signal,
    log(level, msg) {
      job.steps.push({ at: new Date().toISOString(), level, msg: String(msg).slice(0, 4000) });
      if (job.steps.length > 4000) job.steps.splice(0, job.steps.length - 4000);
      touch(false);
    },
    progress(pct, phase) {
      job.progress = Math.max(0, Math.min(100, Math.round(pct)));
      if (phase) job.phase = phase;
      touch(false);
    },
    register(child) {
      controller.signal.addEventListener(
        'abort',
        () => {
          try {
            child.kill('SIGKILL');
          } catch {
            /* already gone */
          }
        },
        { once: true },
      );
    },
    touch,
  };
}

/* Run a job through `runner(job, ctx)`. Destructive jobs are serialised so two
   flashes can never hit the same phone at once. */
function start(job, runner) {
  const run = async () => {
    if (job.status === 'cancelled') return;
    const ctx = ctxFor(job);
    job.status = 'running';
    job.startedAt = new Date().toISOString();
    job.phase = 'starting';
    ctx.touch(true);
    let result = null;
    let error = null;
    try {
      result = await runner(job, ctx);
      job.status = ctx.signal.aborted ? 'cancelled' : 'done';
      if (job.status === 'done') job.progress = 100;
      job.phase = job.status === 'done' ? 'finished' : 'cancelled';
    } catch (e) {
      error = e && e.message ? e.message : String(e);
      job.status = ctx.signal.aborted ? 'cancelled' : 'failed';
      job.phase = job.status;
      job.error = error;
      ctx.log('FAIL', error);
    }
    job.result = result || null;
    job.endedAt = new Date().toISOString();
    controllers.delete(job.id);
    ctx.touch(true);

    if (receiptsEnabled) {
      try {
        const receipt = store.appendReceipt({
          kind: job.kind,
          title: job.title,
          device: job.device
            ? {
                platform: job.device.platform,
                transport: job.device.transport,
                name:
                  job.device.codename ||
                  job.device.productType ||
                  job.device.model ||
                  job.device.serial ||
                  job.device.udid ||
                  job.device.port,
                serial: job.device.serial || job.device.udid || null,
              }
            : null,
          params: job.params,
          planId: job.planId,
          status: job.status,
          result: job.result,
          error: job.error,
          logTail: job.steps.slice(-12).map((s) => `${s.level} ${s.msg}`),
        });
        job.receipt = { seq: receipt.seq, hash: receipt.hash };
        store.saveJob(job);
      } catch (e) {
        emit('log', { level: 'WARN', msg: 'receipt write failed: ' + e.message });
      }
    }
    emit('job', publicJob(job));
  };
  queueTail = queueTail.then(run, run);
  return job;
}

function get(id) {
  const live = jobs.get(id);
  if (live) return publicJob(live);
  const stored = store.loadJob(id);
  return stored ? publicJob(stored) : null;
}

function list(limit = 30) {
  const live = [...jobs.values()].map(publicJob);
  const liveIds = new Set(live.map((j) => j.id));
  const stored = store
    .listJobs(limit)
    .filter((j) => !liveIds.has(j.id))
    .map(publicJob);
  return [...live, ...stored].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
}

function cancel(id) {
  const c = controllers.get(id);
  const job = jobs.get(id);
  if (!c || !job) return false;
  job.status = 'cancelled';
  job.phase = 'cancelling';
  c.abort();
  emit('job', publicJob(job));
  return true;
}

function activeCount() {
  return [...jobs.values()].filter((j) => j.status === 'running' || j.status === 'queued').length;
}

module.exports = {
  bindHub,
  create,
  start,
  get,
  list,
  cancel,
  publicJob,
  activeCount,
  setReceipts: (v) => {
    receiptsEnabled = v;
  },
};
