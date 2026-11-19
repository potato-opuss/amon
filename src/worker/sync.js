import { decryptSecret } from './crypto.js';
import { all, first, run, statement, uuid } from './db.js';
import { createTrendyolAdapter } from './marketplaces/trendyol.js';
import { computeLine, mapStatus, orderTotals } from '../../public/js/live/profit-engine.js';

export const PAGE_SIZE = 50;
export const MAX_PAGES_PER_RUN = 2;
export const MAX_STORES_PER_RUN = 3;
export const BACKFILL_DAYS = 30;
/**
 * Trendyol only serves order data from the last three months and rejects a
 * query window longer than 14 days. Backfill asks for 30 days, but a stored or
 * malicious start date is always clamped to the marketplace retention limit.
 */
export const MAX_LOOKBACK_DAYS = 90;
export const WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
export const OVERLAP_MS = 10 * 60 * 1000;
export const LOCK_MS = 2 * 60 * 1000;
export const MAX_BACKOFF_MS = 30 * 60 * 1000;

export class SyncError extends Error {
  constructor(code, status = 0) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export async function decryptCredentials(env, store) {
  const plain = await decryptSecret(env.ENCRYPTION_KEY, {
    cipher: store.credentials_cipher,
    iv: store.credentials_iv,
    version: store.key_version,
  });
  const parsed = JSON.parse(plain);
  return { apiKey: parsed.apiKey, apiSecret: parsed.apiSecret };
}

export async function claimStore(env, storeId, at = Date.now()) {
  const result = await run(env.DB, `UPDATE stores SET sync_lock_until = ?, updated_at = ?
    WHERE id = ? AND status = 'active'
      AND (backoff_until IS NULL OR backoff_until <= ?)
      AND (sync_lock_until IS NULL OR sync_lock_until < ?)`,
  [at + LOCK_MS, at, storeId, at, at]);
  return result.changes === 1;
}

export async function releaseStore(env, storeId, at = Date.now()) {
  await run(env.DB, 'UPDATE stores SET sync_lock_until = NULL, updated_at = ? WHERE id = ?', [at, storeId]);
}

export async function dueStores(env, at = Date.now(), limit = MAX_STORES_PER_RUN) {
  return all(env.DB, `SELECT * FROM stores
    WHERE status = 'active'
      AND (backoff_until IS NULL OR backoff_until <= ?)
      AND (sync_lock_until IS NULL OR sync_lock_until < ?)
    ORDER BY COALESCE(last_sync_at, 0) ASC, created_at ASC
    LIMIT ?`, [at, at, limit]);
}

async function ensureState(env, store, at) {
  const existing = await first(env.DB, 'SELECT * FROM sync_state WHERE store_id = ?', [store.id]);
  if (existing) return existing;
  const backfill = Number(store.backfill_done) !== 1;
  const earliest = at - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;
  const stored = Number(store.backfill_start);
  const start = backfill
    ? Math.max(Number.isSafeInteger(stored) ? stored : at - BACKFILL_DAYS * 24 * 60 * 60 * 1000, earliest)
    : null;
  const row = {
    store_id: store.id,
    mode: backfill ? 'backfill' : 'incremental',
    cursor: null,
    window_start: backfill ? start : null,
    window_end: backfill ? Math.min(at, start + WINDOW_MS) : null,
    updated_at: at,
  };
  await run(env.DB, `INSERT INTO sync_state (store_id, mode, cursor, window_start, window_end, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)`, [row.store_id, row.mode, row.cursor, row.window_start, row.window_end, at]);
  return row;
}

async function saveState(env, storeId, patch, at) {
  await run(env.DB, `INSERT INTO sync_state (store_id, mode, cursor, window_start, window_end, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (store_id) DO UPDATE SET
      mode = excluded.mode, cursor = excluded.cursor,
      window_start = excluded.window_start, window_end = excluded.window_end,
      updated_at = excluded.updated_at`,
  [storeId, patch.mode, patch.cursor ?? null, patch.window_start ?? null, patch.window_end ?? null, at]);
}

async function productIndex(env, storeId) {
  const rows = await all(env.DB, 'SELECT * FROM products WHERE store_id = ?', [storeId]);
  const byBarcode = new Map();
  const bySku = new Map();
  for (const row of rows) {
    if (row.barcode) byBarcode.set(row.barcode, row);
    if (row.merchant_sku) bySku.set(row.merchant_sku, row);
  }
  return { rows, byBarcode, bySku };
}

export function matchProduct(line, index) {
  if (line.barcode && index.byBarcode.has(line.barcode)) return index.byBarcode.get(line.barcode);
  if (line.sku && index.bySku.has(line.sku)) return index.bySku.get(line.sku);
  return null;
}

function productForEngine(row) {
  if (!row) return null;
  return {
    costMinor: row.cost_minor,
    shippingMinor: row.shipping_minor,
    adMinor: row.ad_minor,
    otherMinor: row.other_minor,
    vatOn: Boolean(row.vat_on),
    vatRateBp: row.vat_rate_bp,
    returnRateBp: row.return_rate_bp,
  };
}

function eligibleForAlert(status) {
  return status === 'open' || status === 'in_transit' || status === 'delivered';
}

async function existingOrderIds(env, storeId, packageIds) {
  const map = new Map();
  for (let i = 0; i < packageIds.length; i += 80) {
    const chunk = packageIds.slice(i, i + 80);
    const placeholders = chunk.map(() => '?').join(',');
    const rows = await all(env.DB, `SELECT id, package_id FROM orders
      WHERE store_id = ? AND package_id IN (${placeholders})`, [storeId, ...chunk]);
    for (const row of rows) map.set(row.package_id, row.id);
  }
  return map;
}

/**
 * Upsert one page idempotently by (store, package id) and (order, line id).
 * Orders, recomputed lines and notifications are committed in one batch.
 */
export async function upsertPage(env, store, orders, {
  notify = false, at = Date.now(),
} = {}) {
  if (!orders.length) return { inserted: 0, updated: 0, newOrders: [] };
  // Trendyol pages can repeat a package across cursor boundaries. Keep one
  // row per package id so a duplicate cannot insert lines under two order ids.
  const byPackage = new Map();
  for (const order of orders) {
    if (order && order.packageId !== undefined && order.packageId !== null) {
      byPackage.set(String(order.packageId), order);
    }
  }
  const unique = [...byPackage.values()];
  if (!unique.length) return { inserted: 0, updated: 0, newOrders: [] };
  const index = await productIndex(env, store.id);
  const known = await existingOrderIds(env, store.id, unique.map((order) => order.packageId));
  const statements = [];
  const newOrders = [];

  for (const order of unique) {
    const orderId = known.get(order.packageId) || uuid();
    const isNew = !known.has(order.packageId);
    if (isNew) newOrders.push(order);
    statements.push(statement(env.DB, `INSERT INTO orders
      (id, store_id, package_id, order_number, status, status_mapped, order_date, last_modified_at,
       gross_minor, seller_discount_minor, ty_discount_minor, total_price_minor, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (store_id, package_id) DO UPDATE SET
        order_number = excluded.order_number, status = excluded.status,
        status_mapped = excluded.status_mapped, order_date = excluded.order_date,
        last_modified_at = excluded.last_modified_at, gross_minor = excluded.gross_minor,
        seller_discount_minor = excluded.seller_discount_minor,
        ty_discount_minor = excluded.ty_discount_minor,
        total_price_minor = excluded.total_price_minor, updated_at = excluded.updated_at`,
    [orderId, store.id, order.packageId, order.orderNumber, order.status,
      mapStatus(order.status), order.orderDate, order.lastModifiedAt, order.grossMinor,
      order.sellerDiscountMinor, order.tyDiscountMinor, order.totalPriceMinor, at, at]));

    for (const [lineIndex, line] of order.lines.entries()) {
      const product = matchProduct(line, index);
      const orderMapped = mapStatus(order.status);
      let statusMapped = mapStatus(line.status || order.status);
      if (orderMapped === 'cancelled' || orderMapped === 'split' || orderMapped === 'returned') {
        statusMapped = orderMapped;
      }
      const result = computeLine({
        line: {
          quantity: line.quantity,
          sellerRevenueUnitMinor: line.sellerRevenueUnitMinor,
          commissionRateBp: line.commissionRateBp,
          statusMapped,
        },
        product: productForEngine(product),
      });
      const lineId = String(line.lineId ?? `${order.packageId}-${lineIndex}`).slice(0, 128);
      statements.push(statement(env.DB, `INSERT INTO order_lines
        (id, order_id, line_id, product_id, barcode, sku, name, quantity,
         unit_gross_minor, unit_seller_discount_minor, unit_ty_discount_minor, unit_net_minor,
         commission_rate_bp, status, status_mapped, revenue_minor, commission_minor, cost_minor,
         shipping_minor, ad_minor, other_minor, profit_minor, cost_missing, excluded,
         calc_version, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT (order_id, line_id) DO UPDATE SET
          product_id = excluded.product_id, barcode = excluded.barcode, sku = excluded.sku,
          name = excluded.name, quantity = excluded.quantity,
          unit_gross_minor = excluded.unit_gross_minor,
          unit_seller_discount_minor = excluded.unit_seller_discount_minor,
          unit_ty_discount_minor = excluded.unit_ty_discount_minor,
          unit_net_minor = excluded.unit_net_minor,
          commission_rate_bp = excluded.commission_rate_bp,
          status = excluded.status, status_mapped = excluded.status_mapped,
          revenue_minor = excluded.revenue_minor, commission_minor = excluded.commission_minor,
          cost_minor = excluded.cost_minor, shipping_minor = excluded.shipping_minor,
          ad_minor = excluded.ad_minor, other_minor = excluded.other_minor,
          profit_minor = excluded.profit_minor, cost_missing = excluded.cost_missing,
          excluded = excluded.excluded, calc_version = 1, updated_at = excluded.updated_at`,
      [uuid(), orderId, lineId, product?.id || null, line.barcode, line.sku, line.name,
        line.quantity, line.unitGrossMinor, line.unitSellerDiscountMinor,
        line.unitTyDiscountMinor, line.unitNetMinor, line.commissionRateBp,
        line.status, statusMapped, result.revenueMinor, result.commissionMinor,
        result.costMinor, result.shippingMinor, result.adMinor, result.otherMinor,
        result.profitMinor, result.costMissing ? 1 : 0, result.excluded ? 1 : 0, at]));
    }

    if (notify && isNew && eligibleForAlert(order.statusMapped)) {
      statements.push(statement(env.DB, `INSERT OR IGNORE INTO notifications
        (user_id, store_id, dedupe_key, kind, order_id, created_at, attempts)
        VALUES (?, ?, ?, 'order', ?, ?, 0)`,
      [store.user_id, store.id, `order:${store.id}:${order.packageId}`, orderId, at]));
    }
  }

  await env.DB.batch(statements);
  return { inserted: newOrders.length, updated: unique.length - newOrders.length, newOrders };
}

export async function recomputeOrder(env, orderId) {
  const order = await first(env.DB, 'SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) return 0;
  const index = await productIndex(env, order.store_id);
  const lines = await all(env.DB, 'SELECT * FROM order_lines WHERE order_id = ?', [orderId]);
  const statements = [];
  for (const line of lines) {
    const product = line.product_id
      ? index.rows.find((row) => row.id === line.product_id) || null
      : matchProduct(line, index);
    const result = computeLine({
      line: {
        quantity: line.quantity,
        sellerRevenueUnitMinor: line.unit_net_minor + line.unit_ty_discount_minor,
        commissionRateBp: line.commission_rate_bp,
        statusMapped: line.status_mapped,
      },
      product: productForEngine(product),
    });
    statements.push(statement(env.DB, `UPDATE order_lines SET
      product_id = ?, revenue_minor = ?, commission_minor = ?, cost_minor = ?,
      shipping_minor = ?, ad_minor = ?, other_minor = ?, profit_minor = ?,
      cost_missing = ?, excluded = ?, updated_at = ? WHERE id = ?`,
    [product?.id || null, result.revenueMinor, result.commissionMinor, result.costMinor,
      result.shippingMinor, result.adMinor, result.otherMinor, result.profitMinor,
      result.costMissing ? 1 : 0, result.excluded ? 1 : 0, Date.now(), line.id]));
  }
  if (statements.length) await env.DB.batch(statements);
  return statements.length;
}

export async function recomputeStore(env, storeId, limit = 300) {
  const products = await all(env.DB, 'SELECT * FROM products WHERE store_id = ?', [storeId]);
  const byId = new Map(products.map((row) => [row.id, row]));
  const byBarcode = new Map(products.filter((row) => row.barcode).map((row) => [row.barcode, row]));
  const bySku = new Map(products.filter((row) => row.merchant_sku).map((row) => [row.merchant_sku, row]));
  const lines = await all(env.DB, `SELECT l.* FROM order_lines l
    WHERE l.order_id IN (SELECT id FROM orders WHERE store_id = ?
      ORDER BY updated_at DESC LIMIT ?) LIMIT 5000`, [storeId, limit]);
  const statements = [];
  for (const line of lines) {
    const product = (line.product_id && byId.get(line.product_id))
      || (line.barcode && byBarcode.get(line.barcode))
      || (line.sku && bySku.get(line.sku))
      || null;
    const result = computeLine({
      line: {
        quantity: line.quantity,
        sellerRevenueUnitMinor: line.unit_net_minor + line.unit_ty_discount_minor,
        commissionRateBp: line.commission_rate_bp,
        statusMapped: line.status_mapped,
      },
      product: productForEngine(product),
    });
    statements.push(statement(env.DB, `UPDATE order_lines SET
      product_id = ?, revenue_minor = ?, commission_minor = ?, cost_minor = ?,
      shipping_minor = ?, ad_minor = ?, other_minor = ?, profit_minor = ?,
      cost_missing = ?, excluded = ?, updated_at = ? WHERE id = ?`,
    [product?.id || null, result.revenueMinor, result.commissionMinor, result.costMinor,
      result.shippingMinor, result.adMinor, result.otherMinor, result.profitMinor,
      result.costMissing ? 1 : 0, result.excluded ? 1 : 0, Date.now(), line.id]));
  }
  for (let i = 0; i < statements.length; i += 100) {
    await env.DB.batch(statements.slice(i, i + 100));
  }
  return { orders: new Set(lines.map((line) => line.order_id)).size, lines: lines.length };
}

function nextWindow(at, state) {
  if (state.mode === 'incremental') {
    return { mode: 'incremental', cursor: null, window_start: null, window_end: null };
  }
  const start = Number(state.window_start) || at - BACKFILL_DAYS * 24 * 60 * 60 * 1000;
  const end = Number(state.window_end) || Math.min(at, start + WINDOW_MS);
  if (end >= at) {
    return { mode: 'incremental', cursor: null, window_start: null, window_end: null, finished: true };
  }
  return {
    mode: 'backfill',
    cursor: null,
    window_start: end + 1,
    window_end: Math.min(at, end + 1 + WINDOW_MS),
  };
}

export async function syncStore(env, store, {
  adapter = null, now = Date.now(), maxPages = MAX_PAGES_PER_RUN, notify = null,
} = {}) {
  const credentials = await decryptCredentials(env, store);
  const client = adapter || createTrendyolAdapter({ now });
  const state = await ensureState(env, store, now);
  const shouldNotify = notify === null ? state.mode === 'incremental' : notify;
  let cursor = state.cursor || null;
  let pages = 0;
  let inserted = 0;
  let updated = 0;
  let current = { ...state };

  while (pages < maxPages) {
    const start = current.window_start || now - OVERLAP_MS;
    const end = current.window_end || now;
    const page = await client.page({
      ...credentials,
      sellerId: store.seller_id,
      environment: store.environment,
    }, { start, end, cursor, size: PAGE_SIZE });
    if (page.status !== 200) {
      throw new SyncError(page.error || 'service_error', page.status);
    }
    pages += 1;
    const changed = await upsertPage(env, store, page.orders, {
      notify: shouldNotify && Boolean(store.backfill_done) && current.mode === 'incremental',
      at: now,
    });
    inserted += changed.inserted;
    updated += changed.updated;

    if (page.hasMore && page.nextCursor) {
      cursor = page.nextCursor;
      // A cursor is only valid for the window it was issued for. Persist that
      // window with the cursor so the next tick resumes the same range instead
      // of pairing an old cursor with a fresh incremental slice.
      current = {
        ...current, cursor, window_start: start, window_end: end,
      };
      await saveState(env, store.id, { ...current }, now);
      continue;
    }

    const next = nextWindow(now, current);
    cursor = null;
    if (current.mode === 'incremental' || next.mode === 'incremental') {
      await saveState(env, store.id, {
        mode: 'incremental', cursor: null, window_start: null, window_end: null,
      }, now);
      await run(env.DB, `UPDATE stores SET last_sync_at = ?, status = 'active',
        last_error = NULL, failure_count = 0, backfill_done = 1, updated_at = ? WHERE id = ?`,
      [now, now, store.id]);
      return { ok: true, pages, inserted, updated, done: true };
    }
    current = next;
    await saveState(env, store.id, current, now);
  }

  const pendingCursor = Boolean(current.cursor);
  const finishedBackfill = current.mode === 'incremental' && !pendingCursor;
  const backfillDone = Number(store.backfill_done) === 1 || current.mode === 'incremental';
  await run(env.DB, `UPDATE stores SET last_sync_at = ?, status = 'active',
    last_error = NULL, failure_count = 0,
    backfill_done = ?, updated_at = ? WHERE id = ?`,
  [now, backfillDone ? 1 : 0, now, store.id]);
  if (finishedBackfill) {
    await saveState(env, store.id, {
      mode: 'incremental', cursor: null, window_start: null, window_end: null,
    }, now);
  }
  return { ok: true, pages, inserted, updated, done: finishedBackfill };
}

export async function markSyncFailure(env, store, error, at = Date.now()) {
  const code = error?.code || 'service_error';
  const failures = Math.min(10, Number(store.failure_count || 0) + 1);
  const backoff = Math.min(MAX_BACKOFF_MS, 60 * 1000 * 2 ** (failures - 1));
  if (code === 'invalid_credentials') {
    await run(env.DB, `UPDATE stores SET status = 'invalid_credentials', last_error = ?,
      failure_count = ?, sync_lock_until = NULL, updated_at = ? WHERE id = ?`,
    [code, failures, at, store.id]);
    await run(env.DB, `INSERT OR IGNORE INTO notifications
      (user_id, store_id, dedupe_key, kind, created_at, attempts)
      VALUES (?, ?, ?, 'credentials', ?, 0)`,
    [store.user_id, store.id, `credentials:${store.id}`, at]);
    return { backoff: 0, paused: true };
  }
  await run(env.DB, `UPDATE stores SET last_error = ?, failure_count = ?,
    backoff_until = ?, sync_lock_until = NULL, updated_at = ? WHERE id = ?`,
  [code, failures, at + backoff, at, store.id]);
  return { backoff, paused: false };
}

export async function storeTotals(env, storeId) {
  const lines = await all(env.DB, `SELECT status_mapped, cost_missing, excluded,
    revenue_minor, commission_minor, cost_minor, shipping_minor, ad_minor,
    other_minor, profit_minor FROM order_lines
    WHERE order_id IN (SELECT id FROM orders WHERE store_id = ?)`, [storeId]);
  return orderTotals(lines.map((line) => ({
    status: line.status_mapped,
    costMissing: Boolean(line.cost_missing),
    excluded: Boolean(line.excluded),
    revenueMinor: line.revenue_minor,
    commissionMinor: line.commission_minor,
    costMinor: line.cost_minor,
    shippingMinor: line.shipping_minor,
    adMinor: line.ad_minor,
    otherMinor: line.other_minor,
    profitMinor: line.profit_minor,
  })));
}
