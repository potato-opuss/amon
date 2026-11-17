import { BRAND, getTagline } from './config.js';
import { loadState, saveState } from './storage.js';
import { createTranslator } from './i18n.js';
import { formatDate, formatMoney, formatPercent } from './format.js';
import { el } from './dom.js';
import { renderShell } from './shell.js';
import { button, emptyState, initToasts } from './ui.js';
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
  if (toastRegion) initToasts(toastRegion, { dismissLabel: createTranslator(language)('toast.dismiss') });
}

function persist() {
  const saved = saveState(state);
  if (!saved && warning !== 'storageUnavailable') {
    warning = 'storageUnavailable';
    return false;
  }
  return saved;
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

function rerenderPreservingFocus(actionSelector) {
  render({ focusSelector: actionSelector });
}

function onHashChange() {
  const next = routeFromHash();
  if (next === currentRoute) return;
  currentRoute = next;
  render({ focusMain: true });
}

document.addEventListener('click', (event) => {
  const actionTarget = event.target.closest('[data-action]');
  if (!actionTarget) return;
  const action = actionTarget.dataset.action;
  if (action === 'theme-toggle') {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    persist();
    render({ focusSelector: '[data-action="theme-toggle"]' });
  } else if (action === 'dismiss-warning') {
    warning = null;
    render({ focusMain: true });
  } else if (action === 'skip-content') {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
  } else if (action === 'reload') {
    window.location.reload();
  }
});

window.addEventListener('hashchange', onHashChange);

try {
  if (!hasRendered) render({ focusMain: true });
} catch {
  const t = translator();
  document.getElementById('app').replaceChildren(renderError(t));
}
