import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptSecret } from '../src/worker/crypto.js';
import { createTestDb } from './helpers/d1.mjs';
import {
  claimStore, dueStores, markSyncFailure, recomputeOrder, releaseStore,
  storeTotals, syncStore, upsertPage,
} from '../src/worker/sync.js';

const secret = 'test-secret-that-is-long-enough-1234567890';
const NOW = 1763000000000;

function order(overrides = {}) {
  return {
    packageId: 'pkg-1',
    orderNumber: 'ord-1',
    status: 'Delivered',
    statusMapped: 'delivered',
    orderDate: NOW - 2 * 60 * 60 * 1000,
    lastModifiedAt: NOW - 60 * 60 * 1000,
    grossMinor: 50000,
    sellerDiscountMinor: 0,
    tyDiscountMinor: 0,
    totalPriceMinor: 50000,
    lines: [{
      lineId: 'line-1',
      barcode: '868000000001',
      sku: 'SKU-1',
      name: 'Invented Tray',
      quantity: 1,
      unitGrossMinor: 50000,
      unitSellerDiscountMinor: 0,
      unitTyDiscountMinor: 0,
      unitNetMinor: 50000,
      sellerRevenueUnitMinor: 50000,
      commissionRateBp: 1300,
      status: 'Delivered',
    }],
    ...overrides,
  };
}

async function seed({ backfillDays = 10, backfilled = false } = {}) {
  const db = createTestDb();
  const encrypted = await encryptSecret(secret, JSON.stringify({ apiKey: 'key', apiSecret: 'sec' }));
  await db.prepare(`INSERT INTO users (id, telegram_chat_id, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'pro', ?, ?, ?)`).bind(NOW + 1e9, NOW, NOW).run();
  await db.prepare(`INSERT INTO stores
    (id, user_id, seller_id, name, environment, credentials_cipher, credentials_iv,
     status, backfill_start, backfill_done, created_at, updated_at)
    VALUES ('s1', 'u1', '99', 'Store', 'prod', ?, ?, 'active', ?, ?, ?, ?)`)
    .bind(encrypted.cipher, encrypted.iv, NOW - backfillDays * 24 * 60 * 60 * 1000,
      backfilled ? 1 : 0, NOW, NOW).run();
  if (backfilled) {
    await db.prepare(`INSERT INTO sync_state
      (store_id, mode, cursor, window_start, window_end, updated_at)
      VALUES ('s1', 'incremental', NULL, NULL, NULL, ?)`).bind(NOW).run();
  }
  await db.prepare(`INSERT INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES ('prod1', 's1', '868000000001', 'SKU-1', 'Invented Tray', 30000, 1000, 0, 0, 0, 2000, 0, 10, 3, ?, ?)`)
    .bind(NOW, NOW).run();
  return { env: { DB: db, ENCRYPTION_KEY: secret }, db };
}

async function storeRow(db) {
  return db.prepare('SELECT * FROM stores WHERE id = ?').bind('s1').first();
}

function adapterFrom(pages, seen = []) {
  let index = 0;
  return {
    async page(credentials, params) {
      seen.push({ credentials, params });
      const page = pages[Math.min(index, pages.length - 1)];
      index += 1;
      return page;
    },
  };
}

test('backfill follows cursors, suppresses alerts and resumes across runs', async () => {
  const { env, db } = await seed();
  const seen = [];
  const pages = [
    { status: 200, hasMore: true, nextCursor: 'c1', orders: [order()] },
    { status: 200, hasMore: false, nextCursor: null, orders: [order()] },
  ];
  const first = await syncStore(env, (await storeRow(db)), {
    adapter: adapterFrom(pages, seen), now: NOW, maxPages: 1,
  });
  assert.equal(first.pages, 1);
  assert.equal(first.done, false);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 0);
  let state = await db.prepare('SELECT * FROM sync_state WHERE store_id = ?').bind('s1').first();
  assert.equal(state.cursor, 'c1');
  assert.equal(state.mode, 'backfill');

  const second = await syncStore(env, (await storeRow(db)), {
    adapter: adapterFrom(pages, seen), now: NOW, maxPages: 2,
  });
  assert.equal(second.done, true);
  assert.equal(seen[1].params.cursor, 'c1');
  state = await db.prepare('SELECT * FROM sync_state WHERE store_id = ?').bind('s1').first();
  assert.equal(state.mode, 'incremental');
  assert.equal((await storeRow(db)).backfill_done, 1);
  assert.equal((await storeRow(db)).status, 'active');
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM order_lines').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 0);
});

