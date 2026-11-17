import { el } from '../dom.js';
import { icon } from '../icons.js';
import { emptyState, pageHeader } from '../ui.js';
import { localeFor } from '../format.js';
import { glossaryTr } from '../locales/glossary.tr.js';
import { glossaryEn } from '../locales/glossary.en.js';

const GLOSSARY = { tr: glossaryTr, en: glossaryEn };

function searchable(entry) {
  return [entry.term, entry.short, entry.body, ...(entry.keywords || [])].join(' ').toLowerCase();
}

function normalize(value, language) {
  return String(value).toLocaleLowerCase(localeFor(language))
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function termFromHash() {
  try {
    const query = window.location.hash.split('?')[1] || '';
    return new URLSearchParams(query).get('term');
  } catch {
    return null;
  }
}

function card(ctx, entry, target) {
  return el('article', {
    class: ['card', 'glossary-card', target ? 'is-target' : ''].filter(Boolean).join(' '),
    dataset: { term: entry.id },
    attrs: { tabindex: '-1', 'aria-labelledby': `glossary-${entry.id}` },
  }, [
    el('div', { class: 'glossary-card-head' }, [
      el('h2', { id: `glossary-${entry.id}`, text: entry.term }),
      target ? el('span', { class: 'badge badge-accent', text: ctx.t('glossary.fromHelp') }) : null,
    ]),
    el('p', { class: 'glossary-short', text: entry.short }),
    el('p', { class: 'glossary-body', text: entry.body }),
    el('div', { class: 'glossary-example' }, [
      el('span', { class: 'eyebrow', text: ctx.t('glossary.exampleLabel') }),
      el('p', { text: entry.example }),
    ]),
  ]);
}

export function render(ctx) {
  const entries = GLOSSARY[ctx.language] || GLOSSARY.tr;
  const target = termFromHash();
  let query = '';

  const search = el('input', {
    class: 'input glossary-search',
    id: 'glossary-search',
    type: 'search',
    autocomplete: 'off',
    placeholder: ctx.t('glossary.searchPlaceholder'),
    attrs: { 'aria-describedby': 'glossary-result-count' },
  });
  const clear = el('button', {
    type: 'button',
    class: 'glossary-clear',
    hidden: true,
    attrs: { 'aria-label': ctx.t('glossary.clearSearch') },
  }, [icon('close', { size: 16 }), el('span', { text: ctx.t('glossary.clearSearch') })]);
  const count = el('p', {
    class: 'glossary-count',
    id: 'glossary-result-count',
    attrs: { 'aria-live': 'polite' },
  });
  const list = el('div', { class: 'glossary-list' });

  const paint = () => {
    const term = normalize(query.trim(), ctx.language);
    const visible = entries.filter((entry) => (
      !term || normalize(searchable(entry), ctx.language).includes(term)
    ));
    list.replaceChildren();
    if (!visible.length) {
      list.appendChild(emptyState({
        iconName: 'search',
        title: ctx.t('glossary.noResults'),
        body: ctx.t('glossary.noResultsHint'),
        actions: [],
      }));
    } else {
      visible.forEach((entry) => list.appendChild(card(ctx, entry, entry.id === target)));
    }
    count.textContent = ctx.t('glossary.results', { count: visible.length });
    clear.hidden = !query;
  };

  search.addEventListener('input', () => {
    query = search.value;
    paint();
  });
  clear.addEventListener('click', () => {
    query = '';
    search.value = '';
    search.focus();
    paint();
  });

  paint();
  requestAnimationFrame(() => {
    const node = target ? list.querySelector(`[data-term="${target}"]`) : null;
    if (node) node.focus({ preventScroll: true });
  });

  return el('section', { class: 'view glossary-view' }, [
    pageHeader(ctx.t('glossary.title'), ctx.t('glossary.subtitle')),
    el('div', { class: 'card glossary-tools' }, [
      el('label', { class: 'field-label', attrs: { for: 'glossary-search' }, text: ctx.t('glossary.searchLabel') }),
      el('div', { class: 'glossary-search-row' }, [search, clear]),
      count,
    ]),
    list,
  ]);
}
