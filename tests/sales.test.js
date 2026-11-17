import test from 'node:test';
import assert from 'node:assert/strict';
import { recordSale, undoSale } from '../public/js/sales.js';

function makeState(overrides = {}) {
  return {
    settings: {},
    products: [{
      id: 'p1',
      name: 'Test',
      price: 100,
      cost: 40,
      commission: 0.1,
      shipping: 5,
      other: 0,
      ad: 0,
      returnRate: 0,
      units: 10,
      stock: 5,
      lowStockAt: 2,
      ...overrides,
    }],
    dailyLog: [],
  };
}

test('recordSale adds a daily entry and decrements tracked stock', () => {
  const state = makeState();
  const sale = recordSale(state, 'p1', 2, '2026-01-02');
  assert.equal(sale.ok, true);
  assert.equal(sale.units, 2);
  assert.equal(state.dailyLog.length, 1);
  assert.deepEqual(state.dailyLog[0], { date: '2026-01-02', productId: 'p1', units: 2 });
  assert.equal(state.products[0].stock, 3);
  assert.equal(sale.oversold, false);
});

test('recordSale merges entries for the same product and date', () => {
  const state = makeState({ stock: 10 });
  recordSale(state, 'p1', 2, '2026-01-02');
  const sale = recordSale(state, 'p1', 3, '2026-01-02');
  assert.equal(sale.previousUnits, 2);
  assert.equal(state.dailyLog.length, 1);
  assert.equal(state.dailyLog[0].units, 5);
  assert.equal(state.products[0].stock, 5);
});

test('recordSale clamps stock at zero and reports overselling', () => {
  const state = makeState({ stock: 2 });
  const sale = recordSale(state, 'p1', 5, '2026-01-02');
  assert.equal(sale.ok, true);
  assert.equal(sale.oversold, true);
  assert.equal(state.products[0].stock, 0);
  assert.equal(state.dailyLog[0].units, 5);
});

test('untracked stock stays untracked', () => {
  const state = makeState({ stock: null });
  const sale = recordSale(state, 'p1', 1, '2026-01-02');
  assert.equal(sale.ok, true);
  assert.equal(sale.tracked, false);
  assert.equal(state.products[0].stock, null);
});

test('recordSale rejects invalid input without mutating state', () => {
  const state = makeState();
  for (const [productId, units, date] of [
    ['missing', 1, '2026-01-02'],
    ['p1', 0, '2026-01-02'],
    ['p1', -2, '2026-01-02'],
    ['p1', 1.5, '2026-01-02'],
    ['p1', 1, 'not-a-date'],
  ]) {
    const result = recordSale(state, productId, units, date);
    assert.equal(result.ok, false);
  }
  assert.equal(state.products[0].stock, 5);
  assert.deepEqual(state.dailyLog, []);
});

test('undoSale restores the exact previous entry and stock', () => {
  const state = makeState({ stock: 10 });
  recordSale(state, 'p1', 2, '2026-01-02');
  const sale = recordSale(state, 'p1', 3, '2026-01-02');
  assert.equal(state.products[0].stock, 5);
  assert.equal(undoSale(state, sale), true);
  assert.equal(state.dailyLog[0].units, 2);
  assert.equal(state.products[0].stock, 8);
  assert.equal(undoSale(state, sale), false);
});

test('undoSale restores an oversold stock count, not merely adds units', () => {
  const state = makeState({ stock: 2 });
  const sale = recordSale(state, 'p1', 5, '2026-01-02');
  assert.equal(state.products[0].stock, 0);
  undoSale(state, sale);
  assert.equal(state.products[0].stock, 2);
  assert.equal(state.dailyLog.length, 0);
});

test('undoSale refuses after the product was deleted', () => {
  const state = makeState();
  const sale = recordSale(state, 'p1', 1, '2026-01-02');
  state.products = [];
  assert.equal(undoSale(state, sale), false);
  assert.equal(state.dailyLog.length, 1);
});
