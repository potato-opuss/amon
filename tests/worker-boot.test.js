import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';

const ORIGIN = 'https://amon.test';

function request(path, method = 'GET') {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: method === 'GET' ? {} : { origin: ORIGIN, 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : '{}',
  });
}

test('Worker boots with no bindings and never throws', async () => {
  const response = await worker.fetch(request('/api/health'), {});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.configured, {
    database: false, encryption: false, telegram: false, webhook: false,
  });
  assert.equal(body.ok, true);
});

test('every feature API returns 503 backend_not_configured without D1 and secrets', async () => {
  const routes = [
    ['/api/auth/session', 'GET'],
    ['/api/auth/login', 'POST'],
    ['/api/auth/logout', 'POST'],
    ['/api/stores', 'GET'],
    ['/api/stores/connect', 'POST'],
    ['/api/stores/abc/disconnect', 'POST'],
    ['/api/live/overview', 'GET'],
    ['/api/live/orders', 'GET'],
    ['/api/live/products', 'GET'],
    ['/api/live/loss', 'GET'],
    ['/api/live/stock', 'GET'],
    ['/api/products', 'POST'],
    ['/api/products/abc', 'PATCH'],
    ['/api/products/abc', 'DELETE'],
    ['/api/products/import', 'POST'],
    ['/api/account', 'GET'],
    ['/api/account', 'PATCH'],
    ['/api/account', 'DELETE'],
    ['/api/telegram/webhook', 'POST'],
  ];
  for (const [path, method] of routes) {
    const response = await worker.fetch(request(path, method), {});
    assert.equal(response.status, 503, `${method} ${path}`);
    const body = await response.json();
    assert.equal(body.error, 'backend_not_configured', `${method} ${path}`);
    assert.doesNotMatch(JSON.stringify(body), /secret|token|apiKey|apiSecret/i);
  }
});

test('configured booleans never echo secret values', async () => {
  const env = {
    ENCRYPTION_KEY: 'super-secret-encryption-key-value',
    TELEGRAM_BOT_TOKEN: '123456:telegram-token-value',
    TELEGRAM_WEBHOOK_SECRET: 'webhook-secret-value',
  };
  const response = await worker.fetch(request('/api/health'), env);
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.equal(text.includes('super-secret'), false);
  assert.equal(text.includes('telegram-token'), false);
  assert.equal(text.includes('webhook-secret'), false);
  assert.match(text, /"encryption":true/);
});

test('static requests fall through to ASSETS and stay safe when it is absent', async () => {
  const assets = {
    fetch: async () => new Response('asset', { status: 200 }),
  };
  const root = await worker.fetch(new Request(`${ORIGIN}/`), { ASSETS: assets });
  assert.equal(root.status, 200);
  assert.equal(await root.text(), 'asset');

  const missing = await worker.fetch(new Request(`${ORIGIN}/index.html`), {});
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), 'Not found');
});

test('the scheduled handler is a no-op without D1', async () => {
  await assert.doesNotReject(() => worker.scheduled({ cron: '*/5 * * * *' }, {}));
  await assert.doesNotReject(() => worker.scheduled({ cron: '*/5 * * * *' }, { DB: null }));
});
