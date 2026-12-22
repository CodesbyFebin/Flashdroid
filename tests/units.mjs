/* Unit tests for the archive / payload primitives, using synthetic packages
   built in the test itself. No network, no hardware. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/* The payload extractor shells out to xz/bzip2; the test ships stand-ins. */
process.env.PATH =
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'fakebin') + path.delimiter + process.env.PATH;

const require = createRequire(import.meta.url);
const archive = require('../server/lib/archive.js');
const payload = require('../server/lib/payload.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-unit-'));
let pass = 0;
const bad = [];
const ok = (n, c, d = '') => {
  if (c) {
    pass++;
    console.log('  ok   ' + n);
  } else {
    bad.push(n + ' ' + d);
    console.log('  FAIL ' + n + ' ' + d);
  }
};

/* ---------- protobuf encoders for a synthetic payload ---------- */
const varint = (n) => {
  const out = [];
  let v = n;
  while (v > 127) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return Buffer.from(out);
};
const tag = (num, wt) => varint(num * 8 + wt);
const fBytes = (num, b) => Buffer.concat([tag(num, 2), varint(b.length), b]);
const fVar = (num, v) => Buffer.concat([tag(num, 0), varint(v)]);

function buildPayload(parts, blockSize = 4096) {
  /* parts: [{name, ops:[{type, extents:[[start,count]], data}]}] */
  const dataChunks = [];
  let dataLen = 0;
  const partMsgs = parts.map((p) => {
    const opMsgs = p.ops.map((op) => {
      const buf = op.data || Buffer.alloc(0);
      const off = dataLen;
      if (buf.length) {
        dataChunks.push(buf);
        dataLen += buf.length;
      }
      const extents = op.extents.map(([s, c]) => fBytes(6, Buffer.concat([fVar(1, s), fVar(2, c)])));
      const sha = buf.length ? fBytes(8, crypto.createHash('sha256').update(buf).digest()) : Buffer.alloc(0);
      return fBytes(8, Buffer.concat([fVar(1, op.type), fVar(2, off), fVar(3, buf.length), ...extents, sha]));
    });
    const size = p.size || 0;
    const info = fBytes(7, fVar(1, size));
    return fBytes(13, Buffer.concat([fBytes(1, Buffer.from(p.name)), info, ...opMsgs]));
  });
  const manifest = Buffer.concat([fVar(3, blockSize), fVar(12, 0), ...partMsgs]);
  const header = Buffer.alloc(24);
  header.write('CrAU', 0, 'latin1');
  header.writeBigUInt64BE(2n, 4);
  header.writeBigUInt64BE(BigInt(manifest.length), 12);
  header.writeUInt32BE(0, 20);
  return Buffer.concat([header, manifest, ...dataChunks]);
}

/* ---------- 1. payload: raw + zero + xz ---------- */
const BLK = 4096;
const raw1 = Buffer.alloc(BLK * 2, 0x41);
const raw2 = crypto.randomBytes(BLK);
const xzPlain = Buffer.alloc(BLK * 2, 0x5a);
const xzData = execFileSync(
  'python3',
  ['-c', 'import sys,lzma;sys.stdout.buffer.write(lzma.compress(sys.stdin.buffer.read(),format=lzma.FORMAT_XZ))'],
  { input: xzPlain },
);
const bzPlain = Buffer.alloc(BLK, 0x33);
const bzData = execFileSync(
  'python3',
  ['-c', 'import sys,bz2;sys.stdout.buffer.write(bz2.compress(sys.stdin.buffer.read()))'],
  { input: bzPlain },
);
const payloadBuf = buildPayload(
  [
    {
      name: 'boot',
      size: BLK * 6,
      ops: [
        { type: 0, extents: [[0, 2]], data: raw1 },
        { type: 0, extents: [[2, 1]], data: raw2 },
        { type: 6, extents: [[3, 1]] },
        { type: 8, extents: [[4, 2]], data: xzData },
      ],
    },
    { name: 'vbmeta', size: BLK, ops: [{ type: 1, extents: [[0, 1]], data: bzData }] },
  ],
  BLK,
);
const payloadPath = path.join(TMP, 'payload.bin');
fs.writeFileSync(payloadPath, payloadBuf);

