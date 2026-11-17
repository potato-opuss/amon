import { LIMITS } from './config.js';
import { el, replace } from './dom.js';
import { addProduct } from './product-actions.js';
import { parseTable } from './csv.js';
import {
  autoMapping, BULK_FIELDS, looksLikeHeader, mapRows,
} from './bulk.js';
import { button, openDialog } from './ui.js';
import { formatMoney } from './format.js';

export function openBulkImport({ t, state, onImported }) {
  let step = 1;
  let pasted = '';
  let rows = [];
  let hasHeader = true;
  let mapping = [];
  let mapped = null;
  let parseMessage = '';

  const ref = openDialog({
    title: t('bulk.title'),
    body: [],
    footer: [el('span')],
    closeLabel: t('common.close'),
    className: 'bulk-dialog',
  });
  const body = ref.body;
  const footer = ref.footer;

  const finishFooter = (controls) => {
    replace(footer, controls);
  };

  const errorBox = (message) => {
    const node = el('p', { class: 'field-error form-summary-error', attrs: { role: 'alert' }, text: message });
    return node;
  };

  const setBusy = (busy) => {
    ref.panel?.setAttribute('aria-busy', String(busy));
    footer.querySelectorAll('button').forEach((node) => {
      node.disabled = busy;
    });
  };

  const renderStep1 = (focus = true) => {
    step = 1;
    mapping = [];
    mapped = null;
    const textarea = el('textarea', {
      class: 'textarea bulk-textarea',
      id: 'bulk-paste',
      value: pasted,
      rows: 8,
      spellcheck: 'false',
      placeholder: t('bulk.pastePlaceholder'),
      attrs: { 'aria-label': t('bulk.pasteLabel') },
    });
    textarea.value = pasted;
    const headerToggle = el('input', {
      type: 'checkbox',
      id: 'bulk-header',
      checked: hasHeader,
    });
    const headerLabel = el('label', { class: 'toggle-check', attrs: { for: 'bulk-header' } }, [
      headerToggle,
      el('span', { text: t('bulk.firstRowHeader') }),
    ]);
    const errorHost = el('div', { class: 'form-error-host' });
    const parseHint = el('p', {
      class: 'field-hint',
      text: parseMessage || t('bulk.help'),
    });

    textarea.addEventListener('input', () => {
      pasted = textarea.value;
      if (!pasted.trim()) return;
      try {
        const parsed = parseTable(pasted);
        hasHeader = looksLikeHeader(parsed.rows);
        headerToggle.checked = hasHeader;
        const delimiterKey = parsed.delimiter === '\t' ? 'bulk.delimiterTab' : 'bulk.delimiterComma';
        parseHint.textContent = t(delimiterKey);
      } catch {
        parseHint.textContent = t('bulk.help');
      }
    });
    headerToggle.addEventListener('change', () => {
      hasHeader = headerToggle.checked;
    });

    replace(body, [
      el('p', { class: 'dialog-copy', text: t('bulk.intro') }),
      el('div', { class: 'field' }, [
        el('div', { class: 'field-label-row' }, [
          el('label', { class: 'field-label', attrs: { for: 'bulk-paste' }, text: t('bulk.pasteLabel') }),
        ]),
        textarea,
        parseHint,
      ]),
      headerLabel,
      errorHost,
    ]);
    finishFooter([
      button(t('common.cancel'), { variant: 'ghost', action: 'bulk-cancel' }),
      button(t('bulk.continue'), { variant: 'primary', action: 'bulk-to-mapping' }),
    ]);
    footer.querySelector('[data-action="bulk-cancel"]')?.addEventListener('click', () => ref.close());
    footer.querySelector('[data-action="bulk-to-mapping"]')?.addEventListener('click', () => {
      const text = textarea.value.trim();
      if (!text) {
        replace(errorHost, [errorBox(t('bulk.empty'))]);
        textarea.focus();
        return;
      }
      try {
        const parsed = parseTable(text);
        if (!parsed.rows.length) {
          replace(errorHost, [errorBox(t('bulk.empty'))]);
          return;
        }
        pasted = text;
        rows = parsed.rows;
        hasHeader = headerToggle.checked;
        mapping = autoMapping(rows, hasHeader);
        parseMessage = t(parsed.delimiter === '\t' ? 'bulk.delimiterTab' : 'bulk.delimiterComma');
        renderStep2();
      } catch {
        replace(errorHost, [errorBox(t('bulk.empty'))]);
      }
    });
    if (focus) requestAnimationFrame(() => textarea.focus());
  };

  const renderStep2 = () => {
    step = 2;
    const width = Math.max(0, ...rows.map((row) => row.length));
    const sampleRow = hasHeader ? (rows[1] || []) : (rows[0] || []);
    const errorHost = el('div', { class: 'form-error-host' });
    const selects = [];
    const columns = [];

    for (let index = 0; index < width; index += 1) {
      const sample = sampleRow[index] === undefined ? '' : String(sampleRow[index]).slice(0, 24);
      const select = el('select', {
        class: 'select',
        attrs: { 'aria-label': t('bulk.columnLabel', { number: index + 1, sample }) },
      }, [
        el('option', { value: '', text: t('bulk.ignore') }),
        ...BULK_FIELDS.map((field) => el('option', {
          value: field.key,
          text: t(field.labelKey),
        })),
      ]);
      select.value = mapping[index] || '';
      select.addEventListener('change', () => {
        const key = select.value;
        if (key) {
          selects.forEach((other, otherIndex) => {
            if (other !== select && other.value === key) {
              other.value = '';
              mapping[otherIndex] = null;
            }
          });
        }
        mapping[index] = select.value || null;
      });
      selects.push(select);
      columns.push(el('div', { class: 'bulk-map-row' }, [
        el('span', { class: 'bulk-map-sample', text: `${t('bulk.column', { number: index + 1 })}${sample ? ` · ${sample}` : ''}` }),
        select,
      ]));
    }

    replace(body, [
      el('p', { class: 'dialog-copy', text: t('bulk.mappingHint') }),
      parseMessage ? el('p', { class: 'field-hint', text: parseMessage }) : null,
      el('div', { class: 'bulk-map-grid' }, columns),
      errorHost,
    ]);
    finishFooter([
      button(t('common.back'), { variant: 'ghost', action: 'bulk-back' }),
      button(t('bulk.preview'), { variant: 'primary', action: 'bulk-preview' }),
    ]);
    footer.querySelector('[data-action="bulk-back"]')?.addEventListener('click', () => renderStep1());
    footer.querySelector('[data-action="bulk-preview"]')?.addEventListener('click', () => {
      const result = mapRows(rows, mapping, {
        hasHeader,
        language: state.settings.language,
      });
      if (!result.ok) {
        replace(errorHost, [errorBox(t(result.error))]);
        return;
      }
      if (!result.valid.length) {
        replace(errorHost, [errorBox(t('bulk.noValidRows'))]);
        return;
      }
      mapped = result;
      renderStep3();
    });
    requestAnimationFrame(() => selects[0]?.focus());
  };

  const renderStep3 = () => {
    step = 3;
    const validRows = mapped.valid;
    const invalidRows = mapped.invalid;
    const previewLimit = 20;
    const validPreview = validRows.slice(0, previewLimit);
    const money = (value) => formatMoney(
      value,
      state.settings.currency,
      state.settings.language,
    );
    const validList = el('div', { class: 'bulk-preview-list' }, validPreview.map((row) => el('div', {
      class: 'bulk-preview-row',
    }, [
      el('span', { class: 'bulk-row-number', text: t('bulk.row', { number: row.number }) }),
      el('span', { class: 'bulk-row-name', text: row.payload.name }),
      el('span', {
        class: 'bulk-row-price',
        text: t('bulk.priceCost', {
          price: money(row.payload.price),
          cost: money(row.payload.cost),
        }),
      }),
    ])));
    const invalidList = invalidRows.length
      ? el('details', { class: 'bulk-invalid' }, [
        el('summary', { text: t('bulk.invalidTitle') }),
        el('div', { class: 'bulk-preview-list' }, invalidRows.slice(0, 100).map((row) => el('div', {
          class: 'bulk-preview-row is-invalid',
        }, [
          el('span', { class: 'bulk-row-number', text: t('bulk.row', { number: row.number }) }),
          el('span', { class: 'bulk-row-name', text: row.payload.name || t('bulk.reason.nameRequired') }),
          el('span', {
            class: 'bulk-row-reason',
            text: row.errors.map((key) => t(key)).join(' · '),
          }),
        ]))),
      ])
      : null;
    const noRoom = state.products.length >= LIMITS.maxProducts;
    const importLabel = t('bulk.import', { count: Math.min(validRows.length, Math.max(0, LIMITS.maxProducts - state.products.length)) });

    replace(body, [
      el('div', { class: 'bulk-summary' }, [
        el('span', { class: 'badge badge-profit', text: t('bulk.validRows', { count: validRows.length }) }),
        invalidRows.length
          ? el('span', { class: 'badge badge-warning', text: t('bulk.invalidRows', { count: invalidRows.length }) })
          : null,
      ]),
      el('p', { class: 'field-hint', text: t('bulk.previewHint') }),
      validPreview.length
        ? el('h3', { class: 'bulk-subtitle', text: t('bulk.validTitle') })
        : null,
      validList,
      validRows.length > previewLimit
        ? el('p', { class: 'field-hint', text: `+${validRows.length - previewLimit}` })
        : null,
      invalidList,
      noRoom
        ? el('p', { class: 'field-error', attrs: { role: 'alert' }, text: t('productForm.maxProducts', { count: LIMITS.maxProducts }) })
        : null,
    ]);
    const importButton = button(importLabel, {
      variant: 'primary',
      action: 'bulk-import',
      disabled: noRoom,
    });
    finishFooter([
      button(t('common.back'), { variant: 'ghost', action: 'bulk-back-map' }),
      button(t('common.cancel'), { variant: 'ghost', action: 'bulk-cancel' }),
      importButton,
    ]);
    footer.querySelector('[data-action="bulk-back-map"]')?.addEventListener('click', () => renderStep2());
    footer.querySelector('[data-action="bulk-cancel"]')?.addEventListener('click', () => ref.close());
    importButton.addEventListener('click', () => {
      setBusy(true);
      let added = 0;
      for (const row of validRows) {
        if (state.products.length >= LIMITS.maxProducts) break;
        const result = addProduct(state, row.payload);
        if (result.ok) added += 1;
      }
      const skipped = invalidRows.length + (validRows.length - added);
      ref.close();
      onImported({ added, skipped });
    });
    requestAnimationFrame(() => importButton.focus());
  };

  renderStep1();
  return { close: ref.close, get step() { return step; } };
}
