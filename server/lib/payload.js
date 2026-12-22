'use strict';
/* Android OTA payload.bin (CrAU) reader and extractor.
   Random-access: only the bytes an operation needs are read, so a 3 GB payload
   extracts without loading it into memory. Supports REPLACE, ZERO, DISCARD,
   REPLACE_XZ and REPLACE_BZ (the last two through the host's xz/bzip2, which
   every desktop already has). Delta/incremental operations are refused by name
   instead of producing a silently wrong image. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const OP = {
  0: 'REPLACE',
  1: 'REPLACE_BZ',
  2: 'MOVE',
  3: 'BSDIFF',
  4: 'SOURCE_COPY',
  5: 'SOURCE_BSDIFF',
  6: 'ZERO',
  7: 'DISCARD',
  8: 'REPLACE_XZ',
  9: 'PUFFDIFF',
  10: 'BROTLI_BSDIFF',
  11: 'ZUCCHINI',
  12: 'LZ4DIFF_BSDIFF',
  13: 'LZ4DIFF_PUFFDIFF',
};
const FULL_ONLY = new Set([0, 1, 6, 7, 8]);

/* ---------------- protobuf ---------------- */
function readVarint(buf, i) {
  let result = 0;
  let shift = 0;
  while (i < buf.length) {
    const b = buf[i++];
    result += (b & 0x7f) * Math.pow(2, shift);
    if ((b & 0x80) === 0) return [result, i];
    shift += 7;
    if (shift > 63) break;
  }
  throw new Error('truncated varint');
}

function pbFields(buf) {
  const out = [];
  let i = 0;
  while (i < buf.length) {
    let key;
    [key, i] = readVarint(buf, i);
    const num = Math.floor(key / 8);
    const wt = key & 7;
    if (wt === 0) {
      let v;
      [v, i] = readVarint(buf, i);
      out.push({ num, wt, value: v });
    } else if (wt === 2) {
      let len;
      [len, i] = readVarint(buf, i);
      out.push({ num, wt, value: buf.subarray(i, i + len) });
      i += len;
    } else if (wt === 5) {
      out.push({ num, wt, value: buf.readUInt32LE(i) });
      i += 4;
    } else if (wt === 1) {
      out.push({ num, wt, value: buf.readBigUInt64LE(i) });
      i += 8;
    } else throw new Error('unsupported protobuf wire type ' + wt);
  }
  return out;
}

const first = (fields, num) => fields.find((f) => f.num === num);
const all = (fields, num) => fields.filter((f) => f.num === num);

function parseManifest(buf) {
  const top = pbFields(buf);
  const blockSize = Number((first(top, 3) || {}).value) || 4096;
  const minorVersion = Number((first(top, 12) || {}).value) || 0;
  const partitions = all(top, 13)
    .map((p) => {
      const f = pbFields(p.value);
      const name = (first(f, 1) || {}).value ? first(f, 1).value.toString('utf8') : '';
      const info = first(f, 7) || first(f, 6);
      let size = 0;
      let hash = null;
      if (info && info.wt === 2) {
        const pf = pbFields(info.value);
        size = Number((first(pf, 1) || {}).value) || 0;
        const h = first(pf, 2);
        if (h) hash = Buffer.from(h.value).toString('hex');
      }
      const ops = all(f, 8).map((o) => {
        const of = pbFields(o.value);
        const type = Number((first(of, 1) || {}).value);
        const extents = all(of, 6).map((e) => {
          const ef = pbFields(e.value);
          return {
            startBlock: Number((first(ef, 1) || {}).value) || 0,
            numBlocks: Number((first(ef, 2) || {}).value) || 0,
          };
        });
        const sha = first(of, 8);
        return {
          type,
          typeName: OP[type] || 'TYPE_' + type,
          dataOffset: Number((first(of, 2) || {}).value) || 0,
          dataLength: Number((first(of, 3) || {}).value) || 0,
          extents,
          dataSha256: sha ? Buffer.from(sha.value).toString('hex') : null,
        };
      });
      return { name, size, hash, ops };
    })
    .filter((p) => p.name);
  return { blockSize, minorVersion, partitions };
}

