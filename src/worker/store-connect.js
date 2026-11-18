import { batch, first, run, statement, uuid } from './db.js';
import { encryptSecret } from './crypto.js';
import { HttpError } from './http.js';
import { entitlements } from './plans.js';
import { storeCount } from './stores.js';
import { createTrendyolAdapter } from './marketplaces/trendyol.js';

const BACKFILL_DAYS = 30* 24 * 60 * 60 * 1000;

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function validateConnectInput(body) {
  const sellerId = clean(body.sellerId, 20);
  if (!/^\d{1,20}$/.test(sellerId)) throw new HttpError(400, 'seller_id_invalid');
  const apiKey = clean(body.apiKey, 512);
  const apiSecret = clean(body.apiSecret, 512);
  if (!apiKey || !apiSecret) throw new HttpError(400, 'credentials_missing');
  const environment = body.environment === 'stage' ? 'stage' : 'prod';
  const name = clean(body.name, 80) || `Trendyol ${sellerId}`;
  return { sellerId, apiKey, apiSecret, environment, name };
}

/**
 * Validate credentials with ONE read-only call, then encrypt and store them.
 * The plaintext credentials exist only in this function's local scope.
 */
export async function connectStore(env, user, input, {
  now = Date.now(), adapter = null,
} = {}) {
  if (!env.ENCRYPTION_KEY) throw new HttpError(503, 'backend_not_configured');
  const grant = entitlements(user, now);
  if (!grant.liveSync) throw new HttpError(402, 'plan_required');
  const data = validateConnectInput(input);
  const count = await storeCount(env, user.id);
  if (count >= grant.maxStores) throw new HttpError(403, 'plan_limit');

  const client = adapter || createTrendyolAdapter({ now: () => now });
  const result = await client.validate({
    sellerId: data.sellerId,
    apiKey: data.apiKey,
    apiSecret: data.apiSecret,
    environment: data.environment,
  });
  if (!result.ok) {
    if (result.reason === 'invalid_credentials') throw new HttpError(400, 'invalid_credentials');
    if (result.reason === 'rate_limited') throw new HttpError(429, 'marketplace_rate_limited');
    if (result.reason === 'network_error') throw new HttpError(502, 'marketplace_unreachable');
    throw new HttpError(502, 'marketplace_error');
  }

  const encrypted = await encryptSecret(
    env.ENCRYPTION_KEY,
    JSON.stringify({ apiKey: data.apiKey, apiSecret: data.apiSecret }),
  );
  const id = uuid();
  try {
    await run(env.DB, `INSERT INTO stores
      (id, user_id, marketplace, seller_id, name, environment,
       credentials_cipher, credentials_iv, key_version, status,
       backfill_start, backfill_done, created_at, updated_at)
      VALUES (?, ?, 'trendyol', ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, ?)`,
    [id, user.id, data.sellerId, data.name, data.environment,
      encrypted.cipher, encrypted.iv, encrypted.version, now - BACKFILL_DAYS, now, now]);
  } catch (error) {
    if (String(error?.message || '').toLowerCase().includes('unique')) {
      throw new HttpError(409, 'store_exists');
    }
    throw error;
  }
  return first(env.DB, 'SELECT * FROM stores WHERE id = ?', [id]);
}

/** Disconnecting deletes credentials and all data derived from them at once. */
export async function disconnectStore(env, storeId, at = Date.now()) {
  const statements = [
    statement(env.DB, `DELETE FROM order_lines WHERE order_id IN
      (SELECT id FROM orders WHERE store_id = ?)`, [storeId]),
    statement(env.DB, 'DELETE FROM orders WHERE store_id = ?', [storeId]),
    statement(env.DB, 'DELETE FROM products WHERE store_id = ?', [storeId]),
    statement(env.DB, 'DELETE FROM sync_state WHERE store_id = ?', [storeId]),
    statement(env.DB, 'DELETE FROM notifications WHERE store_id = ?', [storeId]),
    statement(env.DB, 'DELETE FROM stores WHERE id = ?', [storeId]),
  ];
  await batch(env.DB, statements);
  return { ok: true, removedAt: at };
}
