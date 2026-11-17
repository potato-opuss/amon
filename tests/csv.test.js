import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDelimiter, parseDelimited, parseTable, productsToCsv,
} from '../public/js/csv.js';

test('detectDelimiter prefers tabs, then semicolons, then commas', () => {
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',');
});

test('parseDelimited handles quoted fields, escaped quotes and newlines', () => {
  const rows = parseDelimited('name,price,note\r\n"Shirt, blue",649.9,"He said ""hi""\nand left"', ',');
  assert.deepEqual(rows, [
    ['name', 'price', 'note'],
    ['Shirt, blue', '649.9', 'He said "hi"\nand left'],
  ]);
});

test('parseTable supports semicolon data with decimal commas', () => {
  const table = parseTable('Ürün;Fiyat;Maliyet\nTişört;649,90;185,50');
  assert.equal(table.delimiter, ';');
  assert.deepEqual(table.rows[1], ['Tişört', '649,90', '185,50']);
});

test('empty lines are dropped but empty cells are preserved', () => {
  const rows = parseDelimited('a,b\n\n1,', ',');
  assert.deepEqual(rows, [['a', 'b'], ['1', '']]);
});

test('productsToCsv quotes notes and exports percentages', () => {
  const csv = productsToCsv([{
    name: 'Mug, large',
    category: 'Home',
    price: 349.9,
    cost: 95,
    commission: 0.18,
    shipping: 30,
    other: 6,
    ad: 8,
    returnRate: 0.025,
    units: 65,
    stock: 120,
    lowStockAt: 10,
    note: 'Says "hello"\ncarefully',
    createdAt: '2026-01-01T00:00:00.000Z',
  }]);
  const rows = parseDelimited(csv, ',');
  assert.equal(rows[0][0], 'name');
  assert.equal(rows[1][0], 'Mug, large');
  assert.equal(rows[1][4], '18');
  assert.equal(rows[1][8], '2.5');
  assert.equal(rows[1][12], 'Says "hello"\ncarefully');
});
