import { el } from '../dom.js';
import {
  button, openDialog, setButtonBusy, showToast,
} from '../ui.js';
import { createProduct, updateProduct } from './actions.js';
import { field, money } from './ui.js';
import { majorFromMinor, toMinor } from './format.js';

function numberInput(id, value, { max = null } = {}) {
  return el('input', {
    class: 'input',
    id,
    type: 'number',
    min: 0,
    step: '0.01',
    inputmode: 'decimal',
    value,
    attrs: { autocomplete: 'off', ...(max ? { max } : {}) },
  });
}

function intInput(id, value) {
  return el('input', {
    class: 'input',
    id,
    type: 'number',
    min: 0,
    step: 1,
    inputmode: 'numeric',
    value,
    attrs: { autocomplete: 'off' },
  });
}

function errorLine() {
  return el('p', { class: 'field-error', hidden: true, attrs: { role: 'alert' } });
}

export function openCostDialog({
  t, product, storeId = null, onSaved,
}) {
  const creating = !product;
  const id = product?.id || null;
  const error = errorLine();
  const nameInput = creating
    ? el('input', { class: 'input', id: 'live-product-name', type: 'text', value: product?.name || '' })
    : null;
  const barcodeInput = creating
    ? el('input', { class: 'input', id: 'live-product-barcode', type: 'text', value: product?.barcode || '' })
    : null;

  const cost = numberInput('live-cost', majorFromMinor(product?.costMinor));
  const shipping = numberInput('live-shipping', majorFromMinor(product?.shippingMinor || 0));
  const ad = numberInput('live-ad', majorFromMinor(product?.adMinor || 0));
  const other = numberInput('live-other', majorFromMinor(product?.otherMinor || 0));
  const stock = intInput('live-stock', product?.stock ?? 0);
  const lowStock = intInput('live-low-stock', product?.lowStockAt ?? 5);

  const form = el('form', {
    id: 'live-product-form',
    class: 'stack',
    attrs: { novalidate: true },
  }, [
    creating
      ? el('div', { class: 'live-form-grid' }, [
        field({ id: 'live-product-name', label: t('live.products.newName'), input: nameInput }),
        field({ id: 'live-product-barcode', label: t('live.products.newBarcode'), input: barcodeInput }),
      ])
      : el('p', { class: 'dialog-copy', text: product.name }),
    el('div', { class: 'live-form-grid' }, [
      field({
        id: 'live-cost',
        label: t('live.products.cost'),
        input: cost,
        hint: t('live.products.costHint'),
        helpId: 'cost',
      }),
      field({
        id: 'live-shipping',
        label: t('live.products.shipping'),
        input: shipping,
        helpId: 'shipping',
      }),
      field({ id: 'live-ad', label: t('live.products.ad'), input: ad, helpId: 'ad' }),
      field({ id: 'live-other', label: t('live.products.other'), input: other, helpId: 'other' }),
      field({ id: 'live-stock', label: t('live.products.stock'), input: stock, helpId: 'stock' }),
      field({
        id: 'live-low-stock',
        label: t('live.products.lowStock'),
        input: lowStock,
        helpId: 'lowStockAt',
      }),
    ]),
    error,
    el('p', { class: 'text-small text-muted', text: t('live.products.costDisclaimer') }),
  ]);

  const cancel = button(t('common.cancel'), { variant: 'ghost' });
  const save = button(t('live.products.save'), {
    type: 'submit',
    variant: 'primary',
    attrs: { form: 'live-product-form' },
  });
  const ref = openDialog({
    title: creating ? t('live.products.addTitle') : t('live.products.editTitle'),
    body: [form],
    footer: [cancel, save],
    closeLabel: t('common.close'),
  });
  cancel.addEventListener('click', () => ref.close());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.hidden = true;
    const costMinor = toMinor(cost.value, { allowEmpty: true });
    const values = {
      costMinor,
      shippingMinor: toMinor(shipping.value),
      adMinor: toMinor(ad.value),
      otherMinor: toMinor(other.value),
      stock: Number(stock.value) || 0,
      lowStockAt: Number(lowStock.value) || 0,
    };
    if (costMinor === undefined
      || [values.shippingMinor, values.adMinor, values.otherMinor].some((value) => value === undefined)
      || !Number.isInteger(values.stock) || !Number.isInteger(values.lowStockAt)) {
      error.textContent = t('live.products.invalid');
      error.hidden = false;
      cost.focus();
      return;
    }
    setButtonBusy(save, true, t('live.saving'));
    try {
      if (creating) {
        const name = nameInput.value.trim();
        if (!name) {
          error.textContent = t('live.products.nameRequired');
          error.hidden = false;
          nameInput.focus();
          return;
        }
        await createProduct({
          storeId,
          name,
          barcode: barcodeInput.value.trim() || null,
          merchantSku: barcodeInput.value.trim() || null,
          ...values,
        });
      } else {
        await updateProduct(id, values);
      }
      ref.close();
      showToast(t('live.products.saved'), { type: 'success' });
      onSaved?.();
    } catch {
      error.textContent = t('live.error.generic');
      error.hidden = false;
    } finally {
      setButtonBusy(save, false);
    }
  });
  return ref;
}

export function costSummary(ctx, product) {
  return product.costMinor === null
    ? el('span', { class: 'badge badge-warning', text: ctx.t('live.products.costMissing') })
    : el('span', { class: 'money', text: money(ctx, product.costMinor) });
}
