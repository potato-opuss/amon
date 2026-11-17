import { el, svg } from './dom.js';
import { formatShortDate, formatWeekday } from './format.js';

function hiddenTable(caption, headers, rows) {
  return el('table', { class: 'sr-only' }, [
    el('caption', { text: caption }),
    el('thead', {}, [el('tr', {}, headers.map((header) => el('th', { attrs: { scope: 'col' }, text: header })))]),
    el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell) => el('td', { text: cell }))))),
  ]);
}

function svgNode(tag, attrs, children = []) {
  return svg(tag, attrs, children);
}

export function productProfitChart({ rows, t, money, ariaLabel }) {
  const maxNegative = Math.max(0, ...rows.map((row) => -Math.min(0, row.value)));
  const maxPositive = Math.max(0, ...rows.map((row) => Math.max(0, row.value)));
  const span = maxNegative + maxPositive || 1;
  const zero = (maxNegative / span) * 100;
  const chartRows = rows.map((row) => {
    const value = Number.isFinite(row.value) ? row.value : 0;
    const width = (Math.abs(value) / span) * 100;
    const x = value >= 0 ? zero : zero - width;
    const bar = svgNode('svg', {
      viewBox: '0 0 100 8',
      preserveAspectRatio: 'none',
      class: 'profit-bar-svg',
      'aria-hidden': 'true',
      focusable: 'false',
    }, [
      svgNode('rect', { x: 0, y: 2.5, width: 100, height: 3, rx: 1.5, class: 'chart-track' }),
      value !== 0
        ? svgNode('rect', {
          x, y: 1, width: Math.max(width, 0.35), height: 6, rx: 2,
          class: value >= 0 ? 'chart-bar-profit' : 'chart-bar-loss',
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

function axisLabels(days, period, language, t) {
  if (period === 7 || days.length <= 7) {
    return el('div', { class: 'chart-axis chart-axis-7', 'aria-hidden': 'true' },
      days.map((day) => el('span', { text: formatWeekday(day.date, language) })));
  }
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return el('div', { class: 'chart-axis chart-axis-30', 'aria-hidden': 'true' },
    ticks.map((index) => el('span', { text: formatShortDate(days[index].date, language) })));
}

export function dailyProfitChart({
  series, period, t, money, language, ariaLabel, caption,
}) {
  const days = series.days;
  const values = days.map((day) => day.value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const zeroY = max === 0 && min === 0 ? 100 : (max / span) * 100;
  const step = 100 / Math.max(days.length, 1);
  const barWidth = step * 0.64;
  const bars = days.map((day, index) => {
    const y = ((max - day.value) / span) * 100;
    const top = Math.min(y, zeroY);
    const height = Math.max(0.4, Math.abs(zeroY - y));
    return svgNode('rect', {
      x: index * step + (step - barWidth) / 2,
      y: top,
      width: barWidth,
      height: day.units > 0 ? height : 0,
      class: day.value < 0 ? 'chart-bar-loss' : 'chart-bar-profit',
    }, [svgNode('title', { text: t('chart.dailyBar', {
      date: formatShortDate(day.date, language),
      amount: money(day.value),
    }) })]);
  });
  const best = [...series.days].sort((a, b) => b.value - a.value)[0];
  const hasSales = series.totalUnits > 0;
  const chartSvg = svgNode('svg', {
    viewBox: '0 0 100 100',
    preserveAspectRatio: 'none',
    class: 'daily-svg',
    role: 'img',
    'aria-label': ariaLabel,
  }, [
    svgNode('line', {
      x1: 0, y1: zeroY, x2: 100, y2: zeroY,
      class: 'chart-zero-line', 'vector-effect': 'non-scaling-stroke',
    }),
    ...bars,
  ]);
  const foot = hasSales
    ? el('div', { class: 'daily-chart-foot' }, [
      el('span', { class: 'text-muted', text: t('dashboard.charts.dailySummary', { total: money(series.total) }) }),
      el('span', {
        class: 'daily-best',
        text: t('dashboard.charts.dailyBest', {
          date: formatShortDate(best.date, language),
          amount: money(best.value),
        }),
      }),
    ])
    : el('p', { class: 'chart-empty-note', text: t('dashboard.charts.dailyEmpty') });
  return el('div', { class: 'chart-block daily-chart' }, [
    chartSvg,
    axisLabels(days, period, language, t),
    foot,
    hiddenTable(caption, [t('dailyLog.date'), t('cost.profit'), t('report.table.units')],
      days.map((day) => [formatShortDate(day.date, language), money(day.value), String(day.units)])),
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
  let offset = 0;
  const circles = segments.filter((segment) => segment.value > 0).map((segment) => {
    const percent = total > 0 ? (segment.value / total) * 100 : 0;
    const circle = svgNode('circle', {
      cx: 100, cy: 100, r: 72, pathLength: 100,
      'stroke-dasharray': `${percent} ${100 - percent}`,
      'stroke-dashoffset': String(-offset),
      transform: 'rotate(-90 100 100)',
      class: `donut-segment ${segment.className}`,
    }, [svgNode('title', { text: `${t(segment.label)}: ${money(segment.value)}` })]);
    offset += percent;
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
