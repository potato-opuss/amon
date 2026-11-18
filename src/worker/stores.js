import { all, first } from './db.js';
import { HttpError } from './http.js';

/**
 * Serialize a store for the browser. Credentials, ciphertext, IVs and key
 * versions never leave the Worker.
 */
export function publicStore(row) {
  return {
    id: row.id,
    name: row.name,
    marketplace: row.marketplace,
    sellerId: row.seller_id,
    environment: row.environment,
    status: row.status,
    lastSyncAt: row.last_sync_at,
    lastError: row.last_error,
    backfillDone: Boolean(row.backfill_done),
    backoffUntil: row.backoff_until,
    createdAt: row.created_at,
  };
}

export async function listStores(env, userId) {
  const rows = await all(env.DB, 'SELECT * FROM stores WHERE user_id = ? ORDER BY created_at ASC', [userId]);
  return rows.map(publicStore);
}

export async function firstStore(env, userId) {
  const row = await first(env.DB, 'SELECT * FROM stores WHERE user_id = ? ORDER BY created_at ASC LIMIT 1', [userId]);
  return row || null;
}

/** Ownership check: a foreign or missing store is a generic 404. */
export async function ownedStore(env, userId, storeId) {
  const id = String(storeId || '');
  if (!id) throw new HttpError(404, 'store_not_found');
  const row = await first(env.DB, 'SELECT * FROM stores WHERE id = ? AND user_id = ?', [id, userId]);
  if (!row) throw new HttpError(404, 'store_not_found');
  return row;
}

/** Resolve an optional storeId, falling back to the user's first store. */
export async function resolveStore(env, userId, requested) {
  if (requested) return ownedStore(env, userId, requested);
  const row = await firstStore(env, userId);
  if (!row) throw new HttpError(404, 'store_not_found');
  return row;
}

export async function storeCount(env, userId) {
  const row = await first(env.DB, 'SELECT COUNT(*) AS n FROM stores WHERE user_id = ?', [userId]);
  return Number(row?.n || 0);
}
