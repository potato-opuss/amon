/**
 * Pure live-profit engine, shared by the Worker and the browser. No DOM, no
 * storage, no network. Every amount is an INTEGER minor unit (kuruş).
 *
 * Formula decisions are documented in README ("Profit formula") and
 * PROGRESS.md. Trendyol-funded discounts do not reduce seller revenue;
 * commission is applied to the seller's discounted selling price.
 */

export const STATUS = Object.freeze({
  OPEN: 'open',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  RETURNED: 'returned',
  CANCELLED: 'cancelled',
  SPLIT: 'split',
  PENDING: 'pending',
});

const STATUS_MAP = {
  created: STATUS.OPEN,
  picking: STATUS.OPEN,
  invoiced: STATUS.OPEN,
  shipped: STATUS.IN_TRANSIT,
  atcollectionpoint: STATUS.IN_TRANSIT,
  undelivered: STATUS.IN_TRANSIT,
  delivered: STATUS.DELIVERED,
  returned: STATUS.RETURNED,
  cancelled: STATUS.CANCELLED,
  unsupplied: STATUS.CANCELLED,
  unpacked: STATUS.SPLIT,
  awaiting: STATUS.PENDING,
  verified: STATUS.PENDING,
};

export function mapStatus(status) {
  const key = String(status || '').trim().toLowerCase();
  return STATUS_MAP[key] || STATUS.PENDING;
}

export function isFinal(status) {
  return status === STATUS.DELIVERED || status === STATUS.RETURNED
    || status === STATUS.CANCELLED || status === STATUS.SPLIT;
}

export function countsInTotals(status) {
  return status === STATUS.OPEN || status === STATUS.IN_TRANSIT || status === STATUS.DELIVERED;
}

/** Parse a marketplace decimal into integer minor units without float drift. */
export function toMinor(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  let text = String(value).trim().replace(/\s/g, '');
  if (!text) return null;
  let negative = false;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }
  if (!/^\d*([.,]\d*)?$/.test(text)) return null;
  text = text.replace(',', '.');
  const [whole = '0', fraction = ''] = text.split('.');
  if (!whole && !fraction) return null;
  const padded = `${fraction}00`.slice(0, 3);
  let minor = Number(whole || '0') * 100 + Number(padded.slice(0, 2));
  if (Number(padded[2] || 0) >= 5) minor += 1;
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

export function fromMinor(minor) {
  const value = Number(minor);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value) / 100;
}

export function commissionRateBp(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0) return 0;
  return Math.min(10000, Math.round(rate * 100));
}

function clampRate(bp) {
  const value = Number(bp);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(10000, Math.round(value));
}

function emptyResult(status) {
  return {
    status,
    revenueMinor: 0,
    commissionMinor: 0,
    costMinor: 0,
    shippingMinor: 0,
    adMinor: 0,
    otherMinor: 0,
    profitMinor: 0,
    costMissing: false,
    excluded: status !== STATUS.OPEN && status !== STATUS.IN_TRANSIT && status !== STATUS.DELIVERED
      && status !== STATUS.RETURNED,
  };
}

/**
 * Compute one order line.
 * @param {object} line {quantity, sellerRevenueUnitMinor, commissionRateBp, statusMapped}
 * @param {object|null} product {costMinor, shippingMinor, adMinor, otherMinor, vatOn, vatRateBp, returnRateBp}
 */
export function computeLine({ line, product }) {
  const status = line.statusMapped || mapStatus(line.status);
  const quantity = Math.max(1, Math.trunc(Number(line.quantity) || 1));
  const result = emptyResult(status);
  result.status = status;

  if (status === STATUS.CANCELLED || status === STATUS.SPLIT || status === STATUS.PENDING) {
    return result;
  }

  if (status === STATUS.RETURNED) {
    if (!product) {
      result.costMissing = true;
      result.excluded = true;
      return result;
    }
    const shipping = Math.max(0, Number(product.shippingMinor) || 0);
    const ad = Math.max(0, Number(product.adMinor) || 0);
    const other = Math.max(0, Number(product.otherMinor) || 0);
    result.shippingMinor = shipping * quantity;
    result.adMinor = ad * quantity;
    result.otherMinor = other * quantity;
    result.profitMinor = -(result.shippingMinor + result.adMinor + result.otherMinor);
    return result;
  }

  const sellerRevenueUnit = Math.max(0, Math.trunc(Number(line.sellerRevenueUnitMinor) || 0));
  const commissionUnit = Math.round(sellerRevenueUnit * clampRate(line.commissionRateBp) / 10000);
  let revenueUnit = sellerRevenueUnit;
  if (product?.vatOn) {
    const rateBp = clampRate(product.vatRateBp);
    revenueUnit = Math.round(sellerRevenueUnit * 10000 / (10000 + rateBp));
  }

  if (!product || product.costMinor === null || product.costMinor === undefined) {
    result.costMissing = true;
    result.excluded = true;
    result.revenueMinor = revenueUnit * quantity;
    result.commissionMinor = commissionUnit * quantity;
    return result;
  }

  const cost = Math.max(0, Number(product.costMinor) || 0);
  const shipping = Math.max(0, Number(product.shippingMinor) || 0);
  const ad = Math.max(0, Number(product.adMinor) || 0);
  const other = Math.max(0, Number(product.otherMinor) || 0);
  let profitUnit;
  if (status === STATUS.DELIVERED) {
    profitUnit = revenueUnit - cost - commissionUnit - shipping - ad - other;
  } else {
    const returnRate = clampRate(product.returnRateBp) / 10000;
    profitUnit = Math.round((1 - returnRate) * (revenueUnit - cost - commissionUnit))
      - shipping - ad - other;
  }

  result.revenueMinor = revenueUnit * quantity;
  result.commissionMinor = commissionUnit * quantity;
  result.costMinor = cost * quantity;
  result.shippingMinor = shipping * quantity;
  result.adMinor = ad * quantity;
  result.otherMinor = other * quantity;
  result.profitMinor = profitUnit * quantity;
  return result;
}

export function orderTotals(results) {
  const totals = {
    netProfitMinor: 0,
    revenueMinor: 0,
    commissionMinor: 0,
    costMinor: 0,
    shippingMinor: 0,
    adMinor: 0,
    otherMinor: 0,
    lineCount: results.length,
    includedCount: 0,
    costMissingCount: 0,
    excludedCount: 0,
    pendingCount: 0,
    returnedCount: 0,
    cancelledCount: 0,
  };
  for (const item of results) {
    if (item.status === STATUS.PENDING) totals.pendingCount += 1;
    if (item.status === STATUS.CANCELLED || item.status === STATUS.SPLIT) totals.cancelledCount += 1;
    if (item.status === STATUS.RETURNED) totals.returnedCount += 1;
    if (item.costMissing) totals.costMissingCount += 1;
    if (item.excluded) {
      totals.excludedCount += 1;
      continue;
    }
    totals.includedCount += 1;
    totals.netProfitMinor += item.profitMinor;
    totals.revenueMinor += item.revenueMinor;
    totals.commissionMinor += item.commissionMinor;
    totals.costMinor += item.costMinor;
    totals.shippingMinor += item.shippingMinor;
    totals.adMinor += item.adMinor;
    totals.otherMinor += item.otherMinor;
  }
  return totals;
}
