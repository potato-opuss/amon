import {
  BRAND, CURRENCIES, LANGUAGES, LIMITS, THEMES, getTagline,
} from './config.js';
import {
  createDefaultState, loadState, parseStateJSON, resetState, saveState, serializeState,
} from './storage.js';
import { createTranslator } from './i18n.js';
import {
  formatDate, formatMoney, formatNumber, formatPercent, todayKey,
} from './format.js';
import { el } from './dom.js';
import { renderShell } from './shell.js';
import {
  ensureLive, handleLiveClick, handleLiveSubmit, isLiveRoute, renderLive, setLiveHooks,
} from './live/controller.js';
import { currentStore, subscribe as subscribeLive } from './live/store.js';
import {
  button, confirmDialog, emptyState, initToasts, openDialog, showToast,
} from './ui.js';
import { computeProfit } from './profit.js';
import { openProductForm } from './product-form.js';
import {
  addProduct, deleteProduct, duplicateProduct, restoreProduct, setProductPrice, updateProduct,
} from './product-actions.js';
import { recordSale, undoSale } from './sales.js';
import { applyDemoData } from './demo.js';
import { downloadText, productsToCsv } from './csv.js';
import { openBulkImport } from './bulk-import.js';
import { openOnboarding } from './onboarding.js';
import { initEyeTracking } from './eye.js';
import { closeHelp } from './help.js';
import * as dashboardView from './views/dashboard.js';
import * as productsView from './views/products.js';
import * as reportView from './views/report.js';
import * as glossaryView from './views/glossary.js';
import * as settingsView from './views/settings.js';

const loaded = loadState();
let state = loaded.state;
let warning = loaded.warning;
let onboardingOpen = false;
let offline = false;

const viewRenderers = {
  dashboard: dashboardView.render,
  products: productsView.render,
  report: reportView.render,
  glossary: glossaryView.render,
  settings: settingsView.render,
};

function routeFromHash() {
  const hash = window.location.hash;
  const liveMatch = /^#\/(live(?:\/[a-z-]+)?)\/?$/.exec(hash);
  if (liveMatch && isLiveRoute(liveMatch[1])) return liveMatch[1];
  const match = /^#\/([a-z-]+)/.exec(hash);
  if (match && Object.prototype.hasOwnProperty.call(viewRenderers, match[1])) return match[1];
  return state.settings.mode === 'live' ? 'live' : 'dashboard';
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
    number: (value, digits = 0) => formatNumber(value, state.settings.language, digits),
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
  closeHelp({ restore: false });
  applyDocument();
  const t = translator();
  const ctx = buildContext();
  const liveRoute = isLiveRoute(currentRoute);
  let content;
  try {
    content = liveRoute ? renderLive(ctx, currentRoute) : viewRenderers[currentRoute](ctx);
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
    offline,
    live: liveRoute,
    store: liveRoute ? currentStore() : null,
  });
  document.getElementById('app').replaceChildren(shell);
  if (focusMain) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } else if (focusSelector) {
    document.querySelector(focusSelector)?.focus({ preventScroll: true });
  }
  if (liveRoute) ensureLive(currentRoute).catch(() => {});
}

function onHashChange() {
  const next = routeFromHash();
  if (next === currentRoute) return;
  currentRoute = next;
  render({ focusMain: true });
}

