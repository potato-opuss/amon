import { el, replace } from './dom.js';
import { brandMark, icon } from './icons.js';
import { button, openDialog } from './ui.js';
import { helpButton } from './help.js';
import { parseDecimal } from './numbers.js';
import { formatEditableNumber, formatMoney, formatNumber } from './format.js';
import { computeProfit } from './profit.js';
import { resultCallout } from './product-insights.js';

const STEPS = [
  { key: 'welcome', fields: [] },
  { key: 'priceCost', fields: ['price', 'cost'] },
  { key: 'fees', fields: ['commission', 'shipping', 'ad'] },
  { key: 'volume', fields: ['returnRate', 'units'] },
];

const FIELDS = {
  price: { percent: false, mode: 'decimal' },
  cost: { percent: false, mode: 'decimal' },
  commission: { percent: true, mode: 'decimal' },
  shipping: { percent: false, mode: 'decimal' },
  ad: { percent: false, mode: 'decimal' },
  returnRate: { percent: true, mode: 'decimal' },
  units: { percent: false, mode: 'numeric' },
};

function numberOrZero(raw, language, percent) {
  const parsed = parseDecimal(raw, language);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return percent ? parsed / 100 : parsed;
}

export function openOnboarding({
  t, language, state, onSkip, onComplete, onCompact, onDemo,
}) {
  const draft = {
    price: 0, cost: 0, commission: 0, shipping: 0, other: 0, ad: 0, returnRate: 0, units: 0,
  };
  let step = 0;
  let settled = false;
  let previewNode = null;
  let primary = null;

  const ref = openDialog({
    title: t('onboarding.step1.title'),
    body: [],
    footer: [el('span')],
    closeLabel: t('onboarding.closeLabel'),
    className: 'onboarding-dialog wizard-dialog',
    preventDismiss: true,
    onClose: () => {
      if (!settled) onSkip();
    },
  });

  const money = (value) => formatMoney(value, state.settings.currency, language);
  const number = (value) => formatNumber(value, language);

  const settle = (callback, payload) => {
    settled = true;
    ref.close();
    setTimeout(() => callback(payload), 0);
  };

  const paintPreview = () => {
    if (!previewNode) return;
    if (!draft.price || !draft.cost) {
      previewNode.replaceChildren(el('p', {
        class: 'result-empty',
        text: t('onboarding.previewEmpty'),
      }));
      return;
    }
    const metrics = computeProfit(draft, {
      targetMargin: state.settings.targetMargin,
      vat: state.settings.vat,
    });
    previewNode.replaceChildren(resultCallout({
      t, metrics, money, number, units: draft.units,
    }));
  };

  const makeField = (key) => {
    const spec = FIELDS[key];
    const id = `wizard-${key}`;
    const label = t(`field.${key}`);
    const value = spec.percent
      ? formatEditableNumber(draft[key] * 100, language, 2)
      : formatEditableNumber(draft[key], language, 2);
    const input = el('input', {
      class: 'input',
      id,
      type: 'text',
      inputMode: spec.mode,
      autocomplete: 'off',
      value: draft[key] ? value : '',
      placeholder: t(`wizard.${key}Placeholder`),
      dataset: { wizardField: key },
    });
    input.addEventListener('input', () => {
      draft[key] = numberOrZero(input.value, language, spec.percent);
      paintPreview();
    });
    return el('div', { class: 'field' }, [
      el('div', { class: 'field-label-row' }, [
        el('label', { class: 'field-label', attrs: { for: id }, text: label }),
        helpButton(key, label),
      ]),
      spec.percent
        ? el('div', { class: 'input-suffix' }, [
          input,
          el('span', { class: 'input-suffix-mark', text: t('field.percentSuffix') }),
        ])
        : input,
      el('p', { class: 'field-hint', text: t(`field.${key}Hint`) }),
    ]);
  };

  const render = () => {
    const current = STEPS[step];
    ref.titleNode.textContent = t(`onboarding.step${step + 1}.title`);
    const fields = current.fields.map(makeField);
    previewNode = el('div', { class: 'wizard-preview', attrs: { 'aria-live': 'polite' } });
    const welcome = step === 0;
    replace(ref.body, [
      el('div', { class: 'wizard-progress' }, [
        el('div', { class: 'wizard-progress-copy' }, [
          el('span', { text: t('onboarding.progress', { current: step + 1, total: STEPS.length }) }),
          el('span', { class: 'wizard-step-label', text: t(`onboarding.step${step + 1}.label`) }),
        ]),
        el('progress', {
          class: 'wizard-bar',
          max: STEPS.length,
          value: step + 1,
          attrs: { 'aria-label': t('onboarding.progress', { current: step + 1, total: STEPS.length }) },
        }),
      ]),
      welcome
        ? el('div', { class: 'wizard-welcome' }, [
          el('div', { class: 'wizard-mark', attrs: { 'aria-hidden': 'true' } }, [
            brandMark({ size: 76 }),
          ]),
          el('p', { class: 'onboarding-body', text: t('onboarding.step1.body') }),
          el('ul', { class: 'wizard-points' }, [1, 2, 3].map((index) => el('li', {}, [
            icon('check', { size: 16 }),
            el('span', { text: t(`onboarding.point${index}`) }),
          ]))),
        ])
        : el('div', { class: 'wizard-layout' }, [
          el('div', { class: 'wizard-fields' }, [
            el('div', { class: 'form-grid two-col' }, fields),
            el('p', { class: 'field-hint', text: t('onboarding.stepHint') }),
          ]),
          el('div', { class: 'wizard-preview-panel' }, [
            el('span', { class: 'eyebrow', text: t('onboarding.previewTitle') }),
            previewNode,
          ]),
        ]),
    ]);
    paintPreview();

    const compact = button(t('onboarding.skipToForm'), {
      variant: 'ghost',
      iconName: 'edit',
      className: 'wizard-compact',
    });
    compact.addEventListener('click', () => {
      settled = true;
      ref.close();
      onCompact();
    });
    const controls = [compact];
    if (step > 0) {
      const back = button(t('onboarding.back'), { variant: 'ghost', iconName: 'arrowLeft' });
      back.addEventListener('click', () => {
        step -= 1;
        render();
      });
      controls.push(back);
    }
    if (step === STEPS.length - 1) {
      const demo = button(t('onboarding.demo'), { variant: 'secondary', iconName: 'spark' });
      demo.addEventListener('click', () => settle(onDemo));
      controls.push(demo);
      primary = button(t('onboarding.finish'), { variant: 'primary', iconName: 'arrowRight' });
      primary.addEventListener('click', () => settle(onComplete, { ...draft }));
    } else {
      primary = button(t('onboarding.next'), { variant: 'primary', iconName: 'arrowRight' });
      primary.addEventListener('click', () => {
        step = Math.min(STEPS.length - 1, step + 1);
        render();
      });
    }
    controls.push(primary);
    replace(ref.footer, controls);
    requestAnimationFrame(() => {
      const firstInput = ref.body.querySelector('input');
      (firstInput || primary)?.focus({ preventScroll: true });
    });
  };

  render();
  return { close: () => ref.close() };
}
