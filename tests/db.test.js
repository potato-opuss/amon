import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb, applyMigrations } from './helpers/d1.mjs';

test('schema is idempotent and creates the required tables', () => {
  const db = createTestDb();
  assert.doesNotThrow(() => applyMigrations(db));
  const names = db.database.prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all().map((row) => row.name);
  for (const table of [
    'users', 'login_codes', 'sessions', 'stores', 'products', 'orders',
    'order_lines', 'sync_state', 'notifications', 'rate_limits', 'meta',
  ]) {
    assert.ok(names.includes(table), `missing ${table}`);
  }
  const indexes = db.database.prepare("SELECT name FROM sqlite_master WHERE type='index'")
    .all().map((row) => row.name);
  assert.ok(indexes.includes('idx_orders_store_date'));
  assert.ok(indexes.includes('idx_notifications_pending'));
});

test('money columns are integers and package ids are unique per store', async () => {
  const db = createTestDb();
  const now = Date.now();
  await db.prepare('INSERT INTO users (id, telegram_chat_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .bind('u1', '42', now, now).run();
  await db.prepare(`INSERT INTO stores (id, user_id, seller_id, name, credentials_cipher, credentials_iv, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind('s1', 'u1', '99', 'Store', 'c', 'i', now, now).run();
  await db.prepare(`INSERT INTO orders (id, store_id, package_id, created_at, updated_at, gross_minor)
    VALUES (?, ?, ?, ?, ?, ?)`).bind('o1', 's1', 'p1', now, now, 12345).run();
  assert.equal(
    await db.prepare('SELECT gross_minor FROM orders WHERE id = ?').bind('o1').first('gross_minor'),
    12345,
  );
  await assert.rejects(() => db.prepare(`INSERT INTO orders (id, store_id, package_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`).bind('o2', 's1', 'p1', now, now).run());
});

test('batch rolls back every statement when one fails', async () => {
  const db = createTestDb();
  const now = Date.now();
  const statements = [
    db.prepare('INSERT INTO users (id, telegram_chat_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .bind('u1', '1', now, now),
    db.prepare('INSERT INTO users (id, telegram_chat_id, created_at, updated_at) VALUES (?, ?, ?, ?)')
      .bind('u1', '2', now, now),
  ];
  await assert.rejects(() => db.batch(statements));
  const count = await db.prepare('SELECT COUNT(*) AS n FROM users').first('n');
  assert.equal(count, 0);
});

test('notification dedupe keys are unique', async () => {
  const db = createTestDb();
  const now = Date.now();
  await db.prepare('INSERT INTO notifications (user_id, dedupe_key, kind, created_at) VALUES (?, ?, ?, ?)')
    .bind('u1', 'order:s1:p1', 'order', now).run();
  await assert.rejects(() => db.prepare('INSERT INTO notifications (user_id, dedupe_key, kind, created_at) VALUES (?, ?, ?, ?)')
    .bind('u1', 'order:s1:p1', 'order', now).run());
  await db.prepare('INSERT OR IGNORE INTO notifications (user_id, dedupe_key, kind, created_at) VALUES (?, ?, ?, ?)')
    .bind('u1', 'order:s1:p1', 'order', now).run();
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM notifications').first('n'), 1);
});