const parsed = payload.parsePayload(payloadPath);
ok('payload magic/version parsed', parsed.version === 2);
ok(
  'payload partitions parsed',
  parsed.partitions.map((p) => p.name).join(',') === 'boot,vbmeta',
  JSON.stringify(parsed.partitions.map((p) => p.name)),
);
ok(
  'payload operation types parsed',
  parsed.partitions[0].ops.map((o) => o.typeName).join(',') === 'REPLACE,REPLACE,ZERO,REPLACE_XZ',
  JSON.stringify(parsed.partitions[0].ops.map((o) => o.typeName)),
);

const outDir = path.join(TMP, 'extracted');
const res = await payload.extractPayload(payloadPath, { outDir, log: () => {} });
const bootImg = fs.readFileSync(path.join(outDir, 'boot.img'));
ok('extracted boot size', bootImg.length === BLK * 6, String(bootImg.length));
ok('REPLACE raw op written', bootImg.subarray(0, BLK * 2).equals(raw1));
ok('second REPLACE written at right offset', bootImg.subarray(BLK * 2, BLK * 3).equals(raw2));
ok(
  'ZERO op zeroed its block',
  bootImg.subarray(BLK * 3, BLK * 4).every((b) => b === 0),
);
ok('REPLACE_XZ op decompressed correctly', bootImg.subarray(BLK * 4, BLK * 6).equals(xzPlain));
const vb = fs.readFileSync(path.join(outDir, 'vbmeta.img'));
ok('REPLACE_BZ op decompressed correctly', vb.equals(bzPlain));
ok(
  'manifest hashes verified',
  res.extracted.every((e) => e.verified),
);

/* corrupted data must be caught by the operation hash */
const corrupt = Buffer.from(payloadBuf);
corrupt[corrupt.length - 1] ^= 0xff;
const corruptPath = path.join(TMP, 'corrupt.bin');
fs.writeFileSync(corruptPath, corrupt);
let caught = null;
try {
  await payload.extractPayload(corruptPath, { outDir: path.join(TMP, 'x2'), log: () => {} });
} catch (e) {
  caught = e.message;
}
ok('corrupt payload data rejected by hash', /hash mismatch|corrupt/.test(String(caught)), String(caught));

/* delta payload must be refused by name */
const deltaBuf = buildPayload(
  [{ name: 'system', size: BLK, ops: [{ type: 3, extents: [[0, 1]], data: Buffer.alloc(16, 1) }] }],
  BLK,
);
const deltaPath = path.join(TMP, 'delta.bin');
fs.writeFileSync(deltaPath, deltaBuf);
let deltaErr = null;
try {
  await payload.extractPayload(deltaPath, { outDir: path.join(TMP, 'x3'), log: () => {} });
} catch (e) {
  deltaErr = e.message;
}
ok(
  'delta/incremental payload refused with a clear reason',
  /incremental \(delta\) OTA/.test(String(deltaErr)),
  String(deltaErr),
);

/* ---------- 2. ZIP with OTA metadata ---------- */
function makeZip(entries) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(0, 10);
    lh.writeUInt32LE(zlib.crc32(data), 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(0, 12);
    ch.writeUInt32LE(zlib.crc32(data), 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(off, 42);
    locals.push(lh, nameBuf, comp);
    central.push(ch, nameBuf);
    off += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, eocd]);
}
const zipBuf = makeZip({
  'META-INF/com/android/metadata':
    'ota-type=AB\npre-device=panther\npost-build=google/panther/panther:15/AP4A/123:user/release-keys\npost-timestamp=1730000000\nota-downgrade=no\n',
  'payload.bin': 'not really',
  'boot.img': 'B'.repeat(64),
});
ok('zip central directory read', archive.readZipEntries(zipBuf).length === 3);
const meta = archive.extractZipEntry(zipBuf, 'META-INF/com/android/metadata').toString();
ok('zip entry inflated correctly', /pre-device=panther/.test(meta));
ok('zip binary entry extracted', archive.extractZipEntry(zipBuf, 'boot.img').length === 64);

