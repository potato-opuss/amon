import { all, first } from './db.js';
import {
  addDays, istanbulDayKey, liveRanges, startOfIstanbulDay,
} from './time.js';

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function totalsRow(row) {
  return {
    netProfitMinor: number(row?.net_profit_minor),
    revenueMinor: number(row?.revenue_minor),
    commissionMinor: number(row?.commission_minor),
    costMinor: number(row?.cost_minor),
    shippingMinor: number(row?.shipping_minor),
    adMinor: number(row?.ad_minor),
    otherMinor: number(row?.other_minor),
    lineCount: number(row?.line_count),
    orderCount: number(row?.order_count),
    avgProfitPerOrderMinor: number(row?.order_count)
      ? Math.round(number(row.net_profit_minor) / number(row.order_count))
      : 0,
  };
}

const TOTALS_SQL = `SELECT
    COALESCE(SUM(l.profit_minor), 0) AS net_profit_minor,
    COALESCE(SUM(l.revenue_minor), 0) AS revenue_minor,
    COALESCE(SUM(l.commission_minor), 0) AS commission_minor,
    COALESCE(SUM(l.cost_minor), 0) AS cost_minor,
    COALESCE(SUM(l.shipping_minor), 0) AS shipping_minor,
    COALESCE(SUM(l.ad_minor), 0) AS ad_minor,
    COALESCE(SUM(l.other_minor), 0) AS other_minor,
    COUNT(*) AS line_count,
    COUNT(DISTINCT o.id) AS order_count
  FROM order_lines l JOIN orders o ON o.id = l.order_id
  WHERE o.store_id = ? AND o.order_date >= ? AND o.order_date < ?
    AND l.excluded = 0`;

export async function rangeTotals(env, storeId, { from, to }) {
  return totalsRow(await first(env.DB, TOTALS_SQL, [storeId, from, to]));
}

export async function costMissing(env, storeId, { from, to }) {
  const row = await first(env.DB, `SELECT COUNT(*) AS lines,
      COALESCE(SUM(l.quantity), 0) AS units
    FROM order_lines l JOIN orders o ON o.id = l.order_id
    WHERE o.store_id = ? AND o.order_date >= ? AND o.order_date < ?
      AND l.cost_missing = 1`, [storeId, from, to]);
  return { lines: number(row?.lines), units: number(row?.units) };
}

/** One row per Istanbul calendar day, including days without sales. */
export async function dailySeries(env, storeId, { from, to }) {
  const rows = await all(env.DB, `SELECT
      strftime('%Y-%m-%d', (o.order_date + 10800000) / 1000, 'unixepoch') AS day,
      COALESCE(SUM(l.profit_minor), 0) AS net_profit_minor,
      COALESCE(SUM(l.revenue_minor), 0) AS revenue_minor,
      COUNT(DISTINCT o.id) AS order_count
    FROM order_lines l JOIN orders o ON o.id = l.order_id
    WHERE o.store_id = ? AND o.order_date >= ? AND o.order_date < ?
      AND l.excluded = 0
    GROUP BY day ORDER BY day`, [storeId, from, to]);
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const series = [];
  const lastDay = startOfIstanbulDay(to - 1);
  for (let day = startOfIstanbulDay(from); day <= lastDay; day = addDays(day, 1)) {
    const key = istanbulDayKey(day);
    const row = byDay.get(key);
    series.push({
      date: key,
      netProfitMinor: number(row?.net_profit_minor),
      revenueMinor: number(row?.revenue_minor),
      orderCount: number(row?.order_count),
    });
  }
  return series;
}

export async function ordersPage(env, storeId, { limit = 50, offset = 0 } = {}) {
  const safeLimit = Math.min(200, Math.max(1, Math.trunc(limit) || 50));
  const safeOffset = Math.max(0, Math.min(100000, Math.trunc(offset) || 0));
  const rows = await all(env.DB, `SELECT o.id, o.package_id, o.order_number, o.status,
      o.status_mapped, o.order_date, o.last_modified_at, o.total_price_minor,
      COALESCE(SUM(CASE WHEN l.excluded = 0 THEN l.profit_minor ELSE 0 END), 0) AS profit_minor,
      COALESCE(SUM(CASE WHEN l.excluded = 0 THEN l.revenue_minor ELSE 0 END), 0) AS revenue_minor,
      COALESCE(SUM(CASE WHEN l.excluded = 0 THEN 1 ELSE 0 END), 0) AS included_lines,
      COALESCE(SUM(CASE WHEN l.cost_missing = 1 THEN 1 ELSE 0 END), 0) AS cost_missing_count
    FROM orders o LEFT JOIN order_lines l ON l.order_id = o.id
    WHERE o.store_id = ?
    GROUP BY o.id
    ORDER BY COALESCE(o.order_date, o.last_modified_at) DESC, o.package_id DESC
    LIMIT ? OFFSET ?`, [storeId, safeLimit, safeOffset]);
  const total = await first(env.DB, 'SELECT COUNT(*) AS n FROM orders WHERE store_id = ?', [storeId]);
  return {
    total: number(total?.n),
    limit: safeLimit,
    offset: safeOffset,
    orders: rows.map((row) => ({
      id: row.id,
      packageId: row.package_id,
      orderNumber: row.order_number,
      status: row.status,
      statusMapped: row.status_mapped,
      orderDate: row.order_date,
      lastModifiedAt: row.last_modified_at,
      totalPriceMinor: number(row.total_price_minor),
      profitMinor: number(row.profit_minor),
      revenueMinor: number(row.revenue_minor),
      includedLines: number(row.included_lines),
      costMissingCount: number(row.cost_missing_count),
    })),
  };
}

