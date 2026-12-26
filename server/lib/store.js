'use strict';
/* Durable local state: files, jobs, hash-chained receipts, profiles.
   Nothing leaves the machine; everything is plain JSON/JSONL under ./data. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const DATA = process.env.FLASHDROID_DATA || path.join(ROOT, 'data');
const FILES = path.join(DATA, 'files');
const JOBS = path.join(DATA, 'jobs');
const RECEIPTS = path.join(DATA, 'receipts.jsonl');

function ensureDirs() {
  for (const d of [DATA, FILES, JOBS]) fs.mkdirSync(d, { recursive: true });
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
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    stream.on('data', (c) => {
      size += c.length;
      if (size > maxBytes) {
        stream.destroy();
        out.destroy();
        reject(Object.assign(new Error('file too large'), { status: 413 }));
        return;
      }
      hash.update(c);
    });
    stream.pipe(out);
    out.on('finish', resolve);
    out.on('error', reject);
    stream.on('error', reject);
  });
  const sha256 = hash.digest('hex');
  return { id, name: safe, path: dest, size, sha256, at: new Date().toISOString() };
}

function fileById(id) {
  ensureDirs();
  const hit = fs.readdirSync(FILES).find((f) => f.startsWith(id + '__'));
  if (!hit) return null;
  const p = path.join(FILES, hit);
  const st = fs.statSync(p);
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

/* ---------- receipt signing keys ----------
 * RC2 makes signing mandatory. The key pair lives in the data directory and is
 * generated on first use when no key files are configured:
 *   data/receipts-key.pem   (0600)  private key
 *   data/receipts-pub.pem           public key
 * FLASHDROID_RECEIPT_PRIVATE_KEY_FILE / FLASHDROID_RECEIPT_PUBLIC_KEY_FILE override.
 * The key sits on the same disk as the ledger: this makes tampering evident to
 * anyone who pins the public key elsewhere, it is not hardware-backed. */
const RECEIPT_PRIVATE = path.join(DATA, 'receipts-key.pem');
const RECEIPT_PUBLIC = path.join(DATA, 'receipts-pub.pem');

function receiptKeyPaths() {
  const priv = process.env.FLASHDROID_RECEIPT_PRIVATE_KEY_FILE || RECEIPT_PRIVATE;
  const pub = process.env.FLASHDROID_RECEIPT_PUBLIC_KEY_FILE || RECEIPT_PUBLIC;
  return { priv, pub };
}

function ensureReceiptKeys() {
  const { priv, pub } = receiptKeyPaths();
  if (!fs.existsSync(priv)) {
    ensureDirs();
    const pair = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(priv, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(pub, pair.publicKey.export({ type: 'spki', format: 'pem' }));
  }
  if (!fs.existsSync(pub)) {
    const publicKey = crypto.createPublicKey(fs.readFileSync(priv));
    fs.writeFileSync(pub, publicKey.export({ type: 'spki', format: 'pem' }));
  }
  return { priv, pub };
}

function appendReceipt(entry) {
  ensureDirs();
  const verified = verifyChain();
  if (!verified.ok) throw new Error('Cannot append to invalid receipt ledger');
  const prev = lastReceipt();
  const seq = prev ? prev.seq + 1 : 1;
  const prevHash = prev ? prev.hash : 'GENESIS';
  const body = { ...entry, seq, at: new Date().toISOString(), prevHash };
  delete body.hash;
  delete body.signature;
  /* Every receipt is signed. There is no unsigned path. */
  const keys = ensureReceiptKeys();
  const payload = Buffer.from(canonical(body));
  const signature = require('./trust').signReceipt(payload, fs.readFileSync(keys.priv));
  if (!require('./trust').verifyDetached(payload, signature, fs.readFileSync(keys.pub)))
    throw new Error('Receipt signing key does not match its public key — refusing to write an unverifiable receipt');
  body.signature = signature.toString('base64');
  /* The hash covers the receipt body exactly as written, minus the hash field. */
  const hash = sha256Hex(canonical(body));
  const receipt = { ...body, hash };
  fs.appendFileSync(RECEIPTS, JSON.stringify(receipt) + '\n');
  return receipt;
}

function verifyChain() {
  let all;
  try {
    all = fs.existsSync(RECEIPTS)
      ? fs
          .readFileSync(RECEIPTS, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  } catch {
    return { ok: false, reason: 'receipt ledger unreadable or malformed' };
  }
  let prevHash = 'GENESIS';
  let signed = 0;
  const publicKeyPath = receiptKeyPaths().pub;
  const publicKey = fs.existsSync(publicKeyPath) ? fs.readFileSync(publicKeyPath) : null;
  for (let i = 0; i < all.length; i++) {
    const r = all[i];
    if (!r || typeof r !== 'object' || r.seq !== i + 1)
      return { ok: false, at: i + 1, reason: 'invalid receipt sequence' };
    const { hash, ...rest } = r;
    const expect = sha256Hex(canonical(rest));
    if (r.prevHash !== prevHash)
      return { ok: false, at: r.seq, reason: `receipt ${r.seq}: prevHash does not match receipt ${r.seq - 1}` };
    if (expect !== hash)
      return { ok: false, at: r.seq, reason: `receipt ${r.seq}: content hash mismatch (record altered)` };
    if (typeof rest.signature !== 'string' || !rest.signature)
      return { ok: false, at: r.seq, reason: `receipt ${r.seq}: unsigned record — signatures are mandatory` };
    {
      const { signature, ...payload } = rest;
      if (
        !publicKey ||
        !require('./trust').verifyDetached(Buffer.from(canonical(payload)), Buffer.from(signature, 'base64'), publicKey)
      )
        return { ok: false, at: r.seq, reason: `receipt ${r.seq}: receipt signature not trusted` };
      signed++;
    }
    prevHash = hash;
  }
  return { ok: true, count: all.length, head: prevHash, signed, unsigned: all.length - signed };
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
  ensureReceiptKeys,
  receiptKeyPaths,
  readState,
  writeState,
  bump,
};
