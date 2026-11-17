import { el } from './dom.js';
import { formatShortDate, formatWeekday } from './format.js';
import { chartId, hiddenTable, shouldAnimate, svgNode } from './chart-utils.js';

const WIDTH = 320;
const HEIGHT = 168;
const PAD = {
  top: 18, right: 8, bottom: 8, left: 8,
};

function axisLabels(days, period, language) {
  if (period === 7 || days.length <= 7) {
    return el('div', { class: 'chart-axis chart-axis-7', 'aria-hidden': 'true' },
      days.map((day) => el('span', { text: formatWeekday(day.date, language) })));
  }
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return el('div', { class: 'chart-axis chart-axis-30', 'aria-hidden': 'true' },
    ticks.map((index) => el('span', { text: formatShortDate(days[index].date, language) })));
}

function geometry(days) {
  const values = days.map((day) => (Number.isFinite(day.value) ? day.value : 0));
  const top = PAD.top;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const yFor = (value) => top + ((max - value) / span) * plotH;
  const zeroY = yFor(0);
  const step = plotW / Math.max(days.length, 1);
  const barWidth = Math.max(3, step * 0.6);
  return {
    values, top, plotW, plotH, max, yFor, zeroY, step, barWidth,
  };
}

export function dailyProfitChart({
  series, period, t, money, language, ariaLabel, caption,
}) {
  const days = series.days;
  const {
    values, top, plotH, yFor, zeroY, step, barWidth,
  } = geometry(days);
  const animate = shouldAnimate(`daily-${period}-${days.length}`);
  const profitId = chartId('daily-profit');
  const lossId = chartId('daily-loss');
  const gridlines = [0.25, 0.5, 0.75].map((ratio) => svgNode('line', {
    x1: PAD.left,
    y1: top + plotH * ratio,
    x2: WIDTH - PAD.right,
    y2: top + plotH * ratio,
    class: 'chart-gridline',
    'vector-effect': 'non-scaling-stroke',
  }));

  const bars = days.map((day, index) => {
    const value = values[index];
    const y = yFor(value);
    const height = day.units > 0 ? Math.max(0.8, Math.abs(zeroY - y)) : 0;
    const barTop = Math.min(y, zeroY);
    const x = PAD.left + index * step + (step - barWidth) / 2;
    const tone = value < 0 ? 'loss' : 'profit';
    return svgNode('g', { class: `chart-bar-group is-${tone}` }, [
      height > 0
        ? svgNode('rect', {
          x,
          y: barTop,
          width: barWidth,
          height,
          rx: Math.min(3, barWidth / 2),
          fill: `url(#${value < 0 ? lossId : profitId})`,
          class: ['chart-bar', animate ? 'chart-bar-anim' : ''].filter(Boolean).join(' '),
        })
        : null,
      svgNode('rect', {
        x: PAD.left + index * step,
        y: top,
        width: step,
        height: plotH,
        class: 'chart-hit',
        'data-day': String(index),
        'aria-hidden': 'true',
      }, [
        svgNode('title', {
          text: t('chart.dailyBar', {
            date: formatShortDate(day.date, language),
            amount: money(value),
          }),
        }),
      ]),
    ]);
  });

  const best = [...days].sort((a, b) => b.value - a.value)[0];
  const bestIndex = days.indexOf(best);
  const bestLabel = best && best.value !== 0
    ? svgNode('text', {
      x: PAD.left + bestIndex * step + step / 2,
      y: Math.max(12, yFor(best.value) - 6),
      class: ['chart-value-label', best.value < 0 ? 'is-loss' : ''].filter(Boolean).join(' '),
      'text-anchor': 'middle',
    }, [svgNode('tspan', { text: money(best.value) })])
    : null;

  const svg = svgNode('svg', {
    viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
    class: ['daily-svg', animate ? 'is-drawing' : ''].filter(Boolean).join(' '),
    role: 'img',
    'aria-label': ariaLabel,
  }, [
    svgNode('defs', {}, [
      svgNode('linearGradient', { id: profitId, x1: '0', y1: '0', x2: '0', y2: '1' }, [
        svgNode('stop', { offset: '0%', class: 'grad-profit-top' }),
        svgNode('stop', { offset: '100%', class: 'grad-profit-bottom' }),
      ]),
      svgNode('linearGradient', { id: lossId, x1: '0', y1: '0', x2: '0', y2: '1' }, [
        svgNode('stop', { offset: '0%', class: 'grad-loss-top' }),
        svgNode('stop', { offset: '100%', class: 'grad-loss-bottom' }),
      ]),
    ]),
    ...gridlines,
    ...bars,
    svgNode('line', {
      x1: PAD.left,
      y1: zeroY,
      x2: WIDTH - PAD.right,
      y2: zeroY,
      class: 'chart-zero-line',
      'vector-effect': 'non-scaling-stroke',
    }),
    bestLabel,
  ]);

  const tooltip = el('div', {
    class: 'chart-tooltip',
    hidden: true,
    attrs: { 'aria-hidden': 'true' },
  });
  const plot = el('div', { class: 'daily-plot' }, [svg, tooltip]);
  let hideTimer = 0;

  const showAt = (target) => {
    const index = Number(target.dataset.day);
    const day = days[index];
    if (!day) return;
    const plotRect = plot.getBoundingClientRect();
    const cell = target.getBoundingClientRect();
    tooltip.textContent = t('chart.dailyBar', {
      date: formatShortDate(day.date, language),
      amount: money(day.value),
    });
    tooltip.hidden = false;
    const left = cell.left - plotRect.left + cell.width / 2;
    tooltip.style.left = `${Math.max(6, Math.min(plotRect.width - 6, left))}px`;
    tooltip.style.top = '2px';
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => { tooltip.hidden = true; }, 2400);
  };

  const onPointer = (event) => {
    const target = event.target.closest?.('[data-day]');
    if (target) showAt(target);
  };
  plot.addEventListener('pointerdown', onPointer, { passive: true });
  plot.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    onPointer(event);
  }, { passive: true });
  plot.addEventListener('pointerleave', () => { tooltip.hidden = true; });

  const hasSales = series.totalUnits > 0;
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
    plot,
    axisLabels(days, period, language),
    foot,
    hiddenTable(caption, [t('dailyLog.date'), t('cost.profit'), t('report.table.units')],
      days.map((day) => [formatShortDate(day.date, language), money(day.value), String(day.units)])),
  ]);
}
