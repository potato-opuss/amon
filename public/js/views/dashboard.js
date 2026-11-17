import { el, replace } from '../dom.js';
import { icon } from '../icons.js';
import { button, emptyState, pageHeader, statusBadge } from '../ui.js';
import { dailySeries, monthlySummary, productRows, unitsOnDate } from '../analytics.js';
import { costBreakdownChart, dailyProfitChart, productProfitChart } from '../charts.js';
import { heroSparkline } from '../sparkline.js';

let chartPeriod = 7;
let costProductId = null;

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

function animateMoney(node, value, money) {
  if (!Number.isFinite(value) || prefersReducedMotion()) {
    node.textContent = money(value);
    return;
  }
  const duration = 640;
  const start = performance.now();
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - ((1 - progress) ** 3);
    node.textContent = money(value * eased);
    if (progress < 1) requestAnimationFrame(frame);
    else node.textContent = money(value);
  };
  requestAnimationFrame(frame);
}

function heroCard(ctx, summary) {
  const loss = summary.totalNet < 0;
  const today = unitsOnDate(ctx.state);
  const goal = ctx.state.settings.monthlyGoal;
  const trend = dailySeries(ctx.state, 7);
  const rate = goal > 0 ? Math.max(0, Math.min(1, summary.totalNet / goal)) : 0;
  const card = el('section', {
    class: ['card', 'dash-hero', loss ? 'is-loss' : ''].filter(Boolean).join(' '),
    attrs: {
      'aria-label': ctx.t('dashboard.hero.aria', { amount: ctx.money(summary.totalNet) }),
    },
  }, [
    el('div', { class: 'dash-hero-top' }, [
      el('div', { class: 'dash-hero-copy' }, [
        el('p', { class: 'eyebrow', text: ctx.t('dashboard.hero.label') }),
        el('strong', {
          class: ['money', 'dash-hero-value', loss ? 'text-loss' : 'text-profit'].join(' '),
          attrs: { 'aria-hidden': 'true' },
        }),
        el('p', { class: 'dash-hero-note', text: ctx.t('dashboard.hero.note') }),
      ]),
      heroSparkline({
        days: trend.days,
        money: ctx.money,
        ariaLabel: ctx.t('dashboard.hero.sparkline'),
      }),
    ]),
    goal > 0
      ? el('div', { class: 'hero-goal' }, [
        el('div', { class: 'hero-goal-head' }, [
          el('span', { text: ctx.t('dashboard.hero.goalProgress', { percent: ctx.percent(rate) }) }),
          el('span', { class: 'money', text: ctx.money(goal) }),
        ]),
        el('progress', {
          class: 'hero-goal-bar',
          max: 100,
          value: rate * 100,
          attrs: { 'aria-label': ctx.t('dashboard.goal.aria', { percent: ctx.number(rate * 100) }) },
        }),
      ])
      : null,
    el('div', { class: 'dash-hero-meta' }, [
      el('span', { class: 'hero-chip' }, [
        icon('calendar', { size: 16 }),
        el('span', { text: ctx.t('dashboard.sales.today', { count: today }) }),
      ]),
      el('span', { class: 'hero-chip hero-status' }, [
        icon('eye', { size: 16 }),
        el('span', { text: ctx.t('dashboard.hero.monitored', { count: summary.rows.length }) }),
      ]),
      summary.lossCount > 0
        ? statusBadge(ctx.t('dashboard.hero.loss', { count: summary.lossCount }), 'loss')
        : el('span', { class: 'hero-clear', text: ctx.t('dashboard.hero.noLoss') }),
      ctx.state.settings.vat.on
        ? el('span', { class: 'hero-vat', text: ctx.t('dashboard.hero.vatNote') })
        : null,
    ]),
  ]);
  const valueNode = card.querySelector('.dash-hero-value');
  if (valueNode) animateMoney(valueNode, summary.totalNet, ctx.money);
  return card;
}

function statCard({ label, value, note, tone = '', iconName }) {
  return el('div', { class: ['card', 'dash-stat', tone].filter(Boolean).join(' ') }, [
    el('div', { class: 'dash-stat-head' }, [
      el('span', { class: 'dash-stat-icon', attrs: { 'aria-hidden': 'true' } }, [
        icon(iconName, { size: 17 }),
      ]),
      el('span', { class: 'dash-stat-label', text: label }),
    ]),
    el('strong', { class: 'money dash-stat-value', text: value }),
    note ? el('span', { class: 'dash-stat-note', text: note, title: note }) : null,
  ]);
}

