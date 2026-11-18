import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSecret } from '../src/worker/crypto.js';
import { runScheduled, MAX_PAGES_TOTAL, MAX_STORES_PER_RUN } from '../src/worker/scheduler.js';
import { syncStore } from '../src/worker/sync.js';
import { createTestDb } from './helpers/d1.mjs';
import { startOfIstanbulDay } from '../src/worker/time.js';

const secret = 'test-secret-that-is-long-enough-1234567890';
const NOW = Date.now();
const DAY_START = startOfIstanbulDay(NOW);
const ORDER_AT = DAY_START + Math.max(1, Math.min(3600000, NOW - DAY_START - 1000));

function line(overrides = {}) {
  return {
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
    ...overrides,
  };
}

function order(packageId = 'pkg-1') {
  return {
    packageId,
    orderNumber: `ord-${packageId}`,
    status: 'Delivered',
    statusMapped: 'delivered',
    orderDate: ORDER_AT,
    lastModifiedAt: ORDER_AT,
    grossMinor: 50000,
    sellerDiscountMinor: 0,
    tyDiscountMinor: 0,
    totalPriceMinor: 50000,
    lines: [line()],
  };
}

function page(orders = []) {
  return { status: 200, hasMore: false, nextCursor: null, orders };
}

async function seed({
  backfillDone = 1, quietStart = 8, quietEnd = 8, alertsMuted = 0, stores = 1,
} = {}) {
  const db = createTestDb();
  const env = { DB: db, ENCRYPTION_KEY: secret, TELEGRAM_BOT_TOKEN: 'token' };
  await db.prepare(`INSERT INTO users
    (id, telegram_chat_id, locale, plan, trial_ends_at, quiet_start, quiet_end, alerts_muted, created_at, updated_at)
    VALUES ('u1', '12345', 'tr', 'pro', ?, ?, ?, ?, ?, ?)`)
    .bind(NOW + 1e9, quietStart, quietEnd, alertsMuted, NOW, NOW).run();
  const encrypted = await encryptSecret(secret, JSON.stringify({ apiKey: 'k', apiSecret: 's' }));
  for (let i = 1; i <= stores; i += 1) {
    await db.prepare(`INSERT INTO stores
      (id, user_id, seller_id, name, environment, credentials_cipher, credentials_iv,
       status, last_sync_at, backfill_done, backfill_start, created_at, updated_at)
      VALUES (?, 'u1', ?, ?, 'prod', ?, ?, 'active', ?, ?, ?, ?, ?)`)
      .bind(`s${i}`, String(100 + i), `Store ${i}`, encrypted.cipher, encrypted.iv,
        stores > 1 ? NOW - i * 1000 : null, backfillDone, NOW - 3600000, NOW, NOW).run();
  }
  await db.prepare(`INSERT INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES ('prod1', 's1', 'BAR-1', 'SKU-1', 'Tray', 30000, 1000, 0, 0, 0, 2000, 0, 5, 2, ?, ?)`)
    .bind(NOW, NOW).run();
  return { env, db };
}

function collector() {
  const sent = [];
  return {
    sent,
    send: async (chatId, text) => { sent.push({ chatId, text }); return { ok: true }; },
  };
}

test('a cron tick syncs a store and sends one digest, never a duplicate', async () => {
  const { env, db } = await seed();
  const { sent, send } = collector();
  const adapter = { page: async () => page([order()]) };
  const first = await runScheduled(env, {}, {
    now: NOW, adapterFactory: () => adapter, send,
  });
  assert.equal(first.stores, 1);
  assert.equal(first.pages, 1);
  assert.equal(first.messages, 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.match(sent[0].text, /1 yeni sipariş/);
  assert.match(sent[0].text, /Yeni sipariş/);
  assert.match(sent[0].text, /Tahmini net kâr/);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE sent_at IS NULL').first('n'), 0);

  const second = await runScheduled(env, {}, {
    now: NOW + 1000, adapterFactory: () => adapter, send,
  });
  assert.equal(second.messages, 0);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);
});

