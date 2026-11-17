import { el, svg } from './dom.js';

let counter = 0;
const drawn = new Set();

/**
 * Small, decorative 7-day profit trend for the hero. The real numbers stay in
 * the text, so the line is hidden from assistive tech and simply mirrors shape.
 */
export function heroSparkline({
  days, money, ariaLabel, key = 'hero',
}) {
  const width = 148;
  const height = 44;
  const pad = 4;
  const values = days.map((day) => (Number.isFinite(day.value) ? day.value : 0));
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const step = (width - pad * 2) / Math.max(values.length - 1, 1);
  const points = values.map((value, index) => [
    pad + index * step,
    pad + ((max - value) / span) * (height - pad * 2),
  ]);
  const line = points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
  const area = `${line} L${(width - pad).toFixed(2)} ${height} L${pad} ${height} Z`;
  const last = points[points.length - 1] || [width - pad, height / 2];
  const animate = !drawn.has(key);
  drawn.add(key);
  counter += 1;
  const gradient = `spark-fill-${counter}`;
  const tone = (values[values.length - 1] || 0) < 0 ? 'is-loss' : 'is-profit';

  const node = svg('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: ['hero-spark', tone, animate ? 'is-drawing' : ''].filter(Boolean).join(' '),
    role: 'img',
    'aria-label': ariaLabel,
  }, [
    svg('defs', {}, [
      svg('linearGradient', { id: gradient, x1: '0', y1: '0', x2: '0', y2: '1' }, [
        svg('stop', { offset: '0%', class: 'spark-stop-top' }),
        svg('stop', { offset: '100%', class: 'spark-stop-bottom' }),
      ]),
    ]),
    svg('path', { d: area, fill: `url(#${gradient})`, class: 'spark-area' }),
    svg('path', {
      d: line,
      pathLength: 1,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      class: 'spark-line',
    }),
    svg('circle', {
      cx: last[0], cy: last[1], r: 2.6, fill: 'currentColor', class: 'spark-dot',
    }),
  ]);

  const caption = el('span', {
    class: 'hero-spark-caption',
    text: money(values[values.length - 1] || 0),
  });
  return el('div', { class: 'hero-spark-wrap' }, [node, caption]);
}
