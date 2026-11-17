import { LIMITS } from './config.js';
import { createId } from './storage.js';
import { parseDecimal } from './numbers.js';

function productFromPayload(payload) {
  return {
    id: createId(),
    name: payload.name,
    category: payload.category || '',
    price: payload.price,
    cost: payload.cost,
    commission: payload.commission,
    shipping: payload.shipping ?? 0,
    other: payload.other ?? 0,
    ad: payload.ad ?? 0,
    returnRate: payload.returnRate ?? 0,
    units: payload.units ?? 0,
    stock: payload.stock ?? null,
    lowStockAt: payload.lowStockAt ?? 5,
    note: payload.note || '',
    createdAt: new Date().toISOString(),
  };
}

export function addProduct(state, payload) {
  if (state.products.length >= LIMITS.maxProducts) return { ok: false, reason: 'limit' };
  const product = productFromPayload(payload);
  state.products.push(product);
  return { ok: true, product };
}

export function updateProduct(state, id, payload) {
  const index = state.products.findIndex((product) => product.id === id);
  if (index === -1) return { ok: false, reason: 'missing' };
  const existing = state.products[index];
  state.products[index] = {
    ...existing,
    ...payload,
    id: existing.id,
    createdAt: existing.createdAt,
  };
  return { ok: true, product: state.products[index] };
}

export function duplicateProduct(state, id, suffix) {
  if (state.products.length >= LIMITS.maxProducts) return { ok: false, reason: 'limit' };
  const source = state.products.find((product) => product.id === id);
  if (!source) return { ok: false, reason: 'missing' };
  const copy = {
    ...source,
    id: createId(),
    name: `${source.name}${suffix}`.slice(0, LIMITS.maxNameLength),
    createdAt: new Date().toISOString(),
  };
  const index = state.products.indexOf(source);
  state.products.splice(index + 1, 0, copy);
  return { ok: true, product: copy };
}

export function deleteProduct(state, id) {
  const index = state.products.findIndex((product) => product.id === id);
  if (index === -1) return { ok: false };
  const product = state.products[index];
  const entries = state.dailyLog.filter((entry) => entry.productId === id);
  state.products.splice(index, 1);
  state.dailyLog = state.dailyLog.filter((entry) => entry.productId !== id);
  return { ok: true, snapshot: { index, product, entries } };
}

export function restoreProduct(state, snapshot) {
  if (!snapshot || state.products.some((product) => product.id === snapshot.product.id)) return false;
  const index = Math.min(snapshot.index, state.products.length);
  state.products.splice(index, 0, snapshot.product);
  const entryKeys = new Set(state.dailyLog.map((entry) => `${entry.date}|${entry.productId}`));
  for (const entry of snapshot.entries) {
    if (!entryKeys.has(`${entry.date}|${entry.productId}`)) state.dailyLog.push(entry);
  }
  state.dailyLog.sort((a, b) =>
    a.date === b.date ? a.productId.localeCompare(b.productId) : a.date.localeCompare(b.date));
  return true;
}

export function setProductPrice(state, id, value) {
  const price = parseDecimal(value);
  if (!Number.isFinite(price) || price <= 0) return { ok: false };
  const product = state.products.find((item) => item.id === id);
  if (!product) return { ok: false };
  product.price = price;
  return { ok: true, product };
}
