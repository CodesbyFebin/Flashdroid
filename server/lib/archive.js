'use strict';
/* Archive and image primitives used by the OTA / Odin / payload paths.
   Pure Node: ZIP (stored + deflate), TAR (+ ustar prefix, GNU long names),
   tar.md5 digest verification, and Android sparse-image expansion. */
const fs = require('node:fs');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { Transform, Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const MAX_META = 128 * 1024 ** 2;
const MAX_MEMBER = 8 * 1024 ** 3;
function validateMember(entry, seen) {
  if (
    !entry.name ||
    entry.name.startsWith('/') ||
    /^[A-Za-z]:/.test(entry.name) ||
    entry.name.includes('\\') ||
    entry.name.includes('\0') ||
    entry.name.split('/').includes('..') ||
    seen.has(entry.name)
  )
    throw new Error('Unsafe or duplicate ZIP member');
  seen.add(entry.name);
  if (entry.flags & 1) throw new Error('Encrypted ZIP members unsupported');
  if (entry.size === 0xffffffff || entry.compressedSize === 0xffffffff || entry.localOff === 0xffffffff)
    throw new Error('ZIP64 unsupported');
}
function inflateMember(raw, entry) {
  if (entry.size > MAX_META || entry.compressedSize > MAX_META || raw.length !== entry.compressedSize)
    throw new Error('ZIP member exceeds metadata budget or is truncated');
  let result;
  if (entry.method === 0) result = Buffer.from(raw);
  else if (entry.method === 8) result = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, entry.size) });
  else throw new Error('Unsupported ZIP compression');
  if (result.length !== entry.size || zlib.crc32(result) !== entry.crc) throw new Error('ZIP size or CRC mismatch');
  return result;
}

