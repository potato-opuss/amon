import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoMapping, looksLikeHeader, mapRows,
} from '../public/js/bulk.js';

const HEADER = ['Ürün', 'Fiyat', 'Maliyet', 'Komisyon', 'Kargo', 'İade Oranı', 'Stok', 'Adet'];
const DATA = [
  HEADER,
  ['Tişört', '649,90', '185', '18', '45', '5', '10', '42'],
  ['Kupa', 'abc', '95', '15', '30', '0', '', '5'],
];

test('header detection and alias mapping work in Turkish', () => {
  assert.equal(looksLikeHeader(DATA), true);
  const mapping = autoMapping(DATA, true);
  assert.deepEqual(mapping, ['name', 'price', 'cost', 'commission', 'shipping', 'returnRate', 'stock', 'units']);
});

test('headerless data gets a sensible positional mapping', () => {
  const mapping = autoMapping([['Tişört', '649,90', '185', '18']], false);
  assert.deepEqual(mapping, ['name', 'price', 'cost', 'commission']);
});

test('mapRows parses decimal commas and percentages', () => {
  const result = mapRows(DATA, autoMapping(DATA, true), { hasHeader: true });
  assert.equal(result.ok, true);
  assert.equal(result.valid.length, 1);
  assert.equal(result.invalid.length, 1);
  const payload = result.valid[0].payload;
  assert.equal(payload.name, 'Tişört');
  assert.equal(payload.price, 649.9);
  assert.equal(payload.cost, 185);
  assert.equal(payload.commission, 0.18);
  assert.equal(payload.shipping, 45);
  assert.equal(payload.returnRate, 0.05);
  assert.equal(payload.stock, 10);
  assert.equal(payload.units, 42);
});

test('missing and duplicated mappings are rejected', () => {
  const missing = mapRows(DATA, ['name', null, 'cost'], { hasHeader: true });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'bulk.mappingRequired');

  const duplicate = mapRows(DATA, ['name', 'name', 'price', 'cost'], { hasHeader: true });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.error, 'bulk.duplicateMapping');
});

test('blank optional stock stays untracked; invalid integers are rejected', () => {
  const rows = [
    ['name', 'price', 'cost', 'stock', 'units'],
    ['A', '10', '5', '', '1'],
    ['B', '10', '5', '2', '1,5'],
    ['C', '10', '5', '2', '3'],
  ];
  const mapping = ['name', 'price', 'cost', 'stock', 'units'];
  const result = mapRows(rows, mapping, { hasHeader: true });
  assert.equal(result.valid[0].payload.stock, null);
  assert.equal(result.valid.length, 2);
  assert.equal(result.invalid.length, 1);
  assert.ok(result.invalid[0].errors.includes('bulk.reason.notInteger'));
});

test('exported CSV headers auto-map back into the bulk importer', () => {
  const header = [
    'name', 'category', 'price', 'cost', 'commission_percent', 'shipping',
    'other', 'ad', 'return_percent', 'units', 'stock', 'low_stock_at',
    'note', 'created_at',
  ];
  const mapping = autoMapping([header, ['A', 'B', '10', '5', '18', '1', '0', '0', '2', '3', '4', '1', '', '']], true);
  assert.deepEqual(mapping, [
    'name', 'category', 'price', 'cost', 'commission', 'shipping',
    'other', 'ad', 'returnRate', 'units', 'stock', 'lowStockAt', 'note', null,
  ]);
});

test('locale-aware import reads Turkish grouping separators', () => {
  const rows = [
    ['name', 'price', 'cost', 'units'],
    ['A', '1.499', '185', '1.000'],
  ];
  const result = mapRows(rows, ['name', 'price', 'cost', 'units'], {
    hasHeader: true,
    language: 'tr',
  });
  assert.equal(result.valid.length, 1);
  assert.equal(result.valid[0].payload.price, 1499);
  assert.equal(result.valid[0].payload.units, 1000);
});

test('percentage cells accept percent points, percent signs and fractions', () => {
  const rows = [
    ['name', 'price', 'cost', 'commission', 'returnRate'],
    ['A', '10', '5', '18', '5'],
    ['B', '10', '5', '18%', '0,5'],
    ['C', '10', '5', '0,18', '0.18'],
  ];
  const result = mapRows(rows, ['name', 'price', 'cost', 'commission', 'returnRate'], {
    hasHeader: true,
    language: 'tr',
  });
  assert.equal(result.valid.length, 3);
  assert.equal(result.valid[0].payload.commission, 0.18);
  assert.equal(result.valid[1].payload.commission, 0.18);
  assert.equal(result.valid[2].payload.commission, 0.18);
  assert.equal(result.valid[1].payload.returnRate, 0.5);
  assert.equal(result.valid[2].payload.returnRate, 0.18);
});

test('row numbers account for the header row', () => {
  const rows = [
    ['name', 'price', 'cost'],
    ['A', '10', '5'],
    ['B', '-1', '5'],
  ];
  const result = mapRows(rows, ['name', 'price', 'cost'], { hasHeader: true });
  assert.equal(result.valid[0].number, 2);
  assert.equal(result.invalid[0].number, 3);
  assert.ok(result.invalid[0].errors.includes('bulk.reason.notPositive'));
});
