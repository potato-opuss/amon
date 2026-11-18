import { api, query } from './api.js';

/**
 * One small observable store for everything the Live screens need. Views read
 * this synchronously and re-render when `notify()` fires, so no view owns
 * async state of its own.
 */
export const live = {
  auth: 'idle',
  user: null,
  sessionError: null,
  stores: [],
  storesLoaded: false,
  entitlements: null,
  storeId: null,
  views: Object.create(null),
  banner: null,
};

const listeners = new Set();
const inflight = new Map();
const TTL_MS = 45 * 1000;

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notify() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // A broken view must not stop other listeners.
    }
  }
}

export function currentStore() {
  return live.stores.find((store) => store.id === live.storeId) || null;
}

export function viewState(route) {
  return live.views[route] || null;
}

function patchView(route, patch) {
  live.views[route] = { ...(live.views[route] || {}), ...patch };
}

export function invalidate(route = null) {
  if (route) delete live.views[route];
  else live.views = Object.create(null);
  notify();
}

export function resetSession() {
  live.user = null;
  live.sessionError = null;
  live.auth = 'ready';
  live.stores = [];
  live.storesLoaded = false;
  storesErrorAt = 0;
  live.entitlements = null;
  live.storeId = null;
  live.views = Object.create(null);
  notify();
}

let sessionPromise = null;

export function ensureSession({ force = false } = {}) {
  if (!force && live.auth === 'ready') return Promise.resolve();
  if (sessionPromise) return sessionPromise;
  live.auth = 'loading';
  notify();
  sessionPromise = (async () => {
    try {
      const data = await api('/api/auth/session');
      live.user = data.authenticated ? data.user : null;
      live.sessionError = null;
    } catch (error) {
      live.user = null;
      live.sessionError = error.code || 'generic';
    } finally {
      live.auth = 'ready';
      sessionPromise = null;
      notify();
    }
  })();
  return sessionPromise;
}

let storesPromise = null;
let storesErrorAt = 0;
const ERROR_RETRY_MS = 15000;

export function ensureStores({ force = false } = {}) {
  if (!live.user) return Promise.resolve();
  if (!force && live.storesLoaded) return Promise.resolve();
  // A failed load must not trigger a request on every render: wait a moment
  // before trying again unless the seller explicitly asks for a refresh.
  if (!force && storesErrorAt && Date.now() - storesErrorAt < ERROR_RETRY_MS) {
    return Promise.resolve();
  }
  if (!force && storesPromise) return storesPromise;
  storesPromise = (async () => {
    try {
      const data = await api('/api/stores');
      live.stores = Array.isArray(data.stores) ? data.stores : [];
      live.storesLoaded = true;
      live.storesErrorAt = 0;
      storesErrorAt = 0;
      live.banner = null;
      live.entitlements = data.entitlements || null;
      if (!live.stores.some((store) => store.id === live.storeId)) {
        live.storeId = live.stores[0]?.id || null;
      }
    } catch (error) {
      live.banner = error.code || 'generic';
      storesErrorAt = Date.now();
      live.storesErrorAt = storesErrorAt;
    } finally {
      storesPromise = null;
      notify();
    }
  })();
  return storesPromise;
}

const ENDPOINTS = {
  live: () => '/api/live/overview',
  'live/orders': () => '/api/live/orders?limit=100',
  'live/products': () => '/api/live/products',
  'live/loss': () => '/api/live/loss?days=30',
  'live/stock': () => '/api/live/stock',
};

export function isDataRoute(route) {
  return Object.prototype.hasOwnProperty.call(ENDPOINTS, route);
}

export function ensureView(route, { force = false } = {}) {
  if (!ENDPOINTS[route] || !live.user || !live.storeId) return Promise.resolve();
  const cached = live.views[route];
  if (!force && cached?.status === 'ready' && Date.now() - cached.at < TTL_MS) {
    return Promise.resolve();
  }
  if (!force && cached?.status === 'error' && Date.now() - cached.at < ERROR_RETRY_MS) {
    return Promise.resolve();
  }
  if (inflight.has(route)) return inflight.get(route);
  patchView(route, { status: cached?.data ? 'refreshing' : 'loading', error: null });
  notify();
  const promise = (async () => {
    try {
      const data = await api(`${ENDPOINTS[route]()}${query({ storeId: live.storeId })}`);
      if (data?.store?.id) live.storeId = data.store.id;
      if (data?.entitlements) live.entitlements = data.entitlements;
      live.views[route] = { status: 'ready', data, at: Date.now(), error: null };
    } catch (error) {
      live.views[route] = {
        ...(live.views[route] || {}),
        status: 'error',
        at: Date.now(),
        error: error.code || 'generic',
      };
    } finally {
      inflight.delete(route);
      notify();
    }
  })();
  inflight.set(route, promise);
  return promise;
}

export function ensureLive(route) {
  if (route === 'live/login') return ensureSession();
  if (!live.user) {
    return ensureSession().then(() => {
      if (live.user) return ensureStores();
      return undefined;
    });
  }
  if (route === 'live/connect') return ensureStores();
  return ensureStores().then(() => ensureView(route));
}
