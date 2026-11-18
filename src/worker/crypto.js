const encoder = new TextEncoder();
const decoder = new TextDecoder();
const KEY_VERSION = 1;

export class CryptoConfigError extends Error {
  constructor(message = 'encryption key missing') {
    super(message);
    this.code = 'crypto_not_configured';
  }
}

export class CryptoError extends Error {
  constructor(message = 'could not decrypt') {
    super(message);
    this.code = 'crypto_failed';
  }
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function randomBytes(length = 32) {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

export function randomToken(length = 32) {
  return bytesToBase64(randomBytes(length))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function deriveKey(secret, usage) {
  if (!secret || typeof secret !== 'string' || secret.length < 16) {
    throw new CryptoConfigError();
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`amon:${usage}:${secret}`));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function hmacKey(secret) {
  if (!secret || typeof secret !== 'string' || secret.length < 16) {
    throw new CryptoConfigError();
  }
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`amon:hmac:${secret}`));
  return crypto.subtle.importKey('raw', digest, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(value)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(secret, value) {
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(String(value)));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function constantTimeEqual(left, right) {
  const a = String(left ?? '');
  const b = String(right ?? '');
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * Encrypt a seller credential bundle with AES-GCM. The Worker secret is
 * stretched to a 256-bit key, a fresh 12-byte IV is used per record and the key
 * version is bound as additional authenticated data so rotation can be added
 * without ambiguity.
 */
export async function encryptSecret(secret, plaintext, keyVersion = KEY_VERSION) {
  const key = await deriveKey(secret, 'encryption');
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(`amon:v${keyVersion}`) },
    key,
    encoder.encode(plaintext),
  );
  return {
    cipher: bytesToBase64(new Uint8Array(cipher)),
    iv: bytesToBase64(iv),
    version: keyVersion,
  };
}

export async function decryptSecret(secret, { cipher, iv, version = KEY_VERSION } = {}) {
  if (Number(version) !== KEY_VERSION) throw new CryptoError('unsupported key version');
  try {
    const key = await deriveKey(secret, 'encryption');
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(iv),
        additionalData: encoder.encode(`amon:v${version}`),
      },
      key,
      base64ToBytes(cipher),
    );
    return decoder.decode(plain);
  } catch (error) {
    if (error instanceof CryptoConfigError) throw error;
    throw new CryptoError();
  }
}

/** One-way hash for login codes. A 6-digit code is only safe with a pepper. */
export async function hashLoginCode(secret, code, chatId) {
  return hmacHex(secret, `login:${chatId}:${code}`);
}

export function secretVersion() {
  return KEY_VERSION;
}
