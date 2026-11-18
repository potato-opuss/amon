import {
  constantTimeEqual, hashLoginCode, hmacHex, randomToken, sha256Hex,
} from './crypto.js';
import { first, run, uuid } from './db.js';
import { cookie, getCookie, HttpError } from './http.js';
import { take } from './ratelimit.js';
import { TRIAL_DAYS } from './plans.js';

export const SESSION_COOKIE = 'amon_sid';
const CODE_TTL = 10 * 60 * 1000;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const SLIDING_AFTER = 15 * 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function normalizeChatId(value) {
  const text = String(value ?? '').trim();
  if (!/^-?\d{5,20}$/.test(text)) return null;
  return text;
}

function sixDigitCode() {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return String(buffer[0] % 1_000_000).padStart(6, '0');
}

/**
 * Issue a one-time login code for a Telegram chat. Only the HMAC is stored; the
 * plaintext code is returned once so the bot can send it.
 */
export async function issueLoginCode(env, { chatId, username = null, now = Date.now() }) {
  const normalized = normalizeChatId(chatId);
  if (!normalized) throw new HttpError(400, 'chat_invalid');
  if (!env.ENCRYPTION_KEY) throw new HttpError(503, 'backend_not_configured');
  const code = sixDigitCode();
  const hash = await hashLoginCode(env.ENCRYPTION_KEY, code, normalized);
  const expiresAt = now + CODE_TTL;
  await run(env.DB, 'DELETE FROM login_codes WHERE expires_at < ? OR chat_id = ?', [now, normalized]);
  await run(env.DB, `INSERT INTO login_codes
    (code_hash, chat_id, username, expires_at, attempts, created_at)
    VALUES (?, ?, ?, ?, 0, ?)`, [hash, normalized, username ? String(username).slice(0, 64) : null, expiresAt, now]);
  return { code, expiresAt };
}

async function findUser(env, chatId) {
  return first(env.DB, 'SELECT * FROM users WHERE telegram_chat_id = ?', [chatId]);
}

async function upsertUser(env, { chatId, username, now }) {
  const trialEnds = now + TRIAL_DAYS * 24 * 60 * 60 * 1000;
  const row = await first(env.DB, `INSERT INTO users
    (id, telegram_chat_id, telegram_username, locale, plan, trial_ends_at, created_at, updated_at)
    VALUES (?, ?, ?, 'tr', 'pro', ?, ?, ?)
    ON CONFLICT (telegram_chat_id) DO UPDATE SET
      telegram_username = COALESCE(excluded.telegram_username, users.telegram_username),
      updated_at = excluded.updated_at
    RETURNING *`, [uuid(), chatId, username, trialEnds, now, now]);
  return row;
}

export async function loginWithCode(env, {
  code, ip = '0.0.0.0', now = Date.now(),
}) {
  if (!env.ENCRYPTION_KEY) throw new HttpError(503, 'backend_not_configured');
  if (!/^\d{6}$/.test(String(code || ''))) throw new HttpError(400, 'code_invalid');
  const ipHash = await hmacHex(env.ENCRYPTION_KEY, `ip:${ip}`);
  const perIp = await take(env.DB, `login:ip:${ipHash.slice(0, 24)}`, 10, 10 * 60 * 1000, now);
  if (!perIp.ok) throw new HttpError(429, 'too_many_attempts');
  const global = await take(env.DB, 'login:global', 1000, 10 * 60 * 1000, now);
  if (!global.ok) throw new HttpError(429, 'too_many_attempts');

  const candidates = await first(env.DB, `SELECT COUNT(*) AS n FROM login_codes
    WHERE expires_at > ? AND attempts < ?`, [now, MAX_ATTEMPTS]);
  if (!Number(candidates?.n)) throw new HttpError(400, 'code_invalid');
  const rows = await env.DB.prepare(`SELECT * FROM login_codes
    WHERE expires_at > ? AND attempts < ? ORDER BY created_at DESC LIMIT 50`)
    .bind(now, MAX_ATTEMPTS).all();

  let matched = null;
  for (const row of rows?.results || []) {
    const hash = await hashLoginCode(env.ENCRYPTION_KEY, String(code), row.chat_id);
    if (constantTimeEqual(hash, row.code_hash)) {
      matched = row;
      break;
    }
  }
  if (!matched) throw new HttpError(400, 'code_invalid');

  const user = await upsertUser(env, {
    chatId: matched.chat_id,
    username: matched.username,
    now,
  });
  const token = randomToken(32);
  const sessionHash = await sha256Hex(token);
  const expiresAt = now + SESSION_TTL;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_codes WHERE id = ?').bind(matched.id),
    env.DB.prepare(`INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at, ip_hash)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(sessionHash, user.id, now, now, expiresAt, ipHash),
  ]);
  return { user, token, expiresAt };
}

export function sessionCookie(token, url, maxAge = SESSION_TTL / 1000) {
  return cookie(SESSION_COOKIE, token, { url, maxAge, httpOnly: true, sameSite: 'Strict' });
}

export function clearSessionCookie(url) {
  return cookie(SESSION_COOKIE, '', { url, maxAge: 0, httpOnly: true, sameSite: 'Strict' });
}

export async function authenticate(env, request, now = Date.now()) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || token.length < 20) return null;
  const hash = await sha256Hex(token);
  const row = await first(env.DB, `SELECT s.id_hash, s.expires_at, u.*
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id_hash = ?`, [hash]);
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    await run(env.DB, 'DELETE FROM sessions WHERE id_hash = ?', [hash]);
    return null;
  }
  const patch = ['last_seen_at = ?'];
  const params = [now];
  if (Number(row.expires_at) - now < SLIDING_AFTER) {
    patch.push('expires_at = ?');
    params.push(now + SESSION_TTL);
  }
  params.push(hash);
  await run(env.DB, `UPDATE sessions SET ${patch.join(', ')} WHERE id_hash = ?`, params);
  return { user: row, sessionHash: hash };
}

export async function requireUser(env, request, now = Date.now()) {
  const auth = await authenticate(env, request, now);
  if (!auth) throw new HttpError(401, 'login_required');
  return auth;
}

export async function logout(env, sessionHash) {
  if (sessionHash) await run(env.DB, 'DELETE FROM sessions WHERE id_hash = ?', [sessionHash]);
}

export async function revokeAllSessions(env, userId) {
  await run(env.DB, 'DELETE FROM sessions WHERE user_id = ?', [userId]);
}

export { findUser };