function openEditor(product = null, draft = null) {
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
    draft,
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
  saveAndRender({ toastMessage: t('toast.priceApplied') });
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

function saleCompleted(sale) {
  const t = translator();
  const saved = persist();
  render();
  if (!saved) {
    storageToast(t);
    return;
  }
  const message = sale.oversold
    ? t('dashboard.sales.loggedOversold', { count: sale.units })
    : t('dashboard.sales.logged', { count: sale.units });
  showToast(message, {
    type: sale.oversold ? 'info' : 'success',
    duration: 8000,
    actionLabel: t('common.undo'),
    onAction: () => {
      if (!undoSale(state, sale)) return;
      const restored = persist();
      render();
      const current = translator();
      if (restored) showToast(current('toast.saleUndone'), { type: 'success' });
      else storageToast(current);
    },
  });
}

function logSaleOne(productId) {
  const sale = recordSale(state, productId, 1);
  if (!sale.ok) {
    showToast(translator()('app.unknownError'), { type: 'error' });
    return;
  }
  saleCompleted(sale);
}

function openSaleDialog(product) {
  const t = translator();
  const input = el('input', {
    class: 'input',
    id: 'sale-units',
    type: 'number',
    min: 1,
    step: 1,
    value: 1,
    inputmode: 'numeric',
    attrs: { autocomplete: 'off' },
    dataset: { autofocus: '' },
  });
  const error = el('p', {
    class: 'field-error',
    hidden: true,
    attrs: { role: 'alert' },
  });
  const form = el('form', {
    class: 'stack-sm',
    id: 'sale-form',
    attrs: { novalidate: true },
  }, [
    el('p', { class: 'dialog-copy', text: t('dashboard.sales.modalBody', { name: product.name }) }),
    el('div', { class: 'field' }, [
      el('label', { class: 'field-label', attrs: { for: 'sale-units' }, text: t('dashboard.sales.units') }),
      input,
      error,
    ]),
  ]);
  const cancel = button(t('common.cancel'), { variant: 'ghost' });
  const submit = button(t('dashboard.sales.log'), {
    type: 'submit',
    variant: 'primary',
    attrs: { form: 'sale-form' },
  });
  const ref = openDialog({
    title: t('dashboard.sales.modalTitle'),
    body: [form],
    footer: [cancel, submit],
    closeLabel: t('common.close'),
  });
  cancel.addEventListener('click', () => ref.close());
  input.addEventListener('input', () => {
    error.hidden = true;
    input.removeAttribute('aria-invalid');
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const units = Number(input.value);
    if (!Number.isInteger(units) || units < 1) {
      error.textContent = t('dashboard.sales.invalid');
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    const current = state.products.find((item) => item.id === product.id);
    if (!current) {
      ref.close();
      return;
    }
    const sale = recordSale(state, current.id, units);
    if (!sale.ok) {
      error.textContent = t('dashboard.sales.invalid');
      error.hidden = false;
      return;
    }
    ref.close();
    saleCompleted(sale);
  });
}

function loadDemo() {
  const t = translator();
  const result = applyDemoData(state, t);
  if (result.products.length === 0) {
    showToast(t('productForm.maxProducts', { count: LIMITS.maxProducts }), { type: 'error' });
    return;
  }
  saveAndRender({ toastMessage: t('toast.demoLoaded'), toastType: 'success' });
}

function openBulk() {
  const t = translator();
  openBulkImport({
    t,
    state,
    onImported: ({ added, skipped }) => {
      const current = translator();
      if (added === 0) {
        render();
        showToast(current('productForm.maxProducts', { count: LIMITS.maxProducts }), { type: 'error' });
        return;
      }
      const saved = persist();
      render({ focusSelector: '#product-search' });
      if (!saved) {
        storageToast(current);
        return;
      }
      if (skipped > 0) {
        showToast(current('toast.importedWithErrors', { count: added, skipped }), { type: 'info' });
      } else {
        showToast(current('toast.imported', { count: added }), { type: 'success' });
      }
    },
  });
}

function exportJson() {
  const t = translator();
  try {
    downloadText(
      `${BRAND.name.toLowerCase()}-backup-${todayKey()}.json`,
      serializeState(state),
      'application/json;charset=utf-8',
    );
    showToast(t('toast.exported'), { type: 'success' });
  } catch {
    showToast(t('toast.exportFailed'), { type: 'error' });
  }
}

function readFileText(file) {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => resolve(String(reader.result || '')));
    reader.addEventListener('error', () => reject(reader.error));
    reader.readAsText(file);
  });
}

function importJson() {
  const t = translator();
  const input = el('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
  });
  document.body.appendChild(input);
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      showToast(t('settings.fileTooLarge'), { type: 'error' });
      return;
    }
    let text;
    try {
      text = await readFileText(file);
    } catch {
      showToast(t('settings.importInvalid'), { type: 'error' });
      return;
    }
    let next;
    try {
      next = parseStateJSON(text);
    } catch (error) {
      const current = translator();
      const detail = error?.code ? current(`dataError.${error.code}`) : current('dataError.unknown');
      showToast(`${current('settings.invalidFile')} ${detail}`, { type: 'error' });
      return;
    }
    const current = translator();
    const confirmed = await confirmDialog({
      title: current('settings.importConfirmTitle'),
      body: `${current('settings.importConfirmBody')} ${current('settings.importSummary', {
        products: next.products.length,
        entries: next.dailyLog.length,
      })}`,
      confirmLabel: current('settings.importJson'),
      cancelLabel: current('common.cancel'),
      closeLabel: current('common.close'),
    });
    if (!confirmed) return;
    next.settings.onboardingComplete = true;
    state = next;
    warning = null;
    const saved = persist();
    render({ focusMain: true });
    const after = translator();
    if (saved) showToast(after('settings.imported'), { type: 'success' });
    else storageToast(after);
  });
  input.click();
}

async function resetAllData() {
  const t = translator();
  const confirmed = await confirmDialog({
    title: t('settings.resetConfirmTitle'),
    body: t('settings.resetConfirmBody'),
    confirmLabel: t('settings.resetConfirm'),
    cancelLabel: t('common.cancel'),
    closeLabel: t('common.close'),
    danger: true,
  });
  if (!confirmed) return;
  const removed = resetState();
  state = createDefaultState();
  warning = removed ? null : 'storageUnavailable';
  currentRoute = 'dashboard';
  window.history.replaceState(null, '', '#/dashboard');
  render({ focusMain: true });
  const current = translator();
  if (removed) showToast(current('toast.dataReset'), { type: 'success' });
  else storageToast(current);
  requestAnimationFrame(showOnboardingIfNeeded);
}

