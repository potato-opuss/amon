import { BRAND, getTagline } from './config.js';
import { el } from './dom.js';
import { brandMark, icon } from './icons.js';
import { iconButton } from './ui.js';

const NAV_ITEMS = [
  { route: 'dashboard', icon: 'dashboard' },
  { route: 'products', icon: 'products' },
  { route: 'report', icon: 'report' },
  { route: 'glossary', icon: 'glossary' },
  { route: 'settings', icon: 'settings' },
];

function brandBlock(language, compact = false) {
  const mark = brandMark({ size: compact ? 30 : 36 });
  return el('a', {
    class: compact ? 'brand mobile-brand' : 'brand',
    attrs: { href: '#/dashboard', 'aria-label': BRAND.name },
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
    el('span', { text: t(`nav.${item.route}`) }),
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

export function renderShell({
  content, t, route, theme, language, warning, offline = false,
}) {
  const themeIcon = theme === 'dark' ? 'sun' : 'moon';
  const themeButton = iconButton(themeIcon, t('nav.themeToggle'), {
    action: 'theme-toggle',
    variant: 'ghost',
    className: 'theme-button',
  });
  const navItems = NAV_ITEMS.map((item) => navLink(item, t, route));
  const mobileItems = NAV_ITEMS.map((item) => navLink(item, t, route, true));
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
    brandBlock(language),
    el('nav', { class: 'nav-list', attrs: { 'aria-label': t('nav.label') } }, navItems),
    el('div', { class: 'sidebar-foot' }, [
      el('span', { class: 'local-dot', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: t('app.localOnly') }),
    ]),
  ]);

  const topbar = el('header', { class: 'topbar' }, [
    brandBlock(language, true),
    el('div', { class: 'topbar-actions' }, [
      el('span', { class: 'local-chip' }, [
        el('span', { class: 'local-dot', attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: t('app.localOnly') }),
      ]),
      themeButton,
    ]),
  ]);

  const footer = el('footer', { class: 'site-footer' }, [
    el('span', { text: t('footer.local') }),
    el('span', { class: 'footer-brand', text: `${BRAND.name} — ${getTagline(language)}` }),
  ]);

  const bottomNav = el('nav', {
    class: 'bottom-nav',
    attrs: { 'aria-label': t('nav.label') },
  }, mobileItems);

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
