import { el } from '../../dom.js';
import { button, emptyState, pageHeader } from '../../ui.js';
import { live, viewState } from '../store.js';
import {
  count, costMissingBanner, errorView, loadingView, money, refreshButton, sectionCard,
  syncChip,
} from '../ui.js';

function importButton(ctx, data) {
  const { t, state } = ctx;
  if (state.settings.liveImported) return null;
  const localCount = Array.isArray(state.products) ? state.products.length : 0;
  if (!localCount) return null;
  return button(t('live.products.import', { count: localCount }), {
    variant: 'secondary',
    iconName: 'upload',
    dataset: { action: 'live-import-local' },
  });
}

function productRow(ctx, product) {
  const { t } = ctx;
  return el('li', { class: 'live-product' }, [
    el('div', { class: 'live-product-copy' }, [
      el('strong', { text: product.name }),
      el('span', { class: 'text-small text-muted', text: [product.barcode, product.sku].filter(Boolean).join(' · ') || '—' }),
    ]),
    el('div', { class: 'live-product-facts' }, [
      el('span', {
        class: product.costMinor === null ? 'badge badge-warning' : 'text-small',
        text: product.costMinor === null
          ? t('live.products.costMissing')
          : t('live.products.costValue', { amount: money(ctx, product.costMinor) }),
      }),
      el('span', {
        class: 'text-small text-muted',
        text: t('live.products.units30', { count: count(ctx, product.units30) }),
      }),
      el('span', {
        class: 'text-small text-muted',
        text: t('live.products.stockValue', { count: count(ctx, product.stock) }),
      }),
    ]),
    el('div', { class: 'live-product-money' }, [
      el('strong', {
        class: ['money', product.profitMinor < 0 ? 'text-loss' : 'text-profit'].join(' '),
        text: product.units30 ? money(ctx, product.profitMinor, { sign: true }) : '—',
      }),
      el('span', { class: 'text-small text-muted', text: t('live.products.profit30') }),
    ]),
    button('', {
      iconName: 'edit',
      variant: 'ghost',
      size: 'sm',
      ariaLabel: t('live.products.edit'),
      dataset: { action: 'live-edit-product', productId: product.id },
    }),
  ]);
}

function unmatchedSection(ctx, rows) {
  const { t } = ctx;
  if (!rows.length) return null;
  return sectionCard({
    title: t('live.products.unmatched'),
    subtitle: t('live.products.unmatchedBody'),
    body: el('ul', { class: 'live-unmatched-list' }, rows.map((row) => el('li', {
      class: 'live-unmatched',
    }, [
      el('div', { class: 'live-product-copy' }, [
        el('strong', { text: row.name || row.barcode || row.sku }),
        el('span', {
          class: 'text-small text-muted',
          text: [row.barcode, row.sku].filter(Boolean).join(' · ') || '—',
        }),
      ]),
      el('span', { class: 'text-small text-muted', text: t('live.products.unmatchedUnits', { count: count(ctx, row.units) }) }),
      button(t('live.products.addCost'), {
        variant: 'secondary',
        size: 'sm',
        dataset: {
          action: 'live-add-unmatched',
          barcode: row.barcode || '',
          sku: row.sku || '',
          name: row.name || '',
        },
      }),
    ]))),
  });
}

export function productsView(ctx) {
  const { t } = ctx;
  const state = viewState('live/products');
  if (!live.user || !live.storesLoaded) return loadingView(t);
  if (!live.stores.length) return errorView(ctx, 'store_not_found', { retryRoute: 'live/products' });
  if (!state || state.status === 'loading') return loadingView(t);
  if (state.status === 'error') return errorView(ctx, state.error, { retryRoute: 'live/products' });
  const data = state.data;

  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.products.title'), t('live.products.subtitle'), [
      importButton(ctx, data),
      syncChip(t, ctx, data.store),
      refreshButton(t, 'live/products'),
    ]),
    costMissingBanner(t, data.costMissing),
    data.products.length
      ? el('ul', { class: 'live-product-list' }, data.products.map((product) => productRow(ctx, product)))
      : emptyState({
        iconName: 'products',
        title: t('live.products.emptyTitle'),
        body: t('live.products.empty'),
      }),
    unmatchedSection(ctx, data.unmatched || []),
  ]);
}
