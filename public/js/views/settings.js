import { el } from '../dom.js';
import { pageHeader } from '../ui.js';

export function render(ctx) {
  return el('section', { class: 'view' }, [
    pageHeader(ctx.t('settings.title'), ctx.t('settings.subtitle')),
  ]);
}
