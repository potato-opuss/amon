import { el } from '../../dom.js';
import { icon } from '../../icons.js';
import { button, pageHeader } from '../../ui.js';
import { dailyProfitChart } from '../../daily-chart.js';
import { live, viewState } from '../store.js';
import {
  costMissingBanner, count, errorView, estimateNote, loadingView, money,
  refreshButton, sectionCard, statTile, syncChip,
} from '../ui.js';

function hero(ctx, data) {
  const { t } = ctx;
  const delta = data.today.netProfitMinor - data.yesterday.netProfitMinor;
  const tone = data.today.netProfitMinor < 0 ? ' is-loss' : '';
  return el('section', { class: `card live-hero${tone}` }, [
    el('div', { class: 'live-hero-main' }, [
      el('span', { class: 'live-eyebrow', text: t('live.hero.today') }),
      el('strong', {
        class: ['money', 'live-hero-value', data.today.netProfitMinor < 0 ? 'text-loss' : 'text-profit'].join(' '),
        text: money(ctx, data.today.netProfitMinor),
      }),
      el('div', { class: 'live-hero-meta' }, [
        el('span', { text: t('live.orders.count', { count: count(ctx, data.today.orderCount) }) }),
        el('span', {
          class: delta === 0 ? 'text-muted' : (delta > 0 ? 'text-profit' : 'text-loss'),
          text: t('live.hero.vsYesterday', { amount: money(ctx, Math.abs(delta)) }),
        }),
      ]),
      estimateNote(t),
    ]),
    el('div', { class: 'live-hero-side' }, [
      el('div', { class: 'live-month' }, [
        el('span', { class: 'live-eyebrow', text: t('live.hero.month') }),
        el('strong', {
          class: ['money', data.month.netProfitMinor < 0 ? 'text-loss' : ''].filter(Boolean).join(' '),
          text: money(ctx, data.month.netProfitMinor),
        }),
        el('span', {
          class: 'text-small text-muted',
          text: t('live.orders.count', { count: count(ctx, data.month.orderCount) }),
        }),
      ]),
      el('div', { class: 'live-hero-links' }, [
        el('a', { class: 'inline-link', attrs: { href: '#/live/orders' }, text: t('nav.liveOrders') }),
        el('a', { class: 'inline-link', attrs: { href: '#/live/loss' }, text: t('nav.liveLoss') }),
      ]),
    ]),
  ]);
}

function stats(ctx, data) {
  const { t } = ctx;
  const rows = [
    ['revenue', data.last30.revenueMinor, 'report'],
    ['commission', -data.last30.commissionMinor, 'report'],
    ['cost', -data.last30.costMinor, 'products'],
    ['shipping', -data.last30.shippingMinor, 'stock'],
    ['ad', -data.last30.adMinor, 'spark'],
    ['other', -data.last30.otherMinor, 'info'],
  ];
  return el('div', { class: 'live-stat-grid' }, rows.map(([key, value, iconName]) => statTile({
    label: t(`live.stat.${key}`),
    value: money(ctx, value),
    note: t('live.last30'),
    iconName,
    tone: value < 0 ? 'is-negative' : '',
  })));
}

function chart(ctx, data) {
  const { t } = ctx;
  const series = {
    days: data.daily.map((day) => ({
      date: day.date,
      value: day.netProfitMinor / 100,
      units: day.orderCount,
    })),
    total: data.last30.netProfitMinor / 100,
    totalUnits: data.last30.orderCount,
  };
  const card = sectionCard({
    title: t('live.chart30'),
    subtitle: t('live.chart30Hint'),
    body: el('div', { class: 'live-chart-host' }),
  });
  const host = card.querySelector('.live-chart-host');
  host.append(dailyProfitChart({
    series,
    period: 30,
    t,
    money: (value) => money(ctx, Math.round(value * 100)),
    language: ctx.language,
    ariaLabel: t('live.chart30Aria', { total: money(ctx, data.last30.netProfitMinor) }),
    caption: t('live.chart30'),
  }));
  return card;
}

function quickLinks(ctx, data) {
  const { t } = ctx;
  const items = [
    {
      href: '#/live/orders',
      icon: 'report',
      title: t('nav.liveOrders'),
      body: t('live.quick.orders', { count: count(ctx, data.today.orderCount) }),
    },
    {
      href: '#/live/loss',
      icon: 'alert',
      title: t('nav.liveLoss'),
      body: t('live.quick.loss'),
    },
    {
      href: '#/live/stock',
      icon: 'stock',
      title: t('nav.liveStock'),
      body: t('live.quick.stock'),
    },
  ];
  return el('div', { class: 'live-quick-grid' }, items.map((item) => el('a', {
    class: 'card live-quick',
    attrs: { href: item.href },
  }, [
    el('span', { class: 'live-quick-icon', attrs: { 'aria-hidden': 'true' } }, [icon(item.icon, { size: 20 })]),
    el('strong', { text: item.title }),
    el('span', { class: 'text-small text-muted', text: item.body }),
    el('span', { class: 'inline-link', text: t('live.open') }),
  ])));
}

export function overviewView(ctx) {
  const { t } = ctx;
  if (!live.storesLoaded) return loadingView(t);
  if (!live.stores.length) {
    return el('section', { class: 'view stack' }, [
      pageHeader(t('live.overview.title'), t('live.notConnected.subtitle')),
      el('section', { class: 'card section-card live-empty-connect' }, [
        el('div', { class: 'live-auth-icon', attrs: { 'aria-hidden': 'true' } }, [icon('link', { size: 24 })]),
        el('h2', { text: t('live.notConnected.title') }),
        el('p', { class: 'text-muted', text: t('live.notConnected.body') }),
        el('div', { class: 'page-actions' }, [
          button(t('live.connect.title'), {
            variant: 'primary', iconName: 'link', dataset: { action: 'go', route: 'live/connect' },
          }),
        ]),
      ]),
    ]);
  }
  const state = viewState('live');
  if (!state || state.status === 'loading') return loadingView(t);
  if (state.status === 'error') return errorView(ctx, state.error, { retryRoute: 'live' });
  const data = state.data;

  return el('section', { class: 'view stack' }, [
    pageHeader(
      t('live.overview.title'),
      t('live.overview.subtitle', { store: data.store?.name || '' }),
      [syncChip(t, ctx, data.store), refreshButton(t, 'live')],
    ),
    costMissingBanner(t, data.costMissing),
    hero(ctx, data),
    stats(ctx, data),
    chart(ctx, data),
    quickLinks(ctx, data),
    estimateNote(t),
  ]);
}
