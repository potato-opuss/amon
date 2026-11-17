import {
  APP_VERSION, CURRENCIES, LANGUAGES, THEMES,
} from '../config.js';
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { parseDecimal, parsePercentField } from '../numbers.js';
import { button, pageHeader } from '../ui.js';
import { helpButton } from '../help.js';
import { currencyName, formatEditableNumber, languageName } from '../format.js';

function fieldError(id) {
  return el('p', {
    class: 'field-error',
    hidden: true,
    dataset: { errorFor: id },
    attrs: { role: 'alert' },
  });
}

function field({ label, input, hint = null, error = null, optional = null, help = null }) {
  return el('div', { class: 'field' }, [
    el('div', { class: 'field-label-row' }, [
      el('label', { class: 'field-label', attrs: { for: input.id }, text: label }),
      optional ? el('span', { class: 'field-optional', text: optional }) : null,
      help,
    ]),
    input,
    hint ? el('p', { class: 'field-hint', text: hint }) : null,
    error,
  ]);
}

function selectField({ id, label, hint, value, options, setting, helpId }) {
  const select = el('select', {
    class: 'select',
    id,
    dataset: setting ? { settingLive: setting } : {},
  }, options.map((option) => el('option', { value: option.value, text: option.label })));
  select.value = value;
  return field({
    label,
    input: select,
    hint,
    help: helpId ? helpButton(helpId, label) : null,
  });
}

export function validateSettings(form, t, language = 'tr') {
  const targetInput = form.elements.namedItem('targetMargin');
  const goalInput = form.elements.namedItem('monthlyGoal');
  const vatInput = form.elements.namedItem('vatOn');
  const vatRateInput = form.elements.namedItem('vatRate');
  const errors = {};

  const target = parsePercentField(targetInput?.value, language);
  if (!Number.isFinite(target) || target < 0 || target > 1) {
    errors.targetMargin = t('settings.invalidTarget');
  }

  const goalRaw = String(goalInput?.value ?? '').trim();
  const goal = goalRaw ? parseDecimal(goalRaw, language) : 0;
  if (!Number.isFinite(goal) || goal < 0) {
    errors.monthlyGoal = t('settings.invalidGoal');
  }

  const vatRate = parsePercentField(vatRateInput?.value, language);
  if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 1) {
    errors.vatRate = t('settings.invalidVat');
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    values: {
      targetMargin: Number.isFinite(target) ? target : 0,
      monthlyGoal: Number.isFinite(goal) ? goal : 0,
      vat: {
        on: Boolean(vatInput?.checked),
        rate: Number.isFinite(vatRate) ? vatRate : 0,
      },
    },
  };
}

