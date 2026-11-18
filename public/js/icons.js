import { el, svg } from './dom.js';

const PATHS = {
  dashboard: [
    ['rect', { x: 3, y: 3, width: 7, height: 7, rx: 2 }],
    ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 2 }],
    ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 2 }],
    ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 2 }],
  ],
  products: [
    ['path', { d: 'M20.6 13.6 12.4 21.8a2 2 0 0 1-2.8 0L3.9 16a2 2 0 0 1 0-2.8l8.2-8.2h6.5a2 2 0 0 1 2 2v6.6Z' }],
    ['circle', { cx: 16, cy: 8, r: 1.4 }],
  ],
  report: [
    ['path', { d: 'M6 3h8l4 4v14H6z' }],
    ['path', { d: 'M14 3v5h5M9 12h6M9 16h6' }],
  ],
  glossary: [
    ['path', { d: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H11v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z' }],
    ['path', { d: 'M20 5.5A2.5 2.5 0 0 0 17.5 3H13v17h4.5A2.5 2.5 0 0 1 20 22V5.5Z' }],
  ],
  help: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M9.6 9.2a2.5 2.5 0 1 1 3.9 2.1c-.9.6-1.5 1.1-1.5 2.2M12 17.2v.1' }],
  ],
  calculator: [
    ['rect', { x: 4, y: 2.5, width: 16, height: 19, rx: 2.5 }],
    ['path', { d: 'M8 7h8M8 12h.1M12 12h.1M16 12h.1M8 16.5h.1M12 16.5h.1M16 16.5h.1' }],
  ],
  settings: [
    ['path', { d: 'M4 6h5M13 6h7M4 12h10M18 12h2M4 18h2M10 18h10' }],
    ['circle', { cx: 11, cy: 6, r: 2 }],
    ['circle', { cx: 16, cy: 12, r: 2 }],
    ['circle', { cx: 8, cy: 18, r: 2 }],
  ],
  sun: [
    ['circle', { cx: 12, cy: 12, r: 4 }],
    ['path', { d: 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4' }],
  ],
  moon: [['path', { d: 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z' }]],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  search: [
    ['circle', { cx: 10.5, cy: 10.5, r: 6.5 }],
    ['path', { d: 'm16 16 4.5 4.5' }],
  ],
  close: [['path', { d: 'm6 6 12 12M18 6 6 18' }]],
  trash: [
    ['path', { d: 'M4 7h16M9 7V4h6v3M6.5 7l.8 13h9.4l.8-13M10 11v5M14 11v5' }],
  ],
  edit: [['path', { d: 'M13.5 5.5 18.5 10.5M5 19l3.5-.8L19.2 7.5a2.1 2.1 0 0 0-3-3L5.5 15.2 5 19Z' }]],
  copy: [
    ['rect', { x: 8, y: 8, width: 11, height: 12, rx: 2 }],
    ['path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2' }],
  ],
  download: [['path', { d: 'M12 3v12M7 10l5 5 5-5M4 20h16' }]],
  upload: [['path', { d: 'M12 16V4M7 9l5-5 5 5M4 20h16' }]],
  print: [
    ['path', { d: 'M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2' }],
    ['rect', { x: 7, y: 14, width: 10, height: 7, rx: 1 }],
  ],
  check: [['path', { d: 'm5 12 4.5 4.5L19 6.5' }]],
  alert: [
    ['path', { d: 'M12 3 2.8 20h18.4L12 3Z' }],
    ['path', { d: 'M12 9v5M12 17.5v.1' }],
  ],
  info: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 11v6M12 7.5v.1' }],
  ],
  undo: [['path', { d: 'M9 7 4 12l5 5M4 12h9a6 6 0 0 1 6 6' }]],
  arrowUp: [['path', { d: 'M12 19V5M6 11l6-6 6 6' }]],
  arrowDown: [['path', { d: 'M12 5v14M6 13l6 6 6-6' }]],
  arrowLeft: [['path', { d: 'm15 5-7 7 7 7' }]],
  arrowRight: [['path', { d: 'm9 5 7 7-7 7' }]],
  chevronDown: [['path', { d: 'm6 9 6 6 6-6' }]],
  filter: [['path', { d: 'M4 6h16M7 12h10M10 18h4' }]],
  calendar: [
    ['rect', { x: 3, y: 5, width: 18, height: 16, rx: 2 }],
    ['path', { d: 'M8 3v4M16 3v4M3 10h18' }],
  ],
  stock: [
    ['path', { d: 'm4 8 8-4 8 4-8 4-8-4Z' }],
    ['path', { d: 'M4 8v8l8 4 8-4V8M12 12v8' }],
  ],
  spark: [['path', { d: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8' }]],
  eye: [
    ['path', { d: 'M2.5 12C5.4 7.4 8.4 5 12 5s6.6 2.4 9.5 7c-2.9 4.6-5.9 7-9.5 7S5.4 16.6 2.5 12Z' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
  ],
  bolt: [['path', { d: 'M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z' }]],
  link: [
    ['path', { d: 'M10 13.5a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7L11.5 6' }],
    ['path', { d: 'M14 10.5a4 4 0 0 0-5.7 0L5 13.8a4 4 0 0 0 5.7 5.7L12.5 18' }],
  ],
  refresh: [
    ['path', { d: 'M20 12a8 8 0 1 1-2.4-5.7' }],
    ['path', { d: 'M20 4v5h-5' }],
  ],
  logout: [
    ['path', { d: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4' }],
    ['path', { d: 'M10 8l-4 4 4 4M6 12h10' }],
  ],
  clock: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 7v5l3.5 2' }],
  ],
};

export function icon(name, { size = 20, className = '' } = {}) {
  const shapes = PATHS[name] || PATHS.info;
  const children = shapes.map(([tag, attrs]) => svg(tag, attrs));
  return svg('svg', {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.8,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    class: `icon ${className}`.trim(),
    'aria-hidden': 'true',
    focusable: 'false',
  }, children);
}

/**
 * Original mark: an almond eye with an iris ring, a pupil carrying a small
 * rising trend tick, and one highlight. Geometric, symmetrical and legible at
 * 16 px. Never pyramid, triangle-in-eye or religious imagery.
 */
export function brandMark({ size = 34, className = '', living = true } = {}) {
  return svg('svg', {
    viewBox: '0 0 64 64',
    width: size,
    height: size,
    class: `brand-mark ${className}`.trim(),
    'aria-hidden': 'true',
    focusable: 'false',
    ...(living ? { 'data-living': 'true' } : {}),
  }, [
    svg('path', {
      d: 'M4.5 32C12.5 17.5 21.5 11 32 11s19.5 6.5 27.5 21C51.5 46.5 42.5 53 32 53S12.5 46.5 4.5 32Z',
      class: 'eye-outline',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    svg('g', { class: 'eye-open' }, [
      svg('g', { class: 'eye-inner' }, [
        svg('circle', {
          cx: 32,
          cy: 32,
          r: 13,
          class: 'eye-iris',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 3,
        }),
        svg('g', { class: 'eye-track' }, [
          svg('circle', { cx: 32, cy: 32, r: 6.6, class: 'eye-pupil', fill: 'currentColor' }),
          svg('path', {
            d: 'm28.6 34.3 3-3 2.2 2.2 4.2-5',
            class: 'eye-trend',
            fill: 'none',
            stroke: 'var(--surface)',
            'stroke-width': 1.7,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          }),
          svg('circle', { cx: 28.1, cy: 28.1, r: 1.7, class: 'eye-shine', fill: 'var(--surface)' }),
        ]),
      ]),
    ]),
  ]);
}

export function brandLockup({ size = 32, className = '', living = true } = {}) {
  return el('span', { class: `brand-lockup ${className}`.trim() }, [
    brandMark({ size, living }),
    el('span', { class: 'brand-wordmark', text: 'Amon' }),
  ]);
}
