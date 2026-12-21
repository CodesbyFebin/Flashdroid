'use strict';
/* Archive and image primitives used by the OTA / Odin / payload paths.
   Pure Node: ZIP (stored + deflate), TAR (+ ustar prefix, GNU long names),
   tar.md5 digest verification, and Android sparse-image expansion. */
const fs = require('node:fs');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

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
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const crc = buf.readUInt32LE(off + 16);
    const compressedSize = buf.readUInt32LE(off + 20);
    const size = buf.readUInt32LE(off + 24);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    entries.push({ name, method, crc, compressedSize, size, localOff });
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
  if (e.method === 0) return Buffer.from(raw);
  if (e.method === 8) return zlib.inflateRawSync(raw);
  throw new Error(`unsupported ZIP compression method ${e.method} for ${name}`);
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
    if (cdOffset + cdSize > size)
      throw new Error('ZIP central directory points past the end of the file (truncated download?)');
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOffset);
    const entries = [];
    let off = 0;
    for (let n = 0; n < count && off + 46 <= cd.length; n++) {
      if (cd.readUInt32LE(off) !== 0x02014b50) break;
      const method = cd.readUInt16LE(off + 10);
      const compressedSize = cd.readUInt32LE(off + 20);
      const size2 = cd.readUInt32LE(off + 24);
      const nameLen = cd.readUInt16LE(off + 28);
      const extraLen = cd.readUInt16LE(off + 30);
      const commentLen = cd.readUInt16LE(off + 32);
      const localOff = cd.readUInt32LE(off + 42);
      const name = cd.toString('utf8', off + 46, off + 46 + nameLen);
      entries.push({ name, method, compressedSize, size: size2, localOff });
      off += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  } finally {
    fs.closeSync(fd);
  }
}

function extractZipEntryFromFile(filePath, name) {
  const entries = readZipEntriesFromFile(filePath);
  const e = entries.find((x) => x.name === name) || entries.find((x) => x.name.endsWith('/' + name));
  if (!e) return null;
  const fd = fs.openSync(filePath, 'r');
  try {
    const lh = Buffer.alloc(30);
    fs.readSync(fd, lh, 0, 30, e.localOff);
    if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('bad local file header for ' + name);
    const start = e.localOff + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
    const raw = Buffer.alloc(e.compressedSize);
    fs.readSync(fd, raw, 0, e.compressedSize, start);
    if (e.method === 0) return raw;
    if (e.method === 8) return zlib.inflateRawSync(raw);
    throw new Error(`unsupported ZIP compression method ${e.method} for ${name}`);
  } finally {
    fs.closeSync(fd);
  }
}

/* Stream one ZIP entry out to disk: a 3 GB payload.bin inside an OTA must not
   pass through memory. */
async function extractZipEntryToFile(filePath, name, destPath) {
  const entries = readZipEntriesFromFile(filePath);
  const e = entries.find((x) => x.name === name) || entries.find((x) => x.name.endsWith('/' + name));
  if (!e) return null;
  const fd = fs.openSync(filePath, 'r');
  let start;
  let method;
  try {
    const lh = Buffer.alloc(30);
    fs.readSync(fd, lh, 0, 30, e.localOff);
    if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('bad local file header for ' + name);
    start = e.localOff + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
    method = e.method;
  } finally {
    fs.closeSync(fd);
  }
  await new Promise((resolve, reject) => {
    const src = fs.createReadStream(filePath, { start, end: start + e.compressedSize - 1 });
    const out = fs.createWriteStream(destPath);
    const pipe = method === 8 ? src.pipe(zlib.createInflateRaw()) : src;
    pipe.on('error', reject);
    out.on('error', reject);
    out.on('finish', resolve);
    pipe.pipe(out);
  });
  return { name: e.name, path: destPath, size: fs.statSync(destPath).size };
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
