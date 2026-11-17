import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adCostPerUnit, calculatorValue, commissionPercent, productWarnings, returnRate,
} from '../public/js/calculators.js';

test('ad cost per unit divides spend by sold units', () => {
  assert.deepEqual(adCostPerUnit(500, 100), { ok: true, value: 5 });
  assert.equal(adCostPerUnit('250', '50').value, 5);
});

test('ad cost handles empty, zero and absurd inputs', () => {
  assert.equal(adCostPerUnit('', 10).code, 'invalid');
  assert.equal(adCostPerUnit(500, 0).code, 'needUnits');
  assert.equal(adCostPerUnit(-1, 10).code, 'negative');
  assert.equal(adCostPerUnit(500, 2.5).code, 'wholeUnits');
  assert.equal(adCostPerUnit(1e13, 1).code, 'tooLarge');
  assert.equal(adCostPerUnit('abc', 10).code, 'invalid');
});

test('return rate returns a fraction and a percentage', () => {
  const result = returnRate(100, 8);
  assert.equal(result.ok, true);
  assert.equal(result.value, 0.08);
  assert.equal(result.percent, 8);
});

test('return rate rejects impossible and empty combinations', () => {
  assert.equal(returnRate(0, 0).code, 'needOrders');
  assert.equal(returnRate(10, 11).code, 'returnedTooMany');
  assert.equal(returnRate(10, 2.5).code, 'wholeUnits');
  assert.equal(returnRate('', 2).code, 'invalid');
  assert.equal(returnRate(10, -1).code, 'negative');
});

test('commission helper finds the percentage from fee and price', () => {
  const result = commissionPercent(90, 500);
  assert.equal(result.ok, true);
  assert.equal(result.value, 0.18);
  assert.equal(result.percent, 18);
  assert.equal(commissionPercent(0, 500).percent, 0);
});

test('commission helper handles zero, fee above price and bad input', () => {
  assert.equal(commissionPercent(10, 0).code, 'needPrice');
  assert.equal(commissionPercent(600, 500).code, 'feeAbovePrice');
  assert.equal(commissionPercent(null, 500).code, 'invalid');
  assert.equal(commissionPercent(10, -5).code, 'negative');
});

test('calculatorValue dispatches known kinds only', () => {
  assert.equal(calculatorValue('ad', 100, 10).value, 10);
  assert.equal(calculatorValue('return', 10, 1).percent, 10);
  assert.equal(calculatorValue('commission', 20, 100).percent, 20);
  assert.equal(calculatorValue('unknown', 1, 2).code, 'invalid');
});

test('product warnings flag only genuinely suspicious values', () => {
  assert.deepEqual(productWarnings({ price: 100, cost: 50, commission: 0.18, returnRate: 0.05 }), []);
  assert.deepEqual(productWarnings({ price: 0, cost: 50, commission: 0.18, returnRate: 0.05 }), ['priceZero']);
  assert.deepEqual(productWarnings({ price: 100, cost: 120, commission: 0.18, returnRate: 0.05 }), ['costAbovePrice']);
  assert.deepEqual(productWarnings({ price: 100, cost: 50, commission: 0.41, returnRate: 0.05 }), ['commissionHigh']);
  assert.deepEqual(productWarnings({ price: 100, cost: 50, commission: 0.4, returnRate: 0.51 }), ['returnHigh']);
});

test('product warnings tolerate missing and non-numeric values', () => {
  assert.deepEqual(productWarnings(), ['priceZero']);
  assert.deepEqual(productWarnings({ price: 'abc', cost: null, commission: undefined, returnRate: '' }), ['priceZero']);
});
