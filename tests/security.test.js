import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker/index.js';
import { issueLoginCode, loginWithCode } from '../src/worker/auth.js';
import { readJson } from '../src/worker/http.js';
import { ALLOWED_HOSTS, buildUrl } from '../src/worker/marketplaces/client.js';
import { publicStore } from '../src/worker/stores.js';
import { createTestDb } from './helpers/d1.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SECRET = 'test-secret-that-is-long-enough-1234567890';
const ORIGIN = 'https://amon.test';
const NOW = Date.now();

function envFor() {
  return { DB: createTestDb(), ENCRYPTION_KEY: SECRET };
}

function stateChangingRequest(path, method) {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
}

test('every state-changing route rejects a missing Origin before doing work', async () => {
  const env = envFor();
  const routes = [
    ['/api/auth/login', 'POST'],
    ['/api/auth/logout', 'POST'],
    ['/api/stores/connect', 'POST'],
    ['/api/stores/s1/disconnect', 'POST'],
    ['/api/products', 'POST'],
    ['/api/products/p1', 'PATCH'],
    ['/api/products/p1', 'DELETE'],
    ['/api/products/import', 'POST'],
    ['/api/account', 'PATCH'],
    ['/api/account', 'DELETE'],
  ];
  for (const [path, method] of routes) {
    const response = await worker.fetch(stateChangingRequest(path, method), env);
    assert.equal(response.status, 403, `${method} ${path}`);
    assert.equal((await response.json()).error, 'origin_required', `${method} ${path}`);
  }
});

test('JSON bodies are capped by bytes, including chunked bodies and multibyte text', async () => {
  const chunked = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"x":"'));
      controller.enqueue(new TextEncoder().encode('a'.repeat(4000)));
      controller.enqueue(new TextEncoder().encode('"}'));
      controller.close();
    },
  });
  const request = new Request(`${ORIGIN}/api/x`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: chunked,
    duplex: 'half',
  });
  await assert.rejects(() => readJson(request, 1024), (error) => error.status === 413);

  const multibyte = new Request(`${ORIGIN}/api/x`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ x: 'ş'.repeat(600) }),
  });
  await assert.rejects(() => readJson(multibyte, 1024), (error) => error.status === 413);
});

test('store serialization never includes credentials or ciphertext', () => {
  const row = {
    id: 's1',
    name: 'Store',
    marketplace: 'trendyol',
    seller_id: '99',
    environment: 'prod',
    status: 'active',
    last_sync_at: NOW,
    last_error: null,
    backfill_done: 1,
    backoff_until: 0,
    created_at: NOW,
    credentials_cipher: 'cipher-value',
    credentials_iv: 'iv-value',
    key_version: 1,
  };
  const text = JSON.stringify(publicStore(row));
  assert.equal(text.includes('cipher'), false);
  assert.equal(text.includes('iv-value'), false);
  assert.equal(text.includes('key_version'), false);
});

test('account deletion removes rate-limit rows that identify the account', async () => {
  const env = envFor();
  await env.DB.prepare(`INSERT INTO users
    (id, telegram_chat_id, locale, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'tr', 'pro', ?, ?, ?)`)
    .bind(NOW + 1e9, NOW, NOW).run();
  await env.DB.prepare(`INSERT INTO stores
    (id, user_id, seller_id, name, credentials_cipher, credentials_iv, created_at, updated_at)
    VALUES ('s1', 'u1', '99', 'Store', 'cipher', 'iv', ?, ?)`)
    .bind(NOW, NOW).run();
  for (const key of ['connect:user:u1', 'bot:12345', 'login:global']) {
    await env.DB.prepare('INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)')
      .bind(key, NOW).run();
  }
  const issued = await issueLoginCode(env, { chatId: '12345', now: NOW });
  const login = await loginWithCode(env, { code: issued.code, ip: '1.1.1.1', now: NOW });
  const cookie = `amon_sid=${login.token}`;

  const response = await worker.fetch(new Request(`${ORIGIN}/api/account`, {
    method: 'DELETE',
    headers: { origin: ORIGIN, 'content-type': 'application/json', cookie },
    body: JSON.stringify({ confirm: true }),
  }), env);
  assert.equal(response.status, 200);
  for (const table of ['users', 'sessions', 'login_codes', 'stores']) {
    assert.equal(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first('n'), 0, table);
  }
  assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE key = 'connect:user:u1'").first('n'), 0);
  assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE key = 'bot:12345'").first('n'), 0);
  assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE key = 'login:global'").first('n'), 1);
});

test('owner-scoped lookups treat SQL-shaped parameters as plain values', async () => {
  const env = envFor();
  await env.DB.prepare(`INSERT INTO users
    (id, telegram_chat_id, locale, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'tr', 'pro', ?, ?, ?)`)
    .bind(NOW + 1e9, NOW, NOW).run();
  const issued = await issueLoginCode(env, { chatId: '12345', now: NOW });
  const login = await loginWithCode(env, { code: issued.code, ip: '1.1.1.1', now: NOW });
  const response = await worker.fetch(new Request(
    `${ORIGIN}/api/live/overview?storeId=${encodeURIComponent("' OR 1=1 --")}`,
    { headers: { cookie: `amon_sid=${login.token}` } },
  ), env);
  assert.equal(response.status, 404);
  assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first('n'), 1);
});

test('marketplace hosts are an exact allowlist and paths cannot escape', () => {
  assert.deepEqual([...ALLOWED_HOSTS].sort(), [
    'apigw.trendyol.com',
    'stageapigw.trendyol.com',
  ]);
  assert.throws(() => buildUrl({ host: 'apigw.trendyol.com.evil.example', path: '/integration/x' }), /host/);
  assert.throws(() => buildUrl({ host: 'apigw.trendyol.com', path: '/integration/../admin' }), /path/);
  assert.throws(() => buildUrl({ host: 'apigw.trendyol.com', path: '/integration//x' }), /path/);
  const url = buildUrl({
    host: 'apigw.trendyol.com',
    path: '/integration/order/sellers/1/orders/stream',
    query: { q: 'a&b' },
  });
  assert.equal(url.origin, 'https://apigw.trendyol.com');
  assert.equal(url.searchParams.get('q'), 'a&b');
});

test('the CSP keeps network access on the app origin and the repo ignores secrets', () => {
  const index = readFileSync(join(ROOT, 'public/index.html'), 'utf8');
  const headers = readFileSync(join(ROOT, 'public/_headers'), 'utf8');
  for (const source of [index, headers]) {
    assert.match(source, /connect-src 'self'/);
    assert.doesNotMatch(source, /connect-src[^;]*(https?:|\*)/);
  }
  const ignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
  for (const pattern of ['.dev.vars', '.env', '*.pem']) {
    assert.ok(ignore.split('\n').includes(pattern), `.gitignore must contain ${pattern}`);
  }
});

test('Worker console calls cannot print bodies, headers, updates or credentials', () => {
  const allowed = new Set([
    "console.error('api_error', error?.name || 'Error');",
    "console.error('scheduled_error', error?.name || 'Error');",
    "console.error('telegram_update_failed');",
  ]);
  const stack = [join(ROOT, 'src')];
  const seen = [];
  while (stack.length) {
    const directory = stack.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.name.endsWith('.js')) {
        for (const line of readFileSync(path, 'utf8').split('\n')) {
          if (!line.includes('console.')) continue;
          seen.push(line.trim());
          assert.ok(allowed.has(line.trim()), `unsafe console call: ${path}: ${line.trim()}`);
        }
      }
    }
  }
  assert.equal(seen.length, allowed.size);
});
