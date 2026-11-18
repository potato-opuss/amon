import { el } from '../../dom.js';
import { icon } from '../../icons.js';
import { button, emptyState, pageHeader } from '../../ui.js';
import { live } from '../store.js';
import {
  field, loadingView, textInput,
} from '../ui.js';

function setupCard(t) {
  return emptyState({
    iconName: 'alert',
    title: t('live.setup.title'),
    body: t('live.setup.body'),
    actions: [
      button(t('live.setup.local'), {
        variant: 'primary',
        iconName: 'dashboard',
        dataset: { action: 'set-mode', mode: 'local' },
      }),
    ],
  });
}

export function loginView(ctx) {
  const { t } = ctx;
  if (live.auth === 'loading') return loadingView(t, t('live.login.checking'));

  if (live.sessionError === 'backend_not_configured') return setupCard(t);

  if (live.user) {
    return el('section', { class: 'view stack' }, [
      pageHeader(t('live.login.title'), t('live.login.subtitle')),
      el('section', { class: 'card section-card live-account-card' }, [
        el('div', { class: 'live-account-head' }, [
          el('span', { class: 'live-avatar', attrs: { 'aria-hidden': 'true' } }, [icon('check', { size: 20 })]),
          el('div', { class: 'stack-sm' }, [
            el('strong', { text: live.user.username || t('live.login.telegramUser') }),
            el('span', { class: 'text-small text-muted', text: t('live.login.loggedInAs') }),
          ]),
        ]),
        el('div', { class: 'page-actions' }, [
          button(t('live.overview.title'), {
            variant: 'primary', iconName: 'dashboard', dataset: { action: 'go', route: 'live' },
          }),
          button(t('live.logout'), {
            variant: 'ghost', iconName: 'logout', dataset: { action: 'live-logout' },
          }),
        ]),
      ]),
    ]);
  }

  const codeInput = textInput({
    id: 'live-login-code',
    type: 'text',
    inputmode: 'numeric',
    placeholder: '000000',
  });
  codeInput.setAttribute('maxlength', '6');
  codeInput.setAttribute('pattern', '[0-9]*');
  codeInput.dataset.autofocus = '';

  const error = el('p', {
    class: 'field-error',
    hidden: true,
    attrs: { role: 'alert' },
  });

  const form = el('form', {
    id: 'live-login-form',
    class: 'stack',
    attrs: { novalidate: true },
  }, [
    el('ol', { class: 'live-steps' }, [
      el('li', { text: t('live.login.step1') }),
      el('li', { text: t('live.login.step2') }),
      el('li', { text: t('live.login.step3') }),
    ]),
    field({
      id: 'live-login-code',
      label: t('live.login.code'),
      input: codeInput,
      hint: t('live.login.sent'),
      helpId: 'loginCode',
    }),
    error,
    el('div', { class: 'page-actions' }, [
      button(t('live.login.submit'), {
        type: 'submit',
        variant: 'primary',
        iconName: 'logout',
        attrs: { form: 'live-login-form' },
      }),
      button(t('live.setup.local'), {
        variant: 'ghost',
        dataset: { action: 'set-mode', mode: 'local' },
      }),
    ]),
  ]);

  return el('section', { class: 'view stack' }, [
    pageHeader(t('live.login.title'), t('live.login.subtitle')),
    el('div', { class: 'live-auth-grid' }, [
      el('section', { class: 'card section-card' }, [form]),
      el('section', { class: 'card section-card live-auth-side' }, [
        el('div', { class: 'live-auth-icon', attrs: { 'aria-hidden': 'true' } }, [icon('eye', { size: 24 })]),
        el('h2', { text: t('live.login.why') }),
        el('p', { class: 'text-muted', text: t('live.login.whyBody') }),
        el('p', { class: 'text-small text-muted', text: t('live.login.privacy') }),
      ]),
    ]),
  ]);
}
