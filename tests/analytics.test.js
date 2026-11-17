import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dailySeries, monthlySummary, productRows, stockFor, unitsOnDate,
} from '../public/js/analytics.js';
import { addDays, todayKey } from '../public/js/format.js';

const NOW = new Date(2026, 0, 30, 12, 0, 0);

function product(overrides = {}) {
  return {
    id: 'p1',
    name: 'A',
    category: '',
    price: 100,
    cost: 40,
    commission: 0.1,
    shipping: 0,
    other: 0,
    ad: 0,
    returnRate: 0,
    units: 10,
    stock: null,
    lowStockAt: 5,
    note: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function state(overrides = {}) {
  return {
    settings: { targetMargin: 0.25, vat: { on: false, rate: 0.2 } },
    products: [product()],
    dailyLog: [],
    ...overrides,
  };
}

test('stockFor estimates days left from the last 30 days of sales', () => {
  const entry = (offset, units) => ({
    date: todayKey(addDays(NOW, offset)),
    productId: 'p1',
    units,
  });
  const data = state({
    products: [product({ stock: 30, lowStockAt: 5 })],
    dailyLog: [entry(-2, 5), entry(-1, 5), entry(0, 5)],
  });
  const stock = stockFor(data, data.products[0], NOW);
  assert.equal(stock.tracked, true);
  assert.equal(stock.dailyAverage, 5);
  assert.equal(stock.daysLeft, 6);
  assert.equal(stock.low, false);
  assert.equal(stock.out, false);
});

test('stockFor handles untracked, low and out-of-stock products', () => {
  const untracked = state();
  assert.equal(stockFor(untracked, untracked.products[0], NOW).tracked, false);
  assert.equal(stockFor(untracked, untracked.products[0], NOW).daysLeft, null);

  const low = state({ products: [product({ stock: 4, lowStockAt: 5 })] });
  assert.equal(stockFor(low, low.products[0], NOW).low, true);

  const out = state({ products: [product({ stock: 0, lowStockAt: 5 })] });
  assert.equal(stockFor(out, out.products[0], NOW).out, true);
});

test('dailySeries totals unit profit using current unit economics', () => {
  const soon = todayKey(addDays(NOW, -1));
  const today = todayKey(NOW);
  const data = state({
    dailyLog: [
      { date: soon, productId: 'p1', units: 2 },
      { date: today, productId: 'p1', units: 1 },
      { date: today, productId: 'missing', units: 99 },
      { date: '2020-01-01', productId: 'p1', units: 99 },
    ],
  });
  const series = dailySeries(data, 7, NOW);
  assert.equal(series.days.length, 7);
  assert.equal(series.days[series.days.length - 2].value, 100);
  assert.equal(series.days[series.days.length - 1].value, 50);
  assert.equal(series.total, 150);
  assert.equal(series.totalUnits, 3);
});

test('monthlySummary aggregates weighted margin and extremes', () => {
  const data = state({
    products: [
      product({ id: 'p1', name: 'Winner', units: 10 }),
      product({
        id: 'p2',
        name: 'Loser',
        price: 50,
        cost: 60,
        commission: 0,
        units: 5,
      }),
    ],
  });
  const summary = monthlySummary(data);
  assert.equal(summary.totalNet, 450);
  assert.equal(summary.totalUnits, 15);
  assert.equal(summary.grossRevenue, 1250);
  assert.equal(summary.weightedMargin, 0.36);
  assert.equal(summary.lossCount, 1);
  assert.equal(summary.best.product.name, 'Winner');
  assert.equal(summary.worst.product.name, 'Loser');
  assert.equal(summary.averagePerDay, 15);
});

test('unitsOnDate sums matching daily entries only', () => {
  const data = state({
    dailyLog: [
      { date: '2026-01-30', productId: 'p1', units: 2 },
      { date: '2026-01-30', productId: 'p2', units: 3 },
      { date: '2026-01-29', productId: 'p1', units: 7 },
    ],
  });
  assert.equal(unitsOnDate(data, '2026-01-30'), 5);
  assert.equal(unitsOnDate(data, '2026-01-28'), 0);
});

test('productRows includes computed metrics and stock for every product', () => {
  const data = state({ products: [product({ stock: 2 })] });
  const rows = productRows(data);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].metrics.netPerUnit, 50);
  assert.equal(rows[0].stock.tracked, true);
});
