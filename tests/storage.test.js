import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DataError, createDefaultState, loadState, migrateState, parseStateJSON,
  resetState, saveState, serializeState,
} from '../public/js/storage.js';
import { SCHEMA_VERSION, STORAGE_KEY } from '../public/js/config.js';

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, value); }
  removeItem(key) { this.map.delete(key); }
}

const product = (overrides = {}) => ({
  id: 'p1',
  name: 'Test product',
  category: 'Home',
  price: 100,
  cost: 40,
  commission: 0.15,
  shipping: 5,
  other: 2,
  ad: 3,
  returnRate: 0.1,
  units: 10,
  stock: 20,
  lowStockAt: 5,
  note: 'A note',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const stateFixture = () => ({
  schemaVersion: SCHEMA_VERSION,
  settings: {
    language: 'en',
    currency: 'USD',
    theme: 'light',
    targetMargin: 0.2,
    monthlyGoal: 5000,
    vat: { on: true, rate: 0.2 },
    onboardingComplete: true,
    mode: 'local',
    liveImported: false,
  },
  products: [product()],
  dailyLog: [{ date: '2026-01-02', productId: 'p1', units: 3 }],
});

test('default state has the expected shape', () => {
  const state = createDefaultState();
  assert.equal(state.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(state.products, []);
  assert.deepEqual(state.dailyLog, []);
  assert.ok(state.settings);
  assert.equal(state.settings.language, 'tr');
});

test('save and load round-trip valid state', () => {
  const storage = new MemoryStorage();
  const state = stateFixture();
  assert.equal(saveState(state, storage), true);
  const loaded = loadState(storage);
  assert.equal(loaded.warning, null);
  assert.deepEqual(loaded.state, state);
});

test('missing data returns a fresh default state', () => {
  const loaded = loadState(new MemoryStorage());
  assert.equal(loaded.warning, null);
  assert.deepEqual(loaded.state, createDefaultState());
});

test('corrupted JSON never throws and falls back cleanly', () => {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, '{ definitely broken');
  const loaded = loadState(storage);
  assert.equal(loaded.warning, 'corruptStorage');
  assert.deepEqual(loaded.state, createDefaultState());
});

test('unversioned legacy records are migrated', () => {
  const migrated = migrateState({
    settings: {},
    products: [{
      name: 'Legacy', price: 200, cost: 80, shipping: 10,
      commissionPercent: 18, returnPercent: 4, units: 5,
    }],
    dailyLog: [],
  });
  assert.equal(migrated.schemaVersion, SCHEMA_VERSION);
  assert.equal(migrated.products[0].commission, 0.18);
  assert.equal(migrated.products[0].returnRate, 0.04);
  assert.equal(migrated.settings.onboardingComplete, true);
  assert.equal(typeof migrated.products[0].id, 'string');
});

test('invalid stored values are sanitized instead of crashing', () => {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    settings: { language: 'xx', currency: 'XXX', theme: 'neon', targetMargin: 9, monthlyGoal: -3 },
    products: [
      { name: '   ', price: 1 },
      { name: 'Valid', price: -10, cost: 'oops', commission: 4, returnRate: -2, units: -9, lowStockAt: 3 },
    ],
    dailyLog: [
      { date: 'not-a-date', productId: 'any', units: 2 },
      { date: '2026-01-01', productId: 'missing', units: 2 },
    ],
  }));
  const loaded = loadState(storage);
  assert.equal(loaded.state.products.length, 1);
  const item = loaded.state.products[0];
  assert.equal(item.price, 0);
  assert.equal(item.cost, 0);
  assert.equal(item.commission, 1);
  assert.equal(item.returnRate, 0);
  assert.equal(item.units, 0);
  assert.equal(loaded.state.dailyLog.length, 0);
  assert.equal(loaded.state.settings.language, 'tr');
  assert.equal(loaded.state.settings.targetMargin, 1);
  assert.equal(loaded.state.settings.monthlyGoal, 0);
});

test('version 1 data migrates to version 2 with local mode defaults', () => {
  const migrated = migrateState({
    schemaVersion: 1,
    settings: { language: 'en', onboardingComplete: true },
    products: [],
    dailyLog: [],
  });
  assert.equal(migrated.schemaVersion, SCHEMA_VERSION);
  assert.equal(migrated.settings.mode, 'local');
  assert.equal(migrated.settings.liveImported, false);

  const preserved = migrateState({
    schemaVersion: 1,
    settings: { mode: 'live', liveImported: true },
    products: [],
    dailyLog: [],
  });
  assert.equal(preserved.settings.mode, 'live');
  assert.equal(preserved.settings.liveImported, true);
});

test('future schema versions remain readable', () => {
  const storage = new MemoryStorage();
  storage.setItem(STORAGE_KEY, JSON.stringify({
    ...stateFixture(), schemaVersion: 99, futureField: true,
  }));
  const loaded = loadState(storage);
  assert.equal(loaded.state.schemaVersion, SCHEMA_VERSION);
  assert.equal(loaded.state.products[0].name, 'Test product');
});

test('export then import restores identical data', () => {
  const state = migrateState(stateFixture());
  const json = serializeState(state);
  const restored = parseStateJSON(json);
  assert.deepEqual(restored, state);
});

test('import rejects invalid JSON with a clear code', () => {
  assert.throws(() => parseStateJSON('{ nope'), (error) =>
    error instanceof DataError && error.code === 'invalidJson');
});

test('import rejects structurally invalid files', () => {
  const cases = [
    'null',
    '[]',
    '{"hello":"world"}',
    JSON.stringify({ products: [{ name: 'No financial fields' }] }),
    JSON.stringify({ products: [{ ...product(), commission: 15 }] }),
    JSON.stringify({ products: [product()], dailyLog: [{ date: 'x', productId: 'p1', units: 1 }] }),
    JSON.stringify({ products: [product(), product()] }),
  ];
  for (const input of cases) {
    assert.throws(() => parseStateJSON(input), (error) =>
      error instanceof DataError && ['invalidData', 'missingField', 'invalidNumber'].includes(error.code));
  }
});

test('storage failures are contained', () => {
  const throwing = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); },
  };
  const loaded = loadState(throwing);
  assert.equal(loaded.warning, 'storageUnavailable');
  assert.deepEqual(loaded.state, createDefaultState());
  assert.equal(saveState(stateFixture(), throwing), false);
  assert.equal(resetState(throwing), false);
});

test('reset removes persisted data', () => {
  const storage = new MemoryStorage();
  saveState(stateFixture(), storage);
  assert.equal(resetState(storage), true);
  assert.equal(loadState(storage).state.products.length, 0);
});
