import { hasKey } from '../i18n.js';
import { api, query } from './api.js';
import {
  ensureStores, invalidate, live, notify, resetSession,
} from './store.js';

function internalStoreId() {
  return live.storeId;
}

export function errorKey(error) {
  const code = error?.code || 'generic';
  const key = `live.error.${code}`;
  return hasKey(key) ? key : 'live.error.generic';
}

export async function login(code) {
  const data = await api('/api/auth/login', { method: 'POST', body: { code } });
  live.auth = 'ready';
  live.user = data.user;
  live.sessionError = null;
  live.storesLoaded = false;
  live.views = Object.create(null);
  notify();
  await ensureStores({ force: true });
  return data.user;
}

export async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } finally {
    resetSession();
  }
}

export async function connectStore(input) {
  const data = await api('/api/stores/connect', { method: 'POST', body: input });
  live.storesLoaded = false;
  await ensureStores({ force: true });
  if (data?.store?.id) live.storeId = data.store.id;
  invalidate();
  notify();
  return data.store;
}

export async function disconnectStore(storeId) {
  await api(`/api/stores/${encodeURIComponent(storeId)}/disconnect`, { method: 'POST' });
  live.stores = live.stores.filter((store) => store.id !== storeId);
  if (live.storeId === storeId) {
    live.storeId = live.stores[0]?.id || null;
  }
  live.storesLoaded = false;
  await ensureStores({ force: true });
  invalidate();
}

export async function createProduct(input) {
  const data = await api('/api/products', { method: 'POST', body: input });
  invalidate();
  return data.product;
}

export async function updateProduct(productId, patch) {
  const data = await api(`/api/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: patch,
  });
  invalidate();
  return data.product;
}

export async function removeProduct(productId) {
  await api(`/api/products/${encodeURIComponent(productId)}`, { method: 'DELETE' });
  invalidate();
}

export async function importProducts(storeId, products) {
  const data = await api('/api/products/import', {
    method: 'POST',
    body: { storeId, products },
  });
  invalidate();
  return data;
}

export async function updateAccount(patch) {
  const data = await api('/api/account', { method: 'PATCH', body: patch });
  live.user = data.user;
  notify();
  return data.user;
}

export async function deleteAccount() {
  await api('/api/account', { method: 'DELETE', body: { confirm: true } });
  resetSession();
}

export async function loadMoreOrders() {
  const view = live.views['live/orders'];
  if (!view?.data || view.data.orders.length >= view.data.total) return;
  const data = await api(`/api/live/orders${query({
    storeId: internalStoreId(),
    limit: view.data.limit || 100,
    offset: view.data.orders.length,
  })}`);
  view.data = {
    ...view.data,
    orders: [...view.data.orders, ...data.orders],
    total: data.total,
  };
  notify();
}
