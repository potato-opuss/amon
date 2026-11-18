import { el } from './dom.js';
import { brandMark, icon } from './icons.js';

export function button(label, {
  iconName = null,
  action = null,
  variant = 'secondary',
  type = 'button',
  dataset = {},
  disabled = false,
  ariaLabel = null,
  className = '',
  attrs = {},
  size = 'md',
  busy = false,
} = {}) {
  const children = [];
  if (iconName) children.push(icon(iconName, { size: 18, className: 'btn-icon-slot' }));
  if (label) children.push(el('span', { class: 'btn-label', text: label }));
  return el('button', {
    type,
    class: ['btn', `btn-${variant}`, size === 'sm' ? 'btn-sm' : '', busy ? 'is-busy' : '', className]
      .filter(Boolean).join(' '),
    dataset,
    disabled,
    attrs: {
      ...(action ? { 'data-action': action } : {}),
      ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      ...(busy ? { 'aria-busy': 'true' } : {}),
      ...attrs,
    },
  }, children);
}

/**
 * Toggle a button's loading state without changing its label or width. The
 * spinner sits in the same slot as the leading icon.
 */
export function setButtonBusy(node, busy, busyLabel = null) {
  if (!node) return;
  node.classList.toggle('is-busy', Boolean(busy));
  if (busy) {
    node.setAttribute('aria-busy', 'true');
    node.disabled = true;
    if (busyLabel) node.setAttribute('aria-label', busyLabel);
  } else {
    node.removeAttribute('aria-busy');
    node.disabled = false;
    if (busyLabel) node.removeAttribute('aria-label');
  }
}

export function iconButton(iconName, label, {
  action = null,
  variant = 'ghost',
  dataset = {},
  disabled = false,
  className = '',
  size = 'md',
} = {}) {
  return button('', {
    iconName,
    action,
    variant,
    dataset,
    disabled,
    ariaLabel: label,
    size,
    className: `btn-icon ${className}`.trim(),
  });
}

export function pageHeader(title, subtitle, actions = []) {
  return el('header', { class: 'page-head' }, [
    el('div', { class: 'page-head-copy' }, [
      el('h1', { text: title }),
      subtitle ? el('p', { class: 'page-subtitle', text: subtitle }) : null,
    ]),
    actions.length ? el('div', { class: 'page-actions' }, actions) : null,
  ]);
}

export function emptyState({ iconName = 'products', title, body, actions = [] }) {
  return el('section', { class: 'empty-state card' }, [
    el('div', { class: 'empty-watermark', attrs: { 'aria-hidden': 'true' } }, [
      brandMark({ size: 120, living: false }),
    ]),
    el('div', { class: 'empty-icon', attrs: { 'aria-hidden': 'true' } }, icon(iconName, { size: 28 })),
    el('h2', { text: title }),
    body ? el('p', { text: body }) : null,
    actions.length ? el('div', { class: 'empty-actions' }, actions) : null,
  ]);
}

export function statusBadge(text, tone = 'neutral', extraClass = '') {
  return el('span', {
    class: ['badge', `badge-${tone}`, extraClass].filter(Boolean).join(' '),
    text,
  });
}

export function openDialog({
  title,
  body,
  footer = [],
  closeLabel,
  className = '',
  preventDismiss = false,
  onClose = null,
}) {
  const titleId = `dialog-title-${Math.random().toString(36).slice(2, 9)}`;
  const dialog = el('dialog', {
    class: ['dialog', className].filter(Boolean).join(' '),
    attrs: { 'aria-labelledby': titleId },
  });
  const titleNode = el('h2', { id: titleId, text: title });
  const closeButton = iconButton('close', closeLabel, { className: 'dialog-close' });
  const bodyNode = el('div', { class: 'dialog-body' }, body || []);
  const footerNode = footer.length ? el('div', { class: 'dialog-footer' }, footer) : null;
  const panel = el('div', { class: 'dialog-panel' }, [
    el('header', { class: 'dialog-head' }, [titleNode, closeButton]),
    bodyNode,
    footerNode,
  ]);
  dialog.appendChild(panel);

  const close = () => {
    if (dialog.open) dialog.close();
    else dialog.remove();
  };
  closeButton.addEventListener('click', close);
  dialog.addEventListener('click', (event) => {
    if (!preventDismiss && event.target === dialog) close();
  });
  dialog.addEventListener('cancel', (event) => {
    if (preventDismiss) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (typeof onClose === 'function') onClose();
  });

  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  requestAnimationFrame(() => {
    const focusTarget = dialog.querySelector('[data-autofocus]')
      || dialog.querySelector('input, select, textarea, button');
    focusTarget?.focus();
  });

  return { dialog, body: bodyNode, footer: footerNode, close, titleNode, panel };
}

export function confirmDialog({
  title, body, confirmLabel, cancelLabel, danger = false, closeLabel,
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value, ref) => {
      if (settled) return;
      settled = true;
      resolve(value);
      ref.close();
    };
    const cancel = button(cancelLabel, { action: 'dialog-cancel', variant: 'ghost' });
    const confirm = button(confirmLabel, {
      action: 'dialog-confirm',
      variant: danger ? 'danger' : 'primary',
    });
    const ref = openDialog({
      title,
      body: [el('p', { class: 'dialog-copy', text: body })],
      footer: [cancel, confirm],
      closeLabel,
      onClose: () => {
        if (!settled) resolve(false);
      },
    });
    cancel.addEventListener('click', () => finish(false, ref));
    confirm.addEventListener('click', () => finish(true, ref));
  });
}

let toastRegion = null;
let dismissLabelFallback = '';

export function initToasts(region, { dismissLabel = '' } = {}) {
  toastRegion = region;
  dismissLabelFallback = dismissLabel;
}

export function showToast(message, {
  type = 'info',
  actionLabel = null,
  onAction = null,
  dismissLabel = dismissLabelFallback,
  duration = 6000,
} = {}) {
  if (!toastRegion) return;
  while (toastRegion.children.length >= 3) {
    toastRegion.firstElementChild?.remove();
  }
  const toast = el('div', {
    class: ['toast', `toast-${type}`].join(' '),
    attrs: { role: type === 'error' ? 'alert' : 'status' },
  });
  let timer = null;
  const remove = () => {
    if (timer !== null) clearTimeout(timer);
    toast.remove();
  };
  const close = iconButton('close', dismissLabel, { variant: 'ghost' });
  close.classList.add('toast-close');
  close.addEventListener('click', remove);

  const content = el('div', { class: 'toast-copy' }, [
    icon(type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info', { size: 18 }),
    el('span', { text: message }),
  ]);
  toast.appendChild(content);
  if (actionLabel && typeof onAction === 'function') {
    const action = button(actionLabel, { variant: 'ghost', className: 'toast-action' });
    action.addEventListener('click', () => {
      onAction();
      remove();
    });
    toast.appendChild(action);
  }
  toast.appendChild(close);
  toastRegion.appendChild(toast);
  timer = setTimeout(remove, duration);
  return toast;
}
