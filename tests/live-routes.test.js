import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';
import { issueLoginCode } from '../src/worker/auth.js';
import { encryptSecret } from '../src/worker/crypto.js';
import { upsertPage } from '../src/worker/sync.js';
import { createTestDb } from './helpers/d1.mjs';
import { startOfIstanbulDay, startOfIstanbulMonth } from '../src/worker/time.js';

const secret = 'test-secret-that-is-long-enough-1234567890';
const origin = 'https://amon.test';
const NOW = Date.now();
const DAY_START = startOfIstanbulDay(NOW);
const TODAY_AT = DAY_START + Math.max(1, Math.min(3600000, NOW - DAY_START - 1000));
const YESTERDAY_AT = DAY_START - 3600000;

function line(overrides = {}) {
  return {
    lineId: 'line-1',
    barcode: 'BAR-A',
    sku: 'SKU-A',
    name: 'Invented Tray',
    quantity: 1,
    unitGrossMinor: 50000,
    unitSellerDiscountMinor: 0,
    unitTyDiscountMinor: 0,
    unitNetMinor: 50000,
    sellerRevenueUnitMinor: 50000,
    commissionRateBp: 1300,
    status: 'Delivered',
    ...overrides,
  };
}

function order(packageId, at, status, lines) {
  return {
    packageId,
    orderNumber: `ord-${packageId}`,
    status,
    statusMapped: status === 'Delivered' ? 'delivered'
      : status === 'Cancelled' ? 'cancelled' : 'returned',
    orderDate: at,
    lastModifiedAt: at,
    grossMinor: 50000,
    sellerDiscountMinor: 0,
    tyDiscountMinor: 0,
    totalPriceMinor: 50000,
    lines,
  };
}

async function seed() {
  const db = createTestDb();
  const env = { DB: db, ENCRYPTION_KEY: secret };
  await db.prepare(`INSERT INTO users (id, telegram_chat_id, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'pro', ?, ?, ?)`).bind(NOW + 1e9, NOW, NOW).run();
  const encrypted = await encryptSecret(secret, JSON.stringify({ apiKey: 'key', apiSecret: 'sec' }));
  await db.prepare(`INSERT INTO stores
    (id, user_id, seller_id, name, environment, credentials_cipher, credentials_iv,
     status, backfill_done, created_at, updated_at)
    VALUES ('s1', 'u1', '99', 'My Store', 'prod', ?, ?, 'active', 1, ?, ?)`)
    .bind(encrypted.cipher, encrypted.iv, NOW, NOW).run();
  const products = [
    ['prodA', 'BAR-A', 'SKU-A', 'Tray', 30000, 1000, 10],
    ['prodB', 'BAR-B', 'SKU-B', 'Lamp', 40000, 0, 4],
    ['prodC', 'BAR-C', 'SKU-C', 'Loss Maker', 60000, 0, 2],
  ];
  for (const [id, barcode, sku, name, cost, shipping, stock] of products) {
    await db.prepare(`INSERT INTO products
      (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
       other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
      VALUES (?, 's1', ?, ?, ?, ?, ?, 0, 0, 0, 2000, 0, ?, 5, ?, ?)`)
      .bind(id, barcode, sku, name, cost, shipping, stock, NOW, NOW).run();
  }
  const store = await db.prepare('SELECT * FROM stores WHERE id = ?').bind('s1').first();
  await upsertPage(env, store, [
    order('p1', TODAY_AT, 'Delivered', [line()]),
    order('p2', TODAY_AT, 'Delivered', [line({ barcode: 'BAR-Z', sku: 'SKU-Z', name: 'Unknown' })]),
    order('p3', TODAY_AT, 'Cancelled', [line({ status: 'Cancelled' })]),
    order('p4', YESTERDAY_AT, 'Returned', [line({ status: 'Returned' })]),
    order('p5', TODAY_AT, 'Delivered', [line({ barcode: 'BAR-C', sku: 'SKU-C', name: 'Loss Maker', commissionRateBp: 0 })]),
  ], { notify: false, at: NOW });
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

function get(path, cookie, env) {
  return worker.fetch(new Request(`${origin}${path}`, { headers: { cookie } }), env);
}

test('live overview uses Istanbul day boundaries and honest totals', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const response = await get('/api/live/overview?storeId=s1', cookie, env);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.store.id, 's1');
  assert.equal(body.store.sellerId, '99');
  assert.equal(body.today.netProfitMinor, 2500);
  assert.equal(body.today.orderCount, 2);
  assert.equal(body.yesterday.netProfitMinor, -1000);
  assert.equal(body.last30.netProfitMinor, 1500);
  assert.equal(body.costMissing.lines, 1);
  assert.equal(body.costMissing.units, 1);
  assert.equal(body.daily.length, 30);
  assert.equal(body.daily.at(-1).netProfitMinor, 2500);
  assert.equal(body.daily.find((row) => row.orderCount > 0 && row.netProfitMinor === -1000)?.netProfitMinor, -1000);
  assert.equal(JSON.stringify(body).includes('credentials'), false);
  assert.equal(JSON.stringify(body).includes('key'), false);
  assert.equal(JSON.stringify(body).includes('sec'), false);
});