test('incremental sync upserts idempotently and alerts exactly once', async () => {
  const { env, db } = await seed({ backfillDays: 0, backfilled: true });
  const fresh = order({ packageId: 'pkg-2', orderNumber: 'ord-2' });
  const page = { status: 200, hasMore: false, nextCursor: null, orders: [fresh] };
  await syncStore(env, (await storeRow(db)), { adapter: adapterFrom([page]), now: NOW });
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);

  await syncStore(env, (await storeRow(db)), { adapter: adapterFrom([page]), now: NOW + 1000 });
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);
});

test('line profit uses matched cost and flags missing costs', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  await upsertPage(env, await storeRow(db), [order()], { notify: false, at: NOW });
  const line = await db.prepare('SELECT * FROM order_lines').first();
  // 50000 - 6500 commission - 30000 cost - 1000 shipping = 12500
  assert.equal(line.commission_minor, 6500);
  assert.equal(line.profit_minor, 12500);
  assert.equal(line.cost_missing, 0);

  await db.prepare('DELETE FROM products').run();
  await upsertPage(env, await storeRow(db), [order({ packageId: 'pkg-3' })], { notify: false, at: NOW });
  const missing = await db.prepare("SELECT * FROM order_lines WHERE order_id IN (SELECT id FROM orders WHERE package_id = 'pkg-3')").first();
  assert.equal(missing.cost_missing, 1);
  assert.equal(missing.excluded, 1);
  assert.equal(missing.profit_minor, 0);
  const totals = await storeTotals(env, 's1');
  assert.equal(totals.costMissingCount, 1);
});

test('fixing a cost product recomputes affected lines', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  await db.prepare('DELETE FROM products').run();
  await upsertPage(env, await storeRow(db), [order()], { notify: false, at: NOW });
  const before = await db.prepare('SELECT * FROM order_lines').first();
  assert.equal(before.cost_missing, 1);
  await db.prepare(`INSERT INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES ('p2', 's1', '868000000001', 'SKU-1', 'Tray', 20000, 0, 0, 0, 0, 2000, 0, 1, 1, ?, ?)`)
    .bind(NOW, NOW).run();
  const orderId = await db.prepare('SELECT id FROM orders').first('id');
  await recomputeOrder(env, orderId);
  const after = await db.prepare('SELECT * FROM order_lines').first();
  assert.equal(after.cost_missing, 0);
  assert.equal(after.profit_minor, 23500);
  assert.equal(after.product_id, 'p2');
});

test('a cancelled status transition removes profit and is not re-alerted', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  const live = order({ packageId: 'pkg-4' });
  await upsertPage(env, await storeRow(db), [live], { notify: true, at: NOW });
  const before = await storeTotals(env, 's1');
  assert.equal(before.netProfitMinor, 12500);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);

  const cancelled = order({ packageId: 'pkg-4', status: 'Cancelled', statusMapped: 'cancelled' });
  cancelled.lines[0].status = 'Cancelled';
  await upsertPage(env, await storeRow(db), [cancelled], { notify: true, at: NOW + 1000 });
  const after = await storeTotals(env, 's1');
  assert.equal(after.netProfitMinor, 0);
  assert.equal(after.cancelledCount, 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);
});

test('invalid credentials pause the store and notify once', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  const failing = {
    async page() { return { status: 401, error: 'invalid_credentials' }; },
  };
  const row = await storeRow(db);
  await assert.rejects(
    () => syncStore(env, row, { adapter: failing, now: NOW }),
    (error) => error.code === 'invalid_credentials',
  );
  await markSyncFailure(env, row, { code: 'invalid_credentials' }, NOW);
  const store = await storeRow(db);
  assert.equal(store.status, 'invalid_credentials');
  assert.equal(store.last_error, 'invalid_credentials');
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);
  assert.equal(await dueStores(env, NOW + 1000).then((rows) => rows.length), 0);
});