export function paintSettingsErrors(form, errors) {
  form.querySelectorAll('[data-error-for]').forEach((node) => {
    node.hidden = true;
    node.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((node) => {
    node.removeAttribute('aria-invalid');
  });
  let first = null;
  for (const [key, message] of Object.entries(errors)) {
    const errorNode = form.querySelector(`[data-error-for="${key}"]`);
    if (errorNode) {
      errorNode.textContent = message;
      errorNode.hidden = false;
    }
    const inputId = key === 'targetMargin' ? 'settings-target'
      : key === 'monthlyGoal' ? 'settings-goal'
        : key === 'vatRate' ? 'settings-vat-rate'
          : null;
    if (inputId) {
      const input = form.querySelector(`#${inputId}`);
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        if (!first) first = input;
      }
    }
  }
  first?.focus();
}

export function render(ctx) {
  const { state } = ctx;
  const t = ctx.t;
  const languageSelect = selectField({
    id: 'setting-language',
    label: t('settings.language'),
    hint: t('settings.languageHint'),
    value: state.settings.language,
    setting: 'language',
    helpId: 'settings.language',
    options: LANGUAGES.map((code) => ({
      value: code,
      label: languageName(code, state.settings.language),
    })),
  });
  const currencySelect = selectField({
    id: 'setting-currency',
    label: t('settings.currency'),
    hint: t('settings.currencyHint'),
    value: state.settings.currency,
    setting: 'currency',
    helpId: 'settings.currency',
    options: CURRENCIES.map((code) => ({
      value: code,
      label: `${code} — ${currencyName(code, state.settings.language)}`,
    })),
  });
  const themeSelect = selectField({
    id: 'setting-theme',
    label: t('settings.theme'),
    hint: t('settings.themeHint'),
    value: state.settings.theme,
    setting: 'theme',
    helpId: 'settings.theme',
    options: THEMES.map((theme) => ({
      value: theme,
      label: t(`theme.${theme}`),
    })),
  });

  const targetInput = el('input', {
    class: 'input',
    id: 'settings-target',
    type: 'text',
    inputmode: 'decimal',
    value: formatEditableNumber(state.settings.targetMargin * 100, state.settings.language, 2),
    attrs: { autocomplete: 'off', name: 'targetMargin' },
  });
  const goalInput = el('input', {
    class: 'input',
    id: 'settings-goal',
    type: 'text',
    inputmode: 'decimal',
    value: state.settings.monthlyGoal
      ? formatEditableNumber(state.settings.monthlyGoal, state.settings.language, 2)
      : '',
    placeholder: '0',
    attrs: { autocomplete: 'off', name: 'monthlyGoal' },
  });
  const vatToggle = el('input', {
    type: 'checkbox',
    id: 'settings-vat-on',
    checked: state.settings.vat.on,
    attrs: { name: 'vatOn' },
  });
  const vatRateInput = el('input', {
    class: 'input',
    id: 'settings-vat-rate',
    type: 'text',
    inputmode: 'decimal',
    value: formatEditableNumber(state.settings.vat.rate * 100, state.settings.language, 2),
    attrs: { autocomplete: 'off', name: 'vatRate' },
  });
  const saveButton = button(t('settings.save'), {
    type: 'submit',
    variant: 'primary',
    className: 'settings-save',
    attrs: { id: 'settings-save' },
  });

  const form = el('form', {
    class: 'settings-form stack',
    id: 'settings-form',
    attrs: { novalidate: true },
  }, [
    el('section', { class: 'card section-card settings-card' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('settings.general') }),
          el('p', { class: 'section-subtitle', text: t('settings.generalHint') }),
        ]),
        el('span', { class: 'dash-stat-icon', attrs: { 'aria-hidden': 'true' } }, [
          icon('settings', { size: 18 }),
        ]),
      ]),
      el('div', { class: 'settings-grid' }, [languageSelect, currencySelect, themeSelect]),
      el('p', { class: 'field-hint', text: t('settings.currencyNotConverted') }),
    ]),
    el('section', { class: 'card section-card settings-card' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('settings.targets') }),
          el('p', { class: 'section-subtitle', text: t('settings.targetsHint') }),
        ]),
      ]),
      el('div', { class: 'settings-grid' }, [
        field({
          label: t('settings.targetMargin'),
          input: targetInput,
          hint: t('settings.targetMarginHint'),
          error: fieldError('targetMargin'),
          help: helpButton('settings.targetMargin', t('settings.targetMargin')),
        }),
        field({
          label: t('settings.monthlyGoal'),
          input: goalInput,
          hint: t('settings.monthlyGoalHint'),
          error: fieldError('monthlyGoal'),
          optional: t('common.optional'),
          help: helpButton('settings.monthlyGoal', t('settings.monthlyGoal')),
        }),
      ]),
      el('div', { class: 'settings-tax' }, [
        el('div', { class: 'switch-row' }, [
          el('div', { class: 'switch-copy' }, [
            el('div', { class: 'field-label-row' }, [
              el('label', { class: 'switch-title', attrs: { for: 'settings-vat-on' }, text: t('settings.vatOn') }),
              helpButton('settings.vatOn', t('settings.vatOn')),
            ]),
            el('p', { class: 'switch-hint', text: t('settings.vatOnHint') }),
          ]),
          el('label', { class: 'switch' }, [
            vatToggle,
            el('span', { class: 'switch-track', attrs: { 'aria-hidden': 'true' } }),
            el('span', { class: 'sr-only', text: t('settings.vatOn') }),
          ]),
        ]),
        field({
          label: t('settings.vatRate'),
          input: vatRateInput,
          hint: t('settings.vatRateHint'),
          error: fieldError('vatRate'),
          help: helpButton('settings.vatRate', t('settings.vatRate')),
        }),
        el('p', { class: 'notice notice-warning' }, [
          icon('alert', { size: 17 }),
          el('span', { text: t('settings.taxDisclaimer') }),
        ]),
      ]),
      el('div', { class: 'form-actions' }, [saveButton]),
    ]),
  ]);

  return el('section', { class: 'view settings-view' }, [
    pageHeader(t('settings.title'), t('settings.subtitle')),
    form,
    el('section', { class: 'card section-card settings-card' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('settings.data') }),
          el('p', { class: 'section-subtitle', text: t('settings.dataHint') }),
        ]),
        el('span', { class: 'dash-stat-icon', attrs: { 'aria-hidden': 'true' } }, [
          icon('download', { size: 18 }),
        ]),
      ]),
      el('p', {
        class: 'settings-counts',
        text: t('settings.dataCounts', {
          products: state.products.length,
          entries: state.dailyLog.length,
        }),
      }),
      el('div', { class: 'settings-actions' }, [
        button(t('settings.exportJson'), { iconName: 'download', action: 'export-json' }),
        button(t('settings.exportCsv'), { iconName: 'download', action: 'export-csv' }),
        button(t('settings.importJson'), { iconName: 'upload', action: 'import-json' }),
      ]),
      el('p', { class: 'field-hint', text: t('settings.importHint') }),
      el('div', { class: 'danger-zone' }, [
        el('h3', { text: t('settings.dangerZone') }),
        el('p', { class: 'field-hint', text: t('settings.resetHint') }),
        button(t('settings.reset'), { iconName: 'trash', variant: 'danger-ghost', action: 'reset-data' }),
      ]),
    ]),
    el('section', { class: 'card section-card settings-about' }, [
      el('div', { class: 'section-head' }, [
        el('div', { class: 'section-head-copy' }, [
          el('h2', { text: t('settings.about') }),
          el('p', { class: 'section-subtitle', text: t('settings.localOnly') }),
        ]),
      ]),
      el('p', { class: 'settings-about-body', text: t('settings.aboutBody') }),
      el('div', { class: 'settings-actions' }, [
        button(t('settings.replayGuide'), {
          iconName: 'spark',
          action: 'replay-wizard',
        }),
      ]),
      el('p', { class: 'field-hint', text: t('settings.replayGuideHint') }),
      el('p', { class: 'field-hint', text: t('settings.version', { version: APP_VERSION }) }),
    ]),
  ]);
}