/* ---------------- ZIP ---------------- */
function readZipEntries(buf) {
  /* Locate End Of Central Directory (may be followed by a comment). */
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('not a ZIP archive (no end-of-central-directory record)');
  if (buf.readUInt16LE(eocd + 4) || buf.readUInt16LE(eocd + 6)) throw new Error('Split ZIP unsupported');
  const count = buf.readUInt16LE(eocd + 10);
  const end = eocd;
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [],
    seen = new Set();
  for (let n = 0; n < count; n++) {
    if (off + 46 > end || buf.readUInt32LE(off) !== 0x02014b50) throw new Error('Invalid ZIP central directory');
    const method = buf.readUInt16LE(off + 10);
    const crc = buf.readUInt32LE(off + 16);
    const compressedSize = buf.readUInt32LE(off + 20);
    const size = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    if (off + 46 + nameLen + extraLen + commentLen > end || localOff + 30 > end) throw new Error('Truncated ZIP entry');
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    const entry = { name, method, crc, compressedSize, size, localOff, flags: buf.readUInt16LE(off + 8) };
    validateMember(entry, seen);
    entries.push(entry);
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function extractZipEntry(buf, name) {
  const entries = readZipEntries(buf);
  const e = entries.find((x) => x.name === name) || entries.find((x) => x.name.endsWith('/' + name));
  if (!e) return null;
  const lh = e.localOff;
  if (buf.readUInt32LE(lh) !== 0x04034b50) throw new Error('bad local file header for ' + name);
  const nameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const start = lh + 30 + nameLen + extraLen;
  const raw = buf.subarray(start, start + e.compressedSize);
  return inflateMember(raw, e);
}

/* ---------------- TAR ---------------- */
function readTar(buf) {
  const entries = [];
  let off = 0;
  let longName = null;
  while (off + 512 <= buf.length) {
    const block = buf.subarray(off, off + 512);
    if (block.every((b) => b === 0)) break;
    const rawName = block.toString('utf8', 0, 100).replace(/\0.*$/, '');
    const sizeStr = block.toString('utf8', 124, 136).replace(/\0.*$/, '').trim();
    const size = parseInt(sizeStr, 8) || 0;
    const type = String.fromCharCode(block[156] || 48);
    const prefix = block.toString('utf8', 345, 500).replace(/\0.*$/, '');
    const name = longName || (prefix ? prefix + '/' + rawName : rawName);
    const dataStart = off + 512;
    if (type === 'L') {
      longName = buf.toString('utf8', dataStart, dataStart + size).replace(/\0.*$/, '');
    } else {
      if (type === '0' || type === '\0' || type === '7') entries.push({ name, size, offset: dataStart, type });
      longName = null;
    }
    off = dataStart + Math.ceil(size / 512) * 512;
  }
  return entries;
}

/* Odin packages end with "<md5> *<filename>" (or two spaces). The digest covers
   every byte before that line. */
function verifyTarMd5(buf) {
  const tailStart = Math.max(0, buf.length - 200);
  const tail = buf.toString('latin1', tailStart);
  const m = tail.match(/([0-9a-fA-F]{32})\s+\*?(.+?)\s*$/);
  if (!m) return { ok: false, reason: 'no MD5 digest line at the end of the file (not a .tar.md5 package)' };
  const digestLen = m[0].length;
  const bodyEnd = tailStart + tail.length - digestLen;
  const actual = crypto.createHash('md5').update(buf.subarray(0, bodyEnd)).digest('hex');
  return {
    ok: actual.toLowerCase() === m[1].toLowerCase(),
    expected: m[1].toLowerCase(),
    actual,
    bodyEnd,
    fileName: m[2],
  };
}

/* ---------------- Android sparse images ---------------- */
const SPARSE_MAGIC = 0xed26ff3a;
function sparseInfo(buf) {
  if (buf.length < 28 || buf.readUInt32LE(0) !== SPARSE_MAGIC) return null;
  const major = buf.readUInt16LE(4);
  const fileHdrSz = buf.readUInt16LE(8);
  const chunkHdrSz = buf.readUInt16LE(10);
  const blockSize = buf.readUInt32LE(12);
  const totalBlocks = buf.readUInt32LE(16);
  const totalChunks = buf.readUInt32LE(20);
  const kinds = { 0xcac1: 'raw', 0xcac2: 'fill', 0xcac3: 'dont-care', 0xcac4: 'crc32' };
  const chunks = [];
  let off = fileHdrSz;
  for (let i = 0; i < totalChunks && off + chunkHdrSz <= buf.length; i++) {
    const type = buf.readUInt16LE(off);
    const blocks = buf.readUInt32LE(off + 4);
    const totalSize = buf.readUInt32LE(off + 8);
    chunks.push({ type: kinds[type] || '0x' + type.toString(16), blocks, totalSize });
    off += totalSize;
    if (totalSize === 0) break;
  }
  return { major, blockSize, totalBlocks, totalChunks, chunks, outputSize: totalBlocks * blockSize };
}

/* Expand a sparse image to a raw image (what heimdall/EDL expect). */
function expandSparse(buf) {
  const info = sparseInfo(buf);
  if (!info) return { buf, info: null, expanded: false };
  const out = Buffer.alloc(info.outputSize);
  const chunkHdrSz = buf.readUInt16LE(10);
  let off = buf.readUInt16LE(8);
  let outOff = 0;
  for (let i = 0; i < info.totalChunks; i++) {
    const type = buf.readUInt16LE(off);
    const blocks = buf.readUInt32LE(off + 4);
    const totalSize = buf.readUInt32LE(off + 8);
    const body = off + chunkHdrSz;
    if (type === 0xcac1) {
      buf.copy(out, outOff, body, body + blocks * info.blockSize);
      outOff += blocks * info.blockSize;
    } else if (type === 0xcac2) {
      const fill = buf.subarray(body, body + 4);
      for (let b = 0; b < blocks; b++) {
        fill.copy(out, outOff);
        outOff += info.blockSize;
      }
    } else if (type === 0xcac3) {
      outOff += blocks * info.blockSize;
    } else if (type === 0xcac4) {
      /* CRC chunk: no image data */
    }
    off += totalSize;
  }
  return { buf: out, info, expanded: true };
}

/* ---------------- file-based readers (multi-GB packages) ---------------- */
/* A 3 GB OTA must not be read into memory to look at its central directory. */
function readZipEntriesFromFile(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 128 * 1024);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('not a ZIP archive (no end-of-central-directory record)');
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    if (tail.readUInt16LE(eocd + 4) || tail.readUInt16LE(eocd + 6) || count === 65535)
      throw new Error('Split or ZIP64 unsupported');
    if (cdSize > 64 * 1024 ** 2 || cdOffset + cdSize > size - tailLen + eocd)
      throw new Error('ZIP central directory points past the end of the file (truncated download?)');
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOffset);
    const entries = [],
      seen = new Set();
    let off = 0;
    for (let n = 0; n < count; n++) {
      if (off + 46 > cd.length || cd.readUInt32LE(off) !== 0x02014b50) throw new Error('Invalid ZIP central directory');
      const method = cd.readUInt16LE(off + 10);
      const compressedSize = cd.readUInt32LE(off + 20);
      const size2 = cd.readUInt32LE(off + 24);
      const nameLen = cd.readUInt16LE(off + 28);
      const extraLen = cd.readUInt16LE(off + 30);
      const commentLen = cd.readUInt16LE(off + 32);
      const localOff = cd.readUInt32LE(off + 42);
      if (off + 46 + nameLen + extraLen + commentLen > cd.length || localOff + 30 > cdOffset)
        throw new Error('Truncated ZIP member');
      const name = cd.toString('utf8', off + 46, off + 46 + nameLen);
      const entry = {
        name,
        method,
        compressedSize,
        size: size2,
        localOff,
        crc: cd.readUInt32LE(off + 16),
        flags: cd.readUInt16LE(off + 8),
        cdOffset,
      };
      validateMember(entry, seen);
      entries.push(entry);
      off += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

function zipMemberStart(filePath, e) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const lh = Buffer.alloc(30);
    if (
      fs.readSync(fd, lh, 0, 30, e.localOff) !== 30 ||
      lh.readUInt32LE(0) !== 0x04034b50 ||
      lh.readUInt16LE(8) !== e.method ||
      lh.readUInt16LE(6) & 1
    )
      throw new Error('Invalid local ZIP header');
    const nameLen = lh.readUInt16LE(26),
      extra = lh.readUInt16LE(28);
    const name = Buffer.alloc(nameLen);
    if (fs.readSync(fd, name, 0, nameLen, e.localOff + 30) !== nameLen || name.toString('utf8') !== e.name)
      throw new Error('ZIP entry name mismatch');
    const start = e.localOff + 30 + nameLen + extra;
    if (
      start + e.compressedSize > e.cdOffset ||
      (e.method === 0 && e.size !== e.compressedSize) ||
      ![0, 8].includes(e.method)
    )
      throw new Error('Invalid ZIP member range or method');
    return start;
  } finally {
    fs.closeSync(fd);
  }
}
function extractZipEntryFromFile(filePath, name) {
  const entries = readZipEntriesFromFile(filePath);
  const e = entries.find((x) => x.name === name) || entries.find((x) => x.name.endsWith('/' + name));
  if (!e) return null;
  if (e.size > MAX_META || e.compressedSize > MAX_META) throw new Error('ZIP metadata extraction budget exceeded');
  const start = zipMemberStart(filePath, e);
  const fd = fs.openSync(filePath, 'r');
  try {
    const raw = Buffer.alloc(e.compressedSize);
    if (fs.readSync(fd, raw, 0, e.compressedSize, start) !== e.compressedSize) throw new Error('Truncated ZIP member');
    return inflateMember(raw, e);
  } finally {
    fs.closeSync(fd);
  }
}
/* Stream bounded ZIP32 members, validate exact expanded size and CRC, and publish only complete output. */
async function extractZipEntryToFile(filePath, name, destPath) {
  const entries = readZipEntriesFromFile(filePath);
  const e = entries.find((x) => x.name === name) || entries.find((x) => x.name.endsWith('/' + name));
  if (!e) return null;
  const start = zipMemberStart(filePath, e);
  if (e.size > MAX_MEMBER) throw new Error('ZIP extraction budget exceeded');
  const temp = destPath + '.' + crypto.randomBytes(8).toString('hex') + '.partial';
  let size = 0,
    crc = 0;
  const verify = new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length;
      if (size > e.size) return callback(new Error('ZIP expanded size exceeds declaration'));
      crc = zlib.crc32(chunk, crc);
      callback(null, chunk);
    },
  });
  try {
    const input = e.compressedSize
      ? fs.createReadStream(filePath, { start, end: start + e.compressedSize - 1 })
      : Readable.from([]);
    const stages = [input];
    if (e.method === 8) stages.push(zlib.createInflateRaw());
    await pipeline(...stages, verify, fs.createWriteStream(temp, { flags: 'wx', mode: 0o600 }));
    if (size !== e.size || crc !== e.crc) throw new Error('ZIP size or CRC mismatch');
    fs.renameSync(temp, destPath);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
  return { name: e.name, path: destPath, size };
}

