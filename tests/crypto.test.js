import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CryptoConfigError, CryptoError, constantTimeEqual, decryptSecret, encryptSecret,
  hashLoginCode, randomToken, sha256Hex,
} from '../src/worker/crypto.js';

const SECRET = 'test-secret-that-is-long-enough-1234567890';

test('encrypt/decrypt round trip with a fresh IV each time', async () => {
  const plaintext = JSON.stringify({ apiKey: 'abc', apiSecret: 'shh' });
  const one = await encryptSecret(SECRET, plaintext);
  const two = await encryptSecret(SECRET, plaintext);
  assert.notEqual(one.iv, two.iv);
  assert.notEqual(one.cipher, two.cipher);
  assert.equal(await decryptSecret(SECRET, one), plaintext);
});

test('tampered ciphertext is rejected', async () => {
  const encrypted = await encryptSecret(SECRET, 'seller-credentials');
  const raw = atob(encrypted.cipher);
  const bytes = new Uint8Array([...raw].map((char) => char.charCodeAt(0)));
  bytes[0] ^= 0xff;
  const tampered = { ...encrypted, cipher: btoa(String.fromCharCode(...bytes)) };
  await assert.rejects(() => decryptSecret(SECRET, tampered), CryptoError);
});

test('wrong key and unsupported version are rejected', async () => {
  const encrypted = await encryptSecret(SECRET, 'secret');
  await assert.rejects(() => decryptSecret(`${SECRET}-wrong`, encrypted), CryptoError);
  await assert.rejects(() => decryptSecret(SECRET, { ...encrypted, version: 2 }), CryptoError);
});

test('missing or short encryption keys are a configuration error', async () => {
  await assert.rejects(() => encryptSecret('', 'x'), CryptoConfigError);
  await assert.rejects(() => encryptSecret('short', 'x'), CryptoConfigError);
});

test('login code hashing is deterministic, peppered and chat-scoped', async () => {
  const one = await hashLoginCode(SECRET, '123456', '42');
  const two = await hashLoginCode(SECRET, '123456', '42');
  const otherChat = await hashLoginCode(SECRET, '123456', '43');
  const otherSecret = await hashLoginCode(`${SECRET}x`, '123456', '42');
  assert.equal(one, two);
  assert.notEqual(one, otherChat);
  assert.notEqual(one, otherSecret);
  assert.equal(one.length, 64);
});

test('constant-time compare handles equal, different and missing values', () => {
  assert.equal(constantTimeEqual('abc', 'abc'), true);
  assert.equal(constantTimeEqual('abc', 'abd'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);
  assert.equal(constantTimeEqual(null, ''), true);
  assert.equal(constantTimeEqual(undefined, 'x'), false);
});

test('sha256 and random tokens have stable, URL-safe shapes', async () => {
  assert.equal(await sha256Hex('abc').then((hex) => hex.length), 64);
  const token = randomToken(32);
  assert.match(token, /^[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(token, randomToken(32));
});
