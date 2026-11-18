import { el } from '../../dom.js';
import { emptyState, pageHeader, statusBadge } from '../../ui.js';
import { live, viewState } from '../store.js';
import {
  count, errorView, estimateNote, loadingView, money, refreshButton, sectionCard, syncChip,
} from '../ui.js';

export function lossView(ctx) {
  const { t } = ctx;
  const state = viewState('live/loss');
  if (!live.user || !live.storesLoaded) return loadingView(t);
  if (!live.stores.length) return errorView(ctx, 'store_not_found', { retryRoute: 'live/loss' });
  if (!state || state.status === 'loading') return loadingView(t);
  if (state.status === 'error') return errorView(ctx, state.error, { retryRoute: 'live/loss' });
  const data = state.data;
  const days = data.days || 30;

  if (!data.products.length) {
    return el('section', { class: 'view stack' }, [
      pageHeader(t('live.loss.title'), t('live.loss.subtitle', { days }), [
        syncChip(t, ctx, data.store),
        refreshButton(t, 'live/loss'),
      ]),
      emptyState({
        iconName: 'check',
        title: t('live.loss.emptyTitle'),
        body: t('live.loss.empty', { days }),
      }),
    ]);
  }

  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.loss.title'), t('live.loss.subtitle', { days }), [
      syncChip(t, ctx, data.store),
      refreshButton(t, 'live/loss'),
    ]),
    el('section', { class: 'card live-loss-total' }, [
      el('span', { class: 'live-eyebrow', text: t('live.loss.total') }),
      el('strong', { class: 'money live-hero-value text-loss', text: money(ctx, data.totalNetProfitMinor) }),
      el('span', {
        class: 'text-small text-muted',
        text: t('live.loss.count', { count: count(ctx, data.products.length), days }),
      }),
      estimateNote(t),
    ]),
    el('ul', { class: 'live-loss-list' }, data.products.map((row) => el('li', {
      class: 'live-loss-row',
    }, [
      el('div', { class: 'live-product-copy' }, [
        el('strong', { text: row.name }),
        el('span', {
          class: 'text-small text-muted',
          text: [row.barcode, row.sku].filter(Boolean).join(' · ') || '—',
        }),
      ]),
      el('div', { class: 'live-loss-facts' }, [
        statusBadge(t('live.loss.badge'), 'loss'),
        el('span', { class: 'text-small text-muted', text: t('live.loss.units', { count: count(ctx, row.units) }) }),
      ]),
      el('strong', { class: 'money text-loss', text: money(ctx, row.profitMinor, { sign: true }) }),
    ]))),
    sectionCard({
      title: t('live.loss.why'),
      body: [
        el('p', { class: 'text-muted', text: t('live.loss.whyBody') }),
        el('a', { class: 'inline-link', attrs: { href: '#/live/products' }, text: t('live.loss.fix') }),
      ],
    }),
    estimateNote(t),
  ]);
}