function readTarFromFile(filePath, endOffset) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const limit = endOffset || fs.fstatSync(fd).size;
    const entries = [];
    let off = 0;
    let longName = null;
    const header = Buffer.alloc(512);
    while (off + 512 <= limit) {
      fs.readSync(fd, header, 0, 512, off);
      if (header.every((b) => b === 0)) break;
      const rawName = header.toString('utf8', 0, 100).replace(/\0.*$/, '');
      const size = parseInt(header.toString('utf8', 124, 136).replace(/\0.*$/, '').trim(), 8) || 0;
      const type = String.fromCharCode(header[156] || 48);
      const prefix = header.toString('utf8', 345, 500).replace(/\0.*$/, '');
      const name = longName || (prefix ? prefix + '/' + rawName : rawName);
      const dataStart = off + 512;
      if (type === 'L') {
        const nb = Buffer.alloc(size);
        fs.readSync(fd, nb, 0, size, dataStart);
        longName = nb.toString('utf8').replace(/\0.*$/, '');
      } else {
        if (type === '0' || type === '\0' || type === '7') entries.push({ name, size, offset: dataStart, type });
        longName = null;
      }
      off = dataStart + Math.ceil(size / 512) * 512;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

async function verifyTarMd5FromFile(filePath) {
  const fd = fs.openSync(filePath, 'r');
  let tail;
  try {
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, 200);
    tail = Buffer.alloc(len);
    fs.readSync(fd, tail, 0, len, size - len);
  } finally {
    fs.closeSync(fd);
  }
  const m = tail.toString('latin1').match(/([0-9a-fA-F]{32})\s+\*?(.+?)\s*$/);
  if (!m) return { ok: false, reason: 'no MD5 digest line at the end of the file (not a .tar.md5 package)' };
  const bodyEnd = fs.statSync(filePath).size - m[0].length;
  const hash = crypto.createHash('md5');
  await new Promise((resolve, reject) => {
    const s = fs.createReadStream(filePath, { start: 0, end: Math.max(0, bodyEnd - 1) });
    s.on('data', (c) => hash.update(c));
    s.on('end', resolve);
    s.on('error', reject);
  });
  const actual = hash.digest('hex');
  return {
    ok: actual.toLowerCase() === m[1].toLowerCase(),
    expected: m[1].toLowerCase(),
    actual,
    bodyEnd,
    fileName: m[2],
  };
}

module.exports = {
  readZipEntries,
  extractZipEntry,
  readTar,
  verifyTarMd5,
  sparseInfo,
  expandSparse,
  SPARSE_MAGIC,
  readZipEntriesFromFile,
  extractZipEntryFromFile,
  extractZipEntryToFile,
  readTarFromFile,
  verifyTarMd5FromFile,
};