test('forbidden responses also pause the store instead of retrying forever', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  const denied = {
    async page() { return { status: 403, error: 'invalid_credentials' }; },
  };
  const row = await storeRow(db);
  await assert.rejects(
    () => syncStore(env, row, { adapter: denied, now: NOW }),
    (error) => error.code === 'invalid_credentials',
  );
  await markSyncFailure(env, row, { code: 'invalid_credentials' }, NOW);
  assert.equal((await storeRow(db)).status, 'invalid_credentials');
});

test('a duplicated package in one page is stored once with one set of lines', async () => {
  const { env, db } = await seed({ backfillDays: 0 });
  const first = order({ packageId: 'pkg-dup', status: 'Shipped', statusMapped: 'in_transit' });
  const second = order({ packageId: 'pkg-dup', status: 'Delivered', statusMapped: 'delivered' });
  const result = await upsertPage(env, await storeRow(db), [first, second], {
    notify: false, at: NOW,
  });
  assert.equal(result.inserted, 1);
  assert.equal(result.updated, 0);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM orders').first('n'), 1);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM order_lines').first('n'), 1);
  assert.equal(await db.prepare('SELECT status_mapped FROM orders').first('status_mapped'), 'delivered');
});

test('a stored backfill start is clamped to the marketplace three-month limit', async () => {
  const { env, db } = await seed({ backfillDays: 200 });
  const seen = [];
  const page = { status: 200, hasMore: false, nextCursor: null, orders: [] };
  const result = await syncStore(env, (await storeRow(db)), {
    adapter: adapterFrom([page], seen), now: NOW,
  });
  assert.equal(result.done, false);
  const { params } = seen[0];
  assert.equal(params.start, NOW - 90 * 24 * 60 * 60 * 1000);
  assert.ok(params.end - params.start <= 14 * 24 * 60 * 60 * 1000);
});

test('an incremental cursor resumes the same window after a bounded run', async () => {
  const { env, db } = await seed({ backfillDays: 0, backfilled: true });
  const firstSeen = [];
  const pages = [
    { status: 200, hasMore: true, nextCursor: 'c1', orders: [order({ packageId: 'pkg-9' })] },
    { status: 200, hasMore: false, nextCursor: null, orders: [order({ packageId: 'pkg-10' })] },
  ];
  await syncStore(env, (await storeRow(db)), {
    adapter: adapterFrom(pages, firstSeen), now: NOW, maxPages: 1,
  });
  const state = await db.prepare('SELECT * FROM sync_state WHERE store_id = ?').bind('s1').first();
  assert.equal(state.cursor, 'c1');
  assert.equal(state.window_start, NOW - 10 * 60 * 1000);
  assert.equal(state.window_end, NOW);

  const secondSeen = [];
  const second = await syncStore(env, (await storeRow(db)), {
    adapter: adapterFrom(pages.slice(1), secondSeen), now: NOW + 1000, maxPages: 1,
  });
  assert.equal(second.done, true);
  assert.equal(secondSeen[0].params.cursor, 'c1');
  assert.equal(secondSeen[0].params.start, firstSeen[0].params.start);
  assert.equal(secondSeen[0].params.end, firstSeen[0].params.end);
});

test('locks prevent two cron runs from claiming the same store', async () => {
  const { env, db } = await seed();
  assert.equal(await claimStore(env, 's1', NOW), true);
  assert.equal(await claimStore(env, 's1', NOW), false);
  assert.equal((await dueStores(env, NOW)).length, 0);
  await releaseStore(env, 's1', NOW);
  assert.equal((await dueStores(env, NOW)).length, 1);
});

test('scheduler order is oldest-sync first and bounded', async () => {
  const { env, db } = await seed();
  for (let i = 2; i <= 6; i += 1) {
    await db.prepare(`INSERT INTO stores
      (id, user_id, seller_id, name, credentials_cipher, credentials_iv, created_at, updated_at, last_sync_at)
      VALUES (?, 'u1', ?, ?, 'c', 'i', ?, ?, ?)
      `).bind(`s${i}`, String(100 + i), `Store ${i}`, NOW, NOW, NOW - i * 1000).run();
  }
  const due = await dueStores(env, NOW, 3);
  assert.equal(due.length, 3);
  assert.deepEqual(due.map((row) => row.id), ['s1', 's6', 's5']);
});
