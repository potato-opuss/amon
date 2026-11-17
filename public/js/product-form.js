import { COMMISSION_PRESETS, DEFAULT_LOW_STOCK, LIMITS } from './config.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { button, openDialog } from './ui.js';
import { parseDecimal } from './numbers.js';
import { computeProfit } from './profit.js';
import { formatEditableNumber, formatMoney, formatNumber, formatPercent } from './format.js';
import { openCalculator } from './calculators-ui.js';
import { productWarnings } from './calculators.js';
import { resultCallout, warningHints } from './product-insights.js';
import { helpButton } from './help.js';

function numericSpec(key, extra = {}) {
  return {
    key,
    labelKey: `field.${key}`,
    hintKey: `field.${key}Hint`,
    optional: true,
    required: false,
    inputMode: 'decimal',
    ...extra,
  };
}

const NUMERIC_FIELDS = [
  numericSpec('price', { required: true, minExclusive: true, section: 'costs' }),
  numericSpec('cost', { required: true, section: 'costs' }),
  numericSpec('commission', { required: true, max: 100, percent: true, section: 'costs', calculator: 'commission' }),
  numericSpec('shipping', { section: 'costs' }),
  numericSpec('other', { section: 'costs' }),
  numericSpec('ad', { section: 'costs', calculator: 'ad' }),
  numericSpec('returnRate', { max: 100, percent: true, section: 'costs', calculator: 'return' }),
  numericSpec('units', { integer: true, section: 'volume' }),
  numericSpec('stock', { integer: true, section: 'volume' }),
  numericSpec('lowStockAt', { integer: true, defaultValue: DEFAULT_LOW_STOCK, section: 'volume' }),
];

function validateNumber(raw, spec, language) {
  const text = raw.trim();
  if (!text) {
    if (spec.required) return { error: 'validate.required' };
    return { value: spec.defaultValue ?? 0 };
  }
  const parsed = parseDecimal(text, language);
  if (!Number.isFinite(parsed)) return { error: 'validate.number' };
  if (spec.minExclusive && parsed <= 0) return { error: 'validate.priceZero' };
  if (parsed < 0) return { error: 'validate.nonNegative' };
  if (spec.max !== undefined && parsed > spec.max) return { error: 'validate.percentRange' };
  if (spec.integer && !Number.isInteger(parsed)) return { error: 'validate.integer' };
  return { value: spec.percent ? parsed / 100 : parsed };
}