function goalCard(ctx, summary) {
  const goal = ctx.state.settings.monthlyGoal;
  if (!goal || goal <= 0) {
    return el('section', { class: 'card goal-card is-empty' }, [
      el('div', { class: 'goal-head' }, [
        el('h2', { text: ctx.t('dashboard.goal.title') }),
        el('span', { class: 'dash-stat-icon', attrs: { 'aria-hidden': 'true' } }, [
          icon('spark', { size: 18 }),
        ]),
      ]),
      el('p', { class: 'goal-empty-copy', text: ctx.t('dashboard.goal.empty') }),
      el('a', {
        class: 'btn btn-ghost btn-sm',
        attrs: { href: '#/settings' },
        text: ctx.t('dashboard.goal.set'),
      }),
    ]);
  }

  const ratio = Math.max(0, summary.totalNet / goal);
  const capped = Math.min(1, ratio);
  const reached = summary.totalNet >= goal;
  const percentLabel = ctx.percent(capped);
  const progress = el('progress', {
    class: 'goal-progress',
    max: 100,
    value: capped * 100,
    attrs: {
      'aria-label': ctx.t('dashboard.goal.aria', { percent: ctx.number(capped * 100) }),
    },
  });
  return el('section', { class: ['card', 'goal-card', reached ? 'is-reached' : ''].filter(Boolean).join(' ') }, [
    el('div', { class: 'goal-head' }, [
      el('h2', { text: ctx.t('dashboard.goal.title') }),
      statusBadge(percentLabel, reached ? 'profit' : 'accent'),
    ]),
    el('p', { class: 'goal-amount' }, [
      el('strong', { class: 'money', text: ctx.money(summary.totalNet) }),
      el('span', { text: ' / ' }),
      el('span', { class: 'money text-muted', text: ctx.money(goal) }),
    ]),
    progress,
    el('p', {
      class: 'goal-note',
      text: reached
        ? ctx.t('dashboard.goal.reachedNote')
        : ctx.t('dashboard.goal.left', { amount: ctx.money(goal - summary.totalNet) }),
    }),
    reached
      ? el('span', { class: 'goal-reached' }, [
        icon('check', { size: 18 }),
        el('span', { text: ctx.t('dashboard.goal.reached') }),
      ])
      : null,
  ]);
}

function dailyChartCard(ctx) {
  const section = el('section', { class: 'card section-card dash-chart-card' });
  const title = el('h2', { text: ctx.t(`dashboard.charts.dailyTitle${chartPeriod}`) });
  const host = el('div', { class: 'daily-host' });
  const toggle = el('div', {
    class: 'segmented',
    attrs: { role: 'group', 'aria-label': ctx.t('dashboard.charts.dailySubtitle') },
  });
  const options = [7, 30].map((period) => {
    const control = el('button', {
      type: 'button',
      class: 'segmented-btn',
      dataset: { period: String(period) },
      attrs: { 'aria-pressed': String(period === chartPeriod) },
      text: ctx.t(`dashboard.charts.last${period}`),
    });
    control.addEventListener('click', () => {
      chartPeriod = period;
      paint();
    });
    toggle.appendChild(control);
    return control;
  });

  const paint = () => {
    title.textContent = ctx.t(`dashboard.charts.dailyTitle${chartPeriod}`);
    options.forEach((control) => {
      const active = Number(control.dataset.period) === chartPeriod;
      control.setAttribute('aria-pressed', String(active));
      control.classList.toggle('is-active', active);
    });
    const series = dailySeries(ctx.state, chartPeriod);
    const periodLabel = ctx.t(`dashboard.charts.last${chartPeriod}`);
    replace(host, dailyProfitChart({
      series,
      period: chartPeriod,
      t: ctx.t,
      money: ctx.money,
      language: ctx.language,
      ariaLabel: ctx.t('dashboard.charts.dailyAria', {
        period: periodLabel,
        total: ctx.money(series.total),
      }),
      caption: ctx.t(`dashboard.charts.dailyTitle${chartPeriod}`),
    }));
  };

  section.append(
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        title,
        el('p', { class: 'section-subtitle', text: ctx.t('dashboard.charts.dailySubtitle') }),
      ]),
      toggle,
    ]),
    host,
  );
  paint();
  return section;
}

