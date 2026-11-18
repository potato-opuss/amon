import { el } from '../dom.js';
import { hasKey } from '../i18n.js';
import { icon } from '../icons.js';
import { button, emptyState, statusBadge } from '../ui.js';
import { helpButton } from '../help.js';
import { formatCount, formatDay, formatMinor } from './format.js';

export const STATUS_TONES = {
  delivered: 'profit',
  in_transit: 'accent',
  open: 'warning',
  pending: 'neutral',
  returned: 'loss',
  cancelled: 'neutral',
  split: 'neutral',
};

export function money(ctx, minor, options) {
  return formatMinor(minor, ctx.language, options);
}

export function count(ctx, value) {
  return formatCount(value, ctx.language);
}

export function when(ctx, value) {
  return formatDay(value, ctx.language);
}

export function statusPill(t, mapped) {
  const key = `live.status.${mapped || 'pending'}`;
  return statusBadge(t(key), STATUS_TONES[mapped] || 'neutral');
}

/** The mandatory honesty label, repeated wherever a live total appears. */
export function estimateNote(t) {
  return el('p', { class: 'live-estimate', text: t('live.estimate') });
}

export function syncChip(t, ctx, store) {
  if (!store) return null;
  let label = t('live.sync.never');
  let tone = 'neutral';
  if (store.status === 'invalid_credentials') {
    label = t('live.sync.invalid');
    tone = 'loss';
  } else if (store.backoffUntil && store.backoffUntil > Date.now()) {
    label = t('live.sync.backoff', { when: when(ctx, store.backoffUntil) });
    tone = 'warning';
  } else if (store.lastSyncAt) {
    label = t('live.sync.at', { when: when(ctx, store.lastSyncAt) });
    tone = 'accent';
  } else if (!store.backfillDone) {
    label = t('live.sync.backfill');
    tone = 'accent';
  }
  return statusBadge(label, tone, 'live-sync-chip');
}

export function refreshButton(t, route) {
  return button('', {
    iconName: 'refresh',
    variant: 'ghost',
    size: 'sm',
    ariaLabel: t('live.refresh'),
    dataset: { action: 'live-refresh', route },
    className: 'live-refresh',
  });
}

export function costMissingBanner(t, missing, { href = '#/live/products' } = {}) {
  if (!missing || !missing.lines) return null;
  return el('div', { class: 'live-banner is-warning', attrs: { role: 'status' } }, [
    icon('alert', { size: 18 }),
    el('div', { class: 'live-banner-copy' }, [
      el('p', { text: t('live.costMissing.banner', { count: missing.lines }) }),
      el('span', { class: 'text-small text-muted', text: t('live.costMissing.units', { count: missing.units }) }),
    ]),
    el('a', { class: 'inline-link', attrs: { href }, text: t('live.costMissing.link') }),
  ]);
}

export function sectionCard({ title, subtitle = null, actions = [], body = [] }) {
  return el('section', { class: 'card section-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: title }),
        subtitle ? el('p', { class: 'section-subtitle', text: subtitle }) : null,
      ]),
      actions.length ? el('div', { class: 'page-actions' }, actions) : null,
    ]),
    ...(Array.isArray(body) ? body : [body]),
  ]);
}

export function statTile({ label, value, note = null, tone = '', iconName = null }) {
  return el('div', { class: ['card', 'dash-stat', tone].filter(Boolean).join(' ') }, [
    el('div', { class: 'dash-stat-head' }, [
      iconName
        ? el('span', { class: 'dash-stat-icon', attrs: { 'aria-hidden': 'true' } }, [icon(iconName, { size: 16 })])
        : null,
      el('span', { class: 'dash-stat-label', text: label }),
    ]),
    el('strong', { class: 'money dash-stat-value', text: value }),
    note ? el('span', { class: 'dash-stat-note', text: note, title: note }) : null,
  ]);
}

export function field({
  id, label, input, hint = null, helpId = null, error = null,
}) {
  const labelNode = el('label', { class: 'field-label', attrs: { for: id }, text: label });
  return el('div', { class: 'field' }, [
    el('div', { class: 'field-label-row' }, [
      labelNode,
      helpId ? helpButton(helpId, label) : null,
    ]),
    input,
    hint ? el('p', { class: 'field-hint', text: hint }) : null,
    error || null,
  ]);
}

export function textInput({
  id, value = '', type = 'text', autocomplete = 'off', placeholder = null, inputmode = null,
}) {
  return el('input', {
    class: 'input',
    id,
    type,
    value,
    attrs: {
      autocomplete,
      ...(placeholder ? { placeholder } : {}),
      ...(inputmode ? { inputmode } : {}),
    },
  });
}

export function loadingView(t, label = null) {
  return el('section', { class: 'view live-loading', attrs: { 'aria-busy': 'true' } }, [
    el('div', { class: 'live-loading-head' }, [
      el('span', { class: 'skeleton skeleton-line skeleton-md' }),
      el('span', { class: 'skeleton skeleton-line skeleton-sm' }),
    ]),
    el('p', { class: 'text-muted', text: label || t('live.loading') }),
    el('div', { class: 'live-loading-grid' }, [
      el('span', { class: 'skeleton live-skeleton-card' }),
      el('span', { class: 'skeleton live-skeleton-card' }),
      el('span', { class: 'skeleton live-skeleton-card' }),
    ]),
  ]);
}

export function errorView(ctx, code, { retryRoute = null } = {}) {
  const { t } = ctx;
  return emptyState({
    iconName: 'alert',
    title: t('live.error.title'),
    body: t(hasKey(`live.error.${code || 'generic'}`)
      ? `live.error.${code || 'generic'}`
      : 'live.error.generic'),
    actions: retryRoute
      ? [button(t('live.retry'), {
        iconName: 'refresh',
        dataset: { action: 'live-refresh', route: retryRoute },
      })]
      : [],
  });
}

export function emptyNote(t, key, vars = {}) {
  return el('p', { class: 'chart-empty-note', text: t(key, vars) });
}
