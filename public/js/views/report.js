import { el } from '../dom.js';
import { pageHeader, emptyState, button } from '../ui.js';

export function render(ctx) {
  return el('section', { class: 'view' }, [
    pageHeader(ctx.t('report.title'), ctx.t('report.subtitle'), [
      button(ctx.t('report.print'), { iconName: 'print', action: 'print-report' }),
    ]),
    emptyState({
      iconName: 'report',
      title: ctx.t('report.empty'),
      actions: [button(ctx.t('report.emptyCta'), { iconName: 'plus', variant: 'primary', action: 'add-product' })],
    }),
  ]);
}
