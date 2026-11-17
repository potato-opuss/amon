import { BRAND, LIMITS, getTagline } from './config.js';
import { loadState, saveState } from './storage.js';
import { createTranslator } from './i18n.js';
import { formatDate, formatMoney, formatPercent } from './format.js';
import { el } from './dom.js';
import { renderShell } from './shell.js';
import { button, emptyState, initToasts, showToast } from './ui.js';
import { computeProfit } from './profit.js';
import { openProductForm } from './product-form.js';
import {
  addProduct, deleteProduct, duplicateProduct, restoreProduct, setProductPrice, updateProduct,
} from './product-actions.js';
import * as dashboardView from './views/dashboard.js';
import * as productsView from './views/products.js';
import * as reportView from './views/report.js';
import * as settingsView from './views/settings.js';

const loaded = loadState();
let state = loaded.state;
let warning = loaded.warning;
let hasRendered = false;

const viewRenderers = {
  dashboard: dashboardView.render,
  products: productsView.render,
  report: reportView.render,
  settings: settingsView.render,
};

function routeFromHash() {
  const match = /^#\/([a-z-]+)/.exec(window.location.hash);
  return match && Object.prototype.hasOwnProperty.call(viewRenderers, match[1])
    ? match[1]
    : 'dashboard';
}

let currentRoute = routeFromHash();

function translator() {
  return createTranslator(state.settings.language);
}

function buildContext() {
  const t = translator();
  return {
    t,
    state,
    language: state.settings.language,
    currency: state.settings.currency,
    theme: state.settings.theme,
    money: (value) => formatMoney(value, state.settings.currency, state.settings.language),
    percent: (value) => formatPercent(value, state.settings.language),
    date: (value, options) => formatDate(value, state.settings.language, options),
  };
}

