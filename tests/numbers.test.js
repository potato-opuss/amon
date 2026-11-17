import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDecimal, parsePercentField, parseRate } from '../public/js/numbers.js';
import { formatEditableNumber } from '../public/js/format.js';

test('decimal comma and dot parsing', () => {
  assert.equal(parseDecimal('12,5'), 12.5);
  assert.equal(parseDecimal('12.5'), 12.5);
  assert.equal(parseDecimal('1.234,56'), 1234.56);
  assert.equal(parseDecimal('1,234.56'), 1234.56);
  assert.equal(parseDecimal('₺ 649,90'), 649.9);
  assert.equal(parseDecimal('-14'), -14);
  assert.equal(parseDecimal(',5'), 0.5);
  assert.equal(parseDecimal('1.234.567'), 1234567);
});

test('locale-aware parsing resolves grouping versus decimals', () => {
  assert.equal(parseDecimal('1.499', 'tr'), 1499);
  assert.equal(parseDecimal('1.499', 'en'), 1.499);
  assert.equal(parseDecimal('1,499', 'en'), 1499);
  assert.equal(parseDecimal('1,499', 'tr'), 1.499);
  assert.equal(parseDecimal('12.5', 'tr'), 12.5);
  assert.equal(parseDecimal('0.185', 'tr'), 0.185);
  assert.equal(parseDecimal('1.234,56', 'tr'), 1234.56);
  assert.equal(parseDecimal('1,234.56', 'en'), 1234.56);
  assert.equal(parsePercentField('25,5', 'tr'), 0.255);
  assert.equal(parsePercentField('25.5', 'en'), 0.255);
});

test('editable formatting round-trips without changing values', () => {
  for (const language of ['tr', 'en']) {
    for (const value of [1499, 1499.5, 0.18, 0.185, 100.555, 12500.25]) {
      assert.equal(parseDecimal(formatEditableNumber(value, language, 6), language), value);
    }
  }
});

test('garbage numbers are rejected rather than zeroed', () => {
  for (const value of ['', ' ', 'hello', '12abc', '1,2,3.4', null, undefined, {}, NaN, Infinity]) {
    assert.equal(Number.isNaN(parseDecimal(value)), true, String(value));
  }
});

test('percentage fields and spreadsheet rates', () => {
  assert.equal(parsePercentField('18,5'), 0.185);
  assert.equal(parsePercentField('0'), 0);
  assert.equal(parseRate('18%'), 0.18);
  assert.equal(parseRate('18'), 0.18);
  assert.equal(parseRate('0.18'), 0.18);
  assert.equal(parseRate('1'), 1);
});
