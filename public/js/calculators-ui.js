import { el } from './dom.js';
import { button, openDialog } from './ui.js';
import { calculatorValue } from './calculators.js';
import { formatMoney, formatPercent } from './format.js';

const KINDS = {
  ad: {
    title: 'calc.ad.title',
    first: 'calc.ad.first',
    second: 'calc.ad.second',
    inputMode: ['decimal', 'numeric'],
  },
  return: {
    title: 'calc.return.title',
    first: 'calc.return.first',
    second: 'calc.return.second',
    inputMode: ['numeric', 'numeric'],
  },
  commission: {
    title: 'calc.commission.title',
    first: 'calc.commission.first',
    second: 'calc.commission.second',
    inputMode: ['decimal', 'decimal'],
  },
};

function inputField(id, label, mode, value) {
  return el('div', { class: 'field' }, [
    el('label', { class: 'field-label', attrs: { for: id }, text: label }),
    el('input', {
      class: 'input',
      id,
      type: 'text',
      inputMode: mode,
      autocomplete: 'off',
      value: value === undefined || value === null ? '' : String(value),
    }),
  ]);
}

export function openCalculator({
  kind, t, language, currency, defaults = {}, onApply, closeLabel,
}) {
  const spec = KINDS[kind];
  if (!spec) return;
  const suffix = Math.random().toString(36).slice(2, 7);
  const first = inputField(`calc-${suffix}-a`, t(spec.first), spec.inputMode[0], defaults.first);
  const second = inputField(`calc-${suffix}-b`, t(spec.second), spec.inputMode[1], defaults.second);
  const firstInput = first.querySelector('input');
  const secondInput = second.querySelector('input');
  const result = el('div', {
    class: 'calc-result',
    attrs: { 'aria-live': 'polite' },
  });
  let current = { ok: false };

  const format = (value) => {
    if (kind === 'ad') return t('calc.ad.result', { value: formatMoney(value.value, currency, language) });
    return formatPercent(value.value, language);
  };

  const refresh = () => {
    current = calculatorValue(kind, firstInput.value, secondInput.value);
    result.classList.toggle('is-error', !current.ok);
    result.textContent = current.ok ? format(current) : t(`calc.${current.code}`);
    apply.disabled = !current.ok;
  };

  const cancel = button(t('common.cancel'), { variant: 'ghost' });
  const apply = button(t('calc.apply'), { variant: 'primary', disabled: true });
  const ref = openDialog({
    title: t(spec.title),
    body: [
      el('p', { class: 'calc-note', text: t('calc.note') }),
      el('div', { class: 'calc-fields' }, [first, second]),
      result,
    ],
    footer: [cancel, apply],
    closeLabel,
    className: 'calc-dialog',
  });
  firstInput.addEventListener('input', refresh);
  secondInput.addEventListener('input', refresh);
  cancel.addEventListener('click', ref.close);
  apply.addEventListener('click', () => {
    if (!current.ok) return;
    const fieldValue = kind === 'ad' ? current.value : current.percent;
    ref.close();
    onApply(fieldValue);
  });
  refresh();
}