function applyDocument() {
  const { language, theme } = state.settings;
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = theme;
  document.title = `${BRAND.name} — ${getTagline(language)}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', getTagline(language));
  const themeColor = document.getElementById('theme-color');
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (themeColor && bg) themeColor.setAttribute('content', bg);
  const toastRegion = document.getElementById('toast-region');
  if (toastRegion) initToasts(toastRegion, { dismissLabel: translator()('toast.dismiss') });
}

function persist() {
  const saved = saveState(state);
  if (!saved) warning = 'storageUnavailable';
  return saved;
}

function storageToast(t) {
  showToast(t('toast.storageUnavailable'), { type: 'error' });
}

function saveAndRender({ toastMessage = null, toastType = 'success', focusSelector = null } = {}) {
  const saved = persist();
  render({ focusSelector });
  const t = translator();
  if (!saved) storageToast(t);
  else if (toastMessage) showToast(toastMessage, { type: toastType });
}

function renderError(t) {
  return el('section', { class: 'view' }, [
    emptyState({
      iconName: 'alert',
      title: t('app.renderError'),
      body: t('app.renderErrorHint'),
      actions: [button(t('common.reload'), { iconName: 'undo', action: 'reload' })],
    }),
  ]);
}

function render({ focusMain = false, focusSelector = null } = {}) {
  applyDocument();
  const t = translator();
  const ctx = buildContext();
  let content;
  try {
    content = viewRenderers[currentRoute](ctx);
  } catch {
    content = renderError(t);
  }
  const { shell, main } = renderShell({
    content,
    t,
    route: currentRoute,
    theme: state.settings.theme,
    language: state.settings.language,
    warning,
  });
  document.getElementById('app').replaceChildren(shell);
  hasRendered = true;
  if (focusMain) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (focusSelector) {
    document.querySelector(focusSelector)?.focus({ preventScroll: true });
  }
}

function onHashChange() {
  const next = routeFromHash();
  if (next === currentRoute) return;
  currentRoute = next;
  render({ focusMain: true });
}

function openEditor(product = null) {
  const t = translator();
  if (!product && state.products.length >= LIMITS.maxProducts) {
    showToast(t('productForm.maxProducts', { count: LIMITS.maxProducts }), { type: 'error' });
    return;
  }
  openProductForm({
    t,
    language: state.settings.language,
    state,
    product,
    closeLabel: t('common.close'),
    onSubmit: (payload) => {
      const result = product
        ? updateProduct(state, product.id, payload)
        : addProduct(state, payload);
      if (!result.ok) {
        const current = translator();
        showToast(current('productForm.maxProducts', { count: LIMITS.maxProducts }), { type: 'error' });
        return;
      }
      const current = translator();
      saveAndRender({
        toastMessage: current(product ? 'productForm.updated' : 'productForm.saved'),
      });
    },
  });
}

function duplicate(id) {
  const t = translator();
  const result = duplicateProduct(state, id, t('products.copySuffix'));
  if (!result.ok) {
    showToast(t('productForm.maxProducts', { count: LIMITS.maxProducts }), { type: 'error' });
    return;
  }
  saveAndRender({ toastMessage: t('productForm.duplicated') });
}

function remove(id) {
  const t = translator();
  const result = deleteProduct(state, id);
  if (!result.ok) return;
  const saved = persist();
  render();
  if (!saved) {
    storageToast(translator());
    return;
  }
  showToast(t('toast.productDeleted'), {
    type: 'info',
    actionLabel: t('common.undo'),
    onAction: () => {
      restoreProduct(state, result.snapshot);
      const restored = persist();
      render();
      const current = translator();
      if (restored) showToast(current('toast.productRestored'), { type: 'success' });
      else storageToast(current);
    },
  });
}

function applyTrialPrice(target) {
  const t = translator();
  const result = setProductPrice(state, target.dataset.productId, target.dataset.price);
  if (!result.ok) return;
  saveAndRender({ toastMessage: t('products.priceApplied') });
}

function updateSimulator(input) {
  const product = state.products.find((item) => item.id === input.dataset.productId);
  if (!product) return;
  const price = Number(input.value);
  if (!Number.isFinite(price) || price <= 0) return;
  const simulator = input.closest('.simulator');
  if (!simulator) return;
  const metrics = computeProfit({ ...product, price }, {
    targetMargin: state.settings.targetMargin,
    vat: state.settings.vat,
  });
  const set = (role, text, tone = '') => {
    const node = simulator.querySelector(`[data-role="${role}"]`);
    if (!node) return;
    node.textContent = text;
    if (tone) node.className = `money ${tone}`;
  };
  set('sim-price', formatMoney(price, state.settings.currency, state.settings.language));
  set('sim-net', formatMoney(metrics.netPerUnit, state.settings.currency, state.settings.language),
    metrics.netPerUnit >= 0 ? 'text-profit' : 'text-loss');
  set('sim-margin', formatPercent(metrics.margin, state.settings.language),
    metrics.margin >= 0 ? 'text-profit' : 'text-loss');
  const apply = simulator.querySelector('[data-role="sim-apply"]');
  if (apply) {
    apply.dataset.price = String(price);
    apply.disabled = Math.abs(price - Number(input.dataset.originalPrice)) < 0.0001;
  }
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'theme-toggle') {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    saveAndRender({ focusSelector: '[data-action="theme-toggle"]' });
  } else if (action === 'dismiss-warning') {
    warning = null;
    render({ focusMain: true });
  } else if (action === 'skip-content') {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  } else if (action === 'reload') {
    window.location.reload();
  } else if (action === 'add-product') {
    openEditor();
  } else if (action === 'edit-product') {
    const product = state.products.find((item) => item.id === target.dataset.productId);
    if (product) openEditor(product);
  } else if (action === 'duplicate-product') {
    duplicate(target.dataset.productId);
  } else if (action === 'delete-product') {
    remove(target.dataset.productId);
  } else if (action === 'apply-trial-price') {
    applyTrialPrice(target);
  } else if (action === 'clear-product-filters') {
    productsView.resetFilters();
    render({ focusSelector: '#product-search' });
  }
});

document.addEventListener('input', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.dataset.role === 'sim-range') {
    updateSimulator(target);
  }
});

window.addEventListener('hashchange', onHashChange);

try {
  if (!hasRendered) render({ focusMain: true });
} catch {
  document.getElementById('app').replaceChildren(renderError(translator()));
}