export function openProductForm({
  t, language, state, product = null, draft = null, onSubmit, closeLabel,
}) {
  const editing = Boolean(product);
  const source = product || draft;
  const formId = `product-form-${Date.now().toString(36)}`;
  const suffix = formId.slice(-6);
  const form = el('form', {
    id: formId,
    class: 'form-grid product-form',
    attrs: { novalidate: '' },
  });
  const fields = new Map();
  const numericInputs = new Map();

  const makeField = (key, {
    required = false, input, hint = null, optional = false, suffixMark = null,
    helpId = null, calculator = null,
  }) => {
    const id = `pf-${suffix}-${key}`;
    const hintId = hint ? `${id}-hint` : null;
    const errorId = `${id}-error`;
    const label = el('label', { class: 'field-label', attrs: { for: id } }, [
      t(`field.${key}`),
      required
        ? el('span', { class: 'required-mark', attrs: { 'aria-hidden': 'true' }, text: ' *' })
        : null,
      optional ? el('span', { class: 'field-optional', text: ` · ${t('common.optional')}` }) : null,
    ]);
    const control = input;
    control.id = id;
    control.classList.add('input');
    if (required) control.required = true;
    if (hintId) control.setAttribute('aria-describedby', `${hintId} ${errorId}`);
    else control.setAttribute('aria-describedby', errorId);
    const error = el('p', { class: 'field-error', id: errorId, attrs: { 'aria-live': 'polite' } });
    const wrapper = el('div', { class: 'field' }, [
      el('div', { class: 'field-label-row' }, [
        label,
        calculator
          ? el('button', {
            type: 'button',
            class: 'field-calc',
            dataset: { calculator, calculatorField: key },
            attrs: {
              'aria-haspopup': 'dialog',
              'aria-label': t('calc.open', { field: t(`field.${key}`) }),
            },
          }, [icon('calculator', { size: 16 }), el('span', { text: t('calc.short') })])
          : null,
        helpId ? helpButton(helpId, t(`field.${key}`)) : null,
      ]),
      suffixMark ? el('div', { class: 'input-suffix' }, [control, el('span', { class: 'input-suffix-mark', text: suffixMark })]) : control,
      hint ? el('p', { class: 'field-hint', id: hintId, text: hint }) : null,
      error,
    ]);
    fields.set(key, { wrapper, control, error });
    return wrapper;
  };

  const valueFor = (key) => {
    if (!source) return key === 'lowStockAt' ? String(DEFAULT_LOW_STOCK) : '';
    if (key === 'commission' || key === 'returnRate') {
      return formatEditableNumber(source[key] * 100, language, 2);
    }
    if (key === 'stock' && (source.stock === null || source.stock === undefined)) return '';
    if (!product && !source[key] && (key === 'price' || key === 'cost')) return '';
    if (key === 'stock' || key === 'units' || key === 'lowStockAt') {
      return formatEditableNumber(source[key] ?? 0, language, 0);
    }
    return formatEditableNumber(source[key] ?? 0, language, 6);
  };

  for (const spec of NUMERIC_FIELDS) {
    const input = el('input', {
      type: 'text',
      inputMode: spec.inputMode,
      value: valueFor(spec.key),
      autocomplete: 'off',
      spellcheck: false,
      dataset: { numericField: spec.key },
    });
    numericInputs.set(spec.key, input);
    const hintKey = spec.key === 'returnRate' && !product ? 'field.returnRateHint' : spec.hintKey;
    const node = makeField(spec.key, {
      required: spec.required,
      optional: !spec.required,
      input,
      hint: t(hintKey),
      suffixMark: spec.percent ? t('field.percentSuffix') : null,
      helpId: spec.key,
      calculator: spec.calculator || null,
    });
    fields.get(spec.key).wrapper = node;
  }

  const fieldNode = (key) => fields.get(key)?.wrapper;

  const nameInput = el('input', {
    type: 'text',
    class: 'input',
    value: source?.name || '',
    maxlength: LIMITS.maxNameLength,
    autocomplete: 'off',
    placeholder: t('field.namePlaceholder'),
    dataset: { autofocus: '', lengthCounter: 'name' },
  });
  const nameNode = makeField('name', {
    required: true, input: nameInput, helpId: 'name',
  });
  const counter = el('span', { class: 'field-counter', attrs: { 'aria-hidden': 'true' } });
  nameNode.querySelector('.field-label-row').appendChild(counter);
  const updateCounter = () => {
    counter.textContent = t('field.nameCounter', {
      count: nameInput.value.length,
      max: LIMITS.maxNameLength,
    });
  };
  updateCounter();
  nameInput.addEventListener('input', updateCounter);

  const categoryInput = el('input', {
    type: 'text',
    class: 'input',
    value: source?.category || '',
    maxlength: 80,
    autocomplete: 'off',
    placeholder: t('field.categoryPlaceholder'),
    attrs: { list: `category-list-${suffix}` },
  });
  const categoryList = el('datalist', { id: `category-list-${suffix}` },
    COMMISSION_PRESETS.map((preset) => el('option', {
      value: t(`categories.${preset.categoryKey}`),
    })));
  const categoryNode = makeField('category', {
    input: categoryInput, optional: true, helpId: 'category',
  });
  categoryNode.insertBefore(categoryList, categoryNode.children[1]);

  const noteInput = el('textarea', {
    class: 'textarea',
    maxlength: LIMITS.maxNoteLength,
    placeholder: t('field.notePlaceholder'),
    value: source?.note || '',
  });
  makeField('note', { input: noteInput, optional: true, helpId: 'note' });

  const section = (titleKey, nodes, noteKey = null) => el('section', { class: 'form-section' }, [
    el('div', { class: 'form-section-head' }, [
      el('h3', { class: 'form-section-title', text: t(titleKey) }),
      noteKey ? el('p', { class: 'form-section-note', text: t(noteKey) }) : null,
    ]),
    el('div', { class: 'form-grid two-col' }, nodes),
  ]);

  const presets = el('div', { class: 'commission-presets form-span-2' }, [
    el('div', { class: 'preset-heading' }, [
      icon('info', { size: 15 }),
      el('span', { text: t('productForm.commissionPresets') }),
    ]),
    el('div', { class: 'preset-list' }, COMMISSION_PRESETS.map((preset) => {
      const categoryName = t(`categories.${preset.categoryKey}`);
      return el('button', {
        type: 'button',
        class: 'preset-chip',
        dataset: { presetRate: String(preset.rate), presetCategory: categoryName },
        attrs: {
          'aria-label': t('productForm.presetAria', {
            category: categoryName,
            rate: formatPercent(preset.rate, language, 0),
          }),
        },
      }, [
        el('span', { text: categoryName }),
        el('strong', { text: formatPercent(preset.rate, language, 0) }),
      ]);
    })),
    el('p', { class: 'preset-disclaimer', text: t('productForm.presetsDisclaimer') }),
  ]);

  const previewNet = el('strong', { class: 'preview-value money', text: '—' });
  const previewMargin = el('strong', { class: 'preview-value', text: '—' });
  const previewResult = el('div', {
    class: 'preview-result',
    attrs: { 'aria-live': 'polite' },
  });
  const previewWarnings = el('div', { class: 'preview-warnings' });
  const preview = el('div', { class: 'profit-preview' }, [
    el('div', { class: 'preview-head' }, [
      el('span', { class: 'preview-title', text: t('productForm.previewTitle') }),
      el('span', { class: 'preview-hint', text: t('productForm.previewHint') }),
    ]),
    el('div', { class: 'preview-grid' }, [
      el('div', { class: 'preview-stat' }, [
        el('span', { class: 'preview-label', text: t('productForm.previewNet') }),
        previewNet,
      ]),
      el('div', { class: 'preview-stat' }, [
        el('span', { class: 'preview-label', text: t('productForm.previewMargin') }),
        previewMargin,
      ]),
    ]),
    previewResult,
    previewWarnings,
  ]);

  const costsSection = section('productForm.sectionCosts', NUMERIC_FIELDS
    .filter((spec) => spec.section === 'costs')
    .map((spec) => fieldNode(spec.key)));
  costsSection.querySelector('.form-grid').appendChild(presets);

  form.append(
    el('div', { class: 'form-error-summary form-summary-error', attrs: { role: 'alert' } }),
    section('productForm.sectionBasics', [nameNode, categoryNode, fieldNode('note')]),
    costsSection,
    preview,
    section('productForm.sectionVolume', NUMERIC_FIELDS
      .filter((spec) => spec.section === 'volume')
      .map((spec) => fieldNode(spec.key))),
  );

  const readField = (key) => {
    const value = parseDecimal(numericInputs.get(key).value, language);
    return Number.isFinite(value) ? value : 0;
  };
  const updatePreview = () => {
    const price = parseDecimal(numericInputs.get('price').value, language);
    const cost = parseDecimal(numericInputs.get('cost').value, language);
    const commission = parseDecimal(numericInputs.get('commission').value, language);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(cost)
      || !Number.isFinite(commission)) {
      previewNet.textContent = '—';
      previewMargin.textContent = '—';
      previewNet.className = 'preview-value money';
      previewMargin.className = 'preview-value';
      previewResult.replaceChildren(el('p', { class: 'result-empty', text: t('result.empty') }));
      previewWarnings.replaceChildren();
      return;
    }
    const result = computeProfit({
      price,
      cost,
      commission: commission / 100,
      shipping: readField('shipping'),
      other: readField('other'),
      ad: readField('ad'),
      returnRate: readField('returnRate') / 100,
      units: readField('units'),
    }, { targetMargin: state.settings.targetMargin, vat: state.settings.vat });
    previewNet.textContent = formatMoney(result.netPerUnit, state.settings.currency, language);
    previewMargin.textContent = formatPercent(result.margin, language);
    previewNet.className = `preview-value money ${result.netPerUnit >= 0 ? 'text-profit' : 'text-loss'}`;
    previewMargin.className = `preview-value ${result.margin >= 0 ? 'text-profit' : 'text-loss'}`;
    preview.dataset.tone = result.netPerUnit >= 0 ? 'profit' : 'loss';
    previewResult.replaceChildren(resultCallout({
      t,
      metrics: result,
      money: (value) => formatMoney(value, state.settings.currency, language),
      number: (value) => formatNumber(value, language),
      units: readField('units'),
    }));
    previewWarnings.replaceChildren(...[
      warningHints(productWarnings({
        price,
        cost,
        commission: commission / 100,
        returnRate: readField('returnRate') / 100,
      }), t),
    ].filter(Boolean));
  };
  form.addEventListener('input', updatePreview);
  updatePreview();

  form.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-calculator]');
    if (!trigger) return;
    const fieldKey = trigger.dataset.calculatorField;
    const kind = trigger.dataset.calculator;
    const defaults = kind === 'ad'
      ? { first: '', second: numericInputs.get('units').value }
      : kind === 'commission'
        ? { first: '', second: numericInputs.get('price').value }
        : { first: '', second: '' };
    openCalculator({
      kind,
      t,
      language,
      currency: state.settings.currency,
      defaults,
      closeLabel,
      onApply: (value) => {
        const input = numericInputs.get(fieldKey);
        input.value = formatEditableNumber(value, language, 2);
        updatePreview();
        input.focus();
      },
    });
  });

  for (const chip of presets.querySelectorAll('[data-preset-rate]')) {
    chip.addEventListener('click', () => {
      numericInputs.get('commission').value = formatEditableNumber(Number(chip.dataset.presetRate) * 100, language, 2);
      if (!categoryInput.value.trim()) categoryInput.value = chip.dataset.presetCategory;
      updatePreview();
      numericInputs.get('commission').focus();
    });
  }

  const setError = (key, messageKey = null, variables = {}) => {
    const field = fields.get(key);
    if (!field) return;
    if (messageKey) {
      field.error.textContent = t(messageKey, variables);
      field.control.setAttribute('aria-invalid', 'true');
    } else {
      field.error.textContent = '';
      field.control.removeAttribute('aria-invalid');
    }
  };

  const validate = () => {
    for (const key of fields.keys()) setError(key, null);
    const errors = [];
    const fail = (key, messageKey, variables) => {
      setError(key, messageKey, variables);
      errors.push(key);
    };
    const name = nameInput.value.trim();
    if (!name) fail('name', 'validate.required');
    else if (name.length > LIMITS.maxNameLength) fail('name', 'validate.tooLong', { max: LIMITS.maxNameLength });
    if (categoryInput.value.trim().length > 80) fail('category', 'validate.tooLong', { max: 80 });
    if (noteInput.value.trim().length > LIMITS.maxNoteLength) {
      fail('note', 'validate.tooLong', { max: LIMITS.maxNoteLength });
    }

    const payload = { name, category: categoryInput.value.trim(), note: noteInput.value.trim() };
    for (const spec of NUMERIC_FIELDS) {
      const result = validateNumber(numericInputs.get(spec.key).value, spec, language);
      if (result.error) fail(spec.key, result.error);
      else payload[spec.key] = result.value;
    }
    if (errors.length) {
      form.querySelector('.form-error-summary').textContent = t('productForm.formError');
      fields.get(errors[0]).control.focus();
      return null;
    }
    form.querySelector('.form-error-summary').textContent = '';
    return { ...payload, stock: payload.stock === 0 && !numericInputs.get('stock').value.trim() ? null : payload.stock };
  };

  const cancel = button(t('common.cancel'), { variant: 'ghost' });
  const save = button(t('productForm.saveProduct'), {
    variant: 'primary',
    type: 'submit',
    attrs: { form: formId },
  });
  const dialogRef = openDialog({
    title: t(editing ? 'productForm.editTitle' : 'productForm.addTitle'),
    body: [form],
    footer: [cancel, save],
    closeLabel,
  });
  cancel.addEventListener('click', dialogRef.close);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const payload = validate();
    if (!payload) return;
    save.disabled = true;
    onSubmit(payload);
    dialogRef.close();
  });
}
