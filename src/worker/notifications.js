import { all, run } from './db.js';
import { costMissing, rangeTotals } from './live.js';
import { istanbulDayKey, liveRanges } from './time.js';
import { bt, botLocale } from './bot-text.js';
import {
  escapeHtml, formatMinor, isQuiet, sendMessage,
} from './telegram.js';

async function storeIdsFor(env, userId) {
  const rows = await all(env.DB, 'SELECT id FROM stores WHERE user_id = ?', [userId]);
  return rows.map((row) => row.id);
}

async function userRange(env, userId, range) {
  const stores = await storeIdsFor(env, userId);
  const totals = {
    netProfitMinor: 0, orderCount: 0, costMissingLines: 0,
  };
  for (const storeId of stores) {
    const totalsRow = await rangeTotals(env, storeId, range);
    const missing = await costMissing(env, storeId, range);
    totals.netProfitMinor += totalsRow.netProfitMinor;
    totals.orderCount += totalsRow.orderCount;
    totals.costMissingLines += missing.lines;
  }
  return totals;
}

function chunk(ids, size = 50) {
  const out = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

export async function markSent(env, ids, at = Date.now()) {
  for (const part of chunk(ids)) {
    const placeholders = part.map(() => '?').join(',');
    await run(env.DB, `UPDATE notifications SET sent_at = ?
      WHERE sent_at IS NULL AND id IN (${placeholders})`, [at, ...part]);
  }
}

export async function markAttempts(env, ids, at = Date.now()) {
  for (const part of chunk(ids)) {
    const placeholders = part.map(() => '?').join(',');
    await run(env.DB, `UPDATE notifications SET attempts = attempts + 1,
      sent_at = CASE WHEN attempts + 1 >= 5 THEN ? ELSE sent_at END
      WHERE sent_at IS NULL AND id IN (${placeholders})`, [at, ...part]);
  }
}

async function orderBlock(env, row, locale) {
  const order = await env.DB.prepare(`SELECT id, order_number, package_id, status_mapped
    FROM orders WHERE id = ?`).bind(row.order_id).first();
  if (!order) return null;
  const lines = await all(env.DB, `SELECT name, quantity, profit_minor, cost_missing, excluded
    FROM order_lines WHERE order_id = ? ORDER BY name ASC LIMIT 5`, [order.id]);
  const parts = [`<b>${bt(locale, 'newOrderHeader')}</b>`];
  const reference = order.order_number || order.package_id;
  if (reference) parts.push(`<b>#${escapeHtml(String(reference).slice(0, 32))}</b>`);
  let orderProfit = 0;
  let missing = 0;
  for (const line of lines) {
    const name = escapeHtml(String(line.name || '').slice(0, 60));
    const qty = Math.max(1, Number(line.quantity) || 1);
    if (line.cost_missing) {
      missing += 1;
      parts.push(bt(locale, 'orderMissing', { qty, name }));
      continue;
    }
    if (!line.excluded) orderProfit += Number(line.profit_minor) || 0;
    parts.push(bt(locale, 'orderLine', {
      qty, name, amount: line.excluded ? '—' : formatMinor(line.profit_minor, locale),
    }));
  }
  if (orderProfit < 0 || missing) {
    parts.push(`⚠️ ${missing ? bt(locale, 'missingLine', { count: missing }) : bt(locale, 'orderLoss')}`);
  }
  return parts.join('\n');
}

export async function buildDigest(env, user, rows, at = Date.now()) {
  const locale = botLocale(user.locale);
  const orders = rows.filter((row) => row.kind === 'order');
  const credentials = rows.filter((row) => row.kind === 'credentials');
  const daily = rows.some((row) => row.kind === 'daily');
  const parts = [];

  if (daily) {
    const ranges = liveRanges(at);
    const [today, month] = await Promise.all([
      userRange(env, user.id, ranges.today),
      userRange(env, user.id, ranges.month),
    ]);
    parts.push(`<b>${bt(locale, 'dailyTitle')}</b>`);
    parts.push(bt(locale, 'todayLine', { amount: formatMinor(today.netProfitMinor, locale) }));
    parts.push(bt(locale, 'todayOrders', { count: today.orderCount }));
    parts.push(bt(locale, 'monthLine', { amount: formatMinor(month.netProfitMinor, locale) }));
    if (today.costMissingLines) {
      parts.push(bt(locale, 'missingLine', { count: today.costMissingLines }));
    }
  } else if (orders.length) {
    parts.push(`<b>${escapeHtml(bt(locale, 'newOrders', { count: orders.length }))}</b>`);
  }

  for (const row of credentials) parts.push(`⚠️ ${bt(locale, 'credentials')}`);

  const shown = orders.slice(0, 6);
  for (const row of shown) {
    const block = await orderBlock(env, row, locale);
    if (block) parts.push(block);
  }
  if (orders.length > shown.length) {
    parts.push(`+${orders.length - shown.length} ${escapeHtml(bt(locale, 'newOrders', { count: orders.length - shown.length }))}`);
  }

  if (orders.length && !daily) {
    const today = await userRange(env, user.id, liveRanges(at).today);
    parts.push(bt(locale, 'todayLine', { amount: formatMinor(today.netProfitMinor, locale) }));
  }

  parts.push(`<i>${bt(locale, 'disclaimer')}</i>`);
  return parts.join('\n\n').slice(0, 4000);
}

/**
 * Queue one daily summary per user per Istanbul day. Only runs at or after
 * 21:00 and never during quiet hours. Dedupe is enforced by the notifications
 * table, so repeated cron invocations are harmless.
 */
export async function queueDailySummaries(env, at = Date.now()) {
  const hour = new Date(at + 3 * 60 * 60 * 1000).getUTCHours();
  if (hour < 21) return 0;
  const users = await all(env.DB, `SELECT DISTINCT u.* FROM users u
    JOIN stores s ON s.user_id = u.id
    WHERE u.alerts_muted = 0 ORDER BY u.created_at ASC LIMIT 20`);
  const day = istanbulDayKey(at);
  let queued = 0;
  for (const user of users) {
    if (isQuiet(user, at)) continue;
    const result = await run(env.DB, `INSERT OR IGNORE INTO notifications
      (user_id, store_id, dedupe_key, kind, created_at, attempts)
      VALUES (?, NULL, ?, 'daily', ?, 0)`, [user.id, `daily:${user.id}:${day}`, at]);
    queued += result.changes;
  }
  return queued;
}

/**
 * Send one digest per user instead of one message per order. Muted users have
 * pending alerts dropped rather than delivered later. Quiet users keep them
 * queued for after quiet hours.
 */
export async function dispatchNotifications(env, {
  at = Date.now(), send = null, limit = 80, maxUsers = 2,
} = {}) {
  const sender = send || ((chatId, text) => sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, text));
  const rows = await all(env.DB, `SELECT n.id, n.user_id, n.kind, n.order_id, n.store_id,
      n.created_at, u.telegram_chat_id, u.locale, u.alerts_muted, u.quiet_start, u.quiet_end
    FROM notifications n JOIN users u ON u.id = n.user_id
    WHERE n.sent_at IS NULL AND n.attempts < 5
    ORDER BY n.created_at ASC LIMIT ?`, [limit]);
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.user_id)) groups.set(row.user_id, { user: row, rows: [] });
    groups.get(row.user_id).rows.push(row);
  }

  const result = { messages: 0, sent: 0, dropped: 0, skipped: 0, failed: 0 };
  let processed = 0;
  for (const { user, rows: group } of groups.values()) {
    if (processed >= maxUsers) break;
    processed += 1;
    const ids = group.map((row) => row.id);
    if (!user.telegram_chat_id) {
      await markSent(env, ids, at);
      result.dropped += ids.length;
      continue;
    }
    if (Number(user.alerts_muted) === 1) {
      await markSent(env, ids, at);
      result.dropped += ids.length;
      continue;
    }
    if (isQuiet(user, at)) {
      result.skipped += ids.length;
      continue;
    }
    const text = await buildDigest(env, user, group, at);
    const sent = await sender(user.telegram_chat_id, text);
    result.messages += 1;
    if (sent?.ok) {
      await markSent(env, ids, at);
      result.sent += ids.length;
    } else {
      await markAttempts(env, ids, at);
      result.failed += ids.length;
    }
  }
  return result;
}
