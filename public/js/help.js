import { el } from './dom.js';
import { icon } from './icons.js';
import { createTranslator } from './i18n.js';
import { helpTr, helpUiTr } from './locales/help.tr.js';
import { helpEn, helpUiEn } from './locales/help.en.js';

const HELP = {
  tr: { entries: helpTr, ui: helpUiTr },
  en: { entries: helpEn, ui: helpUiEn },
};

let active = null;

function currentLanguage() {
  return document.documentElement.lang === 'en' ? 'en' : 'tr';
}

export function helpEntry(id, language = currentLanguage()) {
  const pack = HELP[language] || HELP.tr;
  return pack.entries[id] || HELP.tr.entries[id] || null;
}

export function helpLabel(id, fieldLabel, language = currentLanguage()) {
  const entry = helpEntry(id, language);
  const t = createTranslator(language);
  return t('help.open', { title: entry?.title || fieldLabel });
}

export function helpButton(id, fieldLabel, { className = '' } = {}) {
  return el('button', {
    type: 'button',
    class: ['help-trigger', className].filter(Boolean).join(' '),
    dataset: { help: id },
    attrs: {
      'aria-label': helpLabel(id, fieldLabel),
      'aria-haspopup': 'dialog',
    },
  }, [icon('help', { size: 18 })]);
}

function section(label, text, extraClass = '') {
  return el('div', { class: ['help-section', extraClass].filter(Boolean).join(' ') }, [
    el('span', { class: 'help-section-label', text: label }),
    el('p', { class: 'help-section-text', text }),
  ]);
}

function positionPanel(panel, trigger) {
  const isDesktop = window.matchMedia('(min-width: 768px)').matches;
  if (!isDesktop || !trigger?.isConnected) return;
  const width = Math.min(380, window.innerWidth - 24);
  const rect = trigger.getBoundingClientRect();
  const height = panel.offsetHeight || 360;
  let top = rect.bottom + 8;
  if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 8);
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left - width / 2));
  panel.style.width = `${width}px`;
  panel.style.top = `${top}px`;
  panel.style.left = `${left}px`;
}

export function closeHelp({ restore = true } = {}) {
  if (!active) return;
  const { layer, trigger, onKey, onResize, onPointer } = active;
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('resize', onResize);
  document.removeEventListener('pointerdown', onPointer, true);
  document.body.classList.remove('help-open');
  layer.classList.remove('is-open');
  active = null;
  const remove = () => {
    if (typeof layer.close === 'function' && layer.open) layer.close();
    layer.remove();
  };
  setTimeout(remove, 190);
  if (restore && trigger?.isConnected) trigger.focus({ preventScroll: true });
}

export function openHelp(id, trigger) {
  closeHelp({ restore: false });
  const language = currentLanguage();
  const pack = HELP[language] || HELP.tr;
  const entry = pack.entries[id] || HELP.tr.entries[id];
  if (!entry) return;
  const t = createTranslator(language);
  const ui = pack.ui;
  const titleId = `help-title-${Math.random().toString(36).slice(2, 8)}`;
  const closeButton = el('button', {
    type: 'button',
    class: 'btn btn-ghost btn-icon help-close',
    attrs: { 'aria-label': ui.close },
  }, [icon('close', { size: 18 })]);
  const glossary = entry.glossary
    ? el('a', {
      class: 'help-glossary',
      attrs: { href: `#/glossary?term=${encodeURIComponent(entry.glossary)}` },
    }, [icon('glossary', { size: 16 }), el('span', { text: ui.glossary })])
    : null;

  const panel = el('div', {
    class: 'help-panel',
    attrs: { tabindex: '-1' },
  }, [
    el('header', { class: 'help-head' }, [
      el('h2', { class: 'help-title', id: titleId, text: entry.title }),
      closeButton,
    ]),
    el('div', { class: 'help-body' }, [
      section(ui.what, entry.what),
      section(ui.where, entry.where),
      section(ui.example, entry.example),
      section(ui.mistake, entry.mistake),
      entry.range ? section(ui.range, entry.range, 'help-range') : null,
    ]),
    el('footer', { class: 'help-foot' }, [
      el('p', { class: 'help-disclaimer', text: ui.disclaimer }),
      glossary,
    ]),
  ]);
  const backdrop = el('div', { class: 'help-backdrop', attrs: { 'aria-hidden': 'true' } });
  const layer = el('dialog', {
    class: 'help-layer',
    attrs: { 'aria-labelledby': titleId },
  }, [backdrop, panel]);

  const onKey = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeHelp();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')]
      .filter((node) => !node.disabled && node.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  const onResize = () => closeHelp({ restore: false });
  const onPointer = (event) => {
    if (panel.contains(event.target) || trigger?.contains(event.target)) return;
    if (window.matchMedia('(min-width: 768px)').matches) closeHelp();
  };

  active = { layer, trigger, onKey, onResize, onPointer };
  document.body.appendChild(layer);
  document.body.classList.add('help-open');
  if (typeof layer.showModal === 'function') layer.showModal();
  else layer.setAttribute('open', '');
  layer.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeHelp();
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  document.addEventListener('pointerdown', onPointer, true);
  backdrop.addEventListener('click', () => closeHelp());
  closeButton.addEventListener('click', () => closeHelp());
  glossary?.addEventListener('click', () => closeHelp({ restore: false }));
  positionPanel(panel, trigger);
  requestAnimationFrame(() => {
    layer.classList.add('is-open');
    closeButton.focus({ preventScroll: true });
  });
}

document.addEventListener('click', (event) => {
  const trigger = event.target.closest?.('[data-help]');
  if (!trigger) return;
  event.preventDefault();
  openHelp(trigger.dataset.help, trigger);
});