/* ---------- 3. TAR + tar.md5 ---------- */
function makeTar(files) {
  const blocks = [];
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const h = Buffer.alloc(512);
    h.write(name, 0, 'utf8');
    h.write('0000644\0', 100, 'latin1');
    h.write('0000000\0', 108, 'latin1');
    h.write('0000000\0', 116, 'latin1');
    h.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 'latin1');
    h.write('00000000000\0', 136, 'latin1');
    h.write('        ', 148, 'latin1');
    h.write('0', 156, 'latin1');
    h.write('ustar\0' + '00', 257, 'latin1');
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += h[i];
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'latin1');
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}
const tarBody = makeTar({ 'boot.img': 'K'.repeat(100), 'vbmeta.img': 'V'.repeat(10) });
const entries = archive.readTar(tarBody);
ok(
  'tar entries listed',
  entries.map((e) => e.name).join(',') === 'boot.img,vbmeta.img',
  JSON.stringify(entries.map((e) => e.name)),
);
ok(
  'tar entry content located',
  tarBody.subarray(entries[0].offset, entries[0].offset + entries[0].size).toString() === 'K'.repeat(100),
);

const md5 = crypto.createHash('md5').update(tarBody).digest('hex');
const tarMd5 = Buffer.concat([tarBody, Buffer.from(md5 + '  AP_PANTHER.tar.md5\n')]);
const v1 = archive.verifyTarMd5(tarMd5);
ok('tar.md5 digest verified', v1.ok === true, JSON.stringify(v1));
const broken = Buffer.from(tarMd5);
broken[600] ^= 0xff;
ok('tampered tar.md5 detected', archive.verifyTarMd5(broken).ok === false);

/* ---------- 4. sparse expansion ---------- */
function makeSparse(payloadBlocks) {
  /* single raw chunk: header + chunk header + data + total */
  const blk = 4096;
  const chunks = [{ type: 0xcac1, blocks: payloadBlocks.length, data: Buffer.concat(payloadBlocks) }];
  const fileHdr = 28,
    chunkHdr = 12;
  const total = fileHdr + chunks.reduce((n, c) => n + chunkHdr + c.data.length, 0);
  const buf = Buffer.alloc(total);
  buf.writeUInt32LE(0xed26ff3a, 0);
  buf.writeUInt16LE(1, 4);
  buf.writeUInt16LE(0, 6);
  buf.writeUInt16LE(fileHdr, 8);
  buf.writeUInt16LE(chunkHdr, 10);
  buf.writeUInt32LE(blk, 12);
  buf.writeUInt32LE(payloadBlocks.length, 16);
  buf.writeUInt32LE(chunks.length, 20);
  buf.writeUInt32LE(0, 24);
  let off = fileHdr;
  for (const c of chunks) {
    buf.writeUInt16LE(c.type, off);
    buf.writeUInt16LE(0, off + 2);
    buf.writeUInt32LE(c.blocks, off + 4);
    buf.writeUInt32LE(chunkHdr + c.data.length, off + 8);
    buf.writeUInt32LE(c.blocks * blk, off + 12);
    c.data.copy(buf, off + chunkHdr);
    off += chunkHdr + c.data.length;
  }
  return buf;
}
const blocks = [Buffer.alloc(4096, 1), Buffer.alloc(4096, 2)];
const sparse = makeSparse(blocks);
ok('sparse header parsed', archive.sparseInfo(sparse).totalBlocks === 2);
const expanded = archive.expandSparse(sparse);
ok(
  'sparse expanded to raw',
  expanded.expanded && expanded.buf.length === 8192 && expanded.buf[0] === 1 && expanded.buf[4096] === 2,
);

console.log(`\n${pass} passed, ${bad.length} failed`);
if (bad.length) {
  bad.forEach((b) => console.log(' - ' + b));
  process.exit(1);
}
