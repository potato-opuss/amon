import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';
import { issueLoginCode } from '../src/worker/auth.js';
import { createTestDb } from './helpers/d1.mjs';

const secret = 'test-secret-that-is-long-enough-1234567890';
const origin = 'https://amon.test';

function envFor() {
  return { DB: createTestDb(), ENCRYPTION_KEY: secret };
}

function post(path, body, headers = {}) {
  return new Request(`${origin}${path}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

test('health reports missing configuration without leaking secrets', async () => {
  const response = await worker.fetch(new Request(`${origin}/api/health`), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.deepEqual(body.configured, {
    database: false, encryption: false, telegram: false, webhook: false,
  });
  assert.equal(JSON.stringify(body).includes('secret'), false);
});

test('feature APIs degrade with a clear 503 when D1 is missing', async () => {
  const session = await worker.fetch(new Request(`${origin}/api/auth/session`), {});
  assert.equal(session.status, 503);
  assert.equal((await session.json()).error, 'backend_not_configured');

  const login = await worker.fetch(post('/api/auth/login', { code: '123456' }), {});
  assert.equal(login.status, 503);
});

test('unknown API routes return JSON 404 and static falls through', async () => {
  const missing = await worker.fetch(new Request(`${origin}/api/nope`), envFor());
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, 'not_found');

  const assets = {
    fetch: async () => new Response('asset', { status: 200 }),
  };
  const asset = await worker.fetch(new Request(`${origin}/`), { ASSETS: assets });
  assert.equal(asset.status, 200);
  assert.equal(await asset.text(), 'asset');

  const bare = await worker.fetch(new Request(`${origin}/`), {});
  assert.equal(bare.status, 404);
});

test('login rejects a missing or foreign origin before reading credentials', async () => {
  const env = envFor();
  const noOrigin = new Request(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: '123456' }),
  });
  const response = await worker.fetch(noOrigin, env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'origin_required');

  const foreign = await worker.fetch(
    post('/api/auth/login', { code: '123456' }, { origin: 'https://evil.example' }),
    env,
  );
  assert.equal(foreign.status, 403);
  assert.equal((await foreign.json()).error, 'origin_invalid');
});

test('full login, session and logout flow through the Worker', async () => {
  const env = envFor();
  const issued = await issueLoginCode(env, { chatId: '77777', username: 'demo' });
  const login = await worker.fetch(post('/api/auth/login', { code: issued.code }), env);
  assert.equal(login.status, 200);
  const body = await login.json();
  assert.equal(body.user.username, 'demo');
  assert.equal(body.user.entitlements.liveSync, true);
  const setCookie = login.headers.get('set-cookie');
  assert.match(setCookie, /amon_sid=/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  const cookie = setCookie.split(';')[0];

  const session = await worker.fetch(
    new Request(`${origin}/api/auth/session`, { headers: { cookie } }),
    env,
  );
  assert.equal((await session.json()).authenticated, true);

  const logout = await worker.fetch(
    new Request(`${origin}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie, origin },
    }),
    env,
  );
  assert.equal(logout.status, 200);

  const after = await worker.fetch(
    new Request(`${origin}/api/auth/session`, { headers: { cookie } }),
    env,
  );
  assert.equal((await after.json()).authenticated, false);
});

test('bad JSON, wrong content type and oversized bodies are rejected', async () => {
  const env = envFor();
  const wrongType = await worker.fetch(new Request(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { origin, 'content-type': 'text/plain' },
    body: 'x',
  }), env);
  assert.equal(wrongType.status, 415);

  const bad = await worker.fetch(new Request(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{',
  }), env);
  assert.equal(bad.status, 400);

  const large = await worker.fetch(post('/api/auth/login', { code: '1'.repeat(20000) }), env);
  assert.equal(large.status, 413);
});

test('scheduled handler is a safe no-op without bindings', async () => {
  await assert.doesNotReject(() => worker.scheduled({}, {}));
});
