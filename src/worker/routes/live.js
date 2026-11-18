import { all } from '../db.js';
import { HttpError, json } from '../http.js';
import { entitlements } from '../plans.js';
import {
  costMissing, ordersPage, overview, productBreakdown, stockRows, unmatchedLines,
} from '../live.js';
import { listStores, publicStore, resolveStore } from '../stores.js';
import { addDays, liveRanges } from '../time.js';

function user(auth) {
  if (!auth?.user) throw new HttpError(401, 'login_required');
  return auth.user;
}

function storeIdOf(url) {
  return url.searchParams.get('storeId') || null;
}

function intParam(url, key, fallback, min, max) {
  const value = Number(url.searchParams.get(key));
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function meta(auth, store) {
  return {
    store: publicStore(store),
    entitlements: entitlements(auth.user),
  };
}

export const liveRoutes = [
  {
    method: 'GET',
    path: /^\/api\/stores$/,
    async handler({ env, auth }) {
      const account = user(auth);
      return json({ stores: await listStores(env, account.id), entitlements: entitlements(account) });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/live\/overview$/,
    async handler({ env, auth, url }) {
      const account = user(auth);
      const store = await resolveStore(env, account.id, storeIdOf(url));
      const data = await overview(env, store.id);
      return json({ ...meta(auth, store), ...data });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/live\/orders$/,
    async handler({ env, auth, url }) {
      const account = user(auth);
      const store = await resolveStore(env, account.id, storeIdOf(url));
      const page = await ordersPage(env, store.id, {
        limit: intParam(url, 'limit', 50, 1, 100),
        offset: intParam(url, 'offset', 0, 0, 100000),
      });
      return json({ ...meta(auth, store), ...page });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/live\/products$/,
    async handler({ env, auth, url }) {
      const account = user(auth);
      const store = await resolveStore(env, account.id, storeIdOf(url));
      const ranges = liveRanges();
      const [rows, stats, unmatched, missing] = await Promise.all([
        all(env.DB, 'SELECT * FROM products WHERE store_id = ? ORDER BY name ASC LIMIT 1000', [store.id]),
        productBreakdown(env, store.id, ranges.last30),
        unmatchedLines(env, store.id, ranges.last30),
        costMissing(env, store.id, ranges.last30),
      ]);
      const byId = new Map(stats.filter((row) => row.id).map((row) => [row.id, row]));
      const products = rows.map((row) => {
        const stat = byId.get(row.id) || null;
        return {
          id: row.id,
          name: row.name,
          barcode: row.barcode,
          sku: row.merchant_sku,
          costMinor: row.cost_minor ?? null,
          shippingMinor: row.shipping_minor,
          adMinor: row.ad_minor,
          otherMinor: row.other_minor,
          vatOn: Boolean(row.vat_on),
          vatRateBp: row.vat_rate_bp,
          returnRateBp: row.return_rate_bp,
          stock: row.stock,
          lowStockAt: row.low_stock_at,
          units30: stat?.units || 0,
          profitMinor: stat?.profitMinor || 0,
          costMissingLines: stat?.costMissingLines || 0,
          coverDays: stat?.coverDays ?? null,
        };
      });
      return json({
        ...meta(auth, store),
        products,
        unmatched,
        costMissing: missing,
      });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/live\/loss$/,
    async handler({ env, auth, url }) {
      const account = user(auth);
      const store = await resolveStore(env, account.id, storeIdOf(url));
      const days = intParam(url, 'days', 30, 1, 90);
      const from = addDays(liveRanges().dayStart, -(days - 1));
      const rows = await productBreakdown(env, store.id, { from, to: Date.now() });
      const losses = rows
        .filter((row) => row.includedLines > 0 && row.profitMinor < 0)
        .slice(0, 50);
      return json({
        ...meta(auth, store),
        days,
        totalNetProfitMinor: losses.reduce((sum, row) => sum + row.profitMinor, 0),
        products: losses,
      });
    },
  },
  {
    method: 'GET',
    path: /^\/api\/live\/stock$/,
    async handler({ env, auth, url }) {
      const account = user(auth);
      const store = await resolveStore(env, account.id, storeIdOf(url));
      const ranges = liveRanges();
      return json({
        ...meta(auth, store),
        products: await stockRows(env, store.id, ranges.last30),
      });
    },
  },
];
