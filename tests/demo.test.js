import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../public/js/config.js';
import { applyDemoData } from '../public/js/demo.js';
import { dateKeysBack } from '../public/js/format.js';

const NOW = new Date(2026, 0, 30, 12, 0, 0);
const t = (key) => `sample:${key}`;

function makeState(overrides = {}) {
  return {
    schemaVersion: 1,
    settings: { onboardingComplete: false },
    products: [],
    dailyLog: [],
    ...overrides,
  };
}

test('applyDemoData adds five products and 30 days of sales', () => {
  const state = makeState();
  const result = applyDemoData(state, t, NOW);
  assert.equal(result.products.length, 5);
  assert.equal(state.products.length, 5);
  assert.equal(state.products[0].name, 'sample:demo.product1.name');
  assert.equal(state.products[0].category, 'sample:demo.product1.category');
  assert.equal(state.settings.onboardingComplete, true);

  const window = new Set(dateKeysBack(30, NOW));
  assert.ok(result.entries.length > 0);
  for (const entry of result.entries) {
    assert.ok(window.has(entry.date), entry.date);
    assert.ok(result.products.some((product) => product.id === entry.productId));
    assert.ok(Number.isInteger(entry.units) && entry.units > 0);
  }
  const sortEntries = (entries) => [...entries].sort((a, b) => (
    a.date === b.date ? a.productId.localeCompare(b.productId) : a.date.localeCompare(b.date)
  ));
  assert.deepEqual(state.dailyLog, sortEntries(result.entries));
});

test('applyDemoData is deterministic for a fixed date', () => {
  const first = applyDemoData(makeState(), t, NOW);
  const second = applyDemoData(makeState(), t, NOW);
  assert.deepEqual(
    first.entries.map(({ date, units }) => ({ date, units })),
    second.entries.map(({ date, units }) => ({ date, units })),
  );
});

test('applyDemoData keeps existing products and respects the limit', () => {
  const existing = { id: 'keep', name: 'Mevcut', units: 0 };
  const state = makeState({ products: [existing] });
  const result = applyDemoData(state, t, NOW);
  assert.equal(state.products[0], existing);
  assert.equal(state.products.length, 6);
  assert.notEqual(result.products[0].id, 'keep');

  const full = makeState({
    products: Array.from({ length: LIMITS.maxProducts }, (_, index) => ({
      id: `p${index}`,
      name: `Ürün ${index}`,
    })),
  });
  const empty = applyDemoData(full, t, NOW);
  assert.deepEqual(empty, { products: [], entries: [] });
  assert.equal(full.settings.onboardingComplete, true);
});

test('applyDemoData trims the combined sales log to its limit', () => {
  const oldEntries = Array.from({ length: LIMITS.maxDailyLogEntries }, (_, index) => ({
    date: '2020-01-01',
    productId: 'old',
    units: 1,
    marker: index,
  }));
  const state = makeState({
    products: [{ id: 'old', name: 'Eski', units: 0 }],
    dailyLog: oldEntries,
  });
  const result = applyDemoData(state, t, NOW);
  assert.equal(result.entries.length > 0, true);
  assert.equal(state.dailyLog.length, LIMITS.maxDailyLogEntries);
  const keptDemoEntries = state.dailyLog.filter((entry) => entry.productId !== 'old');
  assert.equal(keptDemoEntries.length, result.entries.length);
  const keptOldEntries = state.dailyLog.filter((entry) => entry.productId === 'old');
  assert.equal(keptOldEntries.length, LIMITS.maxDailyLogEntries - result.entries.length);
  assert.equal(keptOldEntries[0].marker, result.entries.length);
});
