import { HttpError } from './http.js';

const MAX_MINOR = 1_000_000_000_000;

function text(value, max) {
  if (value === null || value === undefined) return null;
  const clean = String(value).trim().slice(0, max);
  return clean || null;
}

function minor(value, { allowNull = false, fallback = 0 } = {}) {
  if (value === null || value === undefined || value === '') {
    if (allowNull) return null;
    return fallback;
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || number > MAX_MINOR) {
    throw new HttpError(400, 'amount_invalid');
  }
  return number;
}

function bounded(value, min, max, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new HttpError(400, 'number_invalid');
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function productInput(body) {
  const name = text(body.name, 200);
  if (!name) throw new HttpError(400, 'name_required');
  const barcode = text(body.barcode, 64);
  const sku = text(body.merchantSku ?? body.sku, 120);
  return {
    name,
    barcode,
    sku,
    costMinor: minor(body.costMinor, { allowNull: true }),
    shippingMinor: minor(body.shippingMinor),
    adMinor: minor(body.adMinor),
    otherMinor: minor(body.otherMinor),
    vatOn: body.vatOn === true ? 1 : 0,
    vatRateBp: bounded(body.vatRateBp, 0, 10000, 2000),
    returnRateBp: bounded(body.returnRateBp, 0, 10000, 0),
    stock: bounded(body.stock, 0, 10_000_000, 0),
    lowStockAt: bounded(body.lowStockAt, 0, 10_000_000, 5),
  };
}

export function productPatch(existing, body) {
  const merged = {
    name: body.name === undefined ? existing.name : text(body.name, 200),
    barcode: body.barcode === undefined ? existing.barcode : text(body.barcode, 64),
    sku: body.merchantSku === undefined && body.sku === undefined
      ? existing.merchant_sku : text(body.merchantSku ?? body.sku, 120),
    costMinor: body.costMinor === undefined
      ? existing.cost_minor : minor(body.costMinor, { allowNull: true }),
    shippingMinor: body.shippingMinor === undefined
      ? existing.shipping_minor : minor(body.shippingMinor),
    adMinor: body.adMinor === undefined ? existing.ad_minor : minor(body.adMinor),
    otherMinor: body.otherMinor === undefined ? existing.other_minor : minor(body.otherMinor),
    vatOn: body.vatOn === undefined ? existing.vat_on : (body.vatOn === true ? 1 : 0),
    vatRateBp: body.vatRateBp === undefined
      ? existing.vat_rate_bp : bounded(body.vatRateBp, 0, 10000, existing.vat_rate_bp),
    returnRateBp: body.returnRateBp === undefined
      ? existing.return_rate_bp : bounded(body.returnRateBp, 0, 10000, existing.return_rate_bp),
    stock: body.stock === undefined
      ? existing.stock : bounded(body.stock, 0, 10_000_000, existing.stock),
    lowStockAt: body.lowStockAt === undefined
      ? existing.low_stock_at : bounded(body.lowStockAt, 0, 10_000_000, existing.low_stock_at),
  };
  if (!merged.name) throw new HttpError(400, 'name_required');
  return merged;
}