const BREAKDOWN_SQL = `SELECT l.product_id, l.barcode, l.sku, MAX(l.name) AS name,
    COALESCE(SUM(CASE WHEN l.excluded = 0 THEN l.quantity ELSE 0 END), 0) AS units,
    COALESCE(SUM(CASE WHEN l.excluded = 0 THEN l.profit_minor ELSE 0 END), 0) AS profit_minor,
    COALESCE(SUM(CASE WHEN l.excluded = 0 THEN l.revenue_minor ELSE 0 END), 0) AS revenue_minor,
    COALESCE(SUM(CASE WHEN l.excluded = 0 THEN 1 ELSE 0 END), 0) AS included_lines,
    COALESCE(SUM(CASE WHEN l.cost_missing = 1 THEN 1 ELSE 0 END), 0) AS cost_missing_lines,
    COUNT(*) AS line_count
  FROM order_lines l JOIN orders o ON o.id = l.order_id
  WHERE o.store_id = ? AND o.order_date >= ? AND o.order_date < ?
  GROUP BY l.product_id, l.barcode, l.sku
  ORDER BY profit_minor ASC
  LIMIT 500`;

export async function productBreakdown(env, storeId, { from, to }) {
  const rows = await all(env.DB, BREAKDOWN_SQL, [storeId, from, to]);
  const products = await all(env.DB, 'SELECT * FROM products WHERE store_id = ?', [storeId]);
  const byId = new Map(products.map((row) => [row.id, row]));
  return rows.map((row) => {
    const product = row.product_id ? byId.get(row.product_id) : null;
    const units = number(row.units);
    const coverDays = product && product.stock > 0 && units > 0
      ? Math.round((Number(product.stock) / (units / 30)) * 10) / 10
      : null;
    return {
      id: product?.id || null,
      name: product?.name || row.name,
      barcode: product?.barcode || row.barcode,
      sku: product?.merchant_sku || row.sku,
      units,
      lineCount: number(row.line_count),
      includedLines: number(row.included_lines),
      costMissingLines: number(row.cost_missing_lines),
      costMissing: number(row.cost_missing_lines) > 0 || !product || product.cost_minor === null,
      costMinor: product?.cost_minor ?? null,
      stock: product ? number(product.stock) : null,
      lowStockAt: product ? number(product.low_stock_at) : null,
      coverDays,
      profitMinor: number(row.profit_minor),
      revenueMinor: number(row.revenue_minor),
    };
  });
}

export async function unmatchedLines(env, storeId, { from, to }) {
  const rows = await all(env.DB, `SELECT l.barcode, l.sku, MAX(l.name) AS name,
      COALESCE(SUM(l.quantity), 0) AS units,
      COUNT(*) AS line_count,
      MAX(o.order_date) AS last_order_date
    FROM order_lines l JOIN orders o ON o.id = l.order_id
    WHERE o.store_id = ? AND o.order_date >= ? AND o.order_date < ?
      AND l.product_id IS NULL
      AND l.status_mapped IN ('open', 'in_transit', 'delivered', 'returned')
    GROUP BY l.barcode, l.sku
    ORDER BY units DESC LIMIT 200`, [storeId, from, to]);
  return rows.map((row) => ({
    barcode: row.barcode,
    sku: row.sku,
    name: row.name,
    units: number(row.units),
    lineCount: number(row.line_count),
    lastOrderDate: number(row.last_order_date),
  }));
}

export async function stockRows(env, storeId, { from, to }) {
  const breakdown = await productBreakdown(env, storeId, { from, to });
  return breakdown
    .filter((row) => row.id)
    .map((row) => ({
      id: row.id,
      name: row.name,
      barcode: row.barcode,
      stock: row.stock,
      units30: row.units,
      coverDays: row.coverDays,
      lowStock: row.stock <= row.lowStockAt,
    }));
}

export async function overview(env, storeId, at = Date.now()) {
  const ranges = liveRanges(at);
  const [today, yesterday, week, month, last30, missing, daily] = await Promise.all([
    rangeTotals(env, storeId, ranges.today),
    rangeTotals(env, storeId, ranges.yesterday),
    rangeTotals(env, storeId, ranges.week),
    rangeTotals(env, storeId, ranges.month),
    rangeTotals(env, storeId, ranges.last30),
    costMissing(env, storeId, ranges.last30),
    dailySeries(env, storeId, ranges.last30),
  ]);
  return {
    generatedAt: at,
    dayStart: ranges.dayStart,
    today,
    yesterday,
    week,
    month,
    last30,
    daily,
    costMissing: missing,
  };
}