function parsePayload(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const head = Buffer.alloc(24);
    fs.readSync(fd, head, 0, 24, 0);
    if (head.toString('latin1', 0, 4) !== 'CrAU') throw new Error('not an Android OTA payload (missing CrAU magic)');
    const version = Number(head.readBigUInt64BE(4));
    const manifestSize = Number(head.readBigUInt64BE(12));
    const sigSize = version >= 2 ? head.readUInt32BE(20) : 0;
    if (!manifestSize || manifestSize > 64 * 1024 * 1024)
      throw new Error('implausible payload manifest size: ' + manifestSize);
    const manifestBuf = Buffer.alloc(manifestSize);
    fs.readSync(fd, manifestBuf, 0, manifestSize, 24);
    const manifest = parseManifest(manifestBuf);
    const dataStart = 24 + manifestSize + sigSize;
    const fileSize = fs.statSync(filePath).size;
    if (
      version !== 2 ||
      dataStart > fileSize ||
      !Number.isSafeInteger(manifest.blockSize) ||
      manifest.blockSize < 512 ||
      manifest.blockSize > 65536
    )
      throw new Error('Invalid payload geometry');
    const names = new Set();
    for (const part of manifest.partitions) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(part.name) || names.has(part.name))
        throw new Error('Invalid or duplicate payload partition name');
      names.add(part.name);
      if (!Number.isSafeInteger(part.size) || part.size < 0 || part.size > 8 * 1024 ** 3)
        throw new Error('Invalid payload partition size');
      for (const op of part.ops) {
        if (
          !Number.isSafeInteger(op.dataOffset) ||
          !Number.isSafeInteger(op.dataLength) ||
          op.dataOffset < 0 ||
          op.dataLength < 0 ||
          op.dataLength > 128 * 1024 ** 2 ||
          op.dataOffset + op.dataLength > fileSize - dataStart
        )
          throw new Error('Invalid payload operation range');
        for (const e of op.extents) {
          const end = (e.startBlock + e.numBlocks) * manifest.blockSize;
          if (!Number.isSafeInteger(end) || e.startBlock < 0 || e.numBlocks < 1 || end > (part.size || 8 * 1024 ** 3))
            throw new Error('Invalid payload extent');
        }
      }
    }
    return { version, manifestSize, sigSize, dataStart, fileSize: fs.statSync(filePath).size, ...manifest };
  } finally {
    fs.closeSync(fd);
  }
}

/* ---------------- decompressors ---------------- */
function decompress(bin, buf, maxBytes = 128 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ['-dc'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = [];
    let total = 0;
    const errs = [];
    child.stdout.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        child.kill('SIGKILL');
        reject(new Error('decompressed data exceeded ' + maxBytes + ' bytes'));
        return;
      }
      chunks.push(c);
    });
    child.stderr.on('data', (c) => errs.push(c));
    child.on('error', (e) =>
      reject(new Error(`cannot run "${bin}": ${e.message}. Install it (xz-utils / bzip2) to extract this payload.`)),
    );
    child.on('close', (code) => {
      if (code !== 0)
        return reject(
          new Error(`"${bin} -dc" failed (exit ${code}): ${Buffer.concat(errs).toString('utf8').trim().slice(0, 300)}`),
        );
      resolve(Buffer.concat(chunks));
    });
    child.stdin.on('error', () => {
      /* child may close early on bad input */
    });
    child.stdin.end(buf);
  });
}

