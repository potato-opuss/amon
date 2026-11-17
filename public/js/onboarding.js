import { el, replace } from './dom.js';
import { brandMark, icon } from './icons.js';
import { button, openDialog } from './ui.js';

const STEP_ICONS = ['spark', 'products', 'report'];

export function openOnboarding({
  t, onSkip, onAddProduct, onDemo,
}) {
  let step = 0;
  let finished = false;
  let skipped = false;
  const total = 3;

  const ref = openDialog({
    title: t('onboarding.step1.title'),
    body: [],
    footer: [el('span')],
    closeLabel: t('onboarding.closeLabel'),
    className: 'onboarding-dialog',
    preventDismiss: true,
    onClose: () => {
      if (!finished && !skipped) onSkip();
    },
  });

  const render = () => {
    const titleKey = `onboarding.step${step + 1}.title`;
    const bodyKey = `onboarding.step${step + 1}.body`;
    ref.titleNode.textContent = t(titleKey);
    replace(ref.body, [
      el('div', { class: 'onboarding-visual', attrs: { 'aria-hidden': 'true' } }, [
        brandMark({ size: 58 }),
        el('span', { class: 'onboarding-icon' }, [icon(STEP_ICONS[step], { size: 26 })]),
      ]),
      el('div', { class: 'onboarding-progress' }, [
        el('span', { text: t('onboarding.progress', { current: step + 1, total }) }),
        el('div', { class: 'onboarding-dots' }, Array.from({ length: total }, (_, index) => el('span', {
          class: index <= step ? 'is-active' : '',
          attrs: { 'aria-hidden': 'true' },
        }))),
      ]),
      el('p', { class: 'onboarding-body', text: t(bodyKey) }),
      step === total - 1
        ? el('p', { class: 'onboarding-demo-hint', text: t('onboarding.demoHint') })
        : null,
    ]);

    const skip = button(t('onboarding.skip'), {
      variant: 'ghost',
      className: 'onboarding-skip',
    });
    skip.addEventListener('click', () => {
      skipped = true;
      ref.close();
      onSkip();
    });

    const controls = [skip];
    if (step === total - 1) {
      controls.push(button(t('onboarding.demo'), {
        iconName: 'spark',
        variant: 'secondary',
        action: 'onboarding-demo',
      }));
      controls.push(button(t('onboarding.start'), {
        iconName: 'plus',
        variant: 'primary',
        action: 'onboarding-start',
      }));
    } else {
      controls.push(button(t('onboarding.next'), {
        iconName: 'arrowRight',
        variant: 'primary',
        action: 'onboarding-next',
      }));
    }
    replace(ref.footer, controls);

    ref.footer.querySelector('[data-action="onboarding-next"]')?.addEventListener('click', () => {
      step = Math.min(total - 1, step + 1);
      render();
    });
    ref.footer.querySelector('[data-action="onboarding-demo"]')?.addEventListener('click', () => {
      finished = true;
      ref.close();
      onDemo();
    });
    ref.footer.querySelector('[data-action="onboarding-start"]')?.addEventListener('click', () => {
      finished = true;
      ref.close();
      onAddProduct();
    });
    requestAnimationFrame(() => {
      ref.footer.querySelector('.btn-primary')?.focus();
    });
  };

  render();
  return { close: ref.close };
}
