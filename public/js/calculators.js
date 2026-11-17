import { LIMITS } from './config.js';
import { parseDecimal } from './numbers.js';

function number(value) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function fail(code) {
  return { ok: false, code };
}

function done(value, extra = {}) {
  if (!Number.isFinite(value) || Math.abs(value) > LIMITS.maxNumeric) return fail('tooLarge');
  return { ok: true, value, ...extra };
}

/** Total ad spend divided by the units those ads sold. */
export function adCostPerUnit(spendInput, unitsInput) {
  const spend = number(spendInput);
  const units = number(unitsInput);
  if (spend === null || units === null) return fail('invalid');
  if (spend < 0 || units < 0) return fail('negative');
  if (units === 0) return fail('needUnits');
  if (!Number.isInteger(units)) return fail('wholeUnits');
  if (spend > LIMITS.maxNumeric) return fail('tooLarge');
  return done(spend / units);
}

/** Returned orders divided by all orders, as a fraction and a percentage. */
export function returnRate(ordersInput, returnedInput) {
  const orders = number(ordersInput);
  const returned = number(returnedInput);
  if (orders === null || returned === null) return fail('invalid');
  if (orders < 0 || returned < 0) return fail('negative');
  if (orders === 0) return fail('needOrders');
  if (!Number.isInteger(orders) || !Number.isInteger(returned)) return fail('wholeUnits');
  if (returned > orders) return fail('returnedTooMany');
  const value = returned / orders;
  return done(value, { percent: value * 100 });
}

/** Commission charged divided by the sale price, as a fraction and percent. */
export function commissionPercent(feeInput, priceInput) {
  const fee = number(feeInput);
  const price = number(priceInput);
  if (fee === null || price === null) return fail('invalid');
  if (fee < 0 || price < 0) return fail('negative');
  if (price === 0) return fail('needPrice');
  if (fee > price) return fail('feeAbovePrice');
  const value = fee / price;
  return done(value, { percent: value * 100 });
}

/**
 * Friendly, non-blocking hints for numbers that deserve a second look.
 * Inputs use the same fractions as computeProfit: 18% -> 0.18.
 */
export function productWarnings(input = {}) {
  const price = number(input.price) ?? 0;
  const cost = number(input.cost) ?? 0;
  const commission = number(input.commission) ?? 0;
  const rate = number(input.returnRate) ?? 0;
  const warnings = [];
  if (price === 0) warnings.push('priceZero');
  if (price > 0 && cost > price) warnings.push('costAbovePrice');
  if (commission > 0.4) warnings.push('commissionHigh');
  if (rate > 0.5) warnings.push('returnHigh');
  return warnings;
}

export function calculatorValue(kind, ...args) {
  if (kind === 'ad') return adCostPerUnit(...args);
  if (kind === 'return') return returnRate(...args);
  if (kind === 'commission') return commissionPercent(...args);
  return fail('invalid');
}
