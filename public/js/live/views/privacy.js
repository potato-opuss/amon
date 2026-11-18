import { el } from '../../dom.js';
import { icon } from '../../icons.js';
import { button, pageHeader } from '../../ui.js';

function block(t, title, body) {
  return el('section', { class: 'card section-card' }, [
    el('h2', { text: title }),
    el('p', { class: 'text-muted', text: body }),
  ]);
}

export function privacyView(ctx) {
  const { t } = ctx;
  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.privacy.title'), t('live.privacy.subtitle'), [
      button(t('live.privacy.back'), {
        variant: 'ghost', iconName: 'arrowLeft', dataset: { action: 'go', route: 'live/settings' },
      }),
    ]),
    el('div', { class: 'live-banner is-warning', attrs: { role: 'status' } }, [
      icon('alert', { size: 18 }),
      el('p', { text: t('live.privacy.draft') }),
    ]),
    block(t, t('live.privacy.stored'), t('live.privacy.storedBody')),
    block(t, t('live.privacy.credentials'), t('live.privacy.credentialsBody')),
    block(t, t('live.privacy.account'), t('live.privacy.accountBody')),
    block(t, t('live.privacy.retention'), t('live.privacy.retentionBody')),
    block(t, t('live.privacy.rights'), t('live.privacy.rightsBody')),
    el('section', { class: 'card section-card live-kvkk' }, [
      el('h2', { text: t('live.privacy.kvkk') }),
      el('p', { class: 'text-muted', text: t('live.privacy.kvkkBody') }),
      el('p', { class: 'text-small text-muted', text: t('live.privacy.kvkkReview') }),
    ]),
    block(t, t('live.privacy.contact'), t('live.privacy.contactBody')),
    block(t, t('live.privacy.backfill'), t('live.privacy.backfillBody')),
  ]);
}