/* ---------------- extraction ---------------- */
async function extractPayload(filePath, opts = {}) {
  const { outDir, only = null, onProgress = () => {}, log = () => {}, signal } = opts;
  const payload = parsePayload(filePath);
  const wanted = payload.partitions.filter((p) => !only || only.includes(p.name));
  if (!wanted.length)
    throw new Error(
      'none of the requested partitions are in this payload: ' + payload.partitions.map((p) => p.name).join(', '),
    );

  fs.mkdirSync(outDir, { recursive: true });
  const fd = fs.openSync(filePath, 'r');
  const results = [];
  try {
    let done = 0;
    const totalOps = wanted.reduce((n, p) => n + p.ops.length, 0);
    for (const part of wanted) {
      for (const op of part.ops) {
        if (!FULL_ONLY.has(op.type)) {
          throw new Error(
            `payload uses a ${op.typeName} operation on "${part.name}" — this is an incremental (delta) OTA. Flash a full OTA package instead; delta payloads need the exact source build.`,
          );
        }
      }
      const outPath = path.join(outDir, part.name + '.img');
      const outFd = fs.openSync(outPath, 'wx', 0o600);
      const declared =
        part.size ||
        part.ops.reduce(
          (max, op) => Math.max(max, ...op.extents.map((e) => (e.startBlock + e.numBlocks) * payload.blockSize)),
          0,
        );
      try {
        fs.ftruncateSync(outFd, declared);
        for (const op of part.ops) {
          if (signal && signal.aborted) throw new Error('cancelled');
          let data = Buffer.alloc(0);
          if (op.dataLength > 0) {
            data = Buffer.alloc(op.dataLength);
            fs.readSync(fd, data, 0, op.dataLength, payload.dataStart + op.dataOffset);
            if (op.dataSha256) {
              const got = crypto.createHash('sha256').update(data).digest('hex');
              if (got !== op.dataSha256)
                throw new Error(`operation hash mismatch on ${part.name} (${op.typeName}): payload is corrupt`);
            }
          }
          if (op.type === 8) data = await decompress('xz', data);
          else if (op.type === 1) data = await decompress('bzip2', data);

          if (op.type === 6 || op.type === 7) {
            const zeros = Buffer.alloc(payload.blockSize);
            for (const e of op.extents) {
              for (let b = 0; b < e.numBlocks; b++)
                fs.writeSync(outFd, zeros, 0, zeros.length, (e.startBlock + b) * payload.blockSize);
            }
          } else {
            let cursor = 0;
            for (const e of op.extents) {
              const len = e.numBlocks * payload.blockSize;
              const slice = data.subarray(cursor, cursor + len);
              if (slice.length < len)
                throw new Error(
                  `short data for ${part.name} ${op.typeName} (expected ${len} bytes, got ${slice.length})`,
                );
              fs.writeSync(outFd, slice, 0, len, e.startBlock * payload.blockSize);
              cursor += len;
            }
          }
          done++;
          onProgress(Math.round((done / totalOps) * 100), `extracting ${part.name}`);
        }
      } catch (error) {
        fs.closeSync(outFd);
        fs.rmSync(outPath, { force: true });
        throw error;
      }
      fs.closeSync(outFd);
      const st = fs.statSync(outPath);
      const hash = crypto.createHash('sha256');
      await new Promise((res, rej) => {
        const s = fs.createReadStream(outPath);
        s.on('data', (c) => hash.update(c));
        s.on('end', res);
        s.on('error', rej);
      });
      const sha256 = hash.digest('hex');
      const ok = !part.hash || part.hash === sha256;
      if (!ok) {
        fs.unlinkSync(outPath);
        throw new Error('Partition hash mismatch: ' + part.name);
      }
      log(
        ok ? 'OKAY' : 'WARN',
        `${part.name}.img · ${st.size} bytes · sha256 ${sha256.slice(0, 16)}…${part.hash ? (ok ? ' · matches manifest' : ' · MISMATCH vs manifest ' + part.hash.slice(0, 16) + '…') : ''}`,
      );
      results.push({ name: part.name, path: outPath, size: st.size, sha256, manifestHash: part.hash, verified: ok });
    }
  } finally {
    fs.closeSync(fd);
  }
  return {
    payload: {
      version: payload.version,
      blockSize: payload.blockSize,
      minorVersion: payload.minorVersion,
      partitions: payload.partitions.map((p) => ({ name: p.name, size: p.size, operations: p.ops.length })),
    },
    extracted: results,
  };
}

module.exports = { parsePayload, extractPayload, OP, FULL_ONLY };
