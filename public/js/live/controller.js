import { showToast, confirmDialog } from '../ui.js';
import { createTranslator } from '../i18n.js';
import {
  connectStore, deleteAccount, disconnectStore, errorKey, importProducts, loadMoreOrders,
  login, logout, updateAccount,
} from './actions.js';
import { ensureLive, ensureView, invalidate, live, notify } from './store.js';
import { openCostDialog } from './dialogs.js';
import { loginView } from './views/login.js';
import { connectView } from './views/connect.js';
import { overviewView } from './views/overview.js';
import { ordersView } from './views/orders.js';
import { productsView } from './views/products.js';
import { lossView } from './views/loss.js';
import { stockView } from './views/stock.js';
import { settingsView } from './views/settings.js';
import { privacyView } from './views/privacy.js';

const VIEWS = {
  live: overviewView,
  'live/login': loginView,
  'live/connect': connectView,
  'live/orders': ordersView,
  'live/products': productsView,
  'live/loss': lossView,
  'live/stock': stockView,
  'live/settings': settingsView,
  'live/privacy': privacyView,
};

export { ensureLive };

const hooks = {
  getState: () => null,
  persist: () => true,
};

export function isLiveRoute(route) {
  return Object.prototype.hasOwnProperty.call(VIEWS, route);
}

export function setLiveHooks(next) {
  Object.assign(hooks, next);
}

function translator() {
  return createTranslator(hooks.getState()?.settings?.language || 'tr');
}

function go(route) {
  const hash = `#/${route}`;
  if (window.location.hash === hash) notify();
  else window.location.hash = hash;
}

function toastError(error) {
  showToast(translator()(errorKey(error)), { type: 'error' });
}

function t() {
  return translator();
}

export function renderLive(ctx, route) {
  if (route === 'live/login') return loginView(ctx);
  if (live.auth === 'loading') return overviewView(ctx);
  if (!live.user) return loginView(ctx);
  if (live.sessionError === 'backend_not_configured') return loginView(ctx);
  return VIEWS[route](ctx);
}

function localInput(state) {
  const vat = state.settings.vat || { on: false, rate: 0 };
  return (product) => ({
    name: product.name,
    barcode: product.barcode || null,
    merchantSku: product.sku || null,
    costMinor: Math.round((Number(product.cost) || 0) * 100),
    shippingMinor: Math.round((Number(product.shipping) || 0) * 100),
    adMinor: Math.round((Number(product.ad) || 0) * 100),
    otherMinor: Math.round((Number(product.other) || 0) * 100),
    vatOn: Boolean(vat.on),
    vatRateBp: Math.round((Number(vat.rate) || 0) * 10000),
    returnRateBp: Math.round((Number(product.returnRate) || 0) * 10000),
    stock: Math.max(0, Math.floor(Number(product.stock) || 0)),
    lowStockAt: Math.max(0, Math.floor(Number(product.lowStockAt) || 0)),
  });
}

async function importLocal() {
  const language = translator();
  const state = hooks.getState();
  if (!state || !live.storeId) return;
  if (state.settings.liveImported) {
    showToast(language('live.products.importAlready'), { type: 'info' });
    return;
  }
  if (!state.products.length) {
    showToast(language('live.products.importNone'), { type: 'info' });
    return;
  }
  const confirmed = await confirmDialog({
    title: language('live.products.importConfirm'),
    body: language('live.products.importBody', { count: state.products.length }),
    confirmLabel: language('live.products.import'),
    cancelLabel: language('common.cancel'),
    closeLabel: language('common.close'),
  });
  if (!confirmed) return;
  const rows = state.products.map(localInput(state));
  let imported = 0;
  let skipped = 0;
  try {
    for (let i = 0; i < rows.length; i += 200) {
      const result = await importProducts(live.storeId, rows.slice(i, i + 200));
      imported += result.imported || 0;
      skipped += result.skipped || 0;
    }
    state.settings.liveImported = true;
    hooks.persist();
    notify();
    showToast(language('live.products.importDone', { imported, skipped }), {
      type: skipped ? 'info' : 'success',
    });
  } catch (error) {
    toastError(error);
  }
}

