import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticate, clearSessionCookie, issueLoginCode, loginWithCode, logout,
  normalizeChatId, SESSION_COOKIE, sessionCookie,
} from '../src/worker/auth.js';
import { getCookie } from '../src/worker/http.js';
import { createTestDb } from './helpers/d1.mjs';

const secret = 'test-secret-that-is-long-enough-1234567890';

function envFor(db = createTestDb()) {
  const env = { DB: db, ENCRYPTION_KEY: secret };
  env.db = db;
  return env;
}

function cookieRequest(token, url = 'https://amon.test/api/auth/session') {
  return new Request(url, { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
}

test('chat ids are validated', () => {
  assert.equal(normalizeChatId('123456789'), '123456789');
  assert.equal(normalizeChatId('-100123456789'), '-100123456789');
  assert.equal(normalizeChatId('abc'), null);
  assert.equal(normalizeChatId('12'), null);
});

test('login code creates a trial-pro user and a hashed session', async () => {
  const env = envFor();
  const issued = await issueLoginCode(env, { chatId: '42424', username: 'seller' });
  assert.match(issued.code, /^\d{6}$/);
  const stored = await env.DB.prepare('SELECT * FROM login_codes').first();
  assert.notEqual(stored.code_hash, issued.code);
  assert.equal(stored.code_hash.length, 64);

  const result = await loginWithCode(env, { code: issued.code, ip: '1.2.3.4' });
  assert.equal(result.user.telegram_chat_id, '42424');
  assert.equal(result.user.plan, 'pro');
  assert.ok(result.user.trial_ends_at > Date.now());
  assert.match(result.token, /^[A-Za-z0-9_-]{40,}$/);

  const session = await env.DB.prepare('SELECT * FROM sessions').first();
  assert.notEqual(session.id_hash, result.token);
  assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM login_codes').first('n'), 0);
  assert.equal(session.ip_hash.length, 64);
});

test('a login code is single-use and bound to its chat', async () => {
  const env = envFor();
  const issued = await issueLoginCode(env, { chatId: '11111' });
  await loginWithCode(env, { code: issued.code, ip: '1.1.1.1' });
  await assert.rejects(() => loginWithCode(env, { code: issued.code, ip: '1.1.1.2' }), /invalid/);
});

test('expired codes fail and expired sessions are removed', async () => {
  const env = envFor();
  const start = Date.now();
  const issued = await issueLoginCode(env, { chatId: '22222', now: start });
  await assert.rejects(
    () => loginWithCode(env, { code: issued.code, ip: '1.1.1.1', now: start + 11 * 60 * 1000 }),
    /invalid/,
  );

  const live = await issueLoginCode(env, { chatId: '33333', now: start });
  const result = await loginWithCode(env, { code: live.code, ip: '1.1.1.1', now: start });
  await env.DB.prepare('UPDATE sessions SET expires_at = ?').bind(start - 1).run();
  assert.equal(await authenticate(env, cookieRequest(result.token), start), null);
  assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first('n'), 0);
});

test('sessions authenticate, slide and revoke', async () => {
  const env = envFor();
  const issued = await issueLoginCode(env, { chatId: '44444' });
  const result = await loginWithCode(env, { code: issued.code, ip: '1.1.1.1' });
  const auth = await authenticate(env, cookieRequest(result.token));
  assert.equal(auth.user.telegram_chat_id, '44444');
  assert.equal(auth.user.plan, 'pro');

  const nearExpiry = Date.now() + 2 * 24 * 60 * 60 * 1000;
  await env.db.prepare('UPDATE sessions SET expires_at = ?').bind(nearExpiry).run();
  await authenticate(env, cookieRequest(result.token));
  const extended = await env.db.prepare('SELECT expires_at FROM sessions').first('expires_at');
  assert.ok(extended > nearExpiry + 24 * 60 * 60 * 1000);

  await logout(env, auth.sessionHash);
  assert.equal(await authenticate(env, cookieRequest(result.token)), null);
});

test('session cookie is HttpOnly, SameSite=Strict and Secure in production', () => {
  const production = sessionCookie('token', new URL('https://amon.example/api/auth/login'));
  assert.match(production, /HttpOnly/);
  assert.match(production, /SameSite=Strict/);
  assert.match(production, /Secure/);
  assert.match(production, /Path=\//);
  const local = sessionCookie('token', new URL('http://localhost:8787/api/auth/login'));
  assert.doesNotMatch(local, /Secure/);
  assert.match(clearSessionCookie(new URL('https://amon.example/')), /Max-Age=0/);
  const request = new Request('https://x.test', { headers: { cookie: `${SESSION_COOKIE}=abc%3D` } });
  assert.equal(getCookie(request, SESSION_COOKIE), 'abc=');
});

test('per-IP login attempts are rate limited', async () => {
  const env = envFor();
  await issueLoginCode(env, { chatId: '55555' });
  for (let i = 0; i < 10; i += 1) {
    await assert.rejects(() => loginWithCode(env, { code: '000000', ip: '9.9.9.9' }), /invalid/);
  }
  await assert.rejects(() => loginWithCode(env, { code: '000000', ip: '9.9.9.9' }), /too_many/);
  await assert.rejects(() => loginWithCode(env, { code: '123456', ip: '9.9.9.9' }), /too_many/);
});

test('login requires the encryption secret', async () => {
  const env = { DB: createTestDb() };
  await assert.rejects(() => issueLoginCode(env, { chatId: '123456' }), /configured/);
  await assert.rejects(() => loginWithCode(env, { code: '123456' }), /configured/);
});
