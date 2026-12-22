'use strict';
/* Durable local state: files, jobs, hash-chained receipts, profiles.
   Nothing leaves the machine; everything is plain JSON/JSONL under ./data. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const ROOT = path.resolve(__dirname, '..', '..');
const DATA = path.resolve(process.env.FLASHDROID_DATA || path.join(ROOT, 'data'));
const FILES = path.join(DATA, 'files');
const JOBS = path.join(DATA, 'jobs');
const RECEIPTS = path.join(DATA, 'receipts.jsonl');

function ensureDirs() {
  for (const d of [DATA, FILES, JOBS]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
}

/* ---------- canonical JSON (stable key order) for hashing ---------- */
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  /* undefined values are dropped: a JSON round-trip would drop them too, and the
     plan digest must survive that round-trip unchanged. */
  const keys = Object.keys(value)
    .filter((k) => value[k] !== undefined)
    .sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
}
function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/* ---------- uploaded firmware images ---------- */
async function saveUpload(name, stream, { maxBytes = 8 * 1024 * 1024 * 1024 } = {}) {
  ensureDirs();
  const safe =
    path
      .basename(name)
      .replace(/[^\w.\-+() ]/g, '_')
      .slice(0, 180) || 'upload.bin';
  const id = crypto.randomBytes(8).toString('hex');
  const dest = path.join(FILES, `${id}__${safe}`);
  const hash = crypto.createHash('sha256');
  let size = 0;
  // A partial stream is never discoverable as a completed upload.
  const temp = path.join(FILES, '.' + id + '.partial');
  try {
    await pipeline(
      stream,
      new Transform({
        transform(chunk, encoding, callback) {
          size += chunk.length;
          if (size > maxBytes) return callback(Object.assign(new Error('file too large'), { status: 413 }));
          hash.update(chunk);
          callback(null, chunk);
        },
      }),
      fs.createWriteStream(temp, { flags: 'wx', mode: 0o600 }),
    );
    fs.renameSync(temp, dest);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
  const sha256 = hash.digest('hex');
  return { id, name: safe, path: dest, size, sha256, at: new Date().toISOString() };
}

function fileById(id) {
  ensureDirs();
  if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) return null;
  const hit = fs.readdirSync(FILES).find((f) => f.startsWith(id + '__'));
  if (!hit) return null;
  const p = path.join(FILES, hit);
  const st = fs.lstatSync(p);
  if (!st.isFile()) return null;
  return { id, name: hit.slice(id.length + 2), path: p, size: st.size };
}

async function hashFile(p) {
  const hash = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    const s = fs.createReadStream(p);
    s.on('data', (c) => hash.update(c));
    s.on('end', resolve);
    s.on('error', reject);
  });
  return hash.digest('hex');
}

/* ---------- jobs ---------- */
function jobPath(id) {
  return path.join(JOBS, id + '.json');
}
function saveJob(job) {
  ensureDirs();
  try {
    fs.writeFileSync(jobPath(job.id), JSON.stringify(job, null, 2));
  } catch {
    /* disk full — job stays in memory */
  }
}
function loadJob(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) return null;
  try {
    return JSON.parse(fs.readFileSync(jobPath(id), 'utf8'));
  } catch {
    return null;
  }
}
function listJobs(limit = 30) {
  ensureDirs();
  return fs
    .readdirSync(JOBS)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(JOBS, f), 'utf8'));
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, limit);
}

/* ---------- receipts: append-only, hash-chained ---------- */
function readReceipts() {
  ensureDirs();
  if (!fs.existsSync(RECEIPTS)) return [];
  return fs
    .readFileSync(RECEIPTS, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function lastReceipt() {
  const all = readReceipts();
  return all.length ? all[all.length - 1] : null;
}

function appendReceipt(entry) {
  ensureDirs();
  if (!verifyChain().ok) throw new Error('Receipt chain is corrupt; preserve it for review before appending');
  const prev = lastReceipt();
  const seq = prev ? prev.seq + 1 : 1;
  const prevHash = prev ? prev.hash : 'GENESIS';
  const body = { seq, at: new Date().toISOString(), ...entry, prevHash };
  /* The hash covers the receipt body exactly as written, minus the hash field. */
  const hash = sha256Hex(canonical(body));
  const receipt = { ...body, hash };
  fs.appendFileSync(RECEIPTS, JSON.stringify(receipt) + '\n');
  return receipt;
}

function verifyChain() {
  // Malformed lines are evidence of corruption, not ignorable whitespace.
  let all;
  try {
    all = fs.existsSync(RECEIPTS) ? fs.readFileSync(RECEIPTS, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [];
  } catch {
    return { ok: false, reason: 'malformed receipt log' };
  }
  let prevHash = 'GENESIS';
  for (let i = 0; i < all.length; i++) {
    const r = all[i];
    if (!r || r.seq !== i + 1) return { ok: false, at: i + 1, reason: 'invalid receipt sequence' };
    const { hash, ...rest } = r;
    const expect = sha256Hex(canonical(rest));
    if (r.prevHash !== prevHash)
      return { ok: false, at: r.seq, reason: `receipt ${r.seq}: prevHash does not match receipt ${r.seq - 1}` };
    if (expect !== hash)
      return { ok: false, at: r.seq, reason: `receipt ${r.seq}: content hash mismatch (record altered)` };
    prevHash = hash;
  }
  return { ok: true, count: all.length, head: prevHash };
}

/* ---------- small settings blob (profiles, consent history) ---------- */
const STATE = path.join(DATA, 'state.json');
function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE, 'utf8'));
  } catch {
    return { profiles: [], consent: [], counters: {} };
  }
}
function writeState(s) {
  ensureDirs();
  fs.writeFileSync(STATE, JSON.stringify(s, null, 2));
  return s;
}
function bump(key) {
  const s = readState();
  s.counters = s.counters || {};
  s.counters[key] = (s.counters[key] || 0) + 1;
  writeState(s);
  return s.counters[key];
}

module.exports = {
  ROOT,
  DATA,
  FILES,
  canonical,
  sha256Hex,
  ensureDirs,
  saveUpload,
  fileById,
  hashFile,
  saveJob,
  loadJob,
  listJobs,
  readReceipts,
  appendReceipt,
  verifyChain,
  readState,
  writeState,
  bump,
};
