#!/usr/bin/env node
/**
 * Register, inspect or remove the Telegram webhook for a deployed Amon Worker.
 * Zero dependencies. The bot token is only sent in the request URL and is
 * never printed.
 *
 *   AMON_PUBLIC_URL="https://amon.example.workers.dev" \
 *   TELEGRAM_BOT_TOKEN="..." \
 *   TELEGRAM_WEBHOOK_SECRET="..." \
 *   node scripts/set-telegram-webhook.mjs
 *
 *   node scripts/set-telegram-webhook.mjs --info
 *   node scripts/set-telegram-webhook.mjs --delete
 */
const args = new Set(process.argv.slice(2));
const token = process.env.TELEGRAM_BOT_TOKEN || '';
const secret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const base = (process.env.AMON_PUBLIC_URL || '').replace(/\/+$/, '');

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (!token) fail('TELEGRAM_BOT_TOKEN is required.');
else if (!args.has('--info') && !args.has('--delete')) {
  if (!secret) fail('TELEGRAM_WEBHOOK_SECRET is required.');
  if (!/^https:\/\/[^/]+/.test(base)) fail('AMON_PUBLIC_URL must be an https URL.');
}

if (process.exitCode) process.exit();

const endpoint = `https://api.telegram.org/bot${token}`;

async function call(method, body = null) {
  let response;
  try {
    response = await fetch(`${endpoint}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error('network_error');
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok || data?.ok === false) {
    throw new Error(`telegram_${response.status}`);
  }
  return data?.result ?? null;
}

try {
  if (args.has('--delete')) {
    await call('deleteWebhook', { drop_pending_updates: true });
    console.log('Telegram webhook removed.');
  } else if (args.has('--info')) {
    const info = await call('getWebhookInfo');
    console.log(JSON.stringify({
      url: info?.url || '',
      pending_update_count: info?.pending_update_count ?? 0,
      last_error_date: info?.last_error_date ?? null,
      last_error_message: info?.last_error_message ?? null,
    }, null, 2));
  } else {
    await call('setWebhook', {
      url: `${base}/api/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ['message'],
      drop_pending_updates: true,
    });
    console.log(`Telegram webhook set to ${base}/api/telegram/webhook`);
  }
} catch (error) {
  fail(`Telegram webhook request failed: ${error.message}`);
}
