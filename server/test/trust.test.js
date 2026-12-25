'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { signReceipt, verifyDetached, verifyFirmware } = require('../lib/trust');

test('Ed25519 rejects altered payload and unrelated key', () => {
  const keys = crypto.generateKeyPairSync('ed25519');
  const priv = keys.privateKey.export({ type: 'pkcs8', format: 'pem' });
  const pub = keys.publicKey.export({ type: 'spki', format: 'pem' });
  const payload = Buffer.from('receipt');
  const sig = signReceipt(payload, priv);
  assert.equal(verifyDetached(payload, sig, pub), true);
  assert.equal(verifyDetached(Buffer.from('altered'), sig, pub), false);
  const other = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  assert.equal(verifyDetached(payload, sig, other), false);
});

test('firmware verification rejects wrong device and changed bytes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashdroid-trust-'));
  try {
    const keys = crypto.generateKeyPairSync('ed25519');
    const priv = keys.privateKey.export({ type: 'pkcs8', format: 'pem' });
    const pub = keys.publicKey.export({ type: 'spki', format: 'pem' });
    const file = path.join(dir, 'image.bin');
    const data = Buffer.from('test firmware bytes');
    fs.writeFileSync(file, data);
    const manifest = Buffer.from(
      JSON.stringify({
        device: 'test-device',
        size: data.length,
        sha256: crypto.createHash('sha256').update(data).digest('hex'),
      }),
    );
    const sig = signReceipt(manifest, priv);
    assert.equal((await verifyFirmware(file, manifest, sig, pub, 'test-device')).verified, true);
    await assert.rejects(verifyFirmware(file, manifest, sig, pub, 'wrong-device'), /Device mismatch/);
    fs.writeFileSync(file, Buffer.alloc(data.length));
    await assert.rejects(verifyFirmware(file, manifest, sig, pub, 'test-device'), /integrity mismatch/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('receipt ledger signs new records and rejects tampering', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashdroid-receipts-'));
  const names = ['FLASHDROID_DATA', 'FLASHDROID_RECEIPT_PRIVATE_KEY_FILE', 'FLASHDROID_RECEIPT_PUBLIC_KEY_FILE'];
  const previous = names.map((name) => process.env[name]);
  try {
    const keys = crypto.generateKeyPairSync('ed25519');
    const priv = path.join(dir, 'private.pem');
    const pub = path.join(dir, 'public.pem');
    fs.writeFileSync(priv, keys.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(pub, keys.publicKey.export({ type: 'spki', format: 'pem' }));
    process.env[names[0]] = dir;
    process.env[names[1]] = priv;
    process.env[names[2]] = pub;
    const store = require('../lib/store');
    const receipt = store.appendReceipt({ action: 'test', seq: 99, hash: 'injected' });
    assert.equal(receipt.seq, 1);
    assert.equal(store.verifyChain().signed, 1);
    const { hash: ignored, ...body } = receipt;
    assert.ok(ignored);
    body.action = 'tampered';
    const altered = { ...body, hash: store.sha256Hex(store.canonical(body)) };
    fs.writeFileSync(path.join(dir, 'receipts.jsonl'), JSON.stringify(altered) + '\n');
    assert.equal(store.verifyChain().ok, false);
    assert.throws(() => store.appendReceipt({ action: 'next' }), /invalid receipt ledger/);
  } finally {
    names.forEach((name, i) => {
      if (previous[i] === undefined) delete process.env[name];
      else process.env[name] = previous[i];
    });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ---------- RC2: mandatory firmware trust ---------- */
/* required lazily: loading safety pulls in store, which reads FLASHDROID_DATA at load time */
const safetyLib = () => require('../lib/safety');

function trustFixture() {
  const keys = crypto.generateKeyPairSync('ed25519');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashdroid-trustgate-'));
  const pubPath = path.join(dir, 'vendor-public.pem');
  fs.writeFileSync(pubPath, keys.publicKey.export({ type: 'spki', format: 'pem' }));
  const sign = (manifestText) =>
    crypto.sign(null, Buffer.from(manifestText, 'utf8'), keys.privateKey).toString('base64');
  return { dir, pubPath, keys, sign };
}

test('trust gate: no pinned key means firmware writes are refused', () => {
  const f = trustFixture();
  const previous = process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE;
  delete process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE;
  try {
    const manifest = JSON.stringify({ device: 'panther', sha256: 'a'.repeat(64), size: 10 });
    const gate = safetyLib().gateTrust(
      { key: 'fastboot.flash' },
      { sha256: 'a'.repeat(64), size: 10 },
      { manifest, manifestSignature: f.sign(manifest) },
      { codename: 'panther' },
    );
    assert.equal(gate.pass, false);
    assert.match(gate.detail, /No trusted firmware key is pinned/);
  } finally {
    if (previous !== undefined) process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE = previous;
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test('trust gate: a signed manifest for the right device and image passes', () => {
  const f = trustFixture();
  const previous = process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE;
  process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE = f.pubPath;
  try {
    const sha = 'b'.repeat(64);
    const manifest = JSON.stringify({ device: 'panther', sha256: sha, size: 4096 });
    const file = { sha256: sha, size: 4096 };
    const good = safetyLib().gateTrust(
      { key: 'fastboot.flash' },
      file,
      { manifest, manifestSignature: f.sign(manifest) },
      { codename: 'panther' },
    );
    assert.equal(good.pass, true, good.detail);

    /* the same manifest for a different image is refused */
    const wrongFile = safetyLib().gateTrust(
      { key: 'fastboot.flash' },
      { sha256: 'c'.repeat(64), size: 4096 },
      { manifest, manifestSignature: f.sign(manifest) },
      { codename: 'panther' },
    );
    assert.equal(wrongFile.pass, false);
    assert.match(wrongFile.detail, /does not match the signed manifest/);

    /* a manifest for another device is refused */
    const wrongDevice = safetyLib().gateTrust(
      { key: 'fastboot.flash' },
      file,
      { manifest, manifestSignature: f.sign(manifest) },
      { codename: 'oriole' },
    );
    assert.equal(wrongDevice.pass, false);
    assert.match(wrongDevice.detail, /device does not match/);

    /* an altered manifest no longer verifies */
    const tampered = JSON.stringify({ device: 'panther', sha256: sha, size: 8192 });
    const badSig = safetyLib().gateTrust(
      { key: 'fastboot.flash' },
      file,
      { manifest: tampered, manifestSignature: f.sign(manifest) },
      { codename: 'panther' },
    );
    assert.equal(badSig.pass, false);
    assert.match(badSig.detail, /not trusted/);

    /* no manifest at all is refused */
    const missing = safetyLib().gateTrust({ key: 'fastboot.flash' }, file, {}, { codename: 'panther' });
    assert.equal(missing.pass, false);
    assert.match(missing.detail, /vendor-signed manifest/);

    /* operations that do not write firmware are unaffected */
    const debloat = safetyLib().gateTrust({ key: 'adb.debloat' }, null, {}, { codename: 'panther' });
    assert.equal(debloat.pass, true);
  } finally {
    if (previous !== undefined) process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE = previous;
    else delete process.env.FLASHDROID_FIRMWARE_PUBLIC_KEY_FILE;
    fs.rmSync(f.dir, { recursive: true, force: true });
  }
});

test('trust gate: iOS restore from Apple is not blocked for want of a manifest', () => {
  const gate = safetyLib().gateTrust({ key: 'ios.restore' }, null, { latest: true }, { productType: 'iPhone12,1' });
  assert.equal(gate.pass, true);
  assert.match(gate.detail, /Apple-signed/);
});

test('receipt signing is mandatory: an unsigned ledger is rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flashdroid-unsigned-'));
  const names = ['FLASHDROID_DATA', 'FLASHDROID_RECEIPT_PRIVATE_KEY_FILE', 'FLASHDROID_RECEIPT_PUBLIC_KEY_FILE'];
  const previous = names.map((n) => process.env[n]);
  try {
    process.env.FLASHDROID_DATA = dir;
    delete process.env.FLASHDROID_RECEIPT_PRIVATE_KEY_FILE;
    delete process.env.FLASHDROID_RECEIPT_PUBLIC_KEY_FILE;
    delete require.cache[require.resolve('../lib/store')];
    const store = require('../lib/store');
    /* a key pair is provisioned in the data directory on first use */
    const keys = store.ensureReceiptKeys();
    assert.ok(fs.existsSync(keys.priv) && fs.existsSync(keys.pub));
    const mode = fs.statSync(keys.priv).mode & 0o777;
    assert.equal(mode, 0o600, 'private key must be 0600');

    const receipt = store.appendReceipt({ action: 'signed', hash: 'x' });
    assert.ok(typeof receipt.signature === 'string' && receipt.signature.length > 0, 'receipt is signed');
    assert.equal(store.verifyChain().ok, true);

    /* strip the signature and recompute the hash so only the missing signature is wrong */
    const line = fs.readFileSync(path.join(dir, 'receipts.jsonl'), 'utf8').trim();
    const rec = JSON.parse(line);
    delete rec.signature;
    delete rec.hash;
    rec.hash = store.sha256Hex(store.canonical(rec));
    fs.writeFileSync(path.join(dir, 'receipts.jsonl'), JSON.stringify(rec) + '\n');
    const after = store.verifyChain();
    assert.equal(after.ok, false);
    assert.match(after.reason, /unsigned record/);
    assert.throws(() => store.appendReceipt({ action: 'blocked' }), /invalid receipt ledger/);
  } finally {
    names.forEach((n, i) => {
      if (previous[i] === undefined) delete process.env[n];
      else process.env[n] = previous[i];
    });
    delete require.cache[require.resolve('../lib/store')];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