test('orders list exposes per-order profit and cost-missing counts', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const body = await (await get('/api/live/orders?storeId=s1&limit=10', cookie, env)).json();
  assert.equal(body.total, 5);
  assert.equal(body.orders.length, 5);
  const byPackage = new Map(body.orders.map((row) => [row.packageId, row]));
  assert.equal(byPackage.get('p1').profitMinor, 12500);
  assert.equal(byPackage.get('p1').statusMapped, 'delivered');
  assert.equal(byPackage.get('p2').profitMinor, 0);
  assert.equal(byPackage.get('p2').costMissingCount, 1);
  assert.equal(byPackage.get('p3').statusMapped, 'cancelled');
  assert.equal(byPackage.get('p4').profitMinor, -1000);
});

test('product stats, unmatched mapping and stock cover come from real sales', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const products = await (await get('/api/live/products?storeId=s1', cookie, env)).json();
  const byId = new Map(products.products.map((row) => [row.id, row]));
  assert.equal(byId.get('prodA').units30, 2);
  assert.equal(byId.get('prodA').profitMinor, 11500);
  assert.equal(byId.get('prodA').coverDays, 150);
  assert.equal(byId.get('prodB').units30, 0);
  assert.equal(byId.get('prodC').profitMinor, -10000);
  assert.ok(products.unmatched.some((row) => row.barcode === 'BAR-Z' && row.units === 1));
  assert.equal(products.costMissing.lines, 1);
});

test('loss hunter returns only products with negative real profit', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const body = await (await get('/api/live/loss?storeId=s1&days=30', cookie, env)).json();
  assert.equal(body.products.length, 1);
  assert.equal(body.products[0].id, 'prodC');
  assert.equal(body.products[0].profitMinor, -10000);
  assert.equal(body.totalNetProfitMinor, -10000);
});

test('stock endpoint derives cover from 30-day units', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const body = await (await get('/api/live/stock?storeId=s1', cookie, env)).json();
  const tray = body.products.find((row) => row.id === 'prodA');
  assert.equal(tray.stock, 10);
  assert.equal(tray.units30, 2);
  assert.equal(tray.coverDays, 150);
});

test('stores are private to their owner and require a session', async () => {
  const { env } = await seed();
    const anon = await get('/api/live/overview?storeId=s1', '', env);
  assert.equal(anon.status, 401);

  const cookie = await login(env, '67890');
  const other = await get('/api/live/overview?storeId=s1', cookie, env);
  assert.equal(other.status, 404);
  assert.equal((await other.json()).error, 'store_not_found');

  const own = await get('/api/stores', cookie, env);
  assert.equal(own.status, 200);
  assert.deepEqual((await own.json()).stores, []);
});

test('month range respects the first day of the Istanbul month', async () => {
  const { env } = await seed();
  const cookie = await login(env);
  const body = await (await get('/api/live/overview?storeId=s1', cookie, env)).json();
  const yesterdayInMonth = startOfIstanbulMonth(NOW) <= YESTERDAY_AT;
  assert.equal(body.month.netProfitMinor, yesterdayInMonth ? 1500 : 2500);
});
