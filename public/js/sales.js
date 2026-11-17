import { LIMITS } from './config.js';
import { todayKey } from './format.js';

function isDateKey(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
}

function sortLog(state) {
  state.dailyLog.sort((a, b) => (
    a.date === b.date
      ? a.productId.localeCompare(b.productId)
      : a.date.localeCompare(b.date)
  ));
}

/**
 * Records sold units for one product on one day. Existing entries for the same
 * product and date are merged. When stock tracking is enabled the stock count
 * is decremented and floored at zero; overselling is surfaced to the caller.
 *
 * Pure: mutates the given state object but never touches the DOM or storage.
 */
export function recordSale(state, productId, rawUnits, date = todayKey()) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return { ok: false, reason: 'missingProduct' };

  const numeric = Number(rawUnits);
  if (!Number.isInteger(numeric) || numeric < 1) {
    return { ok: false, reason: 'invalidUnits' };
  }
  const units = numeric;
  if (!isDateKey(date)) return { ok: false, reason: 'invalidDate' };

  const previousUnits = state.dailyLog
    .filter((entry) => entry.productId === productId && entry.date === date)
    .reduce((total, entry) => total + entry.units, 0);
  let entry = state.dailyLog.find((item) => item.productId === productId && item.date === date);
  if (entry) {
    entry.units += units;
  } else {
    entry = { date, productId, units };
    state.dailyLog.push(entry);
    sortLog(state);
  }

  if (state.dailyLog.length > LIMITS.maxDailyLogEntries) {
    state.dailyLog.splice(0, state.dailyLog.length - LIMITS.maxDailyLogEntries);
  }

  const tracked = product.stock !== null && product.stock !== undefined;
  const previousStock = tracked ? product.stock : null;
  let oversold = false;
  if (tracked) {
    const next = product.stock - units;
    if (next < 0) oversold = true;
    product.stock = Math.max(0, next);
  }

  return {
    ok: true,
    entry,
    product,
    date,
    units,
    previousUnits,
    previousStock,
    stockAfter: tracked ? product.stock : null,
    tracked,
    oversold,
  };
}

/**
 * Reverses a sale returned by recordSale. Restores the exact prior stock count
 * and removes only the units added by that call.
 */
export function undoSale(state, sale) {
  if (!sale || !sale.ok || sale.undone) return false;
  const product = state.products.find((item) => item.id === sale.product.id);
  if (!product) return false;
  const entry = state.dailyLog.find((item) => (
    item.productId === sale.product.id && item.date === sale.date
  ));
  if (entry) {
    if (sale.previousUnits > 0) entry.units = sale.previousUnits;
    else state.dailyLog = state.dailyLog.filter((item) => item !== entry);
  } else if (sale.previousUnits > 0) {
    state.dailyLog.push({
      date: sale.date,
      productId: sale.product.id,
      units: sale.previousUnits,
    });
    sortLog(state);
  }

  if (sale.tracked) {
    product.stock = sale.previousStock;
  }
  sale.undone = true;
  return true;
}
