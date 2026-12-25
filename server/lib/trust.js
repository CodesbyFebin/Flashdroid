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
  if (!/^[a-f0-9]{64}$/.test(manifest.sha256) || !Number.isSafeInteger(manifest.size) || manifest.size < 1) throw new Error('Invalid manifest');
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
module.exports = { verifyDetached, signReceipt, verifyFirmware };
