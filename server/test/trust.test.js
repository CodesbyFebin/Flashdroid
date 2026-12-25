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
    const manifest = Buffer.from(JSON.stringify({ device: 'test-device', size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') }));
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