function saleRow(ctx, row) {
  const { product, metrics, stock } = row;
  const stockText = stock.tracked
    ? ctx.t('products.stockCount', { count: product.stock })
    : ctx.t('field.stockNotTracked');
  return el('li', { class: 'sale-row' }, [
    el('div', { class: 'sale-copy' }, [
      el('span', { class: 'sale-name', text: product.name, title: product.name }),
      el('span', { class: 'sale-meta' }, [
        el('span', {
          class: ['money', metrics.netPerUnit >= 0 ? 'text-profit' : 'text-loss'].join(' '),
          text: ctx.money(metrics.netPerUnit),
        }),
        el('span', { attrs: { 'aria-hidden': 'true' }, text: '·' }),
        el('span', {
          class: stock.low ? 'text-loss' : 'text-muted',
          text: stockText,
        }),
      ]),
    ]),
    el('div', { class: 'sale-actions' }, [
      button(ctx.t('dashboard.sales.oneShort'), {
        action: 'log-sale-one',
        variant: 'secondary',
        className: 'sale-add',
        dataset: { productId: product.id },
        ariaLabel: ctx.t('dashboard.sales.addLabel', { name: product.name }),
      }),
      button(ctx.t('dashboard.sales.manyShort'), {
        action: 'log-sale-many',
        variant: 'ghost',
        className: 'sale-add',
        dataset: { productId: product.id },
        ariaLabel: ctx.t('dashboard.sales.manyLabel', { name: product.name }),
      }),
    ]),
  ]);
}

function salesPanel(ctx, summary) {
  const top = [...summary.rows].sort((a, b) => b.metrics.monthlyNet - a.metrics.monthlyNet);
  const visible = top.slice(0, 5);
  const today = unitsOnDate(ctx.state);
  return el('section', { class: 'card section-card sales-panel' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: ctx.t('dashboard.sales.title') }),
        el('p', { class: 'section-subtitle', text: ctx.t('dashboard.sales.subtitle') }),
      ]),
      el('span', { class: 'today-count' }, [
        icon('calendar', { size: 16 }),
        el('span', { text: ctx.t('dashboard.sales.today', { count: today }) }),
      ]),
    ]),
    visible.length
      ? el('ul', { class: 'sale-list' }, visible.map((row) => saleRow(ctx, row)))
      : el('p', { class: 'chart-empty-note', text: ctx.t('dashboard.sales.noProducts') }),
    el('div', { class: 'sales-foot' }, [
      top.length > visible.length
        ? el('span', { class: 'text-muted text-small', text: ctx.t('dashboard.sales.more', { count: top.length - visible.length }) })
        : null,
      el('a', { class: 'inline-link', attrs: { href: '#/products' }, text: ctx.t('dashboard.sales.viewAll') }),
    ]),
  ]);
}

function profitChartCard(ctx, summary) {
  const sorted = [...summary.rows].sort((a, b) => b.metrics.monthlyNet - a.metrics.monthlyNet);
  let visible = sorted;
  if (sorted.length > 8) visible = [...sorted.slice(0, 6), ...sorted.slice(-2)];
  const rows = visible.map((row) => ({
    label: row.product.name,
    value: row.metrics.monthlyNet,
  }));
  const summaryText = rows.map((row) => `${row.label} ${ctx.money(row.value)}`).join('; ');
  return el('section', { class: 'card section-card dash-chart-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: ctx.t('dashboard.charts.profitTitle') }),
        el('p', { class: 'section-subtitle', text: ctx.t('dashboard.charts.profitSubtitle') }),
      ]),
    ]),
    productProfitChart({
      rows,
      t: ctx.t,
      money: ctx.money,
      ariaLabel: ctx.t('dashboard.charts.profitAria', { summary: summaryText }),
    }),
  ]);
}

function costChartCard(ctx) {
  const products = [...ctx.state.products]
    .sort((a, b) => a.name.localeCompare(b.name, ctx.language));
  if (!costProductId || !products.some((product) => product.id === costProductId)) {
    const best = [...productRows(ctx.state)]
      .sort((a, b) => b.metrics.monthlyNet - a.metrics.monthlyNet)[0];
    costProductId = best ? best.product.id : products[0]?.id;
  }
  const select = el('select', {
    class: 'select select-compact',
    id: 'cost-product-select',
    attrs: { 'aria-label': ctx.t('dashboard.charts.selectProductLabel') },
  }, products.map((product) => el('option', {
    value: product.id,
    text: product.name,
  })));
  select.value = costProductId;
  const host = el('div', { class: 'cost-host' });
  const revenue = el('div', { class: 'cost-revenue' });

  const paint = () => {
    const product = ctx.state.products.find((item) => item.id === costProductId);
    if (!product) return;
    const metrics = productRows(ctx.state).find((row) => row.product.id === product.id)?.metrics;
    if (!metrics) return;
    replace(revenue, [
      el('span', { class: 'cost-revenue-label', text: ctx.t('dashboard.charts.revenueSplit') }),
      el('strong', { class: 'money', text: ctx.money(metrics.effectivePrice) }),
      el('span', {
        class: 'text-muted text-small',
        text: ctx.t('dashboard.charts.marginNote', { margin: ctx.percent(metrics.targetMargin) }),
      }),
    ]);
    replace(host, costBreakdownChart({
      metrics,
      t: ctx.t,
      money: ctx.money,
      percent: ctx.percent,
    }));
  };

  select.addEventListener('change', () => {
    costProductId = select.value;
    paint();
  });
  paint();

  return el('section', { class: 'card section-card dash-chart-card' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: ctx.t('dashboard.charts.costTitle') }),
        el('p', { class: 'section-subtitle', text: ctx.t('dashboard.charts.costSubtitle') }),
      ]),
      select,
    ]),
    revenue,
    host,
  ]);
}

