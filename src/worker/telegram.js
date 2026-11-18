import { ISTANBUL_OFFSET_MS } from './time.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatMinor(minor, locale = 'tr') {
  const amount = Number(minor);
  if (!Number.isFinite(amount)) return '—';
  const formatted = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount / 100);
  return `${formatted} ₺`;
}

export function istanbulHour(at = Date.now()) {
  return new Date(Number(at) + ISTANBUL_OFFSET_MS).getUTCHours();
}

/**
 * Quiet hours wrap midnight by default (22:00–08:00). Equal start and end
 * means quiet hours are disabled rather than always-on.
 */
export function isQuiet(user, at = Date.now()) {
  const start = Number(user?.quiet_start);
  const end = Number(user?.quiet_end);
  if (!Number.isInteger(start) || !Number.isInteger(end)) return false;
  if (start < 0 || end < 0 || start > 23 || end > 23) return false;
  if (start === end) return false;
  const hour = istanbulHour(at);
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/**
 * The only outbound Telegram call. The bot token is never included in errors,
 * logs or response bodies, and the text is capped below Telegram's limit.
 */
export async function sendMessage(token, chatId, text, {
  fetchImpl = fetch, timeoutMs = 10000,
} = {}) {
  if (!token || !chatId || !text) return { ok: false, code: 'not_configured' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(chatId),
        text: String(text).slice(0, 4096),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    return {
      ok: response.ok && data?.ok !== false,
      code: response.ok && data?.ok !== false ? null : 'telegram_error',
      status: response.status,
    };
  } catch {
    return { ok: false, code: 'network_error', status: 0 };
  } finally {
    clearTimeout(timer);
  }
}