function submitSettings(form) {
  const t = translator();
  const result = settingsView.validateSettings(form, t, state.settings.language);
  if (!result.ok) {
    settingsView.paintSettingsErrors(form, result.errors);
    showToast(t('productForm.formError'), { type: 'error' });
    return;
  }
  Object.assign(state.settings, result.values);
  saveAndRender({
    toastMessage: t('settings.saved'),
    focusSelector: '#settings-save',
  });
}

function applyLiveSetting(target) {
  const key = target.dataset.settingLive;
  const value = target.value;
  const valid = (key === 'language' && LANGUAGES.includes(value))
    || (key === 'currency' && CURRENCIES.includes(value))
    || (key === 'theme' && THEMES.includes(value));
  if (!valid) return;
  state.settings[key] = value;
  const saved = persist();
  render({ focusSelector: `#setting-${key}` });
  if (!saved) storageToast(translator());
}

function markOnboardingComplete() {
  state.settings.onboardingComplete = true;
  if (!persist()) storageToast(translator());
}

function launchOnboarding() {
  if (onboardingOpen) return;
  onboardingOpen = true;
  try {
    openOnboarding({
      t: translator(),
      language: state.settings.language,
      state,
      onSkip: () => {
        onboardingOpen = false;
        markOnboardingComplete();
      },
      onCompact: () => {
        onboardingOpen = false;
        markOnboardingComplete();
        openEditor();
      },
      onComplete: (draft) => {
        onboardingOpen = false;
        markOnboardingComplete();
        openEditor(null, draft);
      },
      onDemo: () => {
        onboardingOpen = false;
        markOnboardingComplete();
        loadDemo();
      },
    });
  } catch {
    onboardingOpen = false;
  }
}

function showOnboardingIfNeeded() {
  if (onboardingOpen || state.settings.onboardingComplete) return;
  launchOnboarding();
}

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const secure = window.location.protocol === 'https:'
    || ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!secure) return;

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js');
      const notify = () => {
        if (!navigator.serviceWorker.controller) return;
        const current = translator();
        showToast(current('app.updateReady'), {
          type: 'info',
          duration: 12000,
          actionLabel: current('common.reload'),
          onAction: () => window.location.reload(),
        });
      };
      if (registration.waiting) notify();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') notify();
        });
      });
    } catch {
      // Offline support is an enhancement; the app still works without it.
    }
  });
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
  if (!target) return;
  const action = target.dataset.action;
  if (handleLiveClick(target)) return;
  if (action === 'set-mode') {
    const mode = target.dataset.mode === 'live' ? 'live' : 'local';
    if (state.settings.mode !== mode) {
      state.settings.mode = mode;
      persist();
    }
    const nextHash = mode === 'live' ? '#/live' : '#/dashboard';
    if (window.location.hash === nextHash) render({ focusMain: true });
    else window.location.hash = nextHash;
  } else if (action === 'theme-toggle') {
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
  } else if (action === 'log-sale-one') {
    logSaleOne(target.dataset.productId);
  } else if (action === 'log-sale-many') {
    const product = state.products.find((item) => item.id === target.dataset.productId);
    if (product) openSaleDialog(product);
  } else if (action === 'load-demo') {
    loadDemo();
  } else if (action === 'bulk-add') {
    openBulk();
  } else if (action === 'export-json') {
    exportJson();
  } else if (action === 'export-csv') {
    const t = translator();
    try {
      downloadText(
        `${BRAND.name.toLowerCase()}-products-${todayKey()}.csv`,
        productsToCsv(state.products),
        'text/csv;charset=utf-8',
        { bom: true },
      );
      showToast(t('toast.exported'), { type: 'success' });
    } catch {
      showToast(t('toast.exportFailed'), { type: 'error' });
    }
  } else if (action === 'import-json') {
    importJson();
  } else if (action === 'reset-data') {
    resetAllData();
  } else if (action === 'print-report') {
    window.print();
  } else if (action === 'replay-wizard') {
    launchOnboarding();
  }
});

document.addEventListener('input', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.dataset.role === 'sim-range') {
    updateSimulator(target);
  }
});

document.addEventListener('submit', (event) => {
  if (event.target instanceof HTMLFormElement && handleLiveSubmit(event.target, event)) return;
  if (event.target instanceof HTMLFormElement && event.target.id === 'settings-form') {
    event.preventDefault();
    submitSettings(event.target);
  }
});

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && target.dataset.settingLive) {
    applyLiveSetting(target);
  }
});

window.addEventListener('hashchange', onHashChange);

function syncConnection() {
  const next = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (next === offline) return;
  offline = next;
  render();
}

window.addEventListener('online', syncConnection);
window.addEventListener('offline', syncConnection);

setLiveHooks({
  getState: () => state,
  persist: () => {
    if (!persist()) storageToast(translator());
  },
});
subscribeLive(() => {
  if (isLiveRoute(currentRoute)) render();
});

try {
  offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  initEyeTracking();
  render({ focusMain: true });
  setupServiceWorker();
  requestAnimationFrame(showOnboardingIfNeeded);
} catch {
  document.getElementById('app').replaceChildren(renderError(translator()));
}