function tipsCard(ctx) {
  return el('section', { class: 'card section-card dash-tips' }, [
    el('div', { class: 'section-head' }, [
      el('div', { class: 'section-head-copy' }, [
        el('h2', { text: ctx.t('dashboard.tips.title') }),
      ]),
    ]),
    el('ul', { class: 'tip-list' }, [
      el('li', {}, [
        el('span', { class: 'tip-icon', attrs: { 'aria-hidden': 'true' } }, [icon('spark', { size: 28 })]),
        el('p', { text: ctx.t('dashboard.tips.ads') }),
      ]),
      el('li', {}, [
        el('span', { class: 'tip-icon', attrs: { 'aria-hidden': 'true' } }, [icon('stock', { size: 28 })]),
        el('p', { text: ctx.t('dashboard.tips.stock') }),
      ]),
    ]),
  ]);
}

export function render(ctx) {
  const header = pageHeader(ctx.t('dashboard.title'), ctx.t('dashboard.subtitle'), [
    button(ctx.t('products.add'), {
      iconName: 'plus',
      variant: 'primary',
      action: 'add-product',
    }),
    el('a', {
      class: 'btn btn-secondary',
      attrs: { href: '#/products' },
    }, [
      icon('products', { size: 18 }),
      el('span', { text: ctx.t('products.title') }),
    ]),
  ]);

  if (ctx.state.products.length === 0) {
    return el('section', { class: 'view' }, [
      header,
      emptyState({
        iconName: 'dashboard',
        title: ctx.t('dashboard.empty.title'),
        body: `${ctx.t('dashboard.empty.body')} ${ctx.t('dashboard.empty.demoHint')}`,
        actions: [
          button(ctx.t('dashboard.empty.cta'), { iconName: 'plus', variant: 'primary', action: 'add-product' }),
          button(ctx.t('dashboard.empty.demo'), { iconName: 'spark', action: 'load-demo' }),
        ],
      }),
    ]);
  }

  const summary = monthlySummary(ctx.state);
  return el('section', { class: 'view dash-view' }, [
    header,
    el('div', { class: 'dash-hero-grid' }, [
      heroCard(ctx, summary),
      goalCard(ctx, summary),
    ]),
    el('div', { class: 'dash-stats' }, [
      statCard({
        label: ctx.t('dashboard.best'),
        value: summary.best ? ctx.money(summary.best.metrics.monthlyNet) : ctx.t('common.notAvailable'),
        note: summary.best ? summary.best.product.name : ctx.t('dashboard.noProduct'),
        tone: 'is-profit',
        iconName: 'arrowUp',
      }),
      statCard({
        label: ctx.t('dashboard.worst'),
        value: summary.worst ? ctx.money(summary.worst.metrics.monthlyNet) : ctx.t('common.notAvailable'),
        note: summary.worst ? summary.worst.product.name : ctx.t('dashboard.noProduct'),
        tone: summary.worst && summary.worst.metrics.monthlyNet < 0 ? 'is-loss' : '',
        iconName: 'arrowDown',
      }),
      statCard({
        label: ctx.t('dashboard.avgDay'),
        value: ctx.money(summary.averagePerDay),
        note: ctx.t('dashboard.avgDayNote'),
        iconName: 'calendar',
      }),
      statCard({
        label: ctx.t('common.today'),
        value: ctx.number(unitsOnDate(ctx.state)),
        note: ctx.t('dashboard.todayNote'),
        iconName: 'stock',
      }),
    ]),
    el('div', { class: 'dash-main-grid' }, [
      dailyChartCard(ctx),
      salesPanel(ctx, summary),
    ]),
    el('div', { class: 'dash-charts-grid' }, [
      profitChartCard(ctx, summary),
      costChartCard(ctx),
    ]),
    tipsCard(ctx),
    el('p', { class: 'chart-disclaimer', text: ctx.t('chart.notice') }),
  ]);
}