function handleClick(target) {
  const action = target.dataset.action;
  if (!action || !action.startsWith('live-') && action !== 'set-mode' && action !== 'go') return false;
  if (target.dataset.busy === 'true') return true;

  if (action === 'go') {
    go(target.dataset.route);
    return true;
  }
  if (action === 'live-refresh') {
    const route = target.dataset.route;
    if (route) ensureView(route, { force: true });
    return true;
  }
  if (action === 'live-logout') {
    logout().then(() => {
      go('live/login');
      showToast(t()('live.logoutDone'), { type: 'success' });
    }).catch(toastError);
    return true;
  }
  if (action === 'live-load-more') {
    loadMoreOrders().catch(toastError);
    return true;
  }
  if (action === 'live-edit-product') {
    const state = live.views['live/products'];
    const product = state?.data?.products?.find((row) => row.id === target.dataset.productId);
    if (product) {
      openCostDialog({
        t: t(), product, storeId: live.storeId,
        onSaved: () => invalidate(),
      });
    }
    return true;
  }
  if (action === 'live-add-unmatched') {
    openCostDialog({
      t: t(),
      product: { name: target.dataset.name || '', barcode: target.dataset.barcode || '' },
      storeId: live.storeId,
      onSaved: () => invalidate(),
    });
    return true;
  }
  if (action === 'live-import-local') {
    importLocal();
    return true;
  }
  if (action === 'live-upgrade') {
    showToast(t()('live.settings.upgradeSoon'), { type: 'info' });
    return true;
  }
  if (action === 'live-disconnect') {
    const language = t();
    confirmDialog({
      title: language('live.settings.disconnectConfirm'),
      body: language('live.settings.disconnectConfirmBody'),
      confirmLabel: language('live.settings.disconnect'),
      cancelLabel: language('common.cancel'),
      danger: true,
      closeLabel: language('common.close'),
    }).then((ok) => {
      if (!ok) return;
      return disconnectStore(target.dataset.storeId).then(() => {
        showToast(language('live.settings.disconnected'), { type: 'success' });
      });
    }).catch(toastError);
    return true;
  }
  if (action === 'live-delete-account') {
    const language = t();
    confirmDialog({
      title: language('live.settings.deleteConfirm'),
      body: language('live.settings.deleteConfirmBody'),
      confirmLabel: language('live.settings.delete'),
      cancelLabel: language('common.cancel'),
      danger: true,
      closeLabel: language('common.close'),
    }).then((ok) => {
      if (!ok) return;
      return deleteAccount().then(() => {
        go('live/login');
        showToast(language('live.settings.deleted'), { type: 'success' });
      });
    }).catch(toastError);
    return true;
  }
  return false;
}

async function submitLogin(form) {
  const language = t();
  const input = form.querySelector('#live-login-code');
  const error = form.querySelector('.field-error');
  const code = String(input?.value || '').trim();
  if (!/^\d{6}$/.test(code)) {
    if (error) {
      error.textContent = language('live.login.invalid');
      error.hidden = false;
    }
    input?.focus();
    return;
  }
  try {
    await login(code);
    go('live');
  } catch (submitError) {
    toastError(submitError);
    if (error) {
      error.textContent = language(errorKey(submitError));
      error.hidden = false;
    }
  }
}

async function submitConnect(form) {
  const language = t();
  const value = (id) => form.querySelector(`#${id}`)?.value || '';
  const payload = {
    sellerId: value('live-seller-id').trim(),
    apiKey: value('live-api-key'),
    apiSecret: value('live-api-secret'),
    name: value('live-store-name').trim(),
    environment: value('live-environment') || 'prod',
  };
  const error = form.querySelector('.field-error');
  try {
    await connectStore(payload);
    form.reset();
    showToast(language('live.connect.success'), { type: 'success' });
    go('live');
  } catch (submitError) {
    if (error) {
      error.textContent = language(errorKey(submitError));
      error.hidden = false;
    }
    toastError(submitError);
  }
}

async function submitQuiet(form) {
  const language = t();
  try {
    await updateAccount({
      quietStart: Number(form.querySelector('#live-quiet-start')?.value || 0),
      quietEnd: Number(form.querySelector('#live-quiet-end')?.value || 0),
      alertsMuted: Boolean(form.querySelector('#live-alerts-muted')?.checked),
    });
    showToast(language('live.settings.saved'), { type: 'success' });
  } catch (submitError) {
    toastError(submitError);
  }
}

export function handleLiveSubmit(form, event) {
  if (form.id === 'live-login-form') {
    event.preventDefault();
    submitLogin(form);
    return true;
  }
  if (form.id === 'live-connect-form') {
    event.preventDefault();
    submitConnect(form);
    return true;
  }
  if (form.id === 'live-settings-form') {
    event.preventDefault();
    submitQuiet(form);
    return true;
  }
  return false;
}

export function handleLiveClick(target) {
  return handleClick(target);
}
