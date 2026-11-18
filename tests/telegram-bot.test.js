import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';
import { handleUpdate } from '../src/worker/bot.js';
import { bt, BOT_KEYS, BOT_TEXT } from '../src/worker/bot-text.js';
import {
  escapeHtml, formatMinor, isQuiet, sendMessage,
} from '../src/worker/telegram.js';
import { encryptSecret } from '../src/worker/crypto.js';
import { upsertPage } from '../src/worker/sync.js';
import { createTestDb } from './helpers/d1.mjs';
import { startOfIstanbulDay } from '../src/worker/time.js';

const secret = 'test-secret-that-is-long-enough-1234567890';
const origin = 'https://amon.test';
const NOW = Date.now();
const DAY_START = startOfIstanbulDay(NOW);
const TODAY_AT = DAY_START + Math.max(1, Math.min(3600000, NOW - DAY_START - 1000));

test('bot dictionaries have key parity and escape dynamic text', () => {
  assert.deepEqual(Object.keys(BOT_TEXT.en), Object.keys(BOT_TEXT.tr));
  for (const key of BOT_KEYS) {
    assert.equal(typeof bt('tr', key), 'string');
    assert.equal(typeof bt('en', key), 'string');
    assert.notEqual(bt('en', key), '');
  }
  assert.equal(escapeHtml('<b>&x</b>'), '&lt;b&gt;&amp;x&lt;/b&gt;');
  assert.equal(formatMinor(12500, 'tr').includes('125,00'), true);
  assert.equal(formatMinor(12500, 'en').includes('125.00'), true);
});

test('quiet hours wrap midnight and can be disabled', () => {
  const user = { quiet_start: 22, quiet_end: 8 };
  assert.equal(isQuiet(user, Date.UTC(2026, 10, 18, 20, 0)), true);
  assert.equal(isQuiet(user, Date.UTC(2026, 10, 18, 10, 0)), false);
  assert.equal(isQuiet({ quiet_start: 8, quiet_end: 8 }, Date.UTC(2026, 10, 18, 10, 0)), false);
  assert.equal(isQuiet(null), false);
});

