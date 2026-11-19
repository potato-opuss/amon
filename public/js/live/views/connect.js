import { el } from '../../dom.js';
import { icon } from '../../icons.js';
import { button, emptyState, pageHeader, statusBadge } from '../../ui.js';
import { live } from '../store.js';
import {
  field, loadingView, syncChip, textInput,
} from '../ui.js';

function planCard(t) {
  return emptyState({
    iconName: 'bolt',
    title: t('live.connect.planTitle'),
    body: t('live.connect.plan'),
    actions: [
      button(t('live.settings.plan'), {
        variant: 'secondary', dataset: { action: 'go', route: 'live/settings' },
      }),
    ],
  });
}

function credentialsForm(t) {
  const sellerId = textInput({ id: 'live-seller-id', inputmode: 'numeric', placeholder: '123456' });
  const apiKey = textInput({ id: 'live-api-key', type: 'password' });
  const apiSecret = textInput({ id: 'live-api-secret', type: 'password' });
  const name = textInput({ id: 'live-store-name', placeholder: t('live.connect.namePlaceholder') });
  apiKey.setAttribute('autocapitalize', 'off');
  apiSecret.setAttribute('autocapitalize', 'off');
  apiKey.setAttribute('autocorrect', 'off');
  apiSecret.setAttribute('autocorrect', 'off');

  const environment = el('select', { class: 'select', id: 'live-environment' }, [
    el('option', { value: 'prod', text: t('live.connect.envProd') }),
    el('option', { value: 'stage', text: t('live.connect.envStage') }),
  ]);

  const error = el('p', { class: 'field-error', hidden: true, attrs: { role: 'alert' } });

  return el('form', {
    id: 'live-connect-form',
    class: 'stack',
    attrs: { novalidate: true, autocomplete: 'off' },
  }, [
    el('div', { class: 'live-form-grid' }, [
      field({
        id: 'live-seller-id',
        label: t('live.connect.sellerId'),
        input: sellerId,
        helpId: 'sellerId',
      }),
      field({
        id: 'live-store-name',
        label: t('live.connect.name'),
        input: name,
        hint: t('live.connect.nameHint'),
        helpId: 'storeName',
      }),
      field({
        id: 'live-api-key',
        label: t('live.connect.apiKey'),
        input: apiKey,
        helpId: 'apiKey',
      }),
      field({
        id: 'live-api-secret',
        label: t('live.connect.apiSecret'),
        input: apiSecret,
        helpId: 'apiSecret',
      }),
      field({
        id: 'live-environment',
        label: t('live.connect.env'),
        input: environment,
        hint: t('live.connect.envHint'),
        helpId: 'environment',
      }),
    ]),
    error,
    el('div', { class: 'live-callout' }, [
      icon('info', { size: 18 }),
      el('p', { text: t('live.connect.security') }),
    ]),
    el('div', { class: 'page-actions' }, [
      button(t('live.connect.submit'), {
        type: 'submit',
        variant: 'primary',
        iconName: 'link',
        attrs: { form: 'live-connect-form' },
      }),
    ]),
  ]);
}

function storesList(ctx) {
  const { t } = ctx;
  return el('ul', { class: 'live-store-list' }, live.stores.map((store) => el('li', {
    class: 'live-store-row',
  }, [
    el('div', { class: 'live-store-copy' }, [
      el('strong', { text: store.name }),
      el('span', { class: 'text-small text-muted', text: `#${store.sellerId}` }),
    ]),
    syncChip(t, ctx, store),
  ])));
}

export function connectView(ctx) {
  const { t, entitlements } = ctx;
  if (live.auth === 'loading' || !live.user || !live.storesLoaded) {
    return loadingView(t, t('live.loading'));
  }
  const grant = live.entitlements || entitlements || { liveSync: false, maxStores: 0 };
  if (!grant.liveSync) return planCard(t);

  const atLimit = live.stores.length >= grant.maxStores;
  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.connect.title'), t('live.connect.subtitle'), [
      button(t('live.overview.title'), {
        variant: 'ghost', iconName: 'arrowLeft', dataset: { action: 'go', route: 'live' },
      }),
    ]),
    live.stores.length
      ? el('section', { class: 'card section-card' }, [
        el('div', { class: 'section-head' }, [
          el('div', { class: 'section-head-copy' }, [
            el('h2', { text: t('live.settings.stores') }),
            el('p', {
              class: 'section-subtitle',
              text: t('live.connect.storeCount', { count: live.stores.length, max: grant.maxStores }),
            }),
          ]),
          statusBadge(t('live.badge.connected'), 'accent'),
        ]),
        storesList(ctx),
      ])
      : null,
    atLimit
      ? el('div', { class: 'live-banner is-warning', attrs: { role: 'status' } }, [
        icon('alert', { size: 18 }),
        el('p', { text: t('live.connect.limit') }),
      ])
      : el('section', { class: 'card section-card' }, [
        el('div', { class: 'section-head' }, [
          el('div', { class: 'section-head-copy' }, [
            el('h2', { text: t('live.connect.steps') }),
            el('p', { class: 'section-subtitle', text: t('live.connect.backfillNote') }),
          ]),
        ]),
        el('ol', { class: 'live-steps' }, [
          el('li', { text: t('live.connect.step1') }),
          el('li', { text: t('live.connect.step2') }),
          el('li', { text: t('live.connect.step3') }),
        ]),
        credentialsForm(t),
      ]),
  ]);
}
