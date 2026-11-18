import { el } from '../../dom.js';
import { button, emptyState, pageHeader, statusBadge } from '../../ui.js';
import { live, viewState } from '../store.js';
import {
  count, errorView, estimateNote, loadingView, money, refreshButton, statusPill, syncChip, when,
} from '../ui.js';

function orderRow(ctx, order) {
  const { t } = ctx;
  return el('li', { class: 'live-order' }, [
    el('div', { class: 'live-order-main' }, [
      el('strong', { text: order.orderNumber || order.packageId }),
      el('span', { class: 'text-small text-muted', text: when(ctx, order.orderDate) }),
    ]),
    el('div', { class: 'live-order-status' }, [
      statusPill(t, order.statusMapped),
      order.costMissingCount
        ? statusBadge(t('live.orders.costMissing'), 'warning')
        : null,
    ]),
    el('div', { class: 'live-order-money' }, [
      el('strong', {
        class: ['money', order.profitMinor < 0 ? 'text-loss' : 'text-profit'].join(' '),
        text: order.includedLines ? money(ctx, order.profitMinor, { sign: true }) : '—',
      }),
      el('span', {
        class: 'text-small text-muted',
        text: t('live.orders.lines', { count: count(ctx, order.includedLines) }),
      }),
    ]),
  ]);
}

export function ordersView(ctx) {
  const { t } = ctx;
  const state = viewState('live/orders');
  if (!live.user || !live.storesLoaded) return loadingView(t);
  if (!live.stores.length) return errorView(ctx, 'store_not_found', { retryRoute: 'live/orders' });
  if (!state || state.status === 'loading') return loadingView(t);
  if (state.status === 'error') return errorView(ctx, state.error, { retryRoute: 'live/orders' });
  const data = state.data;

  if (!data.orders.length) {
    return el('section', { class: 'view stack' }, [
      pageHeader(t('live.orders.title'), t('live.orders.subtitle')),
      emptyState({
        iconName: 'report',
        title: t('live.orders.emptyTitle'),
        body: t('live.orders.empty'),
      }),
    ]);
  }

  const more = data.orders.length < data.total
    ? el('div', { class: 'live-more' }, [
      button(t('live.orders.loadMore'), {
        variant: 'secondary',
        iconName: 'chevronDown',
        dataset: { action: 'live-load-more' },
      }),
      el('span', {
        class: 'text-small text-muted',
        text: t('live.orders.showing', {
          shown: count(ctx, data.orders.length),
          total: count(ctx, data.total),
        }),
      }),
    ])
    : null;

  return el('section', { class: 'view stack' }, [
    pageHeader(
      t('live.orders.title'),
      t('live.orders.subtitle'),
      [syncChip(t, ctx, data.store), refreshButton(t, 'live/orders')],
    ),
    el('div', { class: 'live-orders-summary card' }, [
      el('span', { text: t('live.orders.total', { count: count(ctx, data.total) }) }),
      estimateNote(t),
    ]),
    el('ul', { class: 'live-order-list' }, data.orders.map((order) => orderRow(ctx, order))),
    more,
    estimateNote(t),
  ]);
}
