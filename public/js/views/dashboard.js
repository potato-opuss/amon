import { el } from '../dom.js';
import { pageHeader, emptyState, button } from '../ui.js';

export function render(ctx) {
  return el('section', { class: 'view' }, [
    pageHeader(ctx.t('dashboard.title'), ctx.t('dashboard.subtitle')),
    emptyState({
      iconName: 'dashboard',
      title: ctx.t('dashboard.empty.title'),
      body: ctx.t('dashboard.empty.body'),
      actions: [
        button(ctx.t('dashboard.empty.cta'), { iconName: 'plus', variant: 'primary', action: 'add-product' }),
        button(ctx.t('dashboard.empty.demo'), { iconName: 'spark', action: 'load-demo' }),
      ],
    }),
  ]);
}