test('transport posts HTML to Telegram and never throws', async () => {
  let seen = null;
  const ok = await sendMessage('token', '42', 'hi', {
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });
  assert.equal(ok.ok, true);
  assert.match(seen.url, /api\.telegram\.org\/bottoken\/sendMessage$/);
  const body = JSON.parse(seen.init.body);
  assert.equal(body.chat_id, '42');
  assert.equal(body.parse_mode, 'HTML');
  assert.equal(body.disable_web_page_preview, true);

  const failed = await sendMessage('token', '42', 'hi', {
    fetchImpl: async () => { throw new Error('offline'); },
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.code, 'network_error');
  assert.deepEqual(await sendMessage('', '42', 'hi'), { ok: false, code: 'not_configured' });
});

async function seed() {
  const db = createTestDb();
  const env = { DB: db, ENCRYPTION_KEY: secret, TELEGRAM_BOT_TOKEN: 'token' };
  await db.prepare(`INSERT INTO users (id, telegram_chat_id, telegram_username, locale, plan, trial_ends_at, created_at, updated_at)
    VALUES ('u1', '12345', 'seller', 'tr', 'pro', ?, ?, ?)`).bind(NOW + 1e9, NOW, NOW).run();
  const encrypted = await encryptSecret(secret, JSON.stringify({ apiKey: 'k', apiSecret: 's' }));
  await db.prepare(`INSERT INTO stores
    (id, user_id, seller_id, name, environment, credentials_cipher, credentials_iv,
     status, backfill_done, created_at, updated_at)
    VALUES ('s1', 'u1', '99', 'Store', 'prod', ?, ?, 'active', 1, ?, ?)`)
    .bind(encrypted.cipher, encrypted.iv, NOW, NOW).run();
  await db.prepare(`INSERT INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES ('p1', 's1', 'BAR-1', 'SKU-1', 'Tray', 30000, 1000, 0, 0, 0, 2000, 0, 5, 2, ?, ?)`)
    .bind(NOW, NOW).run();
  const store = await db.prepare('SELECT * FROM stores WHERE id = ?').bind('s1').first();
  await upsertPage(env, store, [{
    packageId: 'pkg-1',
    orderNumber: 'ord-1',
    status: 'Delivered',
    statusMapped: 'delivered',
    orderDate: TODAY_AT,
    lastModifiedAt: TODAY_AT,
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

function incoming(text, from = { language_code: 'tr', username: 'seller' }, chatId = 12345) {
  return { message: { text, chat: { id: chatId }, from } };
}

test('/start issues a login code without storing it in plaintext', async () => {
  const { env, db } = await seed();
  const sent = [];
  const result = await handleUpdate(env, incoming('/start'), {
    now: NOW,
    send: async (chatId, text) => { sent.push({ chatId, text }); return { ok: true }; },
  });
  assert.equal(result.command, 'start');
  const code = await db.prepare('SELECT code_hash, chat_id FROM login_codes').first();
  assert.equal(code.chat_id, '12345');
  assert.match(sent[0].text, /\d{6}/);
  assert.equal(sent[0].text.includes(code.code_hash), false);
});

test('commands before login ask the user to start', async () => {
  const { env } = await seed();
  const sent = [];
  await handleUpdate(env, incoming('/bugun', { language_code: 'en' }, 67890), {
    now: NOW,
    send: async (chatId, text) => { sent.push(text); return { ok: true }; },
  });
  assert.match(sent[0], /start/i);
  assert.match(sent[0], /log in/i);
});

test('/bugun reports real totals and the estimate label', async () => {
  const { env } = await seed();
  const sent = [];
  await handleUpdate(env, incoming('/bugun'), {
    now: NOW,
    send: async (chatId, text) => { sent.push(text); return { ok: true }; },
  });
  assert.match(sent[0], /Bugün/);
  assert.match(sent[0], /125,00/);
  assert.match(sent[0], /Tahmini net kâr/);
});

test('/durdur and /baslat mute and unmute without losing the account', async () => {
  const { env, db } = await seed();
  const sent = [];
  const send = async (chatId, text) => { sent.push(text); return { ok: true }; };
  await handleUpdate(env, incoming('/durdur'), { now: NOW, send });
  assert.equal(await db.prepare('SELECT alerts_muted FROM users').first('alerts_muted'), 1);
  await handleUpdate(env, incoming('/baslat'), { now: NOW, send });
  assert.equal(await db.prepare('SELECT alerts_muted FROM users').first('alerts_muted'), 0);
  assert.match(sent[0], /kapalı/);
  assert.match(sent[1], /açık/);
});

test('/test sends an explicit test alert even when muted', async () => {
  const { env, db } = await seed();
  await db.prepare('UPDATE users SET alerts_muted = 1').run();
  const sent = [];
  await handleUpdate(env, incoming('/test'), {
    now: NOW,
    send: async (chatId, text) => { sent.push(text); return { ok: true }; },
  });
  assert.match(sent[0], /TEST/);
  assert.match(sent[0], /deneme/);
});

test('/zarar lists real loss-making products and /yardim lists commands', async () => {
  const { env, db } = await seed();
  await db.prepare('UPDATE products SET cost_minor = 60000 WHERE id = ?').bind('p1').run();
  const orderId = await db.prepare('SELECT id FROM orders').first('id');
  await db.prepare('UPDATE order_lines SET cost_minor = 60000, profit_minor = -16500 WHERE order_id = ?')
    .bind(orderId).run();
  const sent = [];
  const send = async (chatId, text) => { sent.push(text); return { ok: true }; };
  await handleUpdate(env, incoming('/zarar'), { now: NOW, send });
  assert.match(sent[0], /zarar eden ürünler/);
  assert.match(sent[0], /Tray/);
  await handleUpdate(env, incoming('/yardim'), { now: NOW, send });
  assert.match(sent[1], /\/bugun/);
});

test('unknown commands and rate limits get a generic reply', async () => {
  const { env } = await seed();
  const sent = [];
  const send = async (chatId, text) => { sent.push(text); return { ok: true }; };
  await handleUpdate(env, incoming('/nope'), { now: NOW, send });
  assert.match(sent.at(-1), /yardim/);

  for (let i = 0; i < 31; i += 1) {
    await handleUpdate(env, incoming('/yardim'), { now: NOW, send });
  }
  assert.match(sent.at(-1), /Çok fazla komut/);
});

test('webhook requires the secret header and replies 200 after a valid update', async () => {
  const { env } = await seed();
  const noSecret = await worker.fetch(new Request(`${origin}/api/telegram/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(incoming('/test')),
  }), { ...env, TELEGRAM_WEBHOOK_SECRET: 'hook' });
  assert.equal(noSecret.status, 401);

  const wrong = await worker.fetch(new Request(`${origin}/api/telegram/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'bad' },
    body: JSON.stringify(incoming('/test')),
  }), { ...env, TELEGRAM_WEBHOOK_SECRET: 'hook' });
  assert.equal(wrong.status, 401);

  const ok = await worker.fetch(new Request(`${origin}/api/telegram/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'hook' },
    body: JSON.stringify(incoming('/test')),
  }), { ...env, TELEGRAM_WEBHOOK_SECRET: 'hook' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).ok, true);

  const unconfigured = await worker.fetch(new Request(`${origin}/api/telegram/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  }), env);
  assert.equal(unconfigured.status, 503);
});
