import { computeProfit } from './profit.js';
import { dateKeysBack, todayKey } from './format.js';

export function metricsFor(state, product) {
  return computeProfit(product, {
    targetMargin: state.settings.targetMargin,
    vat: state.settings.vat,
  });
}

export function productRows(state) {
  return state.products.map((product) => ({
    product,
    metrics: metricsFor(state, product),
    stock: stockFor(state, product),
  }));
}

export function stockFor(state, product, now = new Date()) {
  if (product.stock === null || product.stock === undefined) {
    return { tracked: false, low: false, out: false, daysLeft: null, dailyAverage: 0 };
  }
  const days = dateKeysBack(30, now);
  const daySet = new Set(days);
  const entries = state.dailyLog.filter((entry) =>
    entry.productId === product.id && daySet.has(entry.date));
  const units = entries.reduce((total, entry) => total + entry.units, 0);
  let elapsedDays = 30;
  const firstIndex = days.findIndex((day) => entries.some((entry) => entry.date === day));
  if (firstIndex >= 0) elapsedDays = 30 - firstIndex;
  const dailyAverage = units / elapsedDays;
  const daysLeft = dailyAverage > 0 ? Math.floor(product.stock / dailyAverage) : null;
  return {
    tracked: true,
    low: product.stock <= product.lowStockAt,
    out: product.stock === 0,
    daysLeft,
    dailyAverage,
    elapsedDays,
  };
}

export function monthlySummary(state) {
  const rows = productRows(state);
  const totalNet = rows.reduce((sum, row) => sum + row.metrics.monthlyNet, 0);
  const totalUnits = rows.reduce((sum, row) => sum + row.product.units, 0);
  const grossRevenue = rows.reduce((sum, row) => sum + row.product.price * row.product.units, 0);
  const effectiveRevenue = rows.reduce((sum, row) =>
    sum + row.metrics.effectivePrice * row.product.units, 0);
  const weightedMargin = effectiveRevenue > 0 ? totalNet / effectiveRevenue : 0;
  const sorted = [...rows].sort((a, b) => b.metrics.monthlyNet - a.metrics.monthlyNet);
  return {
    rows,
    totalNet,
    totalUnits,
    grossRevenue,
    weightedMargin,
    lossCount: rows.filter((row) => row.metrics.netPerUnit < 0).length,
    best: sorted[0] || null,
    worst: sorted[sorted.length - 1] || null,
    averagePerDay: totalNet / 30,
  };
}

export function dailySeries(state, length, now = new Date()) {
  const days = dateKeysBack(length, now);
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const netByProduct = new Map(state.products.map((product) => [
    product.id,
    metricsFor(state, product).netPerUnit,
  ]));
  const values = days.map((date) => ({ date, value: 0, units: 0 }));
  for (const entry of state.dailyLog) {
    const index = dayIndex.get(entry.date);
    if (index === undefined) continue;
    const net = netByProduct.get(entry.productId);
    if (net === undefined) continue;
    values[index].value += net * entry.units;
    values[index].units += entry.units;
  }
  const total = values.reduce((sum, day) => sum + day.value, 0);
  const totalUnits = values.reduce((sum, day) => sum + day.units, 0);
  return { days: values, total, totalUnits, start: days[0], end: days[days.length - 1] };
}

export function unitsOnDate(state, date = todayKey()) {
  return state.dailyLog
    .filter((entry) => entry.date === date)
    .reduce((sum, entry) => sum + entry.units, 0);
}
