import { first, run } from './db.js';
import { issueLoginCode, normalizeChatId } from './auth.js';
import { take } from './ratelimit.js';
import { bt, botLocale } from './bot-text.js';
import { escapeHtml, formatMinor, sendMessage } from './telegram.js';
import { costMissing, productBreakdown, rangeTotals } from './live.js';
import { addDays, liveRanges } from './time.js';

function commandOf(text) {
  const match = /^\/([A-Za-z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s|$)/.exec(String(text || '').trim());
  return match ? match[1].toLowerCase() : null;
}

async function storesOf(env, userId) {
  const rows = await env.DB.prepare('SELECT id FROM stores WHERE user_id = ?')
    .bind(userId).all();
  return (rows?.results || []).map((row) => row.id);
}

async function todayFor(env, userId, at) {
  const ranges = liveRanges(at);
  let net = 0;
  let orders = 0;
  let missing = 0;
  for (const storeId of await storesOf(env, userId)) {
    const totals = await rangeTotals(env, storeId, ranges.today);
    net += totals.netProfitMinor;
    orders += totals.orderCount;
    missing += (await costMissing(env, storeId, ranges.today)).lines;
  }
  return { net, orders, missing };
}

async function todayText(env, user, at, locale) {
  const { net, orders, missing } = await todayFor(env, user.id, at);
  const lines = [
    `<b>${bt(locale, 'todayTitle')}</b>`,
    bt(locale, 'todayLine', { amount: formatMinor(net, locale) }),
    bt(locale, 'todayOrders', { count: orders }),
  ];
  if (missing) lines.push(`⚠️ ${bt(locale, 'missingLine', { count: missing })}`);
  lines.push(`<i>${bt(locale, 'disclaimer')}</i>`);
  return lines.join('\n');
}

export async function handleUpdate(env, update, {
  now = Date.now(), send = null, fetchImpl = fetch,
} = {}) {
  const message = update?.message;
  const text = message?.text;
  const chatId = normalizeChatId(message?.chat?.id);
  const command = commandOf(text);
  if (!chatId || !command) return { handled: false };

  const sender = send || ((id, body) => sendMessage(env.TELEGRAM_BOT_TOKEN, id, body, { fetchImpl }));
  const fromLocale = botLocale(message?.from?.language_code);
  let user = null;
  try {
    user = await first(env.DB, 'SELECT * FROM users WHERE telegram_chat_id = ?', [chatId]);
  } catch {
    user = null;
  }
  const locale = user ? botLocale(user.locale) : fromLocale;
  const reply = (body) => sender(chatId, body);

  const limit = await take(env.DB, `bot:${chatId}`, 30, 60 * 1000, now);
  if (!limit.ok) {
    await reply(bt(locale, 'rateLimited'));
    return { handled: true, command, rateLimited: true };
  }

  if (command === 'start') {
    try {
      const issued = await issueLoginCode(env, {
        chatId,
        username: message?.from?.username ? String(message.from.username).slice(0, 64) : null,
        now,
      });
      await reply(bt(locale, 'start', { code: issued.code }));
    } catch {
      await reply(bt(locale, 'startUnavailable'));
    }
    return { handled: true, command };
  }

  if (!user) {
    await reply(bt(locale, 'needStart'));
    return { handled: true, command, needsLogin: true };
  }

  if (command === 'bugun') {
    await reply(await todayText(env, user, now, locale));
    return { handled: true, command };
  }

  if (command === 'zarar') {
    const ranges = liveRanges(now);
    const from = addDays(ranges.dayStart, -29);
    const combined = new Map();
    for (const storeId of await storesOf(env, user.id)) {
      const rows = await productBreakdown(env, storeId, { from, to: now });
      for (const row of rows) {
        if (row.includedLines <= 0 || row.profitMinor >= 0) continue;
        const key = row.id || `${row.barcode}|${row.sku}`;
        const existing = combined.get(key);
        if (existing) {
          existing.profitMinor += row.profitMinor;
          existing.units += row.units;
        } else {
          combined.set(key, { ...row });
        }
      }
    }
    const losses = [...combined.values()].sort((a, b) => a.profitMinor - b.profitMinor).slice(0, 5);
    if (!losses.length) {
      await reply(bt(locale, 'lossNone', { days: 30 }));
    } else {
      const lines = [`<b>${bt(locale, 'lossTitle', { days: 30 })}</b>`];
      for (const row of losses) {
        lines.push(bt(locale, 'lossLine', {
          name: escapeHtml(String(row.name || '').slice(0, 50)),
          amount: formatMinor(row.profitMinor, locale),
          units: row.units,
        }));
      }
      lines.push(`<i>${bt(locale, 'disclaimer')}</i>`);
      await reply(lines.join('\n'));
    }
    return { handled: true, command };
  }

  if (command === 'durdur') {
    await run(env.DB, 'UPDATE users SET alerts_muted = 1, updated_at = ? WHERE id = ?', [now, user.id]);
    await run(env.DB, 'UPDATE notifications SET sent_at = ? WHERE user_id = ? AND sent_at IS NULL', [now, user.id]);
    await reply(bt(locale, 'muted'));
    return { handled: true, command };
  }

  if (command === 'baslat') {
    await run(env.DB, 'UPDATE users SET alerts_muted = 0, updated_at = ? WHERE id = ?', [now, user.id]);
    await reply(bt(locale, 'unmuted'));
    return { handled: true, command };
  }

  if (command === 'test') {
    await reply(bt(locale, 'test'));
    return { handled: true, command };
  }

  if (command === 'yardim' || command === 'help') {
    await reply(bt(locale, 'help'));
    return { handled: true, command };
  }

  await reply(bt(locale, 'unknown'));
  return { handled: true, command, unknown: true };
}
