import { el } from '../dom.js';
import { brandMark, icon } from '../icons.js';
import { button, emptyState, pageHeader, statusBadge } from '../ui.js';
import { dailySeries, monthlySummary } from '../analytics.js';

function summaryCard(label, value, note = '', tone = '') {
  return el('div', { class: ['report-summary-item', tone].filter(Boolean).join(' ') }, [
    el('span', { class: 'report-summary-label', text: label }),
    el('strong', { class: 'money report-summary-value', text: value }),
    note ? el('span', { class: 'report-summary-note', text: note }) : null,
  ]);
}

function summaryTable(ctx, summary) {
  const rows = [...summary.rows].sort((a, b) => b.metrics.monthlyNet - a.metrics.monthlyNet);
  const head = [
    'report.table.product',
    'report.table.units',
    'report.table.revenue',
    'report.table.netUnit',
    'report.table.monthlyNet',
    'report.table.margin',
  ];
  return el('div', { class: 'report-table-wrap' }, [
    el('table', { class: 'report-table' }, [
      el('caption', { class: 'sr-only', text: ctx.t('report.breakdown') }),
      el('thead', {}, [
        el('tr', {}, head.map((key, index) => el('th', {
          attrs: { scope: 'col' },
          class: index === 0 ? 'cell-product' : 'cell-number',
          text: ctx.t(key),
        }))),
      ]),
      el('tbody', {}, rows.map((row) => {
        const loss = row.metrics.netPerUnit < 0;
        return el('tr', { class: loss ? 'is-loss' : '' }, [
          el('th', { attrs: { scope: 'row' }, class: 'cell-product' }, [
            el('span', { class: 'report-product-name', text: row.product.name }),
            row.product.category
              ? el('span', { class: 'report-product-category', text: row.product.category })
              : null,
          ]),
          el('td', { class: 'cell-number money', text: ctx.number(row.product.units) }),
          el('td', {
            class: 'cell-number money',
            text: ctx.money(row.product.price * row.product.units),
          }),
          el('td', {
            class: ['cell-number', 'money', loss ? 'text-loss' : ''].filter(Boolean).join(' '),
            text: ctx.money(row.metrics.netPerUnit),
          }),
          el('td', {
            class: ['cell-number', 'money', loss ? 'text-loss' : 'text-profit'].join(' '),
            text: ctx.money(row.metrics.monthlyNet),
          }),
          el('td', { class: 'cell-number' }, [
            loss
              ? statusBadge(ctx.t('report.table.loss'), 'loss')
              : el('span', { class: 'money', text: ctx.percent(row.metrics.margin) }),
          ]),
        ]);
      })),
      el('tfoot', {}, [
        el('tr', {}, [
          el('th', { attrs: { scope: 'row' }, class: 'cell-product', text: ctx.t('report.summary') }),
          el('td', { class: 'cell-number money', text: ctx.number(summary.totalUnits) }),
          el('td', { class: 'cell-number money', text: ctx.money(summary.grossRevenue) }),
          el('td', { class: 'cell-number', text: '—' }),
          el('td', { class: 'cell-number money', text: ctx.money(summary.totalNet) }),
          el('td', { class: 'cell-number money', text: ctx.percent(summary.weightedMargin) }),
        ]),
      ]),
    ]),
  ]);
}

export function render(ctx) {
  const t = ctx.t;
  const header = pageHeader(t('report.title'), t('report.subtitle'), [
    button(t('report.print'), { iconName: 'print', action: 'print-report', variant: 'primary' }),
  ]);

  if (ctx.state.products.length === 0) {
    return el('section', { class: 'view' }, [
      header,
      emptyState({
        iconName: 'report',
        title: t('report.empty'),
        body: t('report.printHint'),
        actions: [button(t('report.emptyCta'), { iconName: 'plus', variant: 'primary', action: 'add-product' })],
      }),
    ]);
  }

  const summary = monthlySummary(ctx.state);
  const daily = dailySeries(ctx.state, 30);
  const generated = ctx.date(new Date(), { dateStyle: 'medium', timeStyle: 'short' });
  const period = ctx.date(new Date(), { month: 'long', year: 'numeric' });

  return el('section', { class: 'view report-view' }, [
    el('div', { class: 'report-brand', attrs: { 'aria-hidden': 'true' } }, [
      brandMark({ size: 30, living: false }),
      el('span', { class: 'report-brand-name', text: 'Amon' }),
      el('span', { class: 'report-brand-note', text: t('report.printedBy') }),
    ]),
    header,
    el('div', { class: 'report-meta' }, [
      el('span', {}, [
        icon('calendar', { size: 16 }),
        el('span', { text: t('report.period') }),
        el('strong', { text: period }),
      ]),
      el('span', { text: t('report.generated', { date: generated }) }),
    ]),
    el('section', { class: 'card report-hero' }, [
      el('div', { class: 'report-hero-main' }, [
        el('span', { class: 'eyebrow', text: t('report.monthlyNet') }),
        el('strong', {
          class: ['money', 'report-hero-value', summary.totalNet >= 0 ? 'text-profit' : 'text-loss'].join(' '),
          text: ctx.money(summary.totalNet),
        }),
        el('p', {
          class: 'report-summary-note',
          text: t('report.footnote'),
        }),
      ]),
      el('div', { class: 'report-hero-grid' }, [
        summaryCard(t('report.revenue'), ctx.money(summary.grossRevenue)),
        summaryCard(t('report.units'), ctx.number(summary.totalUnits)),
        summaryCard(t('report.avgMargin'), ctx.percent(summary.weightedMargin)),
        summaryCard(t('report.productCount'), ctx.number(summary.rows.length)),
        summaryCard(t('report.lossCount'), ctx.number(summary.lossCount), '', summary.lossCount ? 'is-loss' : ''),
        summaryCard(t('report.dailyUnits'), ctx.number(daily.totalUnits), t('report.dailyUnitsValue')),
      ]),
    ]),
    el('div', { class: 'report-best-grid' }, [
      el('section', { class: 'card report-best' }, [
        el('span', { class: 'report-summary-label', text: t('report.best') }),
        el('strong', { class: 'report-best-name', text: summary.best.product.name }),
        el('span', { class: 'money text-profit', text: ctx.money(summary.best.metrics.monthlyNet) }),
      ]),
      el('section', { class: 'card report-best' }, [
        el('span', { class: 'report-summary-label', text: t('report.worst') }),
        el('strong', { class: 'report-best-name', text: summary.worst.product.name }),
        el('span', {
          class: ['money', summary.worst.metrics.monthlyNet < 0 ? 'text-loss' : 'text-muted'].join(' '),
          text: ctx.money(summary.worst.metrics.monthlyNet),
        }),
      ]),
    ]),
    el('section', { class: 'card section-card report-breakdown' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('report.breakdown') }),
          el('p', { class: 'section-subtitle', text: t('report.footnote') }),
        ]),
      ]),
      summaryTable(ctx, summary),
    ]),
    el('p', { class: 'report-print-hint', text: t('report.printHint') }),
  ]);
}
