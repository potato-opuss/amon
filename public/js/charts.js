import { el } from './dom.js';
import { chartId, hiddenTable, shouldAnimate, svgNode } from './chart-utils.js';

export { dailyProfitChart } from './daily-chart.js';

export function productProfitChart({ rows, t, money, ariaLabel }) {
  const maxNegative = Math.max(0, ...rows.map((row) => -Math.min(0, row.value)));
  const maxPositive = Math.max(0, ...rows.map((row) => Math.max(0, row.value)));
  const span = maxNegative + maxPositive || 1;
  const zero = (maxNegative / span) * 100;
  const animate = shouldAnimate('product-profit');
  const chartRows = rows.map((row) => {
    const value = Number.isFinite(row.value) ? row.value : 0;
    const width = (Math.abs(value) / span) * 100;
    const x = value >= 0 ? zero : zero - width;
    const gradient = chartId(value >= 0 ? 'bar-profit' : 'bar-loss');
    const bar = svgNode('svg', {
      viewBox: '0 0 100 8',
      preserveAspectRatio: 'none',
      class: 'profit-bar-svg',
      'aria-hidden': 'true',
      focusable: 'false',
    }, [
      value !== 0
        ? svgNode('defs', {}, [
          svgNode('linearGradient', { id: gradient, x1: '0', y1: '0', x2: '1', y2: '0' }, [
            svgNode('stop', {
              offset: '0%',
              class: value >= 0 ? 'grad-bar-profit-from' : 'grad-bar-loss-from',
            }),
            svgNode('stop', {
              offset: '100%',
              class: value >= 0 ? 'grad-bar-profit-to' : 'grad-bar-loss-to',
            }),
          ]),
        ])
        : null,
      svgNode('rect', { x: 0, y: 2.5, width: 100, height: 3, rx: 1.5, class: 'chart-track' }),
      value !== 0
        ? svgNode('rect', {
          x,
          y: 1,
          width: Math.max(width, 0.35),
          height: 6,
          rx: 2,
          fill: `url(#${gradient})`,
          class: ['chart-bar', animate ? 'chart-bar-anim' : ''].filter(Boolean).join(' '),
        })
        : null,
      svgNode('line', {
        x1: zero, y1: 0, x2: zero, y2: 8, class: 'chart-zero-line',
        'vector-effect': 'non-scaling-stroke',
      }),
    ]);
    return el('div', { class: 'profit-row' }, [
      el('div', { class: 'profit-row-head' }, [
        el('span', { class: 'profit-name', text: row.label, title: row.label }),
        el('strong', {
          class: ['money', 'profit-row-value', value < 0 ? 'text-loss' : 'text-profit'].join(' '),
          text: money(value),
        }),
      ]),
      bar,
    ]);
  });
  return el('div', { class: 'chart-block' }, [
    el('div', {
      class: 'profit-chart',
      attrs: { role: 'img', 'aria-label': ariaLabel },
    }, chartRows),
    hiddenTable(
      t('dashboard.charts.profitTitle'),
      [t('report.table.product'), t('report.table.monthlyNet')],
      rows.map((row) => [row.label, money(row.value)]),
    ),
  ]);
}

const COST_PARTS = [
  { key: 'cost', label: 'cost.cost', className: 'seg-cost' },
  { key: 'commission', label: 'cost.commission', className: 'seg-commission' },
  { key: 'shipping', label: 'cost.shipping', className: 'seg-shipping' },
  { key: 'ads', label: 'cost.ads', className: 'seg-ads' },
  { key: 'returns', label: 'cost.returns', className: 'seg-returns' },
  { key: 'other', label: 'cost.other', className: 'seg-other', optional: true },
];

export function costBreakdownChart({ metrics, t, money, percent }) {
  const breakdown = metrics.breakdown;
  const segments = COST_PARTS
    .filter((part) => !part.optional || breakdown[part.key] > 0)
    .map((part) => ({
      ...part,
      value: Math.max(0, breakdown[part.key]),
    }));
  const profit = breakdown.profit;
  if (profit > 0) segments.push({ key: 'profit', label: 'cost.profit', className: 'seg-profit', value: profit });
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const positive = segments.filter((segment) => segment.value > 0);
  const gap = positive.length > 1 ? 0.7 / positive.length : 0;
  const animate = shouldAnimate('cost-donut');
  let offset = 0;
  const circles = positive.map((segment) => {
    const portion = total > 0 ? (segment.value / total) * 100 : 0;
    const visible = Math.max(0.4, portion - gap);
    const circle = svgNode('circle', {
      cx: 100, cy: 100, r: 72, pathLength: 100,
      'stroke-dasharray': `${visible} ${100 - visible}`,
      'stroke-dashoffset': String(-offset),
      transform: 'rotate(-90 100 100)',
      class: ['donut-segment', segment.className, animate ? 'donut-anim' : ''].filter(Boolean).join(' '),
    }, [svgNode('title', { text: `${t(segment.label)}: ${money(segment.value)}` })]);
    offset += portion;
    return circle;
  });
  const summary = segments
    .map((segment) => `${t(segment.label)} ${money(segment.value)}`)
    .concat(profit < 0 ? `${t('cost.profit')} ${money(profit)}` : [])
    .join('; ');
  const legendSegments = [
    ...segments.filter((segment) => segment.key !== 'profit'),
    { key: 'profit', label: 'cost.profit', className: 'seg-profit', value: profit },
  ];
  const donut = el('div', { class: 'donut-wrap' }, [
    svgNode('svg', {
      viewBox: '0 0 200 200', class: 'donut', role: 'img',
      'aria-label': t('dashboard.charts.partsAria', { summary }),
    }, [
      svgNode('circle', {
        cx: 100, cy: 100, r: 72, class: 'donut-track',
        fill: 'none', 'stroke-width': 24,
      }),
      ...circles,
    ]),
    el('div', { class: 'donut-center' }, [
      el('span', { class: 'donut-label', text: t('cost.profit') }),
      el('strong', {
        class: ['donut-value', 'money', profit >= 0 ? 'text-profit' : 'text-loss'].join(' '),
        text: money(profit),
      }),
      el('span', { class: 'donut-sub', text: `${t('products.margin')} ${percent(metrics.margin)}` }),
    ]),
  ]);
  const legend = el('ul', { class: 'donut-legend', attrs: { 'aria-label': t('chart.legend') } },
    legendSegments.map((segment) => el('li', {}, [
      el('span', { class: ['legend-dot', segment.className].join(' '), attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'legend-name', text: t(segment.label) }),
      el('span', {
        class: ['money', 'legend-value', segment.value < 0 ? 'text-loss' : ''].filter(Boolean).join(' '),
        text: money(segment.value),
      }),
    ])));
  return el('div', { class: 'cost-chart' }, [
    donut,
    legend,
    profit < 0 ? el('p', { class: 'chart-loss-note', text: t('dashboard.charts.lossNote') }) : null,
    el('p', { class: 'chart-disclaimer', text: t('chart.notice') }),
    hiddenTable(t('dashboard.charts.costTitle'), [t('chart.item'), t('chart.amount')],
      legendSegments.map((segment) => [t(segment.label), money(segment.value)])),
  ]);
}
