import { batch, first, run, statement, uuid } from '../db.js';
import { assertSameOrigin, HttpError, json, readJson } from '../http.js';
import { productInput, productPatch } from '../product-input.js';
import { recomputeStore } from '../sync.js';
import { ownedStore } from '../stores.js';
import { requireAccount } from '../user.js';

export function publicProduct(row) {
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
  };
}

async function ownedProduct(env, userId, id) {
  const row = await first(env.DB, `SELECT p.* FROM products p
    JOIN stores s ON s.id = p.store_id
    WHERE p.id = ? AND s.user_id = ?`, [String(id || ''), userId]);
  if (!row) throw new HttpError(404, 'product_not_found');
  return row;
}

function insertStatement(env, storeId, input, at, ignore = false) {
  return statement(env.DB, `INSERT ${ignore ? 'OR IGNORE ' : ''}INTO products
    (id, store_id, barcode, merchant_sku, name, cost_minor, shipping_minor, ad_minor,
     other_minor, vat_on, vat_rate_bp, return_rate_bp, stock, low_stock_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [uuid(), storeId, input.barcode, input.sku, input.name, input.costMinor,
    input.shippingMinor, input.adMinor, input.otherMinor, input.vatOn,
    input.vatRateBp, input.returnRateBp, input.stock, input.lowStockAt, at, at]);
}

export const productRoutes = [
  {
    method: 'POST',
    path: /^\/api\/products$/,
    async handler({ request, env, auth }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const body = await readJson(request, 32 * 1024);
      const store = await ownedStore(env, account.id, body.storeId);
      const input = productInput(body);
      const at = Date.now();
      try {
        await insertStatement(env, store.id, input, at).run();
      } catch (error) {
        if (String(error?.message || '').toLowerCase().includes('unique')) {
          throw new HttpError(409, 'duplicate_barcode');
        }
        throw error;
      }
      await recomputeStore(env, store.id);
      const row = await first(env.DB, 'SELECT * FROM products WHERE store_id = ? ORDER BY rowid DESC LIMIT 1', [store.id]);
      return json({ product: publicProduct(row) }, 201);
    },
  },
  {
    method: 'PATCH',
    path: /^\/api\/products\/([0-9a-zA-Z-]+)$/,
    async handler({ request, env, auth, params }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const existing = await ownedProduct(env, account.id, params[0]);
      const body = await readJson(request, 32 * 1024);
      const merged = productPatch(existing, body);
      try {
        await run(env.DB, `UPDATE products SET name = ?, barcode = ?, merchant_sku = ?,
          cost_minor = ?, shipping_minor = ?, ad_minor = ?, other_minor = ?,
          vat_on = ?, vat_rate_bp = ?, return_rate_bp = ?, stock = ?, low_stock_at = ?,
          updated_at = ? WHERE id = ?`,
        [merged.name, merged.barcode, merged.sku, merged.costMinor, merged.shippingMinor,
          merged.adMinor, merged.otherMinor, merged.vatOn, merged.vatRateBp,
          merged.returnRateBp, merged.stock, merged.lowStockAt, Date.now(), existing.id]);
      } catch (error) {
        if (String(error?.message || '').toLowerCase().includes('unique')) {
          throw new HttpError(409, 'duplicate_barcode');
        }
        throw error;
      }
      await recomputeStore(env, existing.store_id);
      return json({ product: publicProduct(await ownedProduct(env, account.id, existing.id)) });
    },
  },
  {
    method: 'DELETE',
    path: /^\/api\/products\/([0-9a-zA-Z-]+)$/,
    async handler({ request, env, auth, params }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const existing = await ownedProduct(env, account.id, params[0]);
      await batch(env.DB, [
        statement(env.DB, 'UPDATE order_lines SET product_id = NULL WHERE product_id = ?', [existing.id]),
        statement(env.DB, 'DELETE FROM products WHERE id = ?', [existing.id]),
      ]);
      await recomputeStore(env, existing.store_id);
      return json({ ok: true });
    },
  },
  {
    method: 'POST',
    path: /^\/api\/products\/import$/,
    async handler({ request, env, auth }) {
      assertSameOrigin(request);
      const account = requireAccount(auth);
      const body = await readJson(request, 256 * 1024);
      const store = await ownedStore(env, account.id, body.storeId);
      const list = Array.isArray(body.products) ? body.products.slice(0, 200) : [];
      if (!list.length) throw new HttpError(400, 'products_required');
      const at = Date.now();
      const statements = list.map((item) => insertStatement(
        env, store.id, productInput(item), at, true,
      ));
      const results = await batch(env.DB, statements);
      const imported = results.filter((row) => Number(row?.meta?.changes || 0) > 0).length;
      await recomputeStore(env, store.id);
      return json({ imported, skipped: list.length - imported });
    },
  },
];
