import test from 'node:test';
import assert from 'node:assert/strict';
import { computeProfit } from '../public/js/profit.js';

const close = (actual, expected, epsilon = 1e-9) => {
  assert.equal(Number.isFinite(actual), true, `expected a finite number, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} is not within ${epsilon} of ${expected}`);
};

test('normal case: net, margin and monthly net', () => {
  const result = computeProfit({
    price: 100, cost: 40, commission: 0.15, shipping: 5,
    other: 2, ad: 3, returnRate: 0, units: 10,
  });
  close(result.netPerUnit, 35);
  close(result.margin, 0.35);
  close(result.monthlyNet, 350);
  assert.equal(Object.is(result.netPerUnit, -0), false);
});

test('zero price has a zero margin and does not divide by zero', () => {
  const result = computeProfit({ price: 0, cost: 10, shipping: 2, units: 5 });
  close(result.netPerUnit, -12);
  assert.equal(result.margin, 0);
  close(result.monthlyNet, -60);
});

test('loss-making product keeps an unrounded negative margin', () => {
  const result = computeProfit({
    price: 349, cost: 260, commission: 0.18, shipping: 65,
    other: 6, ad: 35, returnRate: 0.03, units: 40,
  });
  assert.ok(result.netPerUnit < 0);
  assert.ok(result.margin < 0);
  assert.ok(result.monthlyNet < 0);
});

test('100% commission is handled and break-even is null', () => {
  const result = computeProfit({
    price: 100, cost: 40, commission: 1, shipping: 5,
    other: 2, ad: 3, units: 1,
  });
  close(result.netPerUnit, -50);
  assert.equal(result.breakEvenPrice, null);
  assert.equal(result.suggestedPrice, null);
  assert.equal(result.canBreakEven, false);
  assert.equal(result.canHitTarget, false);
});

test('100% return rate loses fees and break-even is null', () => {
  const result = computeProfit({
    price: 100, cost: 40, commission: 0.15, shipping: 5,
    other: 2, ad: 3, returnRate: 1, units: 2,
  });
  close(result.netPerUnit, -10);
  close(result.margin, -0.1);
  assert.equal(result.breakEvenPrice, null);
});

test('huge and non-finite inputs never return NaN or Infinity', () => {
  const result = computeProfit({
    price: 1e308, cost: 1e308, commission: 0.15, shipping: 5,
    other: 2, ad: 3, returnRate: 0, units: 1e308,
  });
  for (const value of [
    result.netPerUnit, result.margin, result.monthlyNet,
    result.breakEvenPrice, result.suggestedPrice,
  ]) {
    assert.ok(Number.isFinite(value), `${value} should be finite`);
    assert.equal(Number.isNaN(value), false);
  }
});

test('malformed inputs degrade safely', () => {
  const result = computeProfit({
    price: NaN, cost: undefined, commission: 'oops', shipping: null,
    other: Infinity, ad: -Infinity, returnRate: 'x', units: NaN,
  });
  assert.equal(result.netPerUnit, 0);
  assert.equal(result.margin, 0);
  assert.equal(result.monthlyNet, 0);
});

test('rates outside 0..1 are clamped', () => {
  const result = computeProfit({
    price: 100, cost: 10, commission: 2, returnRate: -3, units: 1,
  });
  close(result.netPerUnit, -10);
});

test('break-even price produces zero net', () => {
  const input = {
    price: 100, cost: 40, commission: 0.15, shipping: 5,
    other: 2, ad: 3, returnRate: 0.1, units: 1,
  };
  const result = computeProfit(input);
  assert.ok(result.breakEvenPrice > 0);
  const atBreakEven = computeProfit({ ...input, price: result.breakEvenPrice });
  close(atBreakEven.netPerUnit, 0, 1e-7);
});

test('suggested price reaches the target margin', () => {
  const input = {
    price: 100, cost: 40, commission: 0.15, shipping: 5,
    other: 2, ad: 3, returnRate: 0.1, units: 1,
  };
  const result = computeProfit(input, { targetMargin: 0.2 });
  assert.ok(result.suggestedPrice > 0);
  const atTarget = computeProfit({ ...input, price: result.suggestedPrice }, { targetMargin: 0.2 });
  close(atTarget.margin, 0.2, 1e-7);
});

test('impossible target returns null and explains through flags', () => {
  const result = computeProfit(
    { price: 100, cost: 40, commission: 0.7, returnRate: 0.2, units: 1 },
    { targetMargin: 0.25 },
  );
  // denominator = 0.3 * 0.8 = 0.24, which is below the target margin.
  assert.equal(result.suggestedPrice, null);
  assert.equal(result.canHitTarget, false);
});

test('target equal to the denominator returns null', () => {
  const result = computeProfit(
    { price: 100, cost: 10, commission: 0.2, returnRate: 0, units: 1 },
    { targetMargin: 0.8 },
  );
  assert.equal(result.suggestedPrice, null);
});

test('VAT mode converts the sale price before profit math', () => {
  const input = {
    price: 120, cost: 40, commission: 0.15,
    shipping: 5, other: 2, ad: 3, returnRate: 0, units: 10,
  };
  const result = computeProfit(input, { vat: { on: true, rate: 0.2 } });
  close(result.effectivePrice, 100);
  close(result.netPerUnit, 35);
  close(result.margin, 0.35);
  close(result.breakdown.vatAmount, 20);
  const breakEven = computeProfit({ ...input, price: result.breakEvenPrice }, { vat: { on: true, rate: 0.2 } });
  close(breakEven.netPerUnit, 0, 1e-7);
});

test('biggest cost driver is named', () => {
  const adHeavy = computeProfit({
    price: 1000, cost: 100, commission: 0.1, shipping: 10,
    other: 0, ad: 500, returnRate: 0, units: 1,
  });
  assert.equal(adHeavy.biggestCostKey, 'ads');
  const shippingHeavy = computeProfit({
    price: 50, cost: 5, commission: 0.1, shipping: 80,
    other: 0, ad: 1, returnRate: 0, units: 1,
  });
  assert.equal(shippingHeavy.biggestCostKey, 'shipping');
});

test('negative zero never leaks into results', () => {
  const result = computeProfit({
    price: 0, cost: 0, commission: 0, shipping: 0,
    other: 0, ad: 0, returnRate: 0, units: 0,
  });
  assert.equal(Object.is(result.netPerUnit, -0), false);
  assert.equal(Object.is(result.monthlyNet, -0), false);
  assert.equal(Object.is(result.margin, -0), false);
});
