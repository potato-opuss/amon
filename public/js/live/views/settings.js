import { el } from '../../dom.js';
import { icon } from '../../icons.js';
import { button, pageHeader, statusBadge } from '../../ui.js';
import { live } from '../store.js';
import {
  estimateNote, field, loadingView, syncChip,
} from '../ui.js';

function hourSelect(id, value) {
  const select = el('select', { class: 'select', id }, Array.from({ length: 24 }, (_, hour) => (
    el('option', { value: String(hour), text: `${String(hour).padStart(2, '0')}:00` })
  )));
  select.value = String(Number.isInteger(value) ? value : 0);
  return select;
}

function quietForm(ctx) {
  const { t, state } = ctx;
  const user = live.user;
  const start = hourSelect('live-quiet-start', user.quietStart);
  const end = hourSelect('live-quiet-end', user.quietEnd);
  const muted = el('input', {
    type: 'checkbox',
    id: 'live-alerts-muted',
    checked: Boolean(user.alertsMuted),
  });
  const toggle = el('label', { class: 'switch', attrs: { for: 'live-alerts-muted' } }, [
    muted,
    el('span', { class: 'switch-track', attrs: { 'aria-hidden': 'true' } }),
    el('span', { class: 'switch-copy', text: t('live.settings.alertsOn') }),
  ]);
  void state;

  return el('form', {
    id: 'live-settings-form',
    class: 'stack',
    attrs: { novalidate: true },
  }, [
    el('div', { class: 'live-form-grid' }, [
      field({
        id: 'live-quiet-start',
        label: t('live.settings.quietStart'),
        input: start,
        hint: t('live.settings.quietHint'),
        helpId: 'quietStart',
      }),
      field({
        id: 'live-quiet-end',
        label: t('live.settings.quietEnd'),
        input: end,
        helpId: 'quietEnd',
      }),
    ]),
    el('div', { class: 'field' }, [
      el('span', { class: 'field-label', text: t('live.settings.alerts') }),
      toggle,
      el('p', { class: 'field-hint', text: t('live.settings.alertsHint') }),
    ]),
    el('div', { class: 'page-actions' }, [
      button(t('live.settings.save'), {
        type: 'submit',
        variant: 'primary',
        attrs: { form: 'live-settings-form' },
      }),
    ]),
  ]);
}

function planSection(ctx) {
  const { t, state } = ctx;
  const grant = live.entitlements || {};
  const trialEnd = Number(live.user.trialEndsAt || 0);
  const trialDays = trialEnd > Date.now()
    ? Math.max(0, Math.ceil((trialEnd - Date.now()) / 86400000))
    : 0;
  const label = grant.trial && trialDays
    ? t('live.settings.planTrial', { days: trialDays })
    : t(`live.plan.${grant.plan || 'free'}`);
  return el('section', { class: 'card section-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: t('live.settings.plan') }),
        el('p', { class: 'section-subtitle', text: t('live.settings.planBody') }),
      ]),
      statusBadge(label, grant.liveSync ? 'accent' : 'neutral'),
    ]),
    el('p', { class: 'text-small text-muted', text: t('live.settings.planLimits', {
      count: grant.maxStores || 0,
      stores: live.stores.length,
      used: state.products.length,
    }) }),
    el('div', { class: 'page-actions' }, [
      button(t('live.settings.upgrade'), {
        variant: 'secondary',
        iconName: 'bolt',
        dataset: { action: 'live-upgrade' },
      }),
      button(t('live.settings.connectAnother'), {
        variant: 'ghost',
        iconName: 'plus',
        dataset: { action: 'go', route: 'live/connect' },
      }),
    ]),
  ]);
}

function storesSection(ctx) {
  const { t } = ctx;
  return el('section', { class: 'card section-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: t('live.settings.stores') }),
        el('p', { class: 'section-subtitle', text: t('live.settings.disconnectBody') }),
      ]),
    ]),
    live.stores.length
      ? el('ul', { class: 'live-store-list' }, live.stores.map((store) => el('li', {
        class: 'live-store-row',
      }, [
        el('div', { class: 'live-store-copy' }, [
          el('strong', { text: store.name }),
          el('span', { class: 'text-small text-muted', text: `#${store.sellerId} · ${store.environment}` }),
          el('span', { class: 'text-small text-muted', text: t('live.settings.connectedAt') }),
        ]),
        el('div', { class: 'live-store-actions' }, [
          syncChip(t, ctx, store),
          button(t('live.settings.disconnect'), {
            variant: 'danger',
            size: 'sm',
            dataset: { action: 'live-disconnect', storeId: store.id, storeName: store.name },
          }),
        ]),
      ])))
      : el('p', { class: 'text-muted', text: t('live.settings.notConnectedHint') }),
  ]);
}

function localSection(ctx) {
  const { t, state } = ctx;
  const localCount = state.products.length;
  return el('section', { class: 'card section-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: t('live.settings.localImport') }),
        el('p', { class: 'section-subtitle', text: t('live.settings.localImportBody') }),
      ]),
    ]),
    el('p', { class: 'text-small text-muted', text: t('live.settings.localCount', { count: localCount }) }),
    el('div', { class: 'page-actions' }, [
      button(t('live.products.import', { count: localCount }), {
        variant: 'secondary',
        iconName: 'upload',
        dataset: { action: 'live-import-local' },
        disabled: !localCount || state.settings.liveImported,
      }),
      button(t('live.settings.export'), {
        variant: 'ghost',
        iconName: 'download',
        dataset: { action: 'export-json' },
      }),
    ]),
  ]);
}

export function settingsView(ctx) {
  const { t } = ctx;
  if (!live.user || !live.storesLoaded) return loadingView(t);
  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.settings.title'), t('live.settings.subtitle'), [
      button(t('live.logout'), {
        variant: 'ghost', iconName: 'logout', dataset: { action: 'live-logout' },
      }),
    ]),
    el('section', { class: 'card section-card' }, [
      el('div', { class: 'live-account-head' }, [
        el('span', { class: 'live-avatar', attrs: { 'aria-hidden': 'true' } }, [icon('eye', { size: 20 })]),
        el('div', { class: 'stack-sm' }, [
          el('strong', { text: live.user.username || t('live.login.telegramUser') }),
          el('span', { class: 'text-small text-muted', text: t('live.login.loggedInAs') }),
        ]),
      ]),
    ]),
    planSection(ctx),
    el('section', { class: 'card section-card' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('live.settings.telegram') }),
          el('p', { class: 'section-subtitle', text: t('live.settings.telegramBody') }),
        ]),
      ]),
      quietForm(ctx),
    ]),
    storesSection(ctx),
    localSection(ctx),
    el('section', { class: 'card section-card' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('live.settings.privacy') }),
          el('p', { class: 'section-subtitle', text: t('live.settings.privacyBody') }),
        ]),
      ]),
      el('a', { class: 'inline-link', attrs: { href: '#/live/privacy' }, text: t('live.settings.openPrivacy') }),
    ]),
    el('section', { class: 'card section-card live-danger' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('live.settings.delete') }),
          el('p', { class: 'section-subtitle', text: t('live.settings.deleteBody') }),
        ]),
      ]),
      button(t('live.settings.delete'), {
        variant: 'danger',
        iconName: 'trash',
        dataset: { action: 'live-delete-account' },
      }),
    ]),
    estimateNote(t),
  ]);
}
