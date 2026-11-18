import { BRAND, getTagline } from './config.js';
import { el } from './dom.js';
import { brandMark, icon } from './icons.js';
import { iconButton, statusBadge } from './ui.js';

const NAV_ITEMS = [
  { route: 'dashboard', icon: 'dashboard' },
  { route: 'products', icon: 'products' },
  { route: 'report', icon: 'report' },
  { route: 'glossary', icon: 'glossary' },
  { route: 'settings', icon: 'settings' },
];

const LIVE_NAV = [
  { route: 'live', label: 'nav.liveOverview', icon: 'dashboard' },
  { route: 'live/orders', label: 'nav.liveOrders', icon: 'report' },
  { route: 'live/products', label: 'nav.liveProducts', icon: 'products' },
  { route: 'live/loss', label: 'nav.liveLoss', icon: 'alert' },
  { route: 'live/stock', label: 'nav.liveStock', icon: 'stock' },
  { route: 'live/settings', label: 'nav.liveSettings', icon: 'settings' },
];

const LIVE_MOBILE = LIVE_NAV.filter((item) => item.route !== 'live/stock');

function homeHref(live) {
  return live ? '#/live' : '#/dashboard';
}

function brandBlock(language, live, compact = false) {
  const mark = brandMark({ size: compact ? 30 : 36 });
  return el('a', {
    class: compact ? 'brand mobile-brand' : 'brand',
    attrs: { href: homeHref(live), 'aria-label': BRAND.name },
  }, [
    mark,
    el('span', { class: 'brand-copy' }, [
      el('span', { class: 'brand-name', text: BRAND.name }),
      compact ? null : el('span', { class: 'brand-tagline', text: getTagline(language) }),
    ]),
  ]);
}

function navLink(item, t, route, mobile = false) {
  const active = item.route === route;
  return el('a', {
    class: ['nav-link', mobile ? 'bottom-link' : '', active ? 'is-active' : ''].filter(Boolean).join(' '),
    attrs: {
      href: `#/${item.route}`,
      ...(active ? { 'aria-current': 'page' } : {}),
    },
  }, [
    icon(item.icon, { size: mobile ? 22 : 20 }),
    el('span', { text: item.label ? t(item.label) : t(`nav.${item.route}`) }),
  ]);
}

function modeButton(t, mode, label, active) {
  return el('button', {
    type: 'button',
    class: ['segmented-btn', active ? 'is-active' : ''].filter(Boolean).join(' '),
    dataset: { action: 'set-mode', mode },
    attrs: { 'aria-pressed': active ? 'true' : 'false' },
    text: label,
  });
}

function modeSwitch(t, live) {
  return el('div', {
    class: 'segmented mode-switch',
    attrs: { role: 'group', 'aria-label': t('nav.mode') },
  }, [
    modeButton(t, 'local', t('nav.modeLocal'), !live),
    modeButton(t, 'live', t('nav.modeLive'), live),
  ]);
}

function offlineBanner(t) {
  return el('div', {
    class: 'offline-banner',
    attrs: { role: 'status' },
  }, [
    icon('info', { size: 18 }),
    el('p', {}, [
      el('strong', { text: t('app.offline') }),
      el('span', { text: t('app.offlineHint') }),
    ]),
  ]);
}

function warningBanner(warning, t) {
  if (!warning) return null;
  const key = warning === 'corruptStorage' ? 'app.corruptStorage' : 'app.storageUnavailable';
  return el('div', {
    class: ['warning-banner', warning === 'corruptStorage' ? 'warning-warm' : 'warning-caution'],
    attrs: { role: 'status' },
  }, [
    icon('alert', { size: 18 }),
    el('p', { text: t(key) }),
    iconButton('close', t('common.dismiss'), {
      action: 'dismiss-warning',
      variant: 'ghost',
      className: 'warning-close',
    }),
  ]);
}

function statusChip(t, live, store) {
  if (!live) {
    return el('span', { class: 'local-chip' }, [
      el('span', { class: 'local-dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: t('app.localOnly') }),
    ]);
  }
  return el('span', { class: 'live-chip' }, [
    statusBadge(t('live.badge.connected'), 'accent'),
    el('span', {
      class: 'live-chip-store',
      text: store ? store.name : t('app.liveDisconnected'),
    }),
  ]);
}

export function renderShell({
  content, t, route, theme, language, warning, offline = false,
  live = false, store = null,
}) {
  const themeIcon = theme === 'dark' ? 'sun' : 'moon';
  const themeButton = iconButton(themeIcon, t('nav.themeToggle'), {
    action: 'theme-toggle',
    variant: 'ghost',
    className: 'theme-button',
  });
  const items = live ? LIVE_NAV : NAV_ITEMS;
  const mobileItems = live ? LIVE_MOBILE : NAV_ITEMS;
  const navItems = items.map((item) => navLink(item, t, route));
  const mobileNav = mobileItems.map((item) => navLink(item, t, route, true));
  const main = el('main', {
    id: 'main-content',
    class: 'main',
    attrs: { tabindex: '-1' },
  }, content);

  const skipLink = el('a', {
    class: 'skip-link',
    attrs: { href: '#main-content' },
    dataset: { action: 'skip-content' },
    text: t('app.skipToContent'),
  });

  const sidebar = el('aside', { class: 'sidebar' }, [
    brandBlock(language, live),
    el('nav', { class: 'nav-list', attrs: { 'aria-label': t('nav.label') } }, navItems),
    el('div', { class: 'sidebar-foot' }, [
      el('span', { class: 'local-dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', {
        text: live
          ? (store ? t('app.liveConnected') : t('app.liveDisconnected'))
          : t('app.localOnly'),
      }),
    ]),
  ]);

  const topbar = el('header', { class: 'topbar' }, [
    brandBlock(language, live, true),
    el('div', { class: 'topbar-actions' }, [
      modeSwitch(t, live),
      statusChip(t, live, store),
      themeButton,
    ]),
  ]);

  const footer = el('footer', { class: 'site-footer' }, [
    el('span', { text: live ? t('footer.live') : t('footer.local') }),
    el('span', { class: 'footer-brand', text: `${BRAND.name} — ${getTagline(language)}` }),
  ]);

  const bottomNav = el('nav', {
    class: 'bottom-nav',
    attrs: { 'aria-label': t('nav.label') },
  }, mobileNav);

  const frame = el('div', { class: 'app-frame' }, [
    topbar,
    offline ? offlineBanner(t) : null,
    warningBanner(warning, t),
    main,
    footer,
  ]);

  const shell = el('div', { class: 'app-shell' }, [sidebar, frame, bottomNav, skipLink]);
  return { shell, main };
}
