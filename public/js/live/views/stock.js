import { el } from '../../dom.js';
import { emptyState, pageHeader } from '../../ui.js';
import { live, viewState } from '../store.js';
import {
  count, errorView, loadingView, refreshButton, syncChip,
} from '../ui.js';

function coverLabel(t, days) {
  if (days === null || days === undefined) return t('live.stock.unknown');
  return t('live.stock.days', { days: Math.round(days) });
}

function stockRow(ctx, row) {
  const { t } = ctx;
  const low = row.lowStock;
  return el('li', { class: ['live-stock-row', low ? 'is-low' : ''].filter(Boolean).join(' ') }, [
    el('div', { class: 'live-product-copy' }, [
      el('strong', { text: row.name }),
      el('span', { class: 'text-small text-muted', text: row.barcode || '—' }),
    ]),
    el('div', { class: 'live-stock-facts' }, [
      el('span', { text: t('live.products.stockValue', { count: count(ctx, row.stock) }) }),
      el('span', { class: 'text-small text-muted', text: t('live.stock.sold', { count: count(ctx, row.units30) }) }),
    ]),
    el('div', { class: 'live-stock-cover' }, [
      el('strong', { class: low ? 'text-loss' : '', text: coverLabel(t, row.coverDays) }),
      low ? el('span', { class: 'badge badge-loss', text: t('live.stock.low') }) : null,
    ]),
  ]);
}

export function stockView(ctx) {
  const { t } = ctx;
  const state = viewState('live/stock');
  if (!live.user || !live.storesLoaded) return loadingView(t);
  if (!live.stores.length) return errorView(ctx, 'store_not_found', { retryRoute: 'live/stock' });
  if (!state || state.status === 'loading') return loadingView(t);
  if (state.status === 'error') return errorView(ctx, state.error, { retryRoute: 'live/stock' });
  const data = state.data;
  const rows = [...data.products].sort((a, b) => {
    const left = a.coverDays === null ? Infinity : a.coverDays;
    const right = b.coverDays === null ? Infinity : b.coverDays;
    return left - right;
  });

  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.stock.title'), t('live.stock.subtitle'), [
      syncChip(t, ctx, data.store),
      refreshButton(t, 'live/stock'),
    ]),
    rows.length
      ? el('ul', { class: 'live-stock-list' }, rows.map((row) => stockRow(ctx, row)))
      : emptyState({
        iconName: 'stock',
        title: t('live.stock.emptyTitle'),
        body: t('live.stock.empty'),
      }),
    el('p', { class: 'text-small text-muted', text: t('live.stock.note') }),
  ]);
}
