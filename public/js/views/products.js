import { el } from '../dom.js';
import { pageHeader, emptyState, button } from '../ui.js';

export function render(ctx) {
  return el('section', { class: 'view' }, [
    pageHeader(ctx.t('products.title'), ctx.t('products.subtitle'), [
      button(ctx.t('products.add'), { iconName: 'plus', variant: 'primary', action: 'add-product' }),
    ]),
    emptyState({
      iconName: 'products',
      title: ctx.t('products.empty.title'),
      body: ctx.t('products.empty.body'),
      actions: [button(ctx.t('products.bulkAdd'), { iconName: 'upload', action: 'bulk-add' })],
    }),
  ]);
}
