import { el } from './dom.js';
import { icon } from './icons.js';

const ROWS = [
  ['cost', 'cost.cost'],
  ['commission', 'cost.commission'],
  ['shipping', 'cost.shipping'],
  ['other', 'cost.other'],
  ['ads', 'cost.ads'],
  ['returns', 'cost.returns'],
];

export function resultSentence({ t, metrics, money }) {
  if (!metrics || !Number.isFinite(metrics.netPerUnit)) return t('result.empty');
  if (metrics.netPerUnit >= 0) {
    return t('result.keep', { amount: money(metrics.netPerUnit) });
  }
  return t('result.lose', { amount: money(Math.abs(metrics.netPerUnit)) });
}

export function resultCallout({
  t, metrics, money, number, units = 0, live = false, showMonthly = true,
}) {
  const loss = metrics.netPerUnit < 0;
  const story = el('div', { class: 'result-story' }, [
    el('div', { class: ['result-spot', loss ? 'is-loss' : 'is-profit'].join(' ') }, [
      icon(loss ? 'arrowDown' : 'arrowUp', { size: 18 }),
      el('span', { text: t('result.perSale') }),
      el('strong', { class: 'money', text: money(metrics.netPerUnit) }),
    ]),
    el('p', { class: 'result-sentence', text: resultSentence({ t, metrics, money }) }),
    showMonthly && units > 0
      ? el('p', {
        class: 'result-monthly',
        text: t('result.monthly', {
          amount: money(metrics.monthlyNet),
          units: number(units),
        }),
      })
      : null,
  ]);
  if (live) story.setAttribute('aria-live', 'polite');
  return el('div', { class: 'result-callout' }, [story, breakdown({ t, metrics, money })]);
}

export function breakdown({ t, metrics, money }) {
  const values = metrics?.breakdown || {};
  const rows = ROWS
    .map(([key, labelKey]) => [labelKey, Number(values[key]) || 0, key])
    .filter(([, value]) => value !== 0);
  const profit = Number(metrics?.netPerUnit) || 0;
  if (profit !== 0) rows.push(['cost.profit', profit, 'profit']);
  const max = Math.max(
    Number(values.revenue) || 0,
    ...rows.map(([, value]) => Math.abs(value)),
    1,
  );
  return el('div', { class: 'breakdown' }, [
    el('div', { class: 'breakdown-head' }, [
      el('span', { class: 'eyebrow', text: t('result.breakdownTitle') }),
      el('span', { class: 'breakdown-base', text: t('result.revenueBase', { amount: money(values.revenue || 0) }) }),
    ]),
    el('div', { class: 'breakdown-list' }, rows.map(([labelKey, value, key]) => {
      const fill = el('span', { class: ['breakdown-fill', `fill-${key}`].join(' ') });
      fill.style.width = `${Math.min(100, Math.abs(value) / max * 100)}%`;
      return el('div', {
        class: ['breakdown-row', value < 0 ? 'is-loss' : ''].filter(Boolean).join(' '),
      }, [
        el('span', { class: 'breakdown-label', text: t(labelKey) }),
        el('span', { class: 'breakdown-track', attrs: { 'aria-hidden': 'true' } }, [fill]),
        el('span', { class: 'breakdown-value money', text: money(value) }),
      ]);
    })),
  ]);
}

export function warningHints(warnings, t) {
  if (!warnings || !warnings.length) return null;
  return el('div', { class: 'input-hints', attrs: { role: 'status' } }, [
    el('div', { class: 'input-hints-head' }, [
      icon('alert', { size: 16 }),
      el('strong', { text: t('warning.title') }),
    ]),
    el('ul', { class: 'input-hints-list' }, warnings.map((code) => el('li', { text: t(`warning.${code}`) }))),
    el('p', { class: 'input-hints-note', text: t('warning.note') }),
  ]);
}
