'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');

function verifyDetached(payload, signature, trustedPublicKey) {
  const key = crypto.createPublicKey(trustedPublicKey);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Ed25519 key required');
  if (!Buffer.isBuffer(signature) || signature.length !== 64) return false;
  return crypto.verify(null, payload, key, signature);
}

function signReceipt(payload, privateKey) {
  const key = crypto.createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Ed25519 key required');
  return crypto.sign(null, payload, key);
}

// Caller must supply a locally pinned trusted key, never a key from the firmware bundle.
async function verifyFirmware(file, manifestBytes, signature, trustedPublicKey, expectedDevice) {
  if (!verifyDetached(manifestBytes, signature, trustedPublicKey)) throw new Error('Untrusted manifest');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (!expectedDevice || manifest.device !== expectedDevice) throw new Error('Device mismatch');
  if (!/^[a-f0-9]{64}$/.test(manifest.sha256) || !Number.isSafeInteger(manifest.size) || manifest.size < 1)
    throw new Error('Invalid manifest');
  const hash = crypto.createHash('sha256');
  let size = 0;
  for await (const chunk of fs.createReadStream(file)) {
    size += chunk.length;
    if (size > manifest.size) throw new Error('Firmware size mismatch');
    hash.update(chunk);
  }
  if (size !== manifest.size || hash.digest('hex') !== manifest.sha256) throw new Error('Firmware integrity mismatch');
  return { verified: true, device: expectedDevice, sha256: manifest.sha256, size };
}
/* Verify a vendor-signed manifest against a public key the operator pinned locally.
   The signature covers the exact manifest bytes, so the JSON is never re-serialised
   before checking. */
function verifyManifest(manifestText, signatureB64, trustedPublicKeyPem, expectedDevice) {
  const buf = Buffer.from(String(manifestText || ''), 'utf8');
  const sig = Buffer.from(String(signatureB64 || ''), 'base64');
  if (!buf.length) throw new Error('Empty manifest');
  if (!verifyDetached(buf, sig, trustedPublicKeyPem)) throw new Error('Manifest signature is not trusted');
  let m;
  try {
    m = JSON.parse(buf.toString('utf8'));
  } catch {
    throw new Error('Manifest is not valid JSON');
  }
  if (!expectedDevice || m.device !== expectedDevice)
    throw new Error('Manifest device does not match the connected device');
  if (!/^[a-f0-9]{64}$/.test(String(m.sha256 || ''))) throw new Error('Manifest sha256 is not a lowercase hex digest');
  if (!Number.isSafeInteger(m.size) || m.size < 1) throw new Error('Manifest size is invalid');
  return m;
}

module.exports = { verifyDetached, signReceipt, verifyFirmware, verifyManifest };
