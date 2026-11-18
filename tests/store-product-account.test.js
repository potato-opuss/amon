import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';
import { issueLoginCode } from '../src/worker/auth.js';
import { decryptSecret, encryptSecret } from '../src/worker/crypto.js';
import { connectStore, disconnectStore } from '../src/worker/store-connect.js';
import { upsertPage } from '../src/worker/sync.js';
import { createTestDb } from './helpers/d1.mjs';
import { startOfIstanbulDay } from '../src/worker/time.js';

const secret = 'test-secret-that-is-long-enough-1234567890';
const origin = 'https://amon.test';
const NOW = Date.now();
const DAY_START = startOfIstanbulDay(NOW);
const ORDER_AT = DAY_START + Math.max(1, Math.min(3600000, NOW - DAY_START - 1000));

async function seed() {
  const db = createTestDb();
  const env = { DB: db, ENCRYPTION_KEY: secret };
  await db.prepare(`INSERT INTO users
    (id, telegram_chat_id, locale, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'tr', 'pro', ?, ?, ?)`).bind(NOW + 1e9, NOW, NOW).run();
  const encrypted = await encryptSecret(secret, JSON.stringify({ apiKey: 'key', apiSecret: 'sec' }));
  await db.prepare(`INSERT INTO stores
    (id, user_id, seller_id, name, environment, credentials_cipher, credentials_iv,
     status, backfill_done, created_at, updated_at)
    VALUES ('s1', 'u1', '99', 'Store', 'prod', ?, ?, 'active', 1, ?, ?)`)
    .bind(encrypted.cipher, encrypted.iv, NOW, NOW).run();
  await db.prepare(`INSERT INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES ('p1', 's1', 'BAR-1', 'SKU-1', 'Tray', NULL, 0, 0, 0, 0, 2000, 0, 5, 2, ?, ?)`)
    .bind(NOW, NOW).run();
  const store = await db.prepare('SELECT * FROM stores WHERE id = ?').bind('s1').first();
  await upsertPage(env, store, [{
    packageId: 'pkg-1',
    orderNumber: 'ord-1',
    status: 'Delivered',
    statusMapped: 'delivered',
    orderDate: ORDER_AT,
    lastModifiedAt: ORDER_AT,
    grossMinor: 50000,
    sellerDiscountMinor: 0,
    tyDiscountMinor: 0,
    totalPriceMinor: 50000,
    lines: [{
      lineId: 'l1',
      barcode: 'BAR-1',
      sku: 'SKU-1',
      name: 'Tray',
      quantity: 1,
      unitGrossMinor: 50000,
      unitSellerDiscountMinor: 0,
      unitTyDiscountMinor: 0,
      unitNetMinor: 50000,
      sellerRevenueUnitMinor: 50000,
      commissionRateBp: 1300,
      status: 'Delivered',
    }],
  }], { notify: false, at: NOW });
  return { env, db };
}

async function login(env, chatId = '12345') {
  const issued = await issueLoginCode(env, { chatId });
  const response = await worker.fetch(new Request(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ code: issued.code }),
  }), env);
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

