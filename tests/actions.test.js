import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../public/js/config.js';
import {
  addProduct, deleteProduct, duplicateProduct, restoreProduct,
  setProductPrice, updateProduct,
} from '../public/js/product-actions.js';

function payload(overrides = {}) {
  return {
    name: 'Keten Gömlek',
    category: 'Giyim',
    price: 899,
    cost: 320,
    commission: 0.18,
    shipping: 45,
    other: 5,
    ad: 20,
    returnRate: 0.04,
    units: 12,
    stock: 8,
    lowStockAt: 3,
    note: 'Yaz koleksiyonu',
    ...overrides,
  };
}

function makeState(products = [], dailyLog = []) {
  return { settings: {}, products, dailyLog };
}

test('addProduct appends a product with generated metadata', () => {
  const state = makeState();
  const result = addProduct(state, payload());
  assert.equal(result.ok, true);
  assert.equal(state.products.length, 1);
  assert.equal(result.product.name, 'Keten Gömlek');
  assert.equal(result.product.stock, 8);
  assert.match(result.product.id, /^[a-z0-9_-]+$/i);
  assert.ok(Number.isFinite(Date.parse(result.product.createdAt)));
});

test('addProduct refuses beyond the product limit', () => {
  const full = Array.from({ length: LIMITS.maxProducts }, (_, index) => ({ id: `p${index}` }));
  const state = makeState(full);
  const result = addProduct(state, payload());
  assert.deepEqual(result, { ok: false, reason: 'limit' });
  assert.equal(state.products.length, LIMITS.maxProducts);
});

test('updateProduct keeps identity and creation time while applying changes', () => {
  const state = makeState();
  const { product } = addProduct(state, payload());
  const createdAt = product.createdAt;
  const result = updateProduct(state, product.id, { price: 949, stock: null });
  assert.equal(result.ok, true);
  assert.equal(state.products[0].id, product.id);
  assert.equal(state.products[0].createdAt, createdAt);
  assert.equal(state.products[0].price, 949);
  assert.equal(state.products[0].stock, null);
  assert.equal(updateProduct(state, 'missing', {}).ok, false);
});

test('duplicateProduct inserts a copy right after the source', () => {
  const state = makeState();
  const first = addProduct(state, payload()).product;
  addProduct(state, payload({ name: 'İkinci' }));
  const result = duplicateProduct(state, first.id, ' (kopya)');
  assert.equal(result.ok, true);
  assert.equal(state.products.length, 3);
  assert.equal(state.products[1].id, result.product.id);
  assert.equal(state.products[1].name, 'Keten Gömlek (kopya)');
  assert.notEqual(state.products[1].id, first.id);
  assert.equal(duplicateProduct(state, 'missing', ' (kopya)').ok, false);
});

test('duplicateProduct respects the product limit and name length', () => {
  const longName = 'A'.repeat(LIMITS.maxNameLength);
  const state = makeState();
  const product = addProduct(state, payload({ name: longName })).product;
  const duplicate = duplicateProduct(state, product.id, ' (kopya)');
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.product.name.length, LIMITS.maxNameLength);

  state.products = Array.from({ length: LIMITS.maxProducts }, (_, index) => ({ id: `p${index}` }));
  assert.equal(duplicateProduct(state, 'p0', ' (kopya)').reason, 'limit');
});

test('deleteProduct snapshots the product and its sales for undo', () => {
  const state = makeState();
  const product = addProduct(state, payload()).product;
  state.dailyLog.push(
    { date: '2026-01-02', productId: product.id, units: 2 },
    { date: '2026-01-03', productId: product.id, units: 1 },
    { date: '2026-01-03', productId: 'other', units: 9 },
  );

  const result = deleteProduct(state, product.id);
  assert.equal(result.ok, true);
  assert.equal(state.products.length, 0);
  assert.deepEqual(state.dailyLog, [
    { date: '2026-01-03', productId: 'other', units: 9 },
  ]);

  assert.equal(restoreProduct(state, result.snapshot), true);
  assert.equal(state.products[0].id, product.id);
  assert.equal(state.dailyLog.length, 3);
  assert.equal(deleteProduct(state, 'missing').ok, false);
});

test('restoreProduct refuses a product that already exists', () => {
  const state = makeState();
  const product = addProduct(state, payload()).product;
  const snapshot = deleteProduct(state, product.id).snapshot;
  addProduct(state, { ...payload(), id: undefined });
  state.products[0].id = product.id;
  assert.equal(restoreProduct(state, snapshot), false);
  assert.equal(restoreProduct(state, null), false);
});

test('setProductPrice validates the value and updates the product', () => {
  const state = makeState();
  const product = addProduct(state, payload()).product;
  assert.equal(setProductPrice(state, product.id, '1.249,90').ok, true);
  assert.equal(product.price, 1249.9);
  assert.equal(setProductPrice(state, product.id, '0').ok, false);
  assert.equal(setProductPrice(state, product.id, 'abc').ok, false);
  assert.equal(setProductPrice(state, 'missing', '100').ok, false);
  assert.equal(product.price, 1249.9);
});