test('backfill stores never alert during their first runs', async () => {
  const { env, db } = await seed({ backfillDone: 0 });
  const { sent, send } = collector();
  const adapter = { page: async () => page([order()]) };
  const stats = await runScheduled(env, {}, {
    now: NOW, adapterFactory: () => adapter, send,
  });
  assert.equal(stats.stores, 1);
  assert.equal(sent.length, 0);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 0);
  assert.equal(await db.prepare('SELECT backfill_done FROM stores').first('backfill_done'), 1);
});

test('quiet hours hold alerts and send them after quiet ends', async () => {
  const { env, db } = await seed({ quietStart: 22, quietEnd: 8 });
  const store = await db.prepare('SELECT * FROM stores').first();
  await syncStore(env, store, { adapter: { page: async () => page([order()]) }, now: NOW });
  await db.prepare(`UPDATE notifications SET created_at = ?`).bind(NOW).run();
  const { sent, send } = collector();
  const quietAt = Date.UTC(2026, 10, 18, 20, 0);
  const quiet = await runScheduled(env, {}, {
    now: quietAt, adapterFactory: () => ({ page: async () => page([]) }), send,
  });
  assert.equal(quiet.messages, 0);
  assert.equal(sent.length, 0);
  assert.equal(await db.prepare('SELECT sent_at FROM notifications').first('sent_at'), null);

  const morning = await runScheduled(env, {}, {
    now: Date.UTC(2026, 10, 19, 6, 0),
    adapterFactory: () => ({ page: async () => page([]) }),
    send,
  });
  assert.equal(morning.messages, 1);
  assert.match(sent[0].text, /Yeni sipariş/);
});

test('the daily summary is queued once after 21:00 Istanbul', async () => {
  const { env, db } = await seed();
  const { sent, send } = collector();
  const at = Date.UTC(2026, 10, 18, 18, 0);
  const first = await runScheduled(env, {}, {
    now: at, adapterFactory: () => ({ page: async () => page([]) }), send,
  });
  assert.equal(first.dailyQueued, 1);
  assert.equal(first.messages, 1);
  assert.match(sent[0].text, /Günlük özet/);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'daily'").first('n'), 1);

  const second = await runScheduled(env, {}, {
    now: at + 5 * 60 * 1000, adapterFactory: () => ({ page: async () => page([]) }), send,
  });
  assert.equal(second.dailyQueued, 0);
  assert.equal(second.messages, 0);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'daily'").first('n'), 1);
});

test('invalid credentials pause the store and notify the seller', async () => {
  const { env, db } = await seed();
  const { sent, send } = collector();
  const stats = await runScheduled(env, {}, {
    now: NOW,
    adapterFactory: () => ({ page: async () => ({ status: 401, error: 'invalid_credentials' }) }),
    send,
  });
  assert.equal(stats.failed, 1);
  assert.equal((await db.prepare('SELECT status FROM stores').first('status')), 'invalid_credentials');
  assert.match(sent[0].text, /API bilgileri geçersiz/);
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind = 'credentials'").first('n'), 1);
});

test('a tick respects store and page budgets and stays fair', async () => {
  const { env } = await seed({ stores: 5 });
  const used = [];
  const stats = await runScheduled(env, {}, {
    now: NOW,
    adapterFactory: (store) => {
      used.push(store.id);
      return { page: async () => ({ status: 200, hasMore: true, nextCursor: 'c', orders: [] }) };
    },
    send: async () => ({ ok: true }),
  });
  assert.ok(stats.stores <= MAX_STORES_PER_RUN);
  assert.ok(stats.pages <= MAX_PAGES_TOTAL);
  assert.equal(stats.pages, MAX_PAGES_TOTAL);
  assert.deepEqual(used, ['s5', 's4']);
  assert.equal(await env.DB.prepare("SELECT COUNT(*) AS n FROM stores WHERE sync_lock_until IS NOT NULL").first('n'), 0);
});

test('the scheduler is a safe no-op without bindings', async () => {
  const stats = await runScheduled({}, {});
  assert.deepEqual(stats, {
    stores: 0, pages: 0, failed: 0, dailyQueued: 0, messages: 0,
  });
});