function request(method, path, { cookie = null, body = null, headers = {} } = {}) {
  return new Request(`${origin}${path}`, {
    method,
    headers: {
      origin,
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });
}

test('credentials are validated, encrypted at rest and never returned', async () => {
  const { env, db } = await seed();
  await db.prepare("UPDATE users SET plan = 'business'").run();
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind('u1').first();
  const adapter = { validate: async () => ({ ok: true, reason: 'valid' }) };
  const store = await connectStore(env, user, {
    sellerId: '321', apiKey: 'api-key-value', apiSecret: 'api-secret-value', name: 'Second',
  }, { adapter, now: NOW });
  assert.equal(store.seller_id, '321');
  assert.equal(store.credentials_cipher.includes('api-secret-value'), false);
  const plain = JSON.parse(await decryptSecret(secret, {
    cipher: store.credentials_cipher, iv: store.credentials_iv, version: store.key_version,
  }));
  assert.deepEqual(plain, { apiKey: 'api-key-value', apiSecret: 'api-secret-value' });
  assert.equal(store.backfill_done, 0);
  assert.equal(store.backfill_start, NOW - 30 * 24 * 60 * 60 * 1000);
});

test('connect maps invalid credentials and duplicate stores to clear errors', async () => {
  const { env, db } = await seed();
  await db.prepare("UPDATE users SET plan = 'business'").run();
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind('u1').first();
  const bad = { validate: async () => ({ ok: false, reason: 'invalid_credentials' }) };
  await assert.rejects(
    () => connectStore(env, user, { sellerId: '321', apiKey: 'k', apiSecret: 's' }, { adapter: bad, now: NOW }),
    (error) => error.code === 'invalid_credentials' && error.status === 400,
  );
  const good = { validate: async () => ({ ok: true, reason: 'valid' }) };
  await assert.rejects(
    () => connectStore(env, user, { sellerId: '99', apiKey: 'k', apiSecret: 's' }, { adapter: good, now: NOW }),
    (error) => error.code === 'store_exists' && error.status === 409,
  );
});

test('connect route enforces CSRF, input validation, plans and rate limits', async () => {
  const { env, db } = await seed();
  const cookie = await login(env);
  const noOrigin = await worker.fetch(new Request(`${origin}/api/stores/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({}),
  }), env);
  assert.equal(noOrigin.status, 403);

  const invalid = await worker.fetch(request('POST', '/api/stores/connect', {
    cookie, body: { sellerId: 'abc', apiKey: 'k', apiSecret: 's' },
  }), env);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, 'seller_id_invalid');

  await db.prepare("UPDATE users SET plan = 'free', trial_ends_at = NULL").run();
  const gated = await worker.fetch(request('POST', '/api/stores/connect', {
    cookie, body: { sellerId: '321', apiKey: 'k', apiSecret: 's' },
  }), env);
  assert.equal(gated.status, 402);
  assert.equal((await gated.json()).error, 'plan_required');

  await db.prepare("UPDATE users SET plan = 'pro', trial_ends_at = ?").bind(NOW + 1e9).run();
  for (let i = 0; i < 5; i += 1) {
    await worker.fetch(request('POST', '/api/stores/connect', {
      cookie, body: { sellerId: 'abc', apiKey: 'k', apiSecret: 's' },
    }), env);
  }
  const limited = await worker.fetch(request('POST', '/api/stores/connect', {
    cookie, body: { sellerId: 'abc', apiKey: 'k', apiSecret: 's' },
  }), env);
  assert.equal(limited.status, 429);
});

test('disconnect removes the store, its orders and its credentials', async () => {
  const { env, db } = await seed();
  const cookie = await login(env);
  const response = await worker.fetch(request('POST', '/api/stores/s1/disconnect', { cookie }), env);
  assert.equal(response.status, 200);
  for (const table of ['stores', 'orders', 'order_lines', 'products', 'sync_state']) {
    assert.equal(await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first('n'), 0, table);
  }
  await disconnectStore(env, 's1');
});

test('creating a product cost recomputes unmatched order lines', async () => {
  const { env, db } = await seed();
  const cookie = await login(env);
  const before = await db.prepare('SELECT * FROM order_lines').first();
  assert.equal(before.cost_missing, 1);
  const created = await worker.fetch(request('POST', '/api/products', {
    cookie,
    body: {
      storeId: 's1', name: 'Tray', barcode: 'BAR-1', merchantSku: 'SKU-1',
      costMinor: 30000, shippingMinor: 1000,
    },
  }), env);
  assert.equal(created.status, 409);
  const patched = await worker.fetch(request('PATCH', '/api/products/p1', {
    cookie, body: { costMinor: 30000, shippingMinor: 1000 },
  }), env);
  assert.equal(patched.status, 200);
  const line = await db.prepare('SELECT * FROM order_lines').first();
  assert.equal(line.product_id, 'p1');
  assert.equal(line.cost_missing, 0);
  assert.equal(line.profit_minor, 12500);
});

test('product create, import and delete stay scoped to the owner', async () => {
  const { env, db } = await seed();
  const cookie = await login(env);
  const created = await worker.fetch(request('POST', '/api/products', {
    cookie,
    body: {
      storeId: 's1', name: 'Lamp', barcode: 'BAR-2', costMinor: 20000,
      vatOn: true, vatRateBp: 2000, stock: 4,
    },
  }), env);
  assert.equal(created.status, 201);
  const body = await created.json();
  assert.equal(body.product.barcode, 'BAR-2');
  assert.equal(body.product.vatOn, true);

  const imported = await worker.fetch(request('POST', '/api/products/import', {
    cookie,
    body: {
      storeId: 's1',
      products: [
        { name: 'Imported A', barcode: 'IMP-A', costMinor: 10000 },
        { name: 'Imported B', barcode: 'IMP-B', costMinor: 12000 },
      ],
    },
  }), env);
  assert.equal(imported.status, 200);
  assert.equal((await imported.json()).imported, 2);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM products').first('n'), 4);

  const foreign = await worker.fetch(request('POST', '/api/products', {
    cookie: await login(env, '67890'),
    body: { storeId: 's1', name: 'Hack', costMinor: 1 },
  }), env);
  assert.equal(foreign.status, 404);

  const removed = await worker.fetch(request('DELETE', `/api/products/${body.product.id}`, { cookie }), env);
  assert.equal(removed.status, 200);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM products WHERE id = ?').bind(body.product.id).first('n'), 0);
});

test('account settings update and deletion remove every row', async () => {
  const { env, db } = await seed();
  const cookie = await login(env);
  const updated = await worker.fetch(request('PATCH', '/api/account', {
    cookie, body: { locale: 'en', quietStart: 21, quietEnd: 7, alertsMuted: true },
  }), env);
  assert.equal(updated.status, 200);
  const user = (await updated.json()).user;
  assert.equal(user.locale, 'en');
  assert.equal(user.quietStart, 21);
  assert.equal(user.alertsMuted, true);

  const missingConfirm = await worker.fetch(request('DELETE', '/api/account', { cookie, body: {} }), env);
  assert.equal(missingConfirm.status, 400);

  const deleted = await worker.fetch(request('DELETE', '/api/account', {
    cookie, body: { confirm: true },
  }), env);
  assert.equal(deleted.status, 200);
  assert.match(deleted.headers.get('set-cookie'), /Max-Age=0/);
  for (const table of ['users', 'sessions', 'login_codes', 'stores', 'products', 'orders', 'order_lines', 'notifications']) {
    assert.equal(await db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first('n'), 0, table);
  }
  const session = await worker.fetch(new Request(`${origin}/api/auth/session`, {
    headers: { cookie },
  }), env);
  assert.equal((await session.json()).authenticated, false);
});
