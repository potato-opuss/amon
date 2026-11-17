import { el, svg } from './dom.js';

let counter = 0;

export function chartId(prefix) {
  counter += 1;
  return `${prefix}-${counter}`;
}

export function svgNode(tag, attrs, children = []) {
  return svg(tag, attrs, children);
}

export function hiddenTable(caption, headers, rows) {
  return el('table', { class: 'sr-only' }, [
    el('caption', { text: caption }),
    el('thead', {}, [el('tr', {}, headers.map((header) => el('th', { attrs: { scope: 'col' }, text: header })))]),
    el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell) => el('td', { text: cell }))))),
  ]);
}

const drawn = new Set();

/**
 * Draw-in should happen once per chart family, not on every re-render. Charts
 * call this with a stable key and get `true` the first time only.
 */
export function shouldAnimate(key) {
  if (drawn.has(key)) return false;
  drawn.add(key);
  return true;
}
