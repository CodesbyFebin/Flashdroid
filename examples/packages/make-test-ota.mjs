#!/usr/bin/env node
/* Builds a synthetic OTA zip containing a real CrAU payload, so the package lab can
   be exercised without downloading a 2 GB firmware image.

   node examples/packages/make-test-ota.mjs [out.zip] [codename]

   Then: Tools → drop the zip → it is identified as an OTA payload, the partitions are
   listed, and Extract writes the images to data/extracted/. The images are zeros with
   a marker byte per block — they are not flashable firmware and must not be. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const OUT = process.argv[2] || 'test-ota.zip';
const CODENAME = process.argv[3] || 'panther';
const BLK = 4096;

const varint = (n) => {
  const o = [];
  let v = n;
  while (v > 127) {
    o.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  o.push(v);
  return Buffer.from(o);
};
const tag = (n, w) => varint(n * 8 + w);
const fBytes = (n, b) => Buffer.concat([tag(n, 2), varint(b.length), b]);
const fVar = (n, v) => Buffer.concat([tag(n, 0), varint(v)]);

function buildPayload(parts) {
  const chunks = [];
  let len = 0;
  const msgs = parts.map((p) => {
    const ops = p.ops.map((op) => {
      const data = op.data || Buffer.alloc(0);
      const off = len;
      if (data.length) {
        chunks.push(data);
        len += data.length;
      }
      const extents = op.extents.map(([s, c]) => fBytes(6, Buffer.concat([fVar(1, s), fVar(2, c)])));
      const sha = data.length ? fBytes(8, crypto.createHash('sha256').update(data).digest()) : Buffer.alloc(0);
      return fBytes(8, Buffer.concat([fVar(1, op.type), fVar(2, off), fVar(3, data.length), ...extents, sha]));
    });
    return fBytes(13, Buffer.concat([fBytes(1, Buffer.from(p.name)), fBytes(7, fVar(1, p.size || 0)), ...ops]));
  });
  const manifest = Buffer.concat([fVar(3, BLK), fVar(12, 0), ...msgs]);
  const header = Buffer.alloc(24);
  header.write('CrAU', 0, 'latin1');
  header.writeBigUInt64BE(2n, 4);
  header.writeBigUInt64BE(BigInt(manifest.length), 12);
  header.writeUInt32BE(0, 20);
  return Buffer.concat([header, manifest, ...chunks]);
}

function makeZip(entries) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, content] of Object.entries(entries)) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const comp = zlib.deflateRawSync(data);
    const nb = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(zlib.crc32(data), 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(zlib.crc32(data), 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nb.length, 28);
    ch.writeUInt32LE(off, 42);
    locals.push(lh, nb, comp);
    central.push(ch, nb);
    off += 30 + nb.length + comp.length;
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

const payload = buildPayload([
  {
    name: 'boot',
    size: BLK * 2,
    ops: [
      { type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x31) },
      { type: 6, extents: [[1, 1]] },
    ],
  },
  { name: 'vbmeta', size: BLK, ops: [{ type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x32) }] },
  { name: 'dtbo', size: BLK, ops: [{ type: 0, extents: [[0, 1]], data: Buffer.alloc(BLK, 0x33) }] },
]);

const zip = makeZip({
  'META-INF/com/android/metadata': [
    'ota-type=AB',
    `pre-device=${CODENAME}`,
    `post-build=example/${CODENAME}/${CODENAME}:15/TEST/1:user/release-keys`,
    `post-timestamp=${Math.floor(Date.now() / 1000)}`,
    'ota-downgrade=no',
    '',
  ].join('\n'),
  'payload.bin': payload,
});

fs.writeFileSync(OUT, zip);
const sha = crypto.createHash('sha256').update(zip).digest('hex');
console.log(`${path.resolve(OUT)}`);
console.log(`  ${(zip.length / 1024).toFixed(1)} KB · pre-device ${CODENAME} · partitions boot, vbmeta, dtbo`);
console.log(`  sha256 ${sha}`);
console.log('\nThese are synthetic images. The package lab will extract and hash them; do not flash them.');
