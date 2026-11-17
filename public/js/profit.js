import { LIMITS } from './config.js';
import { clamp, parseDecimal } from './numbers.js';

const EPSILON = 1e-12;
const MAX = LIMITS.maxNumeric;

function safeNumber(value, fallback = 0) {
  const parsed = typeof value === 'number' ? value : parseDecimal(value);
  if (!Number.isFinite(parsed)) return fallback;
  return clamp(parsed, -MAX, MAX);
}

function safeRate(value) {
  const parsed = safeNumber(value, 0);
  return clamp(parsed, 0, 1);
}

function safeUnits(value) {
  return Math.max(0, safeNumber(value, 0));
}

function clean(value) {
  if (!Number.isFinite(value)) return 0;
  if (Object.is(value, -0) || Math.abs(value) < EPSILON) return 0;
  return value;
}

function vatFactor(vat) {
  if (!vat || !vat.on) return { factor: 1, rate: 0 };
  const rate = safeRate(vat.rate);
  return { factor: 1 + rate, rate };
}

/**
 * Pure per-product profit math. All monetary values are in the seller's
 * currency. Commission and returnRate are fractions (18% -> 0.18).
 *
 * VAT mode converts only the sale price to its VAT-exclusive value. Costs and
 * fees are assumed to be net of recoverable VAT.
 */
export function computeProfit(input = {}, options = {}) {
  const grossPrice = safeNumber(input.price);
  const cost = safeNumber(input.cost);
  const commissionRate = safeRate(input.commission);
  const shipping = safeNumber(input.shipping);
  const other = safeNumber(input.other);
  const ad = safeNumber(input.ad);
  const returnRate = safeRate(input.returnRate);
  const units = safeUnits(input.units);
  const targetMargin = safeNumber(options.targetMargin, 0);
  const vat = vatFactor(options.vat);

  const price = grossPrice / vat.factor;
  const commission = price * commissionRate;
  const retained = (1 - returnRate) * (price - cost - commission);
  const netPerUnit = clean(retained - shipping - other - ad);
  const margin = price > 0 ? clean(netPerUnit / price) : 0;
  const monthlyNet = clean(netPerUnit * units);

  const denominator = (1 - returnRate) * (1 - commissionRate);
  const numerator = (1 - returnRate) * cost + shipping + other + ad;
  const canBreakEven = denominator > EPSILON;
  const breakEvenNet = canBreakEven ? numerator / denominator : null;
  const breakEvenPrice =
    breakEvenNet !== null && Number.isFinite(breakEvenNet)
      ? clean(breakEvenNet * vat.factor)
      : null;

  const targetDenominator = denominator - targetMargin;
  const canHitTarget = targetDenominator > EPSILON;
  const targetNet = canHitTarget ? numerator / targetDenominator : null;
  const suggestedPrice =
    targetNet !== null && Number.isFinite(targetNet)
      ? clean(targetNet * vat.factor)
      : null;

  const grossMarginBeforeReturns = price - cost - commission;
  const returns = returnRate * grossMarginBeforeReturns;
  const breakdown = {
    revenue: clean(price),
    cost: clean(cost),
    commission: clean(commission),
    shipping: clean(shipping),
    other: clean(other),
    ads: clean(ad),
    returns: clean(returns),
    profit: netPerUnit,
    vatAmount: clean(grossPrice - price),
  };

  const drivers = [
    ['cost', cost],
    ['commission', commission],
    ['shipping', shipping],
    ['ads', ad],
    ['other', other],
    ['returns', Math.max(0, returns)],
  ];
  let biggestCostKey = null;
  let biggest = 0;
  for (const [key, amount] of drivers) {
    if (amount > biggest) {
      biggest = amount;
      biggestCostKey = key;
    }
  }

  return {
    netPerUnit,
    margin,
    monthlyNet,
    grossPrice: clean(grossPrice),
    effectivePrice: clean(price),
    vatRate: vat.rate,
    targetMargin: clean(targetMargin),
    breakEvenPrice,
    suggestedPrice,
    canBreakEven,
    canHitTarget,
    breakdown,
    biggestCostKey,
  };
}

export function formatRateLimit(rate) {
  return clamp(safeRate(rate), 0, 1);
}
